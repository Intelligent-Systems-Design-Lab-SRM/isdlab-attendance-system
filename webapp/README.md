This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Email configuration

Set `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` in `.env.local` to enable member notifications and emailed Excel exports. The sender address must be verified in Brevo. `BREVO_SENDER_NAME` is optional and defaults to `Attendance | ISD Lab SRMIST`.

## Application routes and data migration

- `/` is the public project landing page.
- `/dashboard` is the protected attendance dashboard.
- `/members`, `/devices`, and `/export` are protected admin pages.

Before deploying the new member and device features, run `../supabase/migrations/20261218000000_student_profiles_and_device_status.sql` in the Supabase SQL Editor. Student year is derived from the two-digit admission year in the registration number, with each academic year beginning in June.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
