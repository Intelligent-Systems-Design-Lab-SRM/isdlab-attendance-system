# ISD Lab Attendance Raspberry Pi Setup

The Raspberry Pi clones the complete GitHub repository to `/opt/isdlab-attendance`. The repository contains both `webapp/` and `raspberryPi-code/`; **only the Python attendance daemon in `raspberryPi-code/` runs on the Pi**. The web application remains deployed separately.

The web dashboard exposes live device status and sends authenticated update/time-sync requests through Supabase Realtime. The Pi fetches and fast-forwards the `main` branch, updates Python dependencies, installs the current systemd unit files, and restarts the attendance daemon. Its heartbeat reports clock time, software version, commit ID, and commit message.

## 1. Stop the Previous Python Autostart

Stop and disable the previous attendance service before installing the new one:

```bash
sudo systemctl list-units --type=service --all | grep -Ei 'rfid|attendance'
sudo systemctl list-unit-files --type=service | grep -Ei 'rfid|attendance'
sudo systemctl disable --now rfid-attendance.service
```

If the old program used a different service name, disable that exact service too:

```bash
sudo systemctl disable --now <old-service-name>
```

Check for an old manually launched Python process. Stop only the process whose command line points to the old attendance program:

```bash
ps -eo pid,args | grep -E '[p]ython.*(main.py|attendance)'
sudo kill -TERM <old-process-id>
```

If the old program was started by cron or `/etc/rc.local`, remove only its attendance startup line:

```bash
sudo crontab -e
sudo nano /etc/rc.local
```

If the old installation used `/opt/rfid-attendance/attendance.db`, copy the database after stopping the old daemon and before removing its directory:

```bash
if [ -f /opt/rfid-attendance/attendance.db ]; then
  sudo install -d -m 755 /var/lib/isdlab-attendance
  sudo cp -a /opt/rfid-attendance/attendance.db /var/lib/isdlab-attendance/attendance.db
fi
```

## 2. Enable SPI and Install OS Packages

```bash
sudo raspi-config nonint do_spi 0
ls -l /dev/spidev0.*
sudo apt update
sudo apt install -y git python3-venv python3-dev swig liblgpio-dev
```

Both `/dev/spidev0.0` and `/dev/spidev0.1` should appear. Reboot if they do not:

```bash
sudo reboot
```

## 3. Clone the Full Repository

Clone the repository to the fixed path used by the systemd services:

```bash
sudo git clone https://github.com/Intelligent-Systems-Design-Lab-SRM/isdlab-attendance-system.git /opt/isdlab-attendance
cd /opt/isdlab-attendance
```

For a private repository, configure a GitHub deploy key for the `root` account and use the repository's SSH URL. Do not put a GitHub token in the remote URL.

Create a Python virtual environment and install only the Pi dependencies:

```bash
sudo python3 -m venv /opt/isdlab-attendance/venv
sudo /opt/isdlab-attendance/venv/bin/pip install --upgrade pip
sudo /opt/isdlab-attendance/venv/bin/pip install -r /opt/isdlab-attendance/raspberryPi-code/requirements.txt
```

Configure the daemon:

```bash
sudo cp /opt/isdlab-attendance/raspberryPi-code/.env.example /opt/isdlab-attendance/raspberryPi-code/.env
sudo nano /opt/isdlab-attendance/raspberryPi-code/.env
sudo chown root:root /opt/isdlab-attendance/raspberryPi-code/.env
sudo chmod 600 /opt/isdlab-attendance/raspberryPi-code/.env
```

Set `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, and `RELAY_ACTIVE_HIGH` in `.env`. `DEVICE_SOFTWARE_VERSION` is optional and defaults to `unversioned`. The service-role key is secret; never commit or share it. The SQLite database is stored at `/var/lib/isdlab-attendance/attendance.db` by default.

## 4. Configure Supabase Tables

Run `supabase/migrations/20261218000000_student_profiles_and_device_status.sql` and `supabase/migrations/20261219000000_require_member_department.sql` in the Supabase SQL Editor. They migrate existing `member` roles to `student`, add student section/department columns, require a department for every member, create the private device status/command tables, and enable the update command's Realtime feed. The department migration backfills missing values as `Unassigned`; replace those with the correct departments in **Manage Members**. Do not add anonymous or public policies to either device table. The authenticated web server and the Pi use the service-role key; the browser never receives that key.

The device status API reads from the private table on the server and only publishes liveness, clock, and source-version metadata.

The attendance daemon checks HTTPS time sources immediately after startup, then
retries periodically if there is no network connection. When the clock needs a
correction, it adjusts all locally recorded attendance timestamps by the same
offset and re-queues them so Supabase records are updated. HTTPS certificate
validation requires the Pi's current clock to be reasonably close to real time;
if it is too far out for TLS validation, set it manually once before starting
the daemon.

Add these server-side environment variables to the web application deployment (for example, Vercel project settings), then redeploy:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_KEY` — the Supabase service-role key; keep this server-only
- `ADMIN_PASSWORD`

