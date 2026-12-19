import os
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_KEY = os.environ["SUPABASE_SERVICE_KEY"]
DB_PATH = os.getenv("DB_PATH", "/var/lib/isdlab-attendance/attendance.db")
MOCK_SCANNER = os.getenv("MOCK_SCANNER", "false").lower() == "true"

# Dual MFRC522 SPI0 Chip Select (device 0 = GPIO 8, device 1 = GPIO 7) & Reset pins
READER_IN_SPI_DEV = 1     # CE1 (GPIO 7) - Outside scanner currently on inside port (CHECK_IN)
READER_IN_RST_PIN = 24    # GPIO 24

READER_OUT_SPI_DEV = 0    # CE0 (GPIO 8) - Inside scanner currently on outside port (CHECK_OUT)
READER_OUT_RST_PIN = 25   # GPIO 25

# LEDs & Relay (BCM)
PIN_LED_GREEN = 17
PIN_LED_RED = 27
PIN_LED_YELLOW = 22
PIN_RELAY = 23
PIN_BUZZER = 18

RELAY_ACTIVE_HIGH = os.getenv("RELAY_ACTIVE_HIGH", "false").lower() == "true"
RELAY_UNLOCK_SECONDS = float(os.getenv("RELAY_UNLOCK_SECONDS", "3.0"))
DEBOUNCE_SECONDS = float(os.getenv("DEBOUNCE_SECONDS", "4.0"))
SYNC_INTERVAL_SECONDS = int(os.getenv("SYNC_INTERVAL_SECONDS", "15"))
TIME_SYNC_INTERVAL_SECONDS = int(os.getenv("TIME_SYNC_INTERVAL_SECONDS", "300"))
TIME_SYNC_RETRY_MAX_SECONDS = int(os.getenv("TIME_SYNC_RETRY_MAX_SECONDS", "60"))
TIME_SYNC_CORRECTION_THRESHOLD_SECONDS = float(
    os.getenv("TIME_SYNC_CORRECTION_THRESHOLD_SECONDS", "2.0")
)
