import time
import config
import local_db
from hardware import HardwareController
from sync_worker import SyncManager

READER_REINIT_INTERVAL_SECONDS = 300


def handle_tap(uid: str, direction: str, hw: HardwareController, sync: SyncManager):
    # Enrollment mode captures tap from EITHER outside or inside scanner
    session = sync.get_active_enrollment()
    if session:
        try:
            sync.complete_enrollment(session, uid)
        except Exception as e:
            print(f"[ENROLL ERROR] {e}")
            sync.clear_enrollment()
            hw.deny_access()
        return

    member = local_db.lookup_uid(uid)
    if member:
        print(
            f"[{direction}] {member['full_name']} [{member['role'].upper()}] "
            f"({member['reg_no']}) | UID: {uid}"
        )
        local_db.enqueue_attendance(member["member_id"], uid, direction)
        hw.grant_access(direction)
    else:
        print(f"[{direction} DENIED] Unknown or inactive UID: {uid}")
        hw.deny_access()


def main():
    print("[BOOT] Initializing SQLite offline cache...")
    local_db.init_db()

    hw = HardwareController()
    sync = SyncManager(hw)
    sync.start_background_threads()

    if config.MOCK_SCANNER:
        print("[READY] Mock Dual-Scanner Mode. Enter 'IN:A1B2C3D4' or 'OUT:A1B2C3D4'")
        while True:
            raw = input("> ").strip().upper()
            if ":" not in raw:
                continue
            direction, uid = raw.split(":", 1)
            if direction in ("IN", "OUT") and uid:
                handle_tap(uid.strip(), direction, hw, sync)
        return

    from dual_mfrc522 import MFRC522Single
    reader_in = MFRC522Single(bus=0, device=config.READER_IN_SPI_DEV, rst_pin=config.READER_IN_RST_PIN)
    reader_out = MFRC522Single(bus=0, device=config.READER_OUT_SPI_DEV, rst_pin=config.READER_OUT_RST_PIN)

    recent_taps = {}  # key: (direction, uid) -> timestamp
    last_reader_init = {
        "IN": time.monotonic(),
        "OUT": time.monotonic(),
    }

    print("[READY] Dual MFRC522 Attendance Daemon active (CE1=IN, CE0=OUT).")
    while True:
        for direction, reader in (("IN", reader_in), ("OUT", reader_out)):
            if (
                time.monotonic() - last_reader_init[direction]
                >= READER_REINIT_INTERVAL_SECONDS
            ):
                print(f"[RFID] Reinitializing {direction} reader.")
                reader.PCD_Init()
                last_reader_init[direction] = time.monotonic()

            uid = reader.poll_uid()
            if uid:
                now = time.time()
                key = (direction, uid)
                if (now - recent_taps.get(key, 0.0)) >= config.DEBOUNCE_SECONDS:
                    recent_taps[key] = now
                    handle_tap(uid, direction, hw, sync)
            time.sleep(0.03)  # 30ms between SPI chip-select switches


if __name__ == "__main__":
    main()
