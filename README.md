# ISD Lab Attendance System

<p align="center">
  <img src="/webapp/public/isd_logo.png" alt="ISD Lab Logo" width="120" />
</p>

<h3 align="center">Smart Attendance. Secure Access. Seamless Management.</h3>

<p align="center">
  An RFID-powered laboratory access and attendance management system developed for the
  <strong>Intelligent Systems Design Lab, SRM Institute of Science and Technology (SRMIST)</strong>.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-Framework-black?logo=next.js" alt="Next.js" />
  <img src="https://img.shields.io/badge/Supabase-Backend-3FCF8E?logo=supabase" alt="Supabase" />
  <img src="https://img.shields.io/badge/Raspberry%20Pi-Hardware-C51A4A?logo=raspberrypi" alt="Raspberry Pi" />
  <img src="https://img.shields.io/badge/Python-Daemon-3776AB?logo=python" alt="Python" />
  <img src="https://img.shields.io/badge/License-Proprietary-red" alt="License" />
</p>

---

## Overview

The **ISD Lab Attendance System** is an integrated RFID-based solution designed to automate laboratory access control, attendance tracking and administrative operations.

The platform combines a Next.js web application, Supabase backend infrastructure and a Raspberry Pi-based hardware controller to provide a centralized system for managing laboratory access and attendance.

Members authenticate using RFID cards, while attendance events are recorded automatically. Administrators can manage members, monitor device health, review attendance records and generate reports through a centralized dashboard.

The system is designed with offline-first capabilities, ensuring attendance events are retained even when network connectivity is unavailable.

## Screenshots

The following screenshots showcase the web application and its administrative capabilities.

<!-- SCREENSHOT 1: Public homepage -->
<p align="center">
  <img width="2940" height="1594" alt="image" src="https://github.com/user-attachments/assets/cb77a56a-527d-45af-b584-3c1e420d9f83" />
  <br />
  <em>Public homepage and live device status</em>
</p>

<!-- SCREENSHOT 2: Admin dashboard -->
<p align="center">
 <img width="2936" height="1590" alt="image" src="https://github.com/user-attachments/assets/89033592-f150-46c4-b93f-934075a3f634" />

  <br />
  <em>Administrative attendance dashboard</em>
</p>

<!-- SCREENSHOT 3: Member management -->
<p align="center">
 <img width="2934" height="1592" alt="image" src="https://github.com/user-attachments/assets/550521f4-c183-4783-abc2-5f10bc77c8e4" />

  <br />
  <em>Member directory and RFID card management</em>
</p>

<!-- SCREENSHOT 4: Device management -->
<p align="center">
  <img width="2940" height="1590" alt="image" src="https://github.com/user-attachments/assets/38099553-2e6c-44b1-942d-e43d77edf734" />

  <br />
  <em>Raspberry Pi device monitoring and management</em>
</p>

<!-- SCREENSHOT 5: Attendance reports -->
<p align="center">
  <img width="2940" height="1592" alt="image" src="https://github.com/user-attachments/assets/6cc13c7c-08f9-42a7-a69c-f3b7c41a5f01" />

  <br />
  <em>Attendance records and report exports</em>
</p>

> Screenshots will be added as the interface documentation is finalized.

## Features

### Attendance Management
- Automatic RFID-based check-in and check-out.
- Paired attendance sessions and raw scanner event tracking.
- Date-based filtering and attendance search.
- Live count of members currently inside the lab.
- Attendance report generation and exports.

### Member Management
- Create and manage student, faculty and administrator profiles.
- Register, enroll and replace RFID cards.
- Enable or revoke laboratory access.
- Search and export the member directory.
- Maintain registration numbers, SRMIST email addresses, phone numbers, sections and departments.
- Automatically derive student academic year from registration number and admission year.

### Device Management
- Monitor Raspberry Pi connectivity and heartbeat.
- View device clock, software version and Git commit information.
- Request remote software updates.
- Trigger device time synchronization.
- View update progress and diagnostic information.

### Offline-First Architecture
- Local RFID member caching using SQLite.
- Local attendance event queuing.
- Automatic synchronization when network connectivity returns.
- Continued attendance operation during temporary internet outages.

### Notifications and Reporting
- Member enrollment notifications through Brevo.
- Email delivery of attendance reports.
- Export attendance sessions, raw scanner events and member records.

## System Architecture

The system consists of three primary components:

```mermaid
flowchart TB
    A[RFID Cards] --> B[Raspberry Pi]
    B --> C[RFID Readers & Door Hardware]
    B <--> D[SQLite Local Database]
    B <--> E[Supabase]
    E <--> F[Next.js Web Application]
    F --> G[Admin Dashboard]
    F --> H[Member Management]
    F --> I[Device Management]
    F --> J[Reports & Exports]
    F --> K[Brevo Notifications]
```

| Component | Technology | Responsibility |
|---|---|---|
| Web application | Next.js, React, TypeScript | Administrative interface |
| Backend | Supabase | Database and device communication |
| Hardware controller | Raspberry Pi | RFID processing and door control |
| Local storage | SQLite | Offline attendance queue |
| Notifications | Brevo | Email notifications and reports |

## Application Modules

| Route | Description |
|---|---|
| `/` | Public homepage and device status |
| `/dashboard` | Attendance dashboard |
| `/members` | Member and RFID management |
| `/devices` | Device monitoring and remote commands |
| `/export` | Attendance and member report exports |

Administrative routes require authentication.

## Repository Structure

```text
isdlab-attendance-system/
│
├── webapp/                  # Next.js web application
│
├── raspberryPi-code/        # Raspberry Pi daemon and updater
│   ├── main.py
│   ├── requirements.txt
│   └── instructions.md
│
├── supabase/                # Database migrations
│   └── migrations/
│
├── docs/
│   ├── assets/              # Logos and project assets
│   └── screenshots/         # Application screenshots
│
├── README.md
├── INSTALLATION.md
└── .gitignore
```

## Security

Security is an important consideration in the system architecture.

- Administrative functionality is protected by authentication.
- Supabase service-role credentials remain server-side.
- Private device tables are accessed through trusted server-side components and the Raspberry Pi.
- Device tables must not have public or anonymous access policies.
- Hardware configuration and credentials are stored in protected environment files.
- The Raspberry Pi environment file should be owned by root and have restricted permissions.

**Never commit API keys, passwords, service-role credentials or other sensitive configuration to the repository.**

## Documentation

| Document | Description |
|---|---|
| [Installation Guide](./INSTALLATION.md) | Complete application and hardware setup |
| [Raspberry Pi Instructions](./raspberryPi-code/instructions.md) | Hardware wiring, installation and operation |

## Development

The web application and Raspberry Pi controller are maintained as separate components.

For local development, deployment and hardware setup, refer to the [Installation Guide](./INSTALLATION.md).

## Project

**Intelligent Systems Design Lab (ISD Lab)**  
SRM Institute of Science and Technology  
Kattankulathur, Tamil Nadu, India

Website: https://isdlabsrm.in/

Email: isdlab@srmist.edu.in

GitHub: https://github.com/Intelligent-Systems-Design-Lab-SRM

---

<p align="center">
  Developed and maintained by <strong>Intelligent Systems Design Lab</strong>
  <br />
  SRM Institute of Science and Technology
</p>
