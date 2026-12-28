import os
import tempfile
import time
import unittest
from contextlib import nullcontext
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch
from urllib.error import URLError

os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SERVICE_KEY", "test-key")

import config
import local_db
from time_sync import fetch_https_time


class HttpsTimeTests(unittest.TestCase):
    def test_fetch_falls_back_to_another_https_source(self):
        response = SimpleNamespace(
            headers={"Date": "Sat, 19 Dec 2026 07:20:00 GMT"}
        )
        with patch(
            "time_sync.urlopen",
            side_effect=[URLError("blocked"), nullcontext(response)],
        ) as open_url:
            trusted_time, received_monotonic = fetch_https_time()

        self.assertEqual(
            trusted_time,
            datetime(2026, 12, 19, 7, 20, tzinfo=timezone.utc),
        )
        self.assertLessEqual(received_monotonic, time.monotonic())
        self.assertEqual(open_url.call_count, 2)


class LocalClockCorrectionTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path_patch = patch.object(
            config, "DB_PATH", os.path.join(self.temp_dir.name, "attendance.db")
        )
        self.db_path_patch.start()
        local_db.init_db()
        self.synced_event = local_db.enqueue_attendance(
            "member-1", "A1B2C3D4", "IN"
        )
        self.unsynced_event = local_db.enqueue_attendance(
            "member-2", "B1C2D3E4", "OUT"
        )
        local_db.mark_synced([self.synced_event])

    def tearDown(self):
        self.db_path_patch.stop()
        self.temp_dir.cleanup()

    def read_events(self):
        with local_db.get_conn() as conn:
            return {
                row["event_id"]: (row["scanned_at"], row["synced"])
                for row in conn.execute(
                    "SELECT event_id, scanned_at, synced FROM attendance_queue"
                )
            }

    def test_clock_correction_shifts_only_unsynced_attendance(self):
        original_events = self.read_events()
        trusted_time = datetime.now(timezone.utc) + timedelta(seconds=30)
        trusted_monotonic = time.monotonic()
        applied_times = []

        correction, corrected = local_db.synchronize_clock(
            trusted_time, trusted_monotonic, applied_times.append
        )

        self.assertTrue(corrected)
        self.assertAlmostEqual(correction, 30, delta=0.25)
        self.assertEqual(len(applied_times), 1)
        updated_events = self.read_events()
        synced_timestamp, synced = updated_events[self.synced_event]
        self.assertEqual((synced_timestamp, synced), original_events[self.synced_event])

        old_timestamp, _ = original_events[self.unsynced_event]
        new_timestamp, synced = updated_events[self.unsynced_event]
        actual_shift = (
            datetime.fromisoformat(new_timestamp)
            - datetime.fromisoformat(old_timestamp)
        ).total_seconds()
        self.assertAlmostEqual(actual_shift, correction, delta=0.01)
        self.assertEqual(synced, 0)

    def test_small_time_difference_does_not_change_events(self):
        original_events = self.read_events()
        trusted_time = datetime.now(timezone.utc) + timedelta(seconds=0.2)
        applied_times = []

        correction, corrected = local_db.synchronize_clock(
            trusted_time, time.monotonic(), applied_times.append
        )

        self.assertFalse(corrected)
        self.assertLess(abs(correction), config.TIME_SYNC_CORRECTION_THRESHOLD_SECONDS)
        self.assertEqual(applied_times, [])
        self.assertEqual(self.read_events(), original_events)

    def test_failed_system_clock_update_rolls_back_event_changes(self):
        original_events = self.read_events()
        trusted_time = datetime.now(timezone.utc) + timedelta(seconds=30)

        with self.assertRaisesRegex(OSError, "clock update failed"):
            local_db.synchronize_clock(
                trusted_time,
                time.monotonic(),
                self.fail_clock_update,
            )

        self.assertEqual(self.read_events(), original_events)

    @staticmethod
    def fail_clock_update(target):
        raise OSError(f"clock update failed at {target}")


if __name__ == "__main__":
    unittest.main()
