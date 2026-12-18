import Link from "next/link";
import { DeviceLiveStatus } from "@/components/DeviceLiveStatus";

export default function HomePage() {
  return (
    <main className="flex-1 px-5 py-16 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="space-y-3">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
            ISD Lab · SRMIST
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-5xl">
            Lab Attendance System
          </h1>
          <p className="max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
            RFID-based lab access and attendance tracking for the Intelligent Systems Design Lab.
          </p>
        </header>

        <section className="max-w-xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/60">
          <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Attendance device
          </h2>
          <DeviceLiveStatus />
        </section>

        <Link
          href="/dashboard"
          className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          Admin sign in
        </Link>
      </div>
    </main>
  );
}
