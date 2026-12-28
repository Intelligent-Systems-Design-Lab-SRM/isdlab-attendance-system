import sqlite3
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Callable, Dict, List, Optional, Tuple
import config

_lock = threading.Lock()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(config.DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with _lock, get_conn() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS cached_users (
                member_id TEXT PRIMARY KEY,
                reg_no TEXT NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'student',
                rfid_uid TEXT UNIQUE,
                is_active INTEGER NOT NULL DEFAULT 1
            );
            CREATE INDEX IF NOT EXISTS idx_cached_uid ON cached_users(rfid_uid);

            CREATE TABLE IF NOT EXISTS attendance_queue (
                event_id TEXT PRIMARY KEY,
                member_id TEXT NOT NULL,
                rfid_uid TEXT NOT NULL,
                direction TEXT NOT NULL,
                scanned_at TEXT NOT NULL,
                synced INTEGER NOT NULL DEFAULT 0
            );
        """)
        conn.execute("UPDATE cached_users SET role = 'student' WHERE role = 'member'")


def replace_cached_users(users: List[Dict]):
    with _lock, get_conn() as conn:
        conn.execute("DELETE FROM cached_users")
        conn.executemany(
            """
            INSERT INTO cached_users (member_id, reg_no, full_name, role, rfid_uid, is_active)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    u["id"],
                    u["reg_no"],
                    u["full_name"],
                    "student" if u.get("role") == "member" else u.get("role", "student"),
                    u["rfid_uid"].upper() if u.get("rfid_uid") else None,
                    1 if u.get("is_active", True) else 0,
                )
                for u in users
            ],
        )


def upsert_single_cached_user(
    member_id: str, reg_no: str, full_name: str, role: str, rfid_uid: str
):
    with _lock, get_conn() as conn:
        conn.execute(
            """
            INSERT INTO cached_users (member_id, reg_no, full_name, role, rfid_uid, is_active)
            VALUES (?, ?, ?, ?, ?, 1)
            ON CONFLICT(member_id) DO UPDATE SET
                role = excluded.role,
                rfid_uid = excluded.rfid_uid,
                is_active = 1
            """,
            (member_id, reg_no, full_name, role, rfid_uid.upper()),
        )


def lookup_uid(rfid_uid: str) -> Optional[Dict]:
    with _lock, get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM cached_users WHERE rfid_uid = ? AND is_active = 1",
            (rfid_uid.upper(),),
        ).fetchone()
        return dict(row) if row else None


def enqueue_attendance(member_id: str, rfid_uid: str, direction: str) -> str:
    event_id = str(uuid.uuid4())
    scanned_at = datetime.now(timezone.utc).isoformat()
    with _lock, get_conn() as conn:
        conn.execute(
            """
            INSERT INTO attendance_queue (event_id, member_id, rfid_uid, direction, scanned_at, synced)
            VALUES (?, ?, ?, ?, ?, 0)
            """,
            (event_id, member_id, rfid_uid.upper(), direction, scanned_at),
        )
    return event_id


def get_unsynced_batch(limit: int = 50) -> List[Dict]:
    with _lock, get_conn() as conn:
        rows = conn.execute(
            """
            SELECT event_id, member_id, rfid_uid, direction, scanned_at
            FROM attendance_queue WHERE synced = 0 LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


def mark_synced(event_ids: List[str]):
    if not event_ids:
        return
    with _lock, get_conn() as conn:
        placeholders = ",".join("?" for _ in event_ids)
        conn.execute(
            f"UPDATE attendance_queue SET synced = 1 WHERE event_id IN ({placeholders})",
            event_ids,
        )


def synchronize_clock(
    trusted_time: datetime,
    trusted_monotonic: float,
    set_system_time: Callable[[datetime], None],
) -> Tuple[float, bool]:
    with _lock, get_conn() as conn:
        target_time = trusted_time + timedelta(
            seconds=time.monotonic() - trusted_monotonic
        )
        correction_seconds = (
            target_time - datetime.now(timezone.utc)
        ).total_seconds()
        if abs(correction_seconds) < config.TIME_SYNC_CORRECTION_THRESHOLD_SECONDS:
            return correction_seconds, False

        rows = conn.execute(
            "SELECT event_id, scanned_at FROM attendance_queue WHERE synced = 0"
        ).fetchall()
        corrected_rows = []
        correction = timedelta(seconds=correction_seconds)
        for row in rows:
            scanned_at = datetime.fromisoformat(row["scanned_at"])
            if scanned_at.tzinfo is None:
                scanned_at = scanned_at.replace(tzinfo=timezone.utc)
            corrected_rows.append(
                (
                    (scanned_at.astimezone(timezone.utc) + correction).isoformat(),
                    row["event_id"],
                )
            )

        conn.executemany(
            "UPDATE attendance_queue SET scanned_at = ?, synced = 0 WHERE event_id = ?",
            corrected_rows,
        )
        set_system_time(target_time)
        return correction_seconds, True
