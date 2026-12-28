"use client";

import { useRouter } from "next/navigation";
import { LogOut, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useState } from "react";

export default function SettingsPage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <section className="rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)]">
          <div className="border-b border-[var(--ds-border)] px-5 py-4">
            <h2 className="text-sm font-semibold text-[var(--ds-text)]">Appearance</h2>
            <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
              Choose the interface theme for this browser.
            </p>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTheme("dark")}
              aria-pressed={theme === "dark"}
              className={`flex min-h-16 items-center gap-3 rounded-md border px-4 text-left transition ${
                theme === "dark"
                  ? "border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-text)]"
                  : "border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] text-[var(--ds-text-secondary)] hover:border-[var(--ds-border-strong)]"
              }`}
            >
              <Moon className="h-4 w-4" />
              <div>
                <p className="text-sm font-semibold">Dark</p>
                <p className="mt-0.5 text-xs text-[var(--ds-text-muted)]">Primary workspace theme</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTheme("light")}
              aria-pressed={theme === "light"}
              className={`flex min-h-16 items-center gap-3 rounded-md border px-4 text-left transition ${
                theme === "light"
                  ? "border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-text)]"
                  : "border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] text-[var(--ds-text-secondary)] hover:border-[var(--ds-border-strong)]"
              }`}
            >
              <Sun className="h-4 w-4" />
              <div>
                <p className="text-sm font-semibold">Light</p>
                <p className="mt-0.5 text-xs text-[var(--ds-text-muted)]">Complementary light theme</p>
              </div>
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)]">
          <div className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[var(--ds-text)]">Session</h2>
              <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                Sign out of this administrative session.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-red-500/30 bg-[var(--ds-error-soft)] px-3 text-sm font-semibold text-[var(--ds-error)] disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
