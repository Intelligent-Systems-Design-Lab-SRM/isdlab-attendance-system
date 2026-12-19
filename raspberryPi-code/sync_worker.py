import asyncio
import os
import subprocess
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict
from supabase import create_client, acreate_client
import config
import local_db
from time_sync import fetch_https_time, set_system_time


class SyncManager:
    def __init__(self, hw):
        self.hw = hw
        self.sync_client = create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY)
        self._active_session: Optional[Dict] = None
        self._session_lock = threading.Lock()
        self._attendance_sync_lock = threading.Lock()
        self._time_sync_lock = threading.Lock()

    def get_active_enrollment(self) -> Optional[Dict]:
        with self._session_lock:
            if not self._active_session:
                return None
            expires_at = datetime.fromisoformat(
                self._active_session["expires_at"].replace("Z", "+00:00")
            )
            if datetime.now(timezone.utc) > expires_at:
                print("[ENROLL] Session expired.")
                self._active_session = None
                self.hw.set_enrollment_mode(False)
                return None
            return self._active_session

    def clear_enrollment(self):
        with self._session_lock:
            self._active_session = None
            self.hw.set_enrollment_mode(False)

    def complete_enrollment(self, session: Dict, uid: str):
        member_id = session["member_id"]
        session_id = session["id"]

        existing = local_db.lookup_uid(uid)
        if existing and existing["member_id"] != member_id:
            print(f"[ENROLL] Duplicate card! Owned by {existing['full_name']}")
            self.sync_client.table("enrollment_sessions").update({
                "status": "duplicate_card",
                "scanned_uid": uid,
            }).eq("id", session_id).execute()
            self.clear_enrollment()
            self.hw.deny_access()
            return

        member_res = (
            self.sync_client.table("members")
            .update({"rfid_uid": uid})
            .eq("id", member_id)
            .execute()
        )
        self.sync_client.table("enrollment_sessions").update({
            "status": "completed",
            "scanned_uid": uid,
        }).eq("id", session_id).execute()

        if member_res.data:
            m = member_res.data[0]
            local_db.upsert_single_cached_user(
                m["id"], m["reg_no"], m["full_name"], m.get("role", "student"), uid
            )

        self.clear_enrollment()
        self.hw.enrollment_success_blink()
        print(f"[ENROLL] Bound UID {uid} to member {member_id}")

    def start_background_threads(self):
        threading.Thread(target=self._time_sync_loop, daemon=True).start()
        threading.Thread(target=self._periodic_sync_loop, daemon=True).start()
        threading.Thread(target=self._realtime_thread_entry, daemon=True).start()

    def _launch_device_update(self, command_id: str):
        self.hw.set_update_mode(True)
        try:
            normalized_id = str(uuid.UUID(command_id))
            unit_name = f"rfid-attendance-update@{normalized_id}.service"
            subprocess.run(
                ["systemctl", "start", "--no-block", unit_name],
                check=True,
                capture_output=True,
                text=True,
                timeout=15,
            )
            print(f"[UPDATE] Started device update {normalized_id}.")
        except Exception as error:
            print(f"[UPDATE ERROR] Could not start device updater: {error}")
            try:
                self.sync_client.table("device_update_commands").update({
                    "status": "failed",
                    "finished_at": datetime.now(timezone.utc).isoformat(),
                    "message": str(error)[:1000],
                }).eq("id", command_id).eq("status", "requested").execute()
            except Exception as update_error:
                print(f"[UPDATE ERROR] Could not record launch failure: {update_error}")

    def _launch_time_sync(self, command_id: str):
        claimed = (
            self.sync_client.table("device_update_commands")
            .update({
                "status": "running",
                "started_at": datetime.now(timezone.utc).isoformat(),
                "message": "Synchronizing device clock.",
            })
            .eq("id", command_id)
            .eq("status", "requested")
            .execute()
        )
        if not claimed.data:
            return

        try:
            correction_seconds, corrected = self._synchronize_clock()
            message = self._time_sync_message(correction_seconds, corrected)
            self.sync_client.table("device_update_commands").update({
                "status": "succeeded",
                "finished_at": datetime.now(timezone.utc).isoformat(),
                "message": message,
            }).eq("id", command_id).eq("status", "running").execute()
        except Exception as error:
            self.sync_client.table("device_update_commands").update({
                "status": "failed",
                "finished_at": datetime.now(timezone.utc).isoformat(),
                "message": str(error)[:1000],
            }).eq("id", command_id).eq("status", "running").execute()
            print(f"[TIME SYNC ERROR] Could not synchronize device clock: {error}")

    def _synchronize_clock(self):
        with self._time_sync_lock:
            trusted_time, trusted_monotonic = fetch_https_time()
            with self._attendance_sync_lock:
                return local_db.synchronize_clock(
                    trusted_time, trusted_monotonic, set_system_time
                )

    @staticmethod
    def _time_sync_message(correction_seconds: float, corrected: bool) -> str:
        if corrected:
            return (
                f"Clock synchronized over HTTPS; corrected by {correction_seconds:.1f} "
                "seconds and queued attendance timestamps for resynchronization."
            )
        return (
            "HTTPS time check complete; the device clock is within "
            f"{config.TIME_SYNC_CORRECTION_THRESHOLD_SECONDS:.1f} seconds."
        )

    def _time_sync_loop(self):
        retry_delay = config.SYNC_INTERVAL_SECONDS
        while True:
            try:
                correction_seconds, corrected = self._synchronize_clock()
                print(
                    "[TIME SYNC] "
                    + self._time_sync_message(correction_seconds, corrected)
                )
                retry_delay = config.TIME_SYNC_INTERVAL_SECONDS
                time.sleep(config.TIME_SYNC_INTERVAL_SECONDS)
            except Exception as error:
                print(
                    f"[TIME SYNC] HTTPS sync unavailable ({error}); "
                    f"retrying in {retry_delay}s."
                )
                time.sleep(retry_delay)
                retry_delay = min(
                    retry_delay * 2, config.TIME_SYNC_RETRY_MAX_SECONDS
                )

    def _dispatch_device_command(self, command):
        command_id = command.get("id")
        command_type = command.get("command_type", "update_software")
        if not isinstance(command_id, str):
            return
        if command_type == "sync_time":
            threading.Thread(
                target=self._launch_time_sync,
                args=(command_id,),
                daemon=True,
            ).start()
        elif command_type == "update_software":
            threading.Thread(
                target=self._launch_device_update,
                args=(command_id,),
                daemon=True,
            ).start()
        else:
            print(f"[DEVICE COMMAND ERROR] Unsupported command type: {command_type}")

    def _publish_device_status(self):
        now = datetime.now(timezone.utc)
        try:
            commit_hash = subprocess.check_output(
                ["git", "-C", "/opt/isdlab-attendance", "rev-parse", "--short", "HEAD"],
                text=True,
                timeout=5,
            ).strip()
            commit_message = subprocess.check_output(
                ["git", "-C", "/opt/isdlab-attendance", "log", "-1", "--pretty=%s"],
                text=True,
                timeout=5,
            ).strip()
        except (OSError, subprocess.SubprocessError) as error:
            print(f"[DEVICE STATUS] Could not read current Git version: {error}")
            commit_hash = None
            commit_message = None

        try:
            self.sync_client.table("device_status").upsert({
                "id": "attendance-pi",
                "device_clock_at": now.isoformat(),
                "software_version": os.getenv("DEVICE_SOFTWARE_VERSION", "unversioned"),
                "commit_hash": commit_hash,
                "commit_message": commit_message,
            }).execute()
        except Exception as error:
            print(f"[DEVICE STATUS] Could not publish device heartbeat: {error}")

    def _recover_pending_device_updates(self):
        try:
            result = (
                self.sync_client.table("device_update_commands")
                .select("id,status,started_at,command_type")
                .in_("status", ["requested", "running"])
                .execute()
            )
            stale_before = datetime.now(timezone.utc) - timedelta(minutes=15)

            for command in result.data or []:
                command_id = command.get("id")
                if not isinstance(command_id, str):
                    continue

                if command.get("status") == "running":
                    started_at = command.get("started_at")
                    if not started_at:
                        continue
                    started = datetime.fromisoformat(started_at.replace("Z", "+00:00"))
                    if started < stale_before:
                        self.sync_client.table("device_update_commands").update({
                            "status": "failed",
                            "finished_at": datetime.now(timezone.utc).isoformat(),
                            "message": "Update did not finish; request another update.",
                        }).eq("id", command_id).eq("status", "running").execute()
                        print(f"[UPDATE] Marked stale update {command_id} as failed.")
                        continue

                if command.get("status") == "requested":
                    self._dispatch_device_command(command)
        except Exception as error:
            print(f"[UPDATE ERROR] Could not recover pending update requests: {error}")

    def _periodic_sync_loop(self):
        backoff = config.SYNC_INTERVAL_SECONDS
        while True:
            try:
                with self._attendance_sync_lock:
                    batch = local_db.get_unsynced_batch(50)
                    if batch:
                        self.sync_client.table("attendance_logs").upsert(
                            batch, on_conflict="event_id"
                        ).execute()
                        local_db.mark_synced([row["event_id"] for row in batch])
                        print(f"[SYNC] Uploaded {len(batch)} attendance logs.")

                res = (
                    self.sync_client.table("members")
                    .select("id, reg_no, full_name, role, rfid_uid, is_active")
                    .execute()
                )
                if res.data is not None:
                    local_db.replace_cached_users(res.data)

                self._publish_device_status()
                self.hw.set_online_status(True)
                backoff = config.SYNC_INTERVAL_SECONDS
            except Exception as e:
                self.hw.set_online_status(False)
                print(f"[SYNC] Offline ({e}). Retrying in {backoff}s...")
                backoff = min(backoff * 2, 60)

            time.sleep(backoff)

    def _realtime_thread_entry(self):
        while True:
            try:
                asyncio.run(self._listen_realtime())
            except Exception as e:
                print(f"[REALTIME] Reconnecting in 5s ({e})...")
                time.sleep(5)

    async def _listen_realtime(self):
        async_client = await acreate_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY)

        def on_insert(payload):
            record = payload.get("data", {}).get("record", {})
            if record.get("status") == "waiting":
                print(f"[REALTIME] Enrollment triggered for member {record.get('member_id')}")
                with self._session_lock:
                    self._active_session = record
                self.hw.set_enrollment_mode(True)

        def on_update_request(payload):
            record = payload.get("data", {}).get("record", {})
            command_id = record.get("id")
            status = record.get("status")
            if status == "requested" and isinstance(command_id, str):
                print(f"[UPDATE] Request received: {command_id}")
                if record.get("command_type", "update_software") == "update_software":
                    self.hw.set_update_mode(True)
                self._dispatch_device_command(record)
            elif status == "running" and record.get("command_type", "update_software") == "update_software":
                self.hw.set_update_mode(True)
            elif status == "succeeded" and record.get("command_type", "update_software") == "update_software":
                self.hw.update_success_blink()
            elif status == "failed" and record.get("command_type", "update_software") == "update_software":
                self.hw.update_failure_blink()

        channel = async_client.channel("pi-enrollment-listener")
        channel.on_postgres_changes(
            event="INSERT",
            schema="public",
            table="enrollment_sessions",
            callback=on_insert,
        )
        channel.on_postgres_changes(
            event="INSERT",
            schema="public",
            table="device_update_commands",
            callback=on_update_request,
        )
        channel.on_postgres_changes(
            event="UPDATE",
            schema="public",
            table="device_update_commands",
            callback=on_update_request,
        )
        await channel.subscribe()
        print("[REALTIME] Listening for enrollment and software update requests.")
        threading.Thread(
            target=self._recover_pending_device_updates,
            daemon=True,
        ).start()

        while True:
            self.get_active_enrollment()
            await asyncio.sleep(1)
