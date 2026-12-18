# ISD Lab Attendance System

RFID-based lab access and attendance tracking for the Intelligent Systems Design Lab, SRMIST. The system combines a Next.js web application, Supabase for hosted data and device commands, and a Raspberry Pi daemon that controls the RFID readers and door hardware.

## Features

- **Public home page (`/`)** — a simple project introduction and live Raspberry Pi status, available without signing in.
- **Protected attendance dashboard (`/dashboard`)** — review check-in/check-out sessions or raw scanner events by date, search the results, see how many people are currently inside, and export reports.
- **Member management (`/members`)** — create members, enroll or replace RFID cards, enable/revoke access, search and export the member directory, and edit saved member details.
- **Student profiles** — capture registration number, SRMIST email, phone, section, and department. Every student, faculty member, and admin must have a department. Department choices are grouped into Computing & IT (Computing Technologies, Computational Intelligence, Networking & Communications, Data Science & Business Systems); Mechanical & Core Engineering (Mechanical, Automobile, Aerospace, Mechatronics, Civil); Electrical & Electronics (Electrical & Electronics, Electronics & Communication, Electronics & Instrumentation); Bio & Chemical Sciences (Biotechnology, Biomedical, Genetic Engineering, Food & Chemical); and Architecture & Foundational Sciences (Architecture & Interior Design, Physics & Nanotechnology, Chemistry, Mathematics, English, Language, Culture & Society). Student year is derived from the first two letters and next two digits of the registration number (for example `RA2311003012002` means admission year 2023). The academic year starts in June: that example is year 3 in February 2026 and year 4 from June 2026.
- **Device management (`/devices`)** — check online status, last heartbeat, device clock, software version, Git commit and commit message; request an NTP time synchronization or software update.
- **Reports (`/export`)** — filter and export attendance sessions, raw events, and member details.
- **Offline-first attendance** — the Pi caches active RFID members in SQLite and queues attendance events locally when the network is unavailable, then syncs when connectivity returns.
- **Notifications** — member enrollment and report emails use Brevo when configured.

The administrative pages require the configured admin password. The Pi communicates with Supabase using its service-role key; that key is never sent to the browser.

## Repository layout

```text
webapp/          Next.js web application (deployed separately)
raspberryPi-code/ Raspberry Pi attendance daemon and updater
supabase/        SQL migrations for database changes
```

## Web application: setup and commands

Requirements: Node.js/npm and a Supabase project.

```bash
cd webapp
npm install
cp .env.example .env.local
```

Set the following values in `webapp/.env.local`:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key for browser data access |
| `SUPABASE_SERVICE_KEY` | Server-only service-role key for private device tables |
| `ADMIN_PASSWORD` | Password for the protected admin pages |
| `BREVO_API_KEY` | Optional; enables email notifications and emailed Excel reports |
| `BREVO_SENDER_EMAIL` | Optional; verified Brevo sender address |
| `BREVO_SENDER_NAME` | Optional; defaults to `Attendance \| ISD Lab SRMIST` |

Never expose or commit `SUPABASE_SERVICE_KEY`, `ADMIN_PASSWORD`, or the Brevo API key. Keep secrets in local environment files or your deployment provider's secret settings.

Run the development server:

```bash
cd webapp
npm run dev
```

Other useful commands, run from `webapp/`:

```bash
npm run lint       # ESLint
npm run build      # production build
npm run start      # serve the production build
```

For production, deploy the Next.js app with `webapp/` as the project root and configure the same environment variables in the hosting provider. The Pi runs only the Python daemon; it does not host the web application.

## Supabase setup and migrations

Before deploying the member profile and device-management changes, run this migration in the Supabase SQL Editor:

```text
supabase/migrations/20261218000000_student_profiles_and_device_status.sql
```

Also run `supabase/migrations/20261219000000_require_member_department.sql` to require a department for every member. Existing blank department values are backfilled to `Unassigned`; update these records to their actual departments from **Manage Members**.

The migration:

- Adds student `section` and `department` fields and converts existing `member` role values to `student`.
- Creates/updates `device_update_commands`, including software-update and time-sync command types.
- Creates the private `device_status` table used for heartbeats and device version metadata.
- Enables Supabase Realtime for device commands.

Do not add public/anonymous access policies to the device tables. The web server and Pi access them through the server-side service-role key. Existing attendance tables and views (including `members`, `attendance_logs`, `paired_attendance_sessions`, `enrollment_sessions`) are also required by the app and should be retained.

## How attendance and device commands work

