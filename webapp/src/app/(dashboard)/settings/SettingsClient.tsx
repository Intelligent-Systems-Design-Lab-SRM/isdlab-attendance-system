"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, LogOut, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { Badge, Button, Card, ErrorState } from "@/components/ui";

const REPOSITORY_README =
  "https://github.com/Intelligent-Systems-Design-Lab-SRM/isdlab-attendance-system/blob/main/README.md";
const OFFICIAL_WEBSITE = "https://isdlabsrm.in/";
const DEVELOPER_WEBSITE = "https://harshilmalhotra.dev/";

export function SettingsClient({ version }: { version: string }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) {
        throw new Error("Could not end the administrator session.");
      }
      router.push("/login");
      router.refresh();
    } catch (error: unknown) {
      setLogoutError(
        error instanceof Error ? error.message : "Could not end the administrator session."
      );
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1100px] space-y-5">
        <header className="border-b border-[var(--ds-border)] pb-4">
          <p className="text-sm text-[var(--ds-text-secondary)]">
            Account, application and appearance information. Only settings supported by the current system are shown.
          </p>
        </header>

        <Card id="account" className="space-y-4">
          <div className="border-b border-[var(--ds-border)] pb-3">
            <h2 className="ds-heading text-base">Account</h2>
            <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
              Administrator access is managed through the configured password and signed session.
            </p>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="ds-label">Account model</dt>
              <dd className="mt-1 text-sm text-[var(--ds-text)]">Single administrator account</dd>
            </div>
            <div>
              <dt className="ds-label">Session lifetime</dt>
              <dd className="mt-1 text-sm text-[var(--ds-text)]">7 days</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="ds-label">Profile information</dt>
              <dd className="mt-1 text-sm text-[var(--ds-text-secondary)]">
                The authentication system does not store an administrator name or email profile.
              </dd>
            </div>
          </dl>
          {logoutError && (
            <ErrorState title="Sign out failed" description={logoutError} className="min-h-24" />
          )}
          <div className="flex justify-end border-t border-[var(--ds-border)] pt-4">
            <Button variant="danger" onClick={() => void handleLogout()} disabled={loggingOut}>
              <LogOut className="h-4 w-4" />
              {loggingOut ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </Card>

        <Card id="attendance-configuration" className="space-y-4">
          <div className="border-b border-[var(--ds-border)] pb-3">
            <h2 className="ds-heading text-base">Attendance Configuration</h2>
            <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
              Existing backend and device behavior; these values are not editable from the current admin API.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-[var(--ds-border)] p-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-[var(--ds-text)]">Automatic end-of-day checkout</h3>
                <Badge variant="neutral">Read only</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--ds-text-secondary)]">17:00 Asia/Kolkata</p>
              <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                Applied by the existing scheduled database job.
              </p>
            </div>
            <div className="rounded-md border border-[var(--ds-border)] p-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-[var(--ds-text)]">RFID repeat-tap debounce</h3>
                <Badge variant="neutral">Device environment</Badge>
              </div>
              <p className="mt-2 text-sm text-[var(--ds-text-secondary)]">Default: 4 seconds</p>
              <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                The Raspberry Pi can override this through its environment; the active value is not exposed to the admin app.
              </p>
            </div>
          </div>
        </Card>

        <Card id="notifications" className="space-y-4">
          <div className="border-b border-[var(--ds-border)] pb-3">
            <h2 className="ds-heading text-base">Notifications</h2>
            <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
              Existing notification behavior; no notification preference store is configured.
            </p>
          </div>
          <div className="divide-y divide-[var(--ds-border)]">
            <div className="flex flex-col gap-1 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-[var(--ds-text)]">Member enrollment email</p>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">The RFID enrollment flow attempts pending-tag and welcome emails when email delivery is configured.</p>
              </div>
              <Badge variant="neutral">Flow-triggered</Badge>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-[var(--ds-text)]">Report email</p>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">Administrators can send Excel exports from Reports &amp; Analytics.</p>
              </div>
              <Link href="/export" className="text-xs font-medium text-[var(--ds-accent)] hover:underline">Open reports</Link>
            </div>
            <div className="flex flex-col gap-1 py-3 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-[var(--ds-text)]">Device notifications</p>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">Connectivity is shown in the app; outbound device alerts are not configured.</p>
              </div>
              <Link href="/devices" className="text-xs font-medium text-[var(--ds-accent)] hover:underline">View device status</Link>
            </div>
          </div>
        </Card>

        <Card id="appearance" className="space-y-4">
          <div className="border-b border-[var(--ds-border)] pb-3">
            <h2 className="ds-heading text-base">Appearance</h2>
            <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
              Theme choice is saved in this browser using the existing local storage preference.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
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
              <Moon className="h-4 w-4" aria-hidden="true" />
              <span>
                <span className="block text-sm font-semibold">Dark</span>
                <span className="mt-0.5 block text-xs text-[var(--ds-text-muted)]">Primary workspace theme</span>
              </span>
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
              <Sun className="h-4 w-4" aria-hidden="true" />
              <span>
                <span className="block text-sm font-semibold">Light</span>
                <span className="mt-0.5 block text-xs text-[var(--ds-text-muted)]">Complementary light theme</span>
              </span>
            </button>
          </div>
        </Card>

        <Card id="about" className="space-y-4">
          <div className="border-b border-[var(--ds-border)] pb-3">
            <h2 className="ds-heading text-base">About</h2>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div><dt className="ds-label">Organization</dt><dd className="mt-1 text-sm text-[var(--ds-text)]">Intelligent Systems Design Lab</dd></div>
            <div><dt className="ds-label">Institution</dt><dd className="mt-1 text-sm text-[var(--ds-text)]">SRM Institute of Science and Technology</dd></div>
            <div><dt className="ds-label">Application version</dt><dd className="mt-1 font-mono text-sm text-[var(--ds-text)]">{version}</dd></div>
            <div><dt className="ds-label">Developer</dt><dd className="mt-1 text-sm text-[var(--ds-text)]">Harshil Malhotra</dd></div>
          </dl>
          <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--ds-border)] pt-4 text-sm">
            <a href={REPOSITORY_README} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[var(--ds-text-secondary)] hover:text-[var(--ds-accent)]">
              Documentation <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a href={OFFICIAL_WEBSITE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[var(--ds-text-secondary)] hover:text-[var(--ds-accent)]">
              Official website <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a href={DEVELOPER_WEBSITE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[var(--ds-text-secondary)] hover:text-[var(--ds-accent)]">
              Developer site <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </Card>
      </div>
    </main>
  );
}
