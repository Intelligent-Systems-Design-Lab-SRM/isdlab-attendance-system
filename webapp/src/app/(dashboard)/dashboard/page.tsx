"use client";

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  Clock3,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { DeviceStatus, PairedSession } from "@/lib/types";
import {
  formatDuration,
  formatISTDateTime,
  formatISTTime,
  getTodayIST,
  istDayEndUTC,
  istDayStartUTC,
  shiftDateString,
} from "@/lib/date";
import { exportSessionsCsv } from "@/lib/export";
import { Button, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import {
  fetchAttendanceSessions,
  isEntryMissingSession,
  isValidCompletedSession,
  isValidInsideSession,
} from "@/lib/attendance-data";

type QuickFilter = "all" | "inside" | "checked_out" | "entry_missing" | "exit_missing";
type Metric = { value: number | null; error: string | null };
type ActivityDay = { date: string; count: number };

const PAGE_SIZE = 10;

const INITIAL_METRIC: Metric = { value: null, error: null };

function getEffectiveDayEnd(date: string): string {
  return new Date(
    Math.min(Date.parse(istDayEndUTC(date)), Date.now())
  ).toISOString();
}

function sessionMatchesFilter(session: PairedSession, filter: QuickFilter): boolean {
  switch (filter) {
    case "inside":
    case "exit_missing":
      return isValidInsideSession(session);
    case "checked_out":
      return isValidCompletedSession(session);
    case "entry_missing":
      return isEntryMissingSession(session);
    default:
      return true;
  }
}

function getSessionStatus(session: PairedSession): {
  label: string;
  className: string;
} {
  if (isValidInsideSession(session)) {
    return {
      label: "Currently inside",
      className:
        "border-[var(--ds-accent-border)] bg-[var(--ds-success-soft)] text-[var(--ds-success)]",
    };
  }
  if (isValidCompletedSession(session)) {
    return {
      label: "Checked out",
      className: "border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] text-[var(--ds-text-secondary)]",
    };
  }
  if (isEntryMissingSession(session)) {
    return {
      label: "Entry missing",
      className:
        "border-amber-500/25 bg-[var(--ds-warning-soft)] text-[var(--ds-warning)]",
    };
  }
  return {
    label: "Needs review",
    className: "border-red-500/25 bg-[var(--ds-error-soft)] text-[var(--ds-error)]",
  };
}

function StatCard({
  title,
  metric,
  icon: Icon,
  helper,
  loading,
  formatValue,
}: {
  title: string;
  metric: Metric;
  icon: React.ComponentType<{ className?: string }>;
  helper: string;
  loading: boolean;
  formatValue?: (value: number) => string;
}) {
  return (
    <section className="flex min-h-[140px] flex-col rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-[var(--ds-text-muted)]">{title}</p>
        <Icon className="h-4 w-4 shrink-0 text-[var(--ds-text-muted)]" aria-hidden="true" />
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-20" />
      ) : metric.error ? (
        <p className="mt-3 text-xs text-[var(--ds-error)]" role="status">
          Unavailable
        </p>
      ) : (
        <p className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ds-text)]">
          {metric.value === null ? "—" : formatValue?.(metric.value) ?? metric.value}
        </p>
      )}
      <p className="mt-auto pt-2 text-[11px] leading-4 text-[var(--ds-text-muted)]">
        {metric.error ? metric.error : helper}
      </p>
    </section>
  );
}

