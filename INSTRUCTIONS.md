# ISD Lab Attendance System — Installation Guide

This guide covers the installation, configuration and deployment of the ISD Lab Attendance System.

The project consists of three main components:

1. **Web application:** Next.js application for administration and attendance management.
2. **Backend infrastructure:** Supabase database and Realtime communication.
3. **Hardware controller:** Raspberry Pi daemon responsible for RFID processing, attendance recording and door hardware.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Repository Setup](#1-repository-setup)
- [Supabase Configuration](#2-supabase-configuration)
- [Web Application Setup](#3-web-application-setup)
- [Environment Variables](#4-environment-variables)
- [Running Locally](#5-running-locally)
- [Production Deployment](#6-production-deployment)
- [Raspberry Pi Installation](#7-raspberry-pi-installation)
- [Device Operation](#8-device-operation)
- [Device Updates](#9-device-updates)
- [Troubleshooting](#10-troubleshooting)
- [Security Considerations](#11-security-considerations)

---

## Prerequisites

Before starting, ensure you have the following:

### Software Requirements

| Software | Purpose |
|---|---|
| Node.js and npm | Next.js application |
| Python 3 | Raspberry Pi daemon |
| Git | Source code management |
| Supabase account | Database and Realtime services |
| Raspberry Pi OS | Hardware controller |

### Hardware Requirements

- Raspberry Pi with SPI support.
- Compatible RFID reader hardware.
- RFID cards or tags.
- Door access hardware and required electrical components.
- Network connectivity for initial synchronization and remote management.

---

## 1. Repository Setup

Clone the repository:

```bash
git clone https://github.com/Intelligent-Systems-Design-Lab-SRM/isdlab-attendance-system.git

cd isdlab-attendance-system
```

The repository contains:

```text
webapp/             Next.js application
raspberryPi-code/   Raspberry Pi controller
supabase/           Database migrations
docs/               Project documentation and screenshots
```

---

## 2. Supabase Configuration

Create a Supabase project and obtain the following:

- Project URL.
- Anon/Public API key.
- Service-role key.

These credentials will be used by the web application and Raspberry Pi.

### Database Migrations

Open the Supabase SQL Editor and execute the migrations in the following order:

**Migration 1: Student profiles and device status**

```text
supabase/migrations/20261218000000_student_profiles_and_device_status.sql
```

This migration:

- Adds student section and department fields.
- Converts existing `member` role values to `student`.
- Creates or updates device update commands.
- Creates the private device status table.
- Enables Supabase Realtime for device commands.

**Migration 2: Require member departments**

```text
supabase/migrations/20261219000000_require_member_department.sql
```

This migration:

- Requires a department for every member.
- Backfills existing blank department values to `Unassigned`.

**Migration 3: Automatically check out members at lab closing**

```text
supabase/migrations/20261222000000_auto_checkout_at_lab_close.sql
```

This migration schedules a Supabase database job for 5:00 PM India Standard
Time each day. It records an `OUT` attendance event at 5:00 PM for each member
whose latest attendance event that day is `IN`. The event is stored in
`attendance_logs` and appears in the existing paired-session reports.

Update these records to their actual departments through Manage Members.

> Preserve the existing attendance tables and views, including `members`, `attendance_logs`, `paired_attendance_sessions` and `enrollment_sessions`.

### Important Security Configuration

Do not create public or anonymous access policies for private device tables.

The Raspberry Pi and trusted server-side components use the service-role key to access protected device information.

Never expose this key to browser-side code.

---

## 3. Web Application Setup

Navigate to the web application directory:

```bash
cd webapp
```

Install dependencies:

```bash
npm install
```

Create your environment file:

```bash
cp .env.example .env.local
```

Configure the environment variables as described in the next section.

---

## 4. Environment Variables

Configure the following variables in `webapp/.env.local`:

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon/public key |
| `SUPABASE_SERVICE_KEY` | Yes | Server-side Supabase service-role key |
| `ADMIN_PASSWORD` | Yes | Administrative login password |
| `BREVO_API_KEY` | Optional | Brevo API key for email notifications |
| `BREVO_SENDER_EMAIL` | Optional | Verified sender email address |
| `BREVO_SENDER_NAME` | Optional | Sender display name |

The default sender name, if not configured, is:

```text
Attendance | ISD Lab SRMIST
```

### Security Warning

Never commit `.env.local` or expose sensitive credentials.

In particular:

- `SUPABASE_SERVICE_KEY`
- `ADMIN_PASSWORD`
- `BREVO_API_KEY`

These must remain server-side and should be configured as environment secrets in your deployment provider.

---

## 5. Running Locally

Start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

### Available Commands

Run these commands from `webapp/`:

```bash
npm run dev       # Start development server
npm run lint      # Run ESLint
npm run build     # Generate production build
npm run start     # Start production server
```

The administrative pages are protected by the configured admin password.

---

## 6. Production Deployment

The Next.js application and Raspberry Pi daemon are deployed separately.

### Web Application

Deploy the Next.js application using your preferred hosting provider.

For Vercel:

1. Import the GitHub repository.
2. Set the project root to `webapp/`.
3. Configure the environment variables.
4. Deploy the application.
5. Configure the required domain and DNS records.

Ensure all required environment variables are configured in the production environment.

The Raspberry Pi does not host the web application.

---

## 7. Raspberry Pi Installation

The Raspberry Pi handles:

- RFID card scanning.
- Member authentication.
- Door access hardware control.
- Attendance event recording.
- Local SQLite storage.
- Synchronization with Supabase.
- Device heartbeat reporting.
- Remote software updates and time synchronization.

### 7.1 Enable SPI and Install Dependencies

On the Raspberry Pi:

```bash
sudo raspi-config nonint do_spi 0

sudo apt update

sudo apt install -y \
  git \
  python3-venv \
  python3-dev \
  swig \
  liblgpio-dev
```

### 7.2 Clone the Repository

```bash
sudo git clone \
  https://github.com/Intelligent-Systems-Design-Lab-SRM/isdlab-attendance-system.git \
  /opt/isdlab-attendance
```

### 7.3 Create a Python Virtual Environment

```bash
sudo python3 -m venv /opt/isdlab-attendance/venv

sudo /opt/isdlab-attendance/venv/bin/pip install --upgrade pip

sudo /opt/isdlab-attendance/venv/bin/pip install \
  -r /opt/isdlab-attendance/raspberryPi-code/requirements.txt
```

### 7.4 Configure Raspberry Pi Environment Variables

Create the environment file:

```bash
sudo cp \
  /opt/isdlab-attendance/raspberryPi-code/.env.example \
  /opt/isdlab-attendance/raspberryPi-code/.env
```

Edit the file:

```bash
sudo nano /opt/isdlab-attendance/raspberryPi-code/.env
```

Configure:

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_KEY` | Supabase service-role key |
| `DB_PATH` | Persistent SQLite database location |
| `DEVICE_SOFTWARE_VERSION` | Optional named software version |
| `MOCK_SCANNER` | Enable mock mode for development/testing |

Recommended database location:

```text
/var/lib/isdlab-attendance/attendance.db
```

For normal operation, configure:

```text
DB_PATH=/var/lib/isdlab-attendance/attendance.db
```

Keep the environment file protected:

```bash
sudo chown root:root \
  /opt/isdlab-attendance/raspberryPi-code/.env

sudo chmod 600 \
  /opt/isdlab-attendance/raspberryPi-code/.env
```

### 7.5 Install Systemd Services

Install the attendance daemon service:

```bash
sudo install -m 644 \
  /opt/isdlab-attendance/raspberryPi-code/rfid-attendance.service \
  /etc/systemd/system/rfid-attendance.service
```

Install the updater service:

```bash
sudo install -m 644 \
  /opt/isdlab-attendance/raspberryPi-code/rfid-attendance-update@.service \
  /etc/systemd/system/rfid-attendance-update@.service
```

Reload systemd:

```bash
sudo systemctl daemon-reload
```

Enable and start the attendance service:

```bash
sudo systemctl enable --now rfid-attendance.service
```

Check its status:

```bash
sudo systemctl status rfid-attendance.service
```

### 7.6 Hardware Wiring and Configuration

For the complete hardware pinout, RFID reader wiring, initial installation, migration from previous services and security considerations, refer to:

[`raspberryPi-code/instructions.md`](./raspberryPi-code/instructions.md)

Follow that guide before connecting or operating the physical door hardware.

---

## 8. Device Operation

### Attendance Processing

The Raspberry Pi follows this process:

1. RFID cards are scanned.
2. Card UIDs are checked against the locally cached active members.
3. Valid scans trigger the configured door access hardware.
4. Attendance events are stored in the local SQLite database.
5. Events are synchronized with Supabase when connectivity is available.

### Offline Operation

The system maintains an offline-first attendance workflow.

When network connectivity is unavailable:

- The Raspberry Pi continues checking cards against its local member cache.
- Attendance events are queued in SQLite.
- Pending events are synchronized when connectivity returns.

### Device Heartbeats

The Raspberry Pi periodically reports:

- Device connectivity.
- Device clock.
- Software version.
- Git commit.
- Git commit message.

The web application considers the device online when a heartbeat has been received within the previous 90 seconds.

---

## 9. Device Updates

Device management is available through the administrative `/devices` page.

Two remote operations are supported:

### Device Software Update

The dashboard can request a software update.

The updater:

1. Fetches the latest repository changes.
2. Performs a fast-forward-only pull from `origin/main`.
3. Installs Python requirements and systemd units.
4. Restarts the attendance daemon.
5. Reports update status to the dashboard.

Expected repository location:

```text
/opt/isdlab-attendance
```

Expected Git remote:

```text
origin
```

### Force Device Time Sync

The dashboard can request the Raspberry Pi to synchronize its clock using HTTPS
time headers. The daemon also checks the time at startup and retries when the
network is unavailable.

If the clock is corrected, locally queued, unsynced attendance timestamps are
shifted by the same amount before upload. Already-synchronized attendance
records are left unchanged to prevent a later clock correction from rewriting
historical records in Supabase. HTTPS sources require a valid TLS certificate
chain; if the clock is far enough out that certificate validation fails,
bootstrap the clock manually before relying on HTTPS synchronization.

### Important Update Behaviour

Updates use fast-forward-only Git operations.

They do not automatically overwrite local changes or resolve divergent Git histories.

Do not run `git pull` manually while a dashboard-triggered update is in progress.

---

## 10. Troubleshooting

### Device Appears Offline

Check the attendance service:

```bash
sudo systemctl status rfid-attendance.service
```

Inspect the logs:

```bash
sudo journalctl -u rfid-attendance.service -f
```

Verify network connectivity, Supabase credentials and heartbeat reporting.

### Software Update Fails

Inspect updater logs:

```bash
sudo journalctl \
  -u 'rfid-attendance-update@*.service' \
  --no-pager
```

Common causes include:

- Incorrect Git remote configuration.
- Invalid repository access or deploy key.
- DNS or network connectivity issues.
- GitHub availability.
- Divergent local Git history.

The dashboard also displays Git diagnostics returned by the updater.

### Attendance Synchronization Issues

Check:

- Supabase connectivity.
- Raspberry Pi environment configuration.
- SQLite database availability.
- Attendance daemon logs.
- Network connectivity.

### Email Notifications Fail

Verify:

- Brevo API key.
- Verified sender address.
- Sender configuration.
- Brevo account IP restrictions and permissions.

Email functionality is optional and requires valid Brevo configuration.

---

## 11. Security Considerations

- Never expose Supabase service-role credentials to the browser.
- Never commit environment files containing secrets.
- Keep Raspberry Pi credentials root-owned with restrictive permissions.
- Do not enable anonymous access to private device tables.
- Protect the physical Raspberry Pi and door access hardware.
- Use trusted server-side operations for administrative actions.
- Keep production secrets in your hosting provider's secret manager.

---

## Support and Documentation

For additional hardware installation details, refer to:

[`raspberryPi-code/instructions.md`](./raspberryPi-code/instructions.md)

For project information:

**Intelligent Systems Design Lab**  
SRM Institute of Science and Technology  
Kattankulathur, Tamil Nadu, India

Website: https://isdlabsrm.in/

Email: isdlab@srmist.edu.in

GitHub: https://github.com/Intelligent-Systems-Design-Lab-SRM
