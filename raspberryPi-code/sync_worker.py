import asyncio
import threading
import time
from datetime import datetime, timezone
from typing import Optional, Dict
from supabase import create_client, acreate_client
import config
import local_db


class SyncManager:
    def __init__(self, hw):
        self.hw = hw
        self.sync_client = create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY)
        self._active_session: Optional[Dict] = None
        self._session_lock = threading.Lock()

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
                m["id"], m["reg_no"], m["full_name"], m.get("role", "member"), uid
            )

        self.clear_enrollment()
        self.hw.enrollment_success_blink()
        print(f"[ENROLL] Bound UID {uid} to member {member_id}")

    def start_background_threads(self):
        threading.Thread(target=self._periodic_sync_loop, daemon=True).start()
        threading.Thread(target=self._realtime_thread_entry, daemon=True).start()

    def _periodic_sync_loop(self):
        backoff = config.SYNC_INTERVAL_SECONDS
        while True:
            try:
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

        channel = async_client.channel("pi-enrollment-listener")
        channel.on_postgres_changes(
            event="INSERT",
            schema="public",
            table="enrollment_sessions",
            callback=on_insert,
        )
        await channel.subscribe()
        print("[REALTIME] Listening for Vercel Scan Card triggers.")

        while True:
            self.get_active_enrollment()
            await asyncio.sleep(1)