function ActivityChart({
  days,
  loading,
  error,
}: {
  days: ActivityDay[];
  loading: boolean;
  error: string | null;
}) {
  const maxCount = Math.max(1, ...days.map(({ count }) => count));

  return (
    <section className="rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--ds-text)]">Entry activity</h2>
          <p className="mt-0.5 text-xs text-[var(--ds-text-muted)]">
            Successful check-ins over the last 7 days
          </p>
        </div>
        <Activity className="h-4 w-4 text-[var(--ds-text-muted)]" aria-hidden="true" />
      </div>
      {loading ? (
        <div className="mt-4 grid h-24 grid-cols-7 items-end gap-2 sm:gap-3" aria-hidden="true">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="min-h-3 w-full" style={{ height: "45%" }} />
          ))}
        </div>
      ) : error ? (
        <div className="mt-4">
          <ErrorState title="Activity unavailable" description={error} className="min-h-28" />
        </div>
      ) : days.length === 0 || days.every(({ count }) => count === 0) ? (
        <p className="mt-4 rounded-md border border-dashed border-[var(--ds-border)] px-4 py-4 text-sm text-[var(--ds-text-muted)]">
          No successful check-ins were recorded in the last 7 days.
        </p>
      ) : (
        <div
          className="mt-4 grid h-24 grid-cols-7 items-end gap-2 sm:gap-3"
          role="img"
          aria-label={`Daily check-ins: ${days.map((day) => `${day.date}: ${day.count}`).join(", ")}`}
        >
          {days.map(({ date, count }) => {
            const label = new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", {
              timeZone: "Asia/Kolkata",
              weekday: "short",
            });
            const height = count === 0 ? 0 : Math.max(8, (count / maxCount) * 100);
            return (
              <div key={date} className="flex h-full flex-col items-center justify-end gap-1">
                <span className="text-[10px] tabular-nums text-[var(--ds-text-muted)]">
                  {count}
                </span>
                <div className="flex h-14 w-full items-end rounded-sm bg-[var(--ds-bg-subtle)]">
                  <div
                    className="w-full rounded-sm bg-emerald-500/80"
                    style={{ height: `${height}%` }}
                    title={`${date}: ${count} check-ins`}
                  />
                </div>
                <span className="text-[10px] text-[var(--ds-text-muted)]">{label}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function AttendanceDashboard() {
  const [todayIST, setTodayIST] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [sessions, setSessions] = useState<PairedSession[]>([]);
  const [tableLoading, setTableLoading] = useState(true);
  const [tableError, setTableError] = useState<string | null>(null);
  const [sessionsSearch, setSessionsSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [page, setPage] = useState(1);

  const [insideMetric, setInsideMetric] = useState<Metric>(INITIAL_METRIC);
  const [checkInsMetric, setCheckInsMetric] = useState<Metric>(INITIAL_METRIC);
  const [checkOutsMetric, setCheckOutsMetric] = useState<Metric>(INITIAL_METRIC);
  const [durationMetric, setDurationMetric] = useState<Metric>(INITIAL_METRIC);
  const [metricsLoading, setMetricsLoading] = useState(true);

  const [activityDays, setActivityDays] = useState<ActivityDay[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);

  useEffect(() => {
    const today = getTodayIST();
    startTransition(() => {
      setTodayIST(today);
      setSelectedDate((current) => current || today);
    });
  }, []);

  const loadTable = useCallback(async () => {
    if (!selectedDate) return;
    setTableLoading(true);
    setTableError(null);
    try {
      setSessions(await fetchAttendanceSessions(selectedDate, selectedDate));
    } catch (error) {
      setTableError(error instanceof Error ? error.message : "Could not load attendance data.");
    } finally {
      setTableLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    let active = true;
    if (!selectedDate) return;
    startTransition(() => {
      setTableLoading(true);
      setTableError(null);
    });

    const load = async () => {
      try {
        const rows = await fetchAttendanceSessions(selectedDate, selectedDate);
        if (!active) return;
        setSessions(rows);
      } catch (error) {
        if (active) {
          setTableError(
            error instanceof Error ? error.message : "Could not load attendance data."
          );
        }
      } finally {
        if (active) setTableLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [selectedDate]);

  useEffect(() => {
    if (!todayIST) return;
    let active = true;
    startTransition(() => setMetricsLoading(true));

    const loadMetrics = async () => {
      const start = istDayStartUTC(todayIST);
      const end = getEffectiveDayEnd(todayIST);
      const [todaySessions, checkIns, checkOuts] = await Promise.allSettled([
        fetchAttendanceSessions(todayIST, todayIST),
        supabase
          .from("attendance_logs")
          .select("event_id", { count: "exact", head: true })
          .eq("direction", "IN")
          .not("member_id", "is", null)
          .neq("member_id", "")
          .gte("scanned_at", start)
          .lte("scanned_at", end),
        supabase
          .from("attendance_logs")
          .select("event_id", { count: "exact", head: true })
          .eq("direction", "OUT")
          .not("member_id", "is", null)
          .neq("member_id", "")
          .gte("scanned_at", start)
          .lte("scanned_at", end),
      ]);
      if (!active) return;

      if (todaySessions.status === "fulfilled") {
        const validInside = todaySessions.value.filter(isValidInsideSession);
        const completed = todaySessions.value.filter(isValidCompletedSession);
        const mean =
          completed.length === 0
            ? null
            : completed.reduce((sum, session) => sum + session.duration_minutes, 0) /
              completed.length;
        setInsideMetric({ value: validInside.length, error: null });
        setDurationMetric({
          value: mean === null ? null : Math.round(mean),
          error: null,
        });
      } else {
        const message =
          todaySessions.reason instanceof Error
            ? todaySessions.reason.message
            : "Could not load today's sessions.";
        setInsideMetric({ value: null, error: message });
        setDurationMetric({ value: null, error: message });
      }

      const countMetric = (
        result: typeof checkIns,
        setMetric: (metric: Metric) => void,
        label: string
      ) => {
        if (result.status === "fulfilled" && !result.value.error) {
          setMetric({ value: result.value.count ?? 0, error: null });
        } else {
          const error =
            result.status === "rejected"
              ? result.reason
              : result.value.error;
          setMetric({
            value: null,
            error: error instanceof Error ? error.message : `Could not load ${label}.`,
          });
        }
      };
      countMetric(checkIns, setCheckInsMetric, "check-ins");
      countMetric(checkOuts, setCheckOutsMetric, "check-outs");
      setMetricsLoading(false);
    };

    const refreshMetrics = () => {
      void loadMetrics().catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : "Could not load metrics.";
        setInsideMetric({ value: null, error: message });
        setDurationMetric({ value: null, error: message });
        setCheckInsMetric({ value: null, error: message });
        setCheckOutsMetric({ value: null, error: message });
        setMetricsLoading(false);
      });
    };
    refreshMetrics();
    const intervalId = window.setInterval(refreshMetrics, 30_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [todayIST]);

  useEffect(() => {
    if (!selectedDate || selectedDate !== todayIST) return;
    let active = true;
    const refreshToday = async () => {
      try {
        const rows = await fetchAttendanceSessions(selectedDate, selectedDate);
        if (!active) return;
        setSessions(rows);
        setTableError(null);
      } catch (error) {
        if (!active) return;
        setTableError(
          error instanceof Error ? error.message : "Could not refresh attendance data."
        );
      }
    };
    const intervalId = window.setInterval(() => void refreshToday(), 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [selectedDate, todayIST]);

  useEffect(() => {
    if (!todayIST) return;
    let active = true;
    startTransition(() => {
      setActivityLoading(true);
      setActivityError(null);
    });

    const loadActivity = async () => {
      const dates = Array.from({ length: 7 }, (_, index) =>
        shiftDateString(todayIST, index - 6)
      );
      const results = await Promise.all(
        dates.map(async (date) => {
          const { count, error } = await supabase
            .from("attendance_logs")
            .select("event_id", { count: "exact", head: true })
            .eq("direction", "IN")
            .not("member_id", "is", null)
            .neq("member_id", "")
            .gte("scanned_at", istDayStartUTC(date))
            .lte("scanned_at", getEffectiveDayEnd(date));
          if (error) throw new Error(error.message);
          return { date, count: count ?? 0 };
        })
      );
      if (active) setActivityDays(results);
    };

    void loadActivity()
      .catch((error: unknown) => {
        if (active) {
          setActivityError(
            error instanceof Error ? error.message : "Could not load check-in activity."
          );
        }
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [todayIST]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch("/api/device-status", { cache: "no-store" });
        const payload = (await response.json()) as {
          status?: DeviceStatus;
          error?: string;
        };
        if (!response.ok || !payload.status) {
          throw new Error(payload.error || "Device status is unavailable.");
        }
        if (!active) return;
        setDeviceStatus(payload.status);
        setDeviceError(null);
      } catch (error) {
        if (!active) return;
        setDeviceStatus(null);
        setDeviceError(error instanceof Error ? error.message : "Device status is unavailable.");
      }
    };
    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 15_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const filteredSessions = useMemo(() => {
    const query = sessionsSearch.trim().toLowerCase();
    return sessions.filter((session) => {
      if (!sessionMatchesFilter(session, quickFilter)) return false;
      if (!query) return true;
      const status = getSessionStatus(session).label.toLowerCase();
      return (
        session.full_name.toLowerCase().includes(query) ||
        session.reg_no.toLowerCase().includes(query) ||
        session.role.toLowerCase().includes(query) ||
        status.includes(query) ||
        (session.rfid_uid ?? "").toLowerCase().includes(query)
      );
    });
  }, [sessions, sessionsSearch, quickFilter]);

  const insideToday = insideMetric.value ?? 0;
  const isToday = selectedDate === todayIST;
  const tableRows = filteredSessions;
  const pageCount = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE));
  const visibleRows = tableRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const deviceOnline = deviceStatus?.is_online === true;
  const deviceOffline = deviceStatus?.is_online === false;

  function changeQuickFilter(next: QuickFilter) {
    setQuickFilter(next);
    setPage(1);
  }

  function handleQuickExport() {
    const dateSuffix = selectedDate || todayIST || getTodayIST();
    exportSessionsCsv(filteredSessions, `isdlab-attendance-sessions-${dateSuffix}.csv`);
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1440px] space-y-8">
        <header className="flex flex-col gap-4 border-b border-[var(--ds-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-base leading-6 text-[var(--ds-text-secondary)]">
              Monitor laboratory occupancy, attendance and scanner health.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Filter attendance by date"
              value={selectedDate}
              onChange={(event) => {
                setSelectedDate(event.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-[var(--ds-border)] bg-[var(--ds-surface)] px-3 text-sm text-[var(--ds-text)]"
            />
            <Button
              onClick={() => {
                const today = getTodayIST();
                setTodayIST(today);
                setSelectedDate(today);
                setPage(1);
              }}
              aria-pressed={isToday}
            >
              Today
            </Button>
            <Button
              variant="secondary"
              onClick={() => void loadTable()}
              disabled={tableLoading}
              aria-label="Refresh attendance table"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${tableLoading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </header>

        <section aria-label="Today's attendance metrics">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Currently Inside"
              metric={insideMetric}
              icon={Users}
              helper="Valid open sessions for today"
              loading={metricsLoading}
            />
            <StatCard
              title="Today's Check-ins"
              metric={checkInsMetric}
              icon={LogIn}
              helper="Recorded successful IN events"
              loading={metricsLoading}
            />
            <StatCard
              title="Today's Check-outs"
              metric={checkOutsMetric}
              icon={LogOut}
              helper="Recorded successful OUT events"
              loading={metricsLoading}
            />
            <StatCard
              title="Average Visit Duration"
              metric={{
                value: durationMetric.value === null ? null : durationMetric.value,
                error: durationMetric.error,
              }}
              icon={Clock3}
              helper="Completed valid sessions only"
              loading={metricsLoading}
              formatValue={formatDuration}
            />
          </div>
          <p className="mt-3 text-[11px] leading-5 text-[var(--ds-text-muted)]">
            Occupancy includes valid open sessions with a check-in and no checkout. Event totals
            count logged IN/OUT scans linked to a member. Duration excludes incomplete sessions,
            missing or future timestamps, and negative or otherwise invalid durations.
          </p>
        </section>

        <section
          className="rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-5"
          aria-labelledby="device-health-heading"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--ds-bg-subtle)] text-[var(--ds-text-secondary)]">
                {deviceOffline ? (
                  <WifiOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Wifi className="h-4 w-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="device-health-heading" className="text-sm font-semibold text-[var(--ds-text)]">
                    Raspberry Pi Attendance Device
                  </h2>
                  {deviceStatus && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        deviceOnline
                          ? "border-[var(--ds-accent-border)] bg-[var(--ds-success-soft)] text-[var(--ds-success)]"
                          : "border-red-500/25 bg-[var(--ds-error-soft)] text-[var(--ds-error)]"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${deviceOnline ? "bg-emerald-500" : "bg-red-500"}`} />
                      {deviceOnline ? "Online" : "Offline"}
                    </span>
                  )}
                  {!deviceStatus && !deviceError && (
                    <span className="text-xs text-[var(--ds-text-muted)]">Checking status…</span>
                  )}
                  {deviceError && (
                    <span className="text-xs text-[var(--ds-warning)]" role="status">
                      Status unavailable
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--ds-text-muted)]">
                  <span>
                    Last communication:{" "}
                    {deviceStatus?.last_seen_at
                      ? `${formatISTDateTime(deviceStatus.last_seen_at)} IST`
                      : "Not reported"}
                  </span>
                  {deviceStatus?.software_version && (
                    <span>Software: {deviceStatus.software_version}</span>
                  )}
                </div>
                {deviceError && (
                  <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                    {deviceError} Live occupancy freshness cannot be confirmed.
                  </p>
                )}
              </div>
            </div>
            {deviceOffline && (
              <p className="w-full min-w-0 break-words rounded-md border border-amber-500/20 bg-[var(--ds-warning-soft)] px-3 py-2 text-xs font-medium leading-5 text-[var(--ds-warning)] md:max-w-sm" role="alert">
                The scanner is offline. Live occupancy may be stale until the device reconnects.
              </p>
            )}
          </div>
        </section>

        <ActivityChart days={activityDays} loading={activityLoading} error={activityError} />

        <section className="space-y-4" aria-labelledby="attendance-activity-heading">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <h2 id="attendance-activity-heading" className="text-base font-semibold text-[var(--ds-text)]">
                Attendance activity
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ds-text-muted)]">
                Paired entry and exit sessions
                {" · "}{selectedDate || " "}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/attendance/records" className="ds-button ds-button-secondary ds-button-sm">
                All attendance records
              </Link>
              <Link href="/attendance/scanner-activity" className="ds-button ds-button-secondary ds-button-sm">
                Scanner activity
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleQuickExport}
                disabled={tableLoading || tableRows.length === 0}
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                Export CSV
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter attendance sessions">
                {(
                  [
                    ["all", "All"],
                    ["inside", "Currently Inside"],
                    ["checked_out", "Checked Out"],
                    ["entry_missing", "Entry Missing"],
                    ["exit_missing", "Exit Missing"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={quickFilter === value}
                    onClick={() => changeQuickFilter(value)}
                    className={`min-h-9 rounded-md border px-3 text-xs font-medium transition ${
                      quickFilter === value
                        ? "border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]"
                        : "border-transparent text-[var(--ds-text-muted)] hover:bg-[var(--ds-surface-hover)] hover:text-[var(--ds-text)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="relative block w-full xl:max-w-sm">
                <span className="sr-only">Search attendance</span>
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ds-text-muted)]" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search member, ID, role, status…"
                  value={sessionsSearch}
                  onChange={(event) => {
                    setSessionsSearch(event.target.value);
                    setPage(1);
                  }}
                  className="h-9 w-full rounded-md border border-[var(--ds-border)] bg-[var(--ds-surface)] pl-8 pr-3 text-xs text-[var(--ds-text)] placeholder:text-[var(--ds-text-muted)]"
                />
              </label>
          </div>

          <div className="overflow-hidden rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)]">
            {tableLoading ? (
              <div className="space-y-3 p-4" aria-label="Loading attendance">
                <Skeleton className="h-8 w-full" />
                {Array.from({ length: 5 }, (_, index) => (
                  <Skeleton key={index} className="h-10 w-full" />
                ))}
              </div>
            ) : tableError ? (
              <div className="p-4">
                <ErrorState
                  title="Attendance could not be loaded"
                  description={tableError}
                  action={
                    <Button onClick={() => void loadTable()}>
                      <RefreshCw className="h-3.5 w-3.5" />
                      Try again
                    </Button>
                  }
                />
              </div>
            ) : tableRows.length === 0 ? (
              <EmptyState
                title="No attendance sessions found"
                description={`No sessions match the selected date and filters (${selectedDate}).`}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="ds-table dashboard-attendance-table min-w-[980px]">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Registration ID</th>
                      <th>Role</th>
                      <th>Check-in</th>
                      <th>Check-out</th>
                      <th>Duration</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(visibleRows as PairedSession[]).map((session) => {
                      const status = getSessionStatus(session);
                      const validDuration = isValidCompletedSession(session);
                      return (
                        <tr key={session.session_id}>
                          <td className="font-medium text-[var(--ds-text)]">{session.full_name}</td>
                          <td className="font-mono text-xs">{session.reg_no}</td>
                          <td>
                            <span className="text-xs capitalize">{session.role}</span>
                          </td>
                          <td className="font-mono text-xs tabular-nums">
                            {formatISTTime(session.check_in_at)}
                          </td>
                          <td className="font-mono text-xs tabular-nums">
                            {formatISTTime(session.check_out_at)}
                          </td>
                          <td className="tabular-nums">
                            {validDuration ? formatDuration(session.duration_minutes) : "—"}
                          </td>
                          <td>
                            <span className={`ds-badge border ${status.className}`}>
                              {status.label}
                            </span>
                          </td>
                          <td>
                            <Link
                              href="/attendance/records"
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-hover)] hover:text-[var(--ds-accent)]"
                            >
                              Review
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!tableLoading && !tableError && tableRows.length > 0 && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                Showing {Math.min((page - 1) * PAGE_SIZE + 1, tableRows.length)}–
                {Math.min(page * PAGE_SIZE, tableRows.length)} of {tableRows.length}
              </p>
              <div className="flex items-center justify-end gap-2">
                <Button
                  size="sm"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page <= 1}
                >
                  Previous
                </Button>
                <span className="min-w-20 text-center text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                  Page {page} of {pageCount}
                </span>
                <Button
                  size="sm"
                  onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                  disabled={page >= pageCount}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </section>

        <p className="sr-only" aria-live="polite">
          {insideToday} valid attendance sessions currently inside.
        </p>
      </div>
    </div>
  );
}
