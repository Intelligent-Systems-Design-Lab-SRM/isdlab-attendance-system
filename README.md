# ISD Lab Attendance System

The Next.js attendance application is in [`webapp/`](./webapp/). Its setup,
environment variables, and development instructions are documented in
[`webapp/README.md`](./webapp/README.md).

Raspberry Pi installation, legacy-service removal, and dashboard-triggered
software updates are documented in
[`raspberryPi-code/instructions.md`](./raspberryPi-code/instructions.md). Clone
the full repository to the Pi, but run only the Python daemon from
`raspberryPi-code/`.

Run the web application from its directory:

```bash
cd webapp
npm install
npm run dev
```

Set the deployment root to `webapp` when deploying the Next.js application.
