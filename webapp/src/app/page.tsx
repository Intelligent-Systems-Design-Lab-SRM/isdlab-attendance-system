
import Link from "next/link";
import { IsdLabLogo } from "@/components/IsdLabLogo";
import { DeviceLiveStatus } from "@/components/DeviceLiveStatus";
import { Footer } from "@/components/Footer";

const features = [
  {
    number: "01",
    title: "RFID-Based Access",
    description:
      "Secure lab entry through RFID authentication and integrated door access hardware.",
    icon: "⌁",
  },
  {
    number: "02",
    title: "Attendance Tracking",
    description:
      "Automatically record check-ins and check-outs with accurate attendance sessions.",
    icon: "◷",
  },
  {
    number: "03",
    title: "Member Management",
    description:
      "Manage student profiles, register RFID cards and control lab access permissions.",
    icon: "♙",
  },
  {
    number: "04",
    title: "Device Monitoring",
    description:
      "Monitor Raspberry Pi connectivity, software versions and device health.",
    icon: "⌘",
  },
  {
    number: "05",
    title: "Attendance Reports",
    description:
      "Search attendance records and export organized reports for administration.",
    icon: "▤",
  },
  {
    number: "06",
    title: "Offline-First System",
    description:
      "Attendance events are stored locally and synchronized when connectivity returns.",
    icon: "↗",
  },
];

export default function HomePage() {
  return (
    <>
      <main className="min-h-screen flex-1 bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">

      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-zinc-200/80 bg-white/90 backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8">

          <Link href="/" className="flex items-center gap-3">
            <IsdLabLogo className="h-10 w-10" />
            <div>
              <p className="text-sm font-bold tracking-tight">
                ISD LAB
              </p>
              <p className="text-[10px] font-medium uppercase tracking-widest text-zinc-500">
                SRMIST · Kattankulathur
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-emerald-600/30 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30"
            >
              Admin Login
              <span aria-hidden="true">→</span>
            </Link>
          </div>

        </div>
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-zinc-200 dark:border-zinc-800">

        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-emerald-500/5 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2">

          <div>
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Intelligent Systems Design Lab
            </div>

            <h1 className="max-w-2xl text-5xl font-bold leading-[1.1] tracking-tight sm:text-6xl lg:text-7xl">
              Smarter Lab.
              <span className="block text-emerald-600 dark:text-emerald-500">
                Smarter Access.
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-8 text-zinc-600 dark:text-zinc-400 sm:text-lg">
              A centralized RFID-powered attendance and access management
              platform designed for the Intelligent Systems Design Lab,
              SRM Institute of Science and Technology.
            </p>

            <div className="mt-9 flex flex-col gap-4 sm:flex-row">

              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center gap-3 rounded-xl bg-emerald-600 px-7 py-4 text-base font-bold text-white shadow-xl shadow-emerald-600/20 transition hover:-translate-y-1 hover:bg-emerald-700 hover:shadow-emerald-600/30 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/30"
              >
                <span>Access Admin Dashboard</span>
                <span aria-hidden="true">→</span>
              </Link>

              <a
                href="#system"
                className="inline-flex items-center justify-center rounded-xl border border-zinc-300 bg-white px-7 py-4 text-sm font-semibold text-zinc-700 transition hover:border-emerald-500 hover:text-emerald-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:text-emerald-400"
              >
                Explore the System
              </a>

            </div>

            <p className="mt-5 text-xs text-zinc-500">
              Authorized administrative access only.
            </p>
          </div>

          {/* Device Status Panel */}
          <div className="relative">
            <div className="absolute -inset-4 rounded-3xl bg-emerald-500/10 blur-2xl" />

            <div className="relative overflow-hidden rounded-3xl border border-zinc-200 bg-white p-6 shadow-2xl shadow-zinc-900/5 dark:border-zinc-800 dark:bg-zinc-900 sm:p-8">

              <div className="mb-7 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                    Infrastructure
                  </p>
                  <h2 className="mt-1 text-xl font-bold">
                    Device Overview
                  </h2>
                </div>

                <div className="rounded-xl bg-emerald-50 p-3 text-xl text-emerald-600 dark:bg-emerald-950">
                  ⌘
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950/70">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm font-semibold">
                    Raspberry Pi Attendance Device
                  </p>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                    Live Status
                  </span>
                </div>

                <DeviceLiveStatus />
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                  <p className="text-xs text-zinc-500">Authentication</p>
                  <p className="mt-2 text-sm font-bold">RFID Enabled</p>
                </div>

                <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                  <p className="text-xs text-zinc-500">Data Storage</p>
                  <p className="mt-2 text-sm font-bold">Supabase + SQLite</p>
                </div>
              </div>

              <p className="mt-5 text-center text-xs text-zinc-500">
                Real-time device connectivity monitoring
              </p>

            </div>
          </div>

        </div>
      </section>

      {/* Features */}
      <section id="system" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28">

        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-600">
            Platform Capabilities
          </p>

          <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            Everything your lab needs,
            <span className="block text-zinc-400">
              in one platform.
            </span>
          </h2>

          <p className="mt-5 leading-7 text-zinc-600 dark:text-zinc-400">
            From RFID-based entry to attendance analytics, the system
            simplifies everyday lab administration through one integrated
            platform.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.number}
              className="group rounded-2xl border border-zinc-200 bg-white p-7 transition duration-300 hover:-translate-y-1 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-900/5 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-emerald-800"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-2xl text-emerald-700 transition group-hover:bg-emerald-600 group-hover:text-white dark:bg-emerald-950 dark:text-emerald-400">
                  {feature.icon}
                </span>

                <span className="text-xs font-bold tracking-widest text-zinc-400">
                  {feature.number}
                </span>
              </div>

              <h3 className="mt-7 text-lg font-bold">
                {feature.title}
              </h3>

              <p className="mt-3 text-sm leading-7 text-zinc-600 dark:text-zinc-400">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Access CTA */}
      <section className="px-5 pb-20 sm:px-8">
        <div className="mx-auto max-w-7xl overflow-hidden rounded-3xl bg-emerald-700 px-7 py-14 text-center text-white sm:px-14 sm:py-16">

          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">
            Administrative Portal
          </p>

          <h2 className="mt-5 text-3xl font-bold tracking-tight sm:text-4xl">
            Ready to manage your lab?
          </h2>

          <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-emerald-100 sm:text-base">
            Authorized administrators can access attendance records,
            manage members, monitor devices and generate reports
            through the centralized dashboard.
          </p>

          <Link
            href="/dashboard"
            className="mt-9 inline-flex items-center justify-center gap-3 rounded-xl bg-white px-8 py-4 text-sm font-bold text-emerald-800 shadow-lg transition hover:-translate-y-1 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
          >
            Login to Admin Dashboard
            <span aria-hidden="true">→</span>
          </Link>

        </div>
      </section>

      </main>
      <Footer />
    </>
  );
}
