
"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IsdLabLogo } from "@/components/IsdLabLogo";
import { useTheme } from "@/components/ThemeProvider";

function SunIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l1.41 1.41" />
    </svg>
  );
}

function MoonIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function InfoIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4M12 8h.01" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
    </svg>
  );
}

function getSafeRedirectTarget(from: string | null): string {
  if (
    !from ||
    !from.startsWith("/") ||
    from.startsWith("//") ||
    from.startsWith("/\\")
  ) {
    return "/dashboard";
  }
  return from;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();

  const inputRef = useRef<HTMLInputElement>(null);

  const [mounted, setMounted] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const redirectTarget = getSafeRedirectTarget(searchParams.get("from"));

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!password.trim() || submitting) return;

    setError(null);
    setSubmitting(true);

    let succeeded = false;

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Invalid admin password.");
        inputRef.current?.select();
        return;
      }

      succeeded = true;
      router.replace(redirectTarget);
      router.refresh();
    } catch {
      setError(
        "Network error while signing in. Please check your connection and try again."
      );
    } finally {
      if (!succeeded) {
        setSubmitting(false);
      }
    }
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">

      {/* Navbar */}
      <nav className="sticky top-0 z-50 border-b border-zinc-200/80 bg-white/90 backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3 sm:px-8">

          {/* Compact lab identity */}
          <Link
            href="/"
            className="group flex items-center gap-2.5"
            aria-label="ISD Lab home"
          >
            <IsdLabLogo className="h-9 w-9 shrink-0 transition group-hover:scale-105" />

            <div>
              <p className="text-sm font-bold tracking-tight">ISD Lab</p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-500">
                SRMIST
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-4">

            {/* Theme switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {mounted ? (
                <>
                  {theme === "dark" ? (
                    <SunIcon className="h-4 w-4 text-amber-400" />
                  ) : (
                    <MoonIcon className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">
                    {theme === "dark" ? "Light Mode" : "Dark Mode"}
                  </span>
                </>
              ) : (
                <span className="h-4 w-4" />
              )}
            </button>

          </div>
        </div>
      </nav>

      {/* Main content */}
      <main className="relative flex flex-1 items-center justify-center overflow-hidden px-5 py-8 sm:px-8 sm:py-12">

        {/* Background decoration */}
        <div className="pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative w-full max-w-md">
          {/* Login Card */}
            <div className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl shadow-zinc-900/5 dark:border-zinc-800 dark:bg-zinc-900/80 dark:shadow-black/30">

              {/* Card header */}
              <div className="border-b border-zinc-100 px-7 pb-6 pt-8 dark:border-zinc-800 sm:px-9">

                <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
                  <LockIcon />
                </div>

                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">
                  Administrative Portal
                </p>

                <h2 className="mt-3 text-2xl font-bold tracking-tight">
                  Sign in to continue
                </h2>

                <p className="mt-2 text-sm leading-6 text-zinc-500 dark:text-zinc-400">
                  Enter your administrator password to access the
                  attendance dashboard.
                </p>
              </div>

              <div className="space-y-6 px-7 py-7 sm:px-9">

                {/* SSO notice */}
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs leading-6 text-amber-900 dark:text-amber-200"
                >
                  <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />

                  <p>
                    <span className="font-bold">
                      Upcoming SSO Migration
                    </span>
                    <br />
                    Starting <strong>1st January 2027</strong>, sign-in will
                    move to Single Sign-On (SSO). Watch your email for
                    enrollment details.
                  </p>
                </div>

                {/* Login form */}
                <form onSubmit={handleSubmit} className="space-y-5" noValidate>

                  <div className="space-y-2">
                    <label
                      htmlFor="admin-password"
                      className="block text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
                    >
                      Administrator Password
                    </label>

                    <div className="relative">
                      <input
                        ref={inputRef}
                        id="admin-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        required
                        autoFocus
                        autoComplete="current-password"
                        disabled={submitting}
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError(null);
                        }}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? "login-error" : undefined}
                        className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-3.5 pr-16 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />

                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        className="absolute inset-y-0 right-0 px-4 text-xs font-bold text-zinc-500 transition hover:text-emerald-600 dark:hover:text-emerald-400"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  {/* Error */}
                  {error && (
                    <div
                      id="login-error"
                      role="alert"
                      aria-live="polite"
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs leading-5 text-red-700 dark:text-red-300"
                    >
                      {error}
                    </div>
                  )}

                  {/* Submit */}
                  <button
                    type="submit"
                    disabled={submitting || !password.trim()}
                    className="flex w-full items-center justify-center gap-3 rounded-xl bg-emerald-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-emerald-600/20 transition hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-emerald-600/30 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                  >
                    {submitting ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                        Verifying credentials...
                      </>
                    ) : (
                      <>
                        Unlock Dashboard
                        <span aria-hidden="true">→</span>
                      </>
                    )}
                  </button>

                </form>

                {/* Security note */}
                <div className="flex items-center justify-center gap-2 text-xs text-zinc-500">
                  <LockIcon />
                  <span>Secure administrative access</span>
                </div>

              </div>

            </div>

            <p className="mt-6 text-center text-xs text-zinc-500">
              Authorized personnel only.
            </p>

        </div>
      </main>

    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex flex-1 items-center justify-center bg-zinc-50 p-6 text-sm text-zinc-500 dark:bg-zinc-950">
          Loading sign-in...
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
