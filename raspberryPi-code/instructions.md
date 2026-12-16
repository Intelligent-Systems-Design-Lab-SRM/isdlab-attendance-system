# ISLab Dual-MFRC522 RFID Attendance Daemon (Raspberry Pi 4)

Offline-first Python daemon for Raspberry Pi 4 (2GB RAM) controlling two SPI MFRC522 readers (Outside = `CHECK_IN`, Inside = `CHECK_OUT`), a door relay, three status LEDs, local SQLite caching/queuing, and live Supabase Realtime card enrollment from `attendance.islab.in`.

---

## 1. Hardware Wiring (Raspberry Pi 4 BCM & Physical Pins)

> **Warning:** Power both MFRC522 modules strictly from **3.3V** (never 5V). Place a **1N4007 flyback diode** across your 12V electromagnetic lock terminals and power the lock from an external 12V supply—not from the Pi's 5V pin.

### Dual MFRC522 Readers (Shared SPI0 Bus)
| MFRC522 Pin | Outside Reader (`IN`) | Inside Reader (`OUT`) | Raspberry Pi 4 Physical Pin |
| :--- | :--- | :--- | :--- |
| **3.3V** | 3.3V | 3.3V | Pin 1 or Pin 17 |
| **GND** | GND | GND | Pin 6 / 9 / 14 / 20 / 25 |
| **MOSI** | GPIO 10 | GPIO 10 | Pin 19 (Shared) |
| **MISO** | GPIO 9 | GPIO 9 | Pin 21 (Shared) |
| **SCK** | GPIO 11 | GPIO 11 | Pin 23 (Shared) |
| **SDA (CS)** | **GPIO 8 (`CE0`)** | **GPIO 7 (`CE1`)** | Pin 24 (Outside) / Pin 26 (Inside) |
| **RST** | **GPIO 25** | **GPIO 24** | Pin 22 (Outside) / Pin 18 (Inside) |

### LEDs & Door Relay
| Component | BCM GPIO | Physical Pin | Notes |
| :--- | :--- | :--- | :--- |
| **Green LED** | `GPIO 17` | Pin 11 | Series 220Ω–330Ω resistor to GND |
| **Red LED** | `GPIO 27` | Pin 13 | Series 220Ω–330Ω resistor to GND |
| **Yellow LED** | `GPIO 22` | Pin 15 | Series 220Ω–330Ω resistor to GND |
| **Relay IN** | `GPIO 23` | Pin 16 | Optocoupler 5V relay module |
| **Active buzzer module IN** | `GPIO 18` | Pin 12 | Module GND to Pi GND; use a driver/transistor for a buzzer that draws more current than a GPIO pin can supply |

---

## 2. Enable SPI on Raspberry Pi OS

Run via SSH on your Raspberry Pi:
```bash
sudo raspi-config nonint do_spi 0
ls -l /dev/spidev0.*
```
Verify that both `/dev/spidev0.0` (`CE0`) and `/dev/spidev0.1` (`CE1`) appear. (If not, reboot once with `sudo reboot`).

---

## 3. Installation & Setup

1. **Extract the archive to `/opt/rfid-attendance`:**
   ```bash
   sudo mkdir -p /opt/rfid-attendance
   sudo unzip rfid-attendance.zip -d /opt/
   cd /opt/rfid-attendance
   ```

2. **Create the Python virtual environment and install dependencies:**
   ```bash
   sudo apt update && sudo apt install -y python3-venv python3-dev swig liblgpio-dev
   sudo python3 -m venv /opt/rfid-attendance/venv
   sudo /opt/rfid-attendance/venv/bin/pip install --upgrade pip
   sudo /opt/rfid-attendance/venv/bin/pip install -r requirements.txt
   ```

3. **Configure environment variables:**
   ```bash
   sudo cp .env.example .env
   sudo nano .env
   ```
   Fill in your Supabase project credentials:
   - `SUPABASE_URL`: Your Supabase Project URL (`https://xxxx.supabase.co`)
   - `SUPABASE_SERVICE_KEY`: Your Supabase **`service_role`** secret key (found in Supabase Dashboard → Project Settings → API)
   - `RELAY_ACTIVE_HIGH`: Keep `false` for standard active-LOW optocoupler relay boards; set `true` if your relay triggers on HIGH.

---

## 4. Test Run Before Enabling Auto-Boot

Run the script manually first to verify SPI readers, LEDs, and Supabase sync:
```bash
sudo /opt/rfid-attendance/venv/bin/python /opt/rfid-attendance/main.py
```
Expected console output:
```text
[BOOT] Initializing SQLite offline cache...
[READY] Dual MFRC522 Attendance Daemon active (CE0=IN, CE1=OUT).
[REALTIME] Listening for Vercel Scan Card triggers.
```
- Tap a card on the **Outside Reader** → logs `[IN] ...`, lights Green LED, triggers relay.
- Tap a card on the **Inside Reader** → logs `[OUT] ...`, lights Green LED, triggers relay.
- Valid card → one short beep; denied card → two short beeps.
- Click **Save & Scan Card on Pi** on `attendance.islab.in` → Yellow LED turns solid ON; tap any card on either reader to bind it and turn the Yellow LED OFF.
- Each SPI reader is automatically reinitialized every five minutes to recover from transient reader lockups.

---

## 5. Configure Auto-Boot (`systemd` Service)

The included `rfid-attendance.service` uses `After=local-fs.target` so the Pi begins scanning and unlocking the door within ~8 seconds of power-on—even if campus Wi-Fi is offline at boot.

```bash
sudo cp /opt/rfid-attendance/rfid-attendance.service /etc/systemd/system/rfid-attendance.service
sudo systemctl daemon-reload
sudo systemctl enable --now rfid-attendance.service
```

### Useful Service Commands
- **Watch live logs:**
  ```bash
  sudo journalctl -u rfid-attendance.service -f
  ```
- **Restart after editing `.env` or code:**
  ```bash
  sudo systemctl restart rfid-attendance.service
  ```
- **Check service status:**
  ```bash
  sudo systemctl status rfid-attendance.service
  ```

---

## 6. LED Status Reference

| LED | Pattern | Meaning |
| :--- | :--- | :--- |
| **Green** | Solid 3s (Relay active) | Valid member card — Check-In or Check-Out logged |
| **Green** | 2 quick blinks | New card UID successfully enrolled from Vercel trigger |
| **Red** | Solid 2s | Unknown/revoked card, or duplicate card during enrollment |
| **Yellow** | Solid ON | Live Enrollment Mode active (waiting for card tap, 60s timeout) |
| **Yellow** | Slow pulse (1 blink / 4s) | Offline mode — authenticating from local SQLite & queuing logs |
| **Buzzer** | 1 short beep | Valid member card |
| **Buzzer** | 2 short beeps | Unknown/revoked card or enrollment error |
| **Buzzer** | 3 short beeps | Card successfully enrolled |