## 5. Install and Start the Pi Services

Install the attendance daemon and its separate updater unit. Keeping the updater in its own systemd service allows it to finish reporting status while the attendance daemon restarts.

```bash
sudo install -m 644 /opt/isdlab-attendance/raspberryPi-code/rfid-attendance.service /etc/systemd/system/rfid-attendance.service
sudo install -m 644 /opt/isdlab-attendance/raspberryPi-code/rfid-attendance-update@.service /etc/systemd/system/rfid-attendance-update@.service
sudo systemctl daemon-reload
sudo systemctl enable --now rfid-attendance.service
sudo systemctl status rfid-attendance.service
```

Check the daemon logs:

```bash
sudo journalctl -u rfid-attendance.service -f
```

The log should report that the dual-reader daemon is active and that it is listening for enrollment and software update requests. The Pi needs network access to Supabase and GitHub for remote updates. No `npm install`, Next.js server, or web application service is required on the Pi.

## 6. Update from the Web Dashboard

1. Deploy the web application with the environment variables above and create the Supabase update table.
2. Keep `rfid-attendance.service` enabled and running on the Pi.
3. Sign in to the attendance web application and click **Update Raspberry Pi**.
4. Confirm the restart. The dashboard reports when the update is queued, running, complete, or failed.

Updates pull only `origin/main` and use `git pull --ff-only`. A locally modified or diverged checkout will fail rather than overwrite local changes; inspect the updater logs before trying again:

```bash
sudo journalctl -u 'rfid-attendance-update@*.service' --no-pager
```

## 7. Remove the Old Installation

Only after the new service is confirmed active and the old database has been copied, inspect and remove the previous installation directory if it exists:

```bash
sudo ls -la /opt/rfid-attendance
sudo rm -rf -- /opt/rfid-attendance
```

If you found and disabled a differently named old systemd service, remove its old unit file only after verifying its exact path, then reload systemd:

```bash
sudo systemctl daemon-reload
```

## Hardware Wiring

Power both MFRC522 modules from **3.3V only**, never 5V. Use an external 12V supply for the electromagnetic lock, with a 1N4007 flyback diode across the lock terminals.

### Dual MFRC522 Readers (Shared SPI0 Bus)

| MFRC522 Pin | Outside Reader (`IN`) | Inside Reader (`OUT`) | Raspberry Pi 4 Physical Pin |
| :--- | :--- | :--- | :--- |
| **3.3V** | 3.3V | 3.3V | Pin 1 or Pin 17 |
| **GND** | GND | GND | Pin 6 / 9 / 14 / 20 / 25 |
| **MOSI** | GPIO 10 | GPIO 10 | Pin 19 (Shared) |
| **MISO** | GPIO 9 | GPIO 9 | Pin 21 (Shared) |
| **SCK** | GPIO 11 | GPIO 11 | Pin 23 (Shared) |
| **SDA (CS)** | **GPIO 7 (`CE1`)** | **GPIO 8 (`CE0`)** | Pin 26 (Inside port) / Pin 24 (Outside port) |
| **RST** | **GPIO 24** | **GPIO 25** | Pin 18 (Inside port) / Pin 22 (Outside port) |

### LEDs, Relay, and Buzzer

| Component | BCM GPIO | Physical Pin | Notes |
| :--- | :--- | :--- | :--- |
| **Green LED** | `GPIO 17` | Pin 11 | Series 220Ω–330Ω resistor to GND |
| **Red LED** | `GPIO 27` | Pin 13 | Series 220Ω–330Ω resistor to GND |
| **Yellow LED** | `GPIO 22` | Pin 15 | Series 220Ω–330Ω resistor to GND |
| **Relay IN** | `GPIO 23` | Pin 16 | Optocoupler 5V relay module |
| **Active buzzer module IN** | `GPIO 18` | Pin 12 | Use a driver/transistor if the buzzer exceeds GPIO current limits |

## LED and Buzzer Status

| Indicator | Pattern | Meaning |
| :--- | :--- | :--- |
| **Green** | Solid 3s | Valid card; attendance event logged and relay activated |
| **Green** | 2 quick blinks | Card enrolled |
| **Red** | Solid 2s | Unknown/revoked card or duplicate enrollment |
| **Yellow** | Solid ON | Waiting for a card during live enrollment |
| **Yellow** | Slow pulse | Offline mode; local SQLite authentication and queued logs |
| **Buzzer** | 1 long 0.6-second beep | Valid member card |
| **Buzzer** | 4 long 0.35-second beeps | Unknown/revoked card or enrollment error |
| **Buzzer** | 3 short beeps | Card successfully enrolled |
| **Green → Yellow → Red** | Moving chase while on | Raspberry Pi software update in progress |
| **All LEDs** | 3 green/yellow/red flashes | Software update completed successfully |
| **Red + Yellow** | 4 alternating flashes | Software update failed |