1. The dashboard inserts a waiting row in `enrollment_sessions` when an admin starts card enrollment. The Pi receives it through Supabase Realtime, lights the enrollment indicator, and binds the tapped card UID to that member.
2. RFID taps are checked against the Pi's local active-member cache. Valid taps operate the access hardware and are queued in its SQLite attendance database.
3. The Pi periodically syncs queued attendance and refreshes the member cache from Supabase. It also writes a device heartbeat with its clock and Git/software version. The UI considers the device online when a heartbeat was received within 90 seconds.
4. The dashboard inserts a row into `device_update_commands` for a time-sync or software-update request. The Pi listens for commands over Realtime and reports the result.
5. A software update fetches and fast-forwards `origin/main`, installs Python requirements and the systemd units, then restarts the attendance daemon. The separate updater service reports status while the daemon restarts.

### Device update details and troubleshooting

From `/devices`, use **Device software update** to request a Pi software update or **Force device time sync** to enable/restart NTP time synchronization. The dashboard shows command progress and failure details.

The updater expects the Pi clone at `/opt/isdlab-attendance`, a configured Git remote named `origin`, and access to the repository. It runs `git fetch --prune origin`, then `git pull --ff-only origin main`. If fetch fails (for example, exit status 128), inspect the Pi's remote configuration, repository access/deploy key, DNS/network, and GitHub availability. The dashboard now surfaces the command's Git diagnostic; the Pi service logs are also available with:

```bash
sudo journalctl -u 'rfid-attendance-update@*.service' --no-pager
sudo journalctl -u rfid-attendance.service -f
```

Updates deliberately use fast-forward-only behavior and will not overwrite local edits or reconcile a divergent Pi checkout automatically. Resolve repository state deliberately before retrying.

## Raspberry Pi installation and operation

The detailed hardware pinout, initial installation, migration from previous services, and security notes are in [`raspberryPi-code/instructions.md`](./raspberryPi-code/instructions.md). The short version:

1. Enable SPI and install the required OS packages (`git`, Python venv/development packages, `swig`, and `liblgpio-dev`).
2. Clone the full repository to `/opt/isdlab-attendance`.
3. Create the virtual environment and install `raspberryPi-code/requirements.txt`.
4. Copy `raspberryPi-code/.env.example` to `raspberryPi-code/.env`; set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`. Set `DB_PATH=/var/lib/isdlab-attendance/attendance.db` for the persistent SQLite queue. Set `DEVICE_SOFTWARE_VERSION` if you want a named version (otherwise it reports `unversioned`). Keep the environment file root-owned and mode `600`.
5. Run the Supabase migration and set the web app environment variables.
6. Install and start the systemd attendance and updater units.

Commands for a fresh Pi installation (see the linked guide for the full, safe procedure and hardware wiring):

```bash
sudo raspi-config nonint do_spi 0
sudo apt update
sudo apt install -y git python3-venv python3-dev swig liblgpio-dev
sudo git clone https://github.com/Intelligent-Systems-Design-Lab-SRM/isdlab-attendance-system.git /opt/isdlab-attendance
sudo python3 -m venv /opt/isdlab-attendance/venv
sudo /opt/isdlab-attendance/venv/bin/pip install --upgrade pip
sudo /opt/isdlab-attendance/venv/bin/pip install -r /opt/isdlab-attendance/raspberryPi-code/requirements.txt
sudo cp /opt/isdlab-attendance/raspberryPi-code/.env.example /opt/isdlab-attendance/raspberryPi-code/.env
sudo nano /opt/isdlab-attendance/raspberryPi-code/.env
sudo chown root:root /opt/isdlab-attendance/raspberryPi-code/.env
sudo chmod 600 /opt/isdlab-attendance/raspberryPi-code/.env
sudo install -m 644 /opt/isdlab-attendance/raspberryPi-code/rfid-attendance.service /etc/systemd/system/rfid-attendance.service
sudo install -m 644 /opt/isdlab-attendance/raspberryPi-code/rfid-attendance-update@.service /etc/systemd/system/rfid-attendance-update@.service
sudo systemctl daemon-reload
sudo systemctl enable --now rfid-attendance.service
sudo systemctl status rfid-attendance.service
```

In the environment file, configure `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, and `DB_PATH=/var/lib/isdlab-attendance/attendance.db` before starting the service. `MOCK_SCANNER=true` is only for development/testing without the physical RFID readers; stop the systemd service before manually running a second daemon:

```bash
sudo systemctl stop rfid-attendance.service
cd /opt/isdlab-attendance/raspberryPi-code
sudo /opt/isdlab-attendance/venv/bin/python main.py
```

In mock mode, enter scanner test taps such as `IN:A1B2C3D4` or `OUT:A1B2C3D4`. Restore `MOCK_SCANNER=false` and restart the systemd service for normal hardware operation.

Check service logs/status:

```bash
sudo systemctl status rfid-attendance.service
sudo journalctl -u rfid-attendance.service -f
sudo journalctl -u 'rfid-attendance-update@*.service' --no-pager
```

To update the Pi in normal operation, sign in to the web app and use the device update control. Do not run `git pull` concurrently with a dashboard-triggered update.
