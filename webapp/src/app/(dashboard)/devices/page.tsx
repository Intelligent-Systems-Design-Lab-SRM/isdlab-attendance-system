import { DeviceLiveStatus } from "@/components/DeviceLiveStatus";
import { DeviceTimeSyncControl } from "@/components/DeviceTimeSyncControl";
import { PiUpdateControl } from "@/components/PiUpdateControl";

export default function DevicesPage() {
  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Manage Device
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Raspberry Pi health, clock synchronization, and software updates.
          </p>
        </header>

        <section className="space-y-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
          <div>
            <h2 className="mb-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Live device details
            </h2>
            <DeviceLiveStatus />
          </div>
          <div className="grid gap-5 border-t border-zinc-200 pt-5 dark:border-zinc-800 sm:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Device clock</h3>
              <DeviceTimeSyncControl />
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Device software update</h3>
              <PiUpdateControl />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
