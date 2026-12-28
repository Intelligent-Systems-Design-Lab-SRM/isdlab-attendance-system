"use client";

import Link from "next/link";
import { startTransition, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, Search } from "lucide-react";
import {
  fetchAttendanceSessions,
  fetchScannerEvents,
  findPotentialDuplicateEventIds,
  isEntryMissingSession,
  isValidCompletedSession,
  isValidInsideSession,
  isValidTimestamp,
  type ScannerEvent,
} from "@/lib/attendance-data";
import {
  formatDuration,
  formatISTDateTime,
  getTodayIST,
  getThisMonthRangeIST,
  shiftDateString,
  istDayEndUTC,
  istDayStartUTC,
} from "@/lib/date";
import { exportSessionsCsv } from "@/lib/export";
import { supabase } from "@/lib/supabase";
import type { PairedSession } from "@/lib/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/components/ui";

const CHART_COLORS = {
  emerald: "var(--ds-accent)",
  blue: "var(--ds-info)",
  violet: "#8b7cf6",
} as const;
const HISTORY_PAGE_SIZE = 10;

type TrendPoint = { label: string; value: number };
type MemberSummary = {
  id: string;
  name: string;
  registrationId: string;
  role: string;
  visits: number;
  durationMinutes: number;
  completedVisits: number;
  lastVisit: string;
};

async function fetchOverlappingSessions(
  startDate: string,
  endDate: string
): Promise<PairedSession[]> {
  const start = istDayStartUTC(startDate);
  const end = istDayEndUTC(endDate);
  const rows: PairedSession[] = [];
  let from = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from("paired_attendance_sessions")
      .select("*")
      .lte("check_in_at", end)
      .or(`check_out_at.is.null,check_out_at.gte.${start}`)
      .order("check_in_at", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);

    const batch = (data ?? []) as PairedSession[];
    rows.push(...batch);
    if (batch.length < pageSize) return rows;
    from += pageSize;
  }
}

function isRecordedEntry(session: PairedSession): boolean {
  return (
    Boolean(session.member_id.trim()) &&
    isValidTimestamp(session.check_in_at) &&
    Date.parse(session.check_in_at) <= Date.now() &&
    session.session_status !== "MISSED_ENTRY"
  );
}

function isRecordedExit(session: PairedSession): boolean {
  return (
    isValidTimestamp(session.check_out_at) &&
    Date.parse(session.check_out_at) <= Date.now()
  );
}

function isValidVisit(session: PairedSession): boolean {
  return isValidCompletedSession(session) || isValidInsideSession(session);
}

function getDailyTrends(
  sessions: PairedSession[],
  startDate: string,
  endDate: string
): TrendPoint[] {
  if (!startDate || !endDate) return [];
  const lastDay = shiftDateString(endDate, -13);
  let cursor = startDate > lastDay ? startDate : lastDay;
  const visits = new Map(
    sessions
      .filter(isValidVisit)
      .map((session) => [session.session_id, session])
  );
  const perDay = new Map<string, number>();

  for (const session of visits.values()) {
    perDay.set(session.attendance_date, (perDay.get(session.attendance_date) ?? 0) + 1);
  }

  const points: TrendPoint[] = [];
  while (cursor <= endDate) {
    points.push({ label: cursor.slice(5), value: perDay.get(cursor) ?? 0 });
    cursor = shiftDateString(cursor, 1);
  }
  return points;
}

function getWeeklyTrends(
  sessions: PairedSession[],
  startDate: string,
  endDate: string
): TrendPoint[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const perWeek = new Map<string, number>();
  for (const session of sessions) {
    if (!isValidVisit(session)) continue;
    const day = new Date(`${session.attendance_date}T00:00:00Z`).getUTCDay();
    const monday = shiftDateString(session.attendance_date, -((day + 6) % 7));
    perWeek.set(monday, (perWeek.get(monday) ?? 0) + 1);
  }
  const endDay = new Date(`${endDate}T00:00:00Z`).getUTCDay();
  const lastWeek = shiftDateString(endDate, -((endDay + 6) % 7));
  const earliestWeek = shiftDateString(lastWeek, -77);
  const startDay = new Date(`${startDate}T00:00:00Z`).getUTCDay();
  let cursor = shiftDateString(startDate, -((startDay + 6) % 7));
  if (cursor < earliestWeek) cursor = earliestWeek;

  const points: TrendPoint[] = [];
  while (cursor <= lastWeek) {
    points.push({ label: cursor.slice(5), value: perWeek.get(cursor) ?? 0 });
    cursor = shiftDateString(cursor, 7);
  }
  return points;
}

function getMonthlyTrends(
  sessions: PairedSession[],
  startDate: string,
  endDate: string
): TrendPoint[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const perMonth = new Map<string, number>();
  for (const session of sessions) {
    if (!isValidVisit(session)) continue;
    const month = session.attendance_date.slice(0, 7);
    perMonth.set(month, (perMonth.get(month) ?? 0) + 1);
  }
  const lastMonth = `${endDate.slice(0, 7)}-01`;
  const earliestMonthDate = new Date(`${lastMonth}T00:00:00Z`);
  earliestMonthDate.setUTCMonth(earliestMonthDate.getUTCMonth() - 11);
  const earliestMonth = earliestMonthDate.toISOString().slice(0, 10);
  let cursor = startDate.slice(0, 7) + "-01";
  if (cursor < earliestMonth) cursor = earliestMonth;

  const points: TrendPoint[] = [];
  while (cursor <= lastMonth) {
    const month = cursor.slice(0, 7);
    points.push({ label: month, value: perMonth.get(month) ?? 0 });
    const nextMonth = new Date(`${cursor}T00:00:00Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    cursor = nextMonth.toISOString().slice(0, 10);
  }
  return points;
}

function getPeakOccupancy(
  sessions: PairedSession[],
  startDate: string,
  endDate: string
): number {
  const start = Date.parse(istDayStartUTC(startDate));
  const end = Date.parse(istDayEndUTC(endDate));
  let occupancy = 0;
  let peak = 0;
  const activeSessionsByMember = new Map<string, number>();
  const events: Array<{ time: number; memberId: string; delta: -1 | 1 }> = [];

  for (const session of sessions) {
    if (!isValidCompletedSession(session) && !isValidInsideSession(session)) continue;
    if (!session.check_in_at) continue;
    const entryTime = Date.parse(session.check_in_at);
    const exitTime = isValidTimestamp(session.check_out_at)
      ? Date.parse(session.check_out_at)
      : null;

    if (entryTime < start && (exitTime === null || exitTime >= start)) {
      activeSessionsByMember.set(
        session.member_id,
        (activeSessionsByMember.get(session.member_id) ?? 0) + 1
      );
    } else if (entryTime >= start && entryTime <= end) {
      events.push({ time: entryTime, memberId: session.member_id, delta: 1 });
    }

    if (exitTime !== null && exitTime >= start && exitTime <= end) {
      events.push({ time: exitTime, memberId: session.member_id, delta: -1 });
    }
  }
  occupancy = activeSessionsByMember.size;
  peak = occupancy;

  events.sort((left, right) => left.time - right.time);
  for (let index = 0; index < events.length;) {
    const time = events[index].time;
    const memberDeltas = new Map<string, number>();
    while (index < events.length && events[index].time === time) {
      const event = events[index];
      memberDeltas.set(
        event.memberId,
        (memberDeltas.get(event.memberId) ?? 0) + event.delta
      );
      index += 1;
    }

    let occupancyChange = 0;
    for (const [memberId, delta] of memberDeltas) {
      const previous = activeSessionsByMember.get(memberId) ?? 0;
      const next = Math.max(0, previous + delta);
      if (previous === 0 && next > 0) occupancyChange += 1;
      if (previous > 0 && next === 0) occupancyChange -= 1;
      if (next === 0) activeSessionsByMember.delete(memberId);
      else activeSessionsByMember.set(memberId, next);
    }
    occupancy = Math.max(0, occupancy + occupancyChange);
    peak = Math.max(peak, occupancy);
  }
  return peak;
}

function buildMemberSummaries(sessions: PairedSession[]): MemberSummary[] {
  const summaries = new Map<string, MemberSummary>();
  for (const session of sessions) {
    if (!isValidCompletedSession(session) && !isValidInsideSession(session)) continue;
    if (!session.check_in_at) continue;
    const checkInAt = session.check_in_at;
    const summary = summaries.get(session.member_id) ?? {
      id: session.member_id,
      name: session.full_name,
      registrationId: session.reg_no,
      role: session.role,
      visits: 0,
      durationMinutes: 0,
      completedVisits: 0,
      lastVisit: checkInAt,
    };
    summary.visits += 1;
    if (isValidCompletedSession(session)) {
      summary.durationMinutes += session.duration_minutes;
      summary.completedVisits += 1;
    }
    if (Date.parse(checkInAt) > Date.parse(summary.lastVisit)) {
      summary.lastVisit = checkInAt;
    }
    summaries.set(session.member_id, summary);
  }

  return [...summaries.values()].sort(
    (left, right) => right.visits - left.visits || left.name.localeCompare(right.name)
  );
}

function isInvalidSession(session: PairedSession): boolean {
  if (session.session_status === "COMPLETED") {
    return !isValidCompletedSession(session);
  }
  if (session.session_status === "INSIDE") {
    return !isValidInsideSession(session);
  }
  return !isEntryMissingSession(session);
}

function BarChart({
  title,
  points,
  color,
  description,
}: {
  title: string;
  points: TrendPoint[];
  color: string;
  description: string;
}) {
  const maxValue = Math.max(1, ...points.map((point) => point.value));
  const accessibleSummary = points
    .map((point) => `${point.label}: ${point.value}`)
    .join("; ");

  return (
    <Card className="min-w-0 space-y-4">
      <div>
        <h3 className="ds-heading text-sm">{title}</h3>
        <p className="mt-1 text-xs text-[var(--ds-text-muted)]">{description}</p>
      </div>
      {points.length === 0 || points.every((point) => point.value === 0) ? (
        <EmptyState title="No attendance trend" description="No valid check-in records exist in this period." />
      ) : (
        <div
          role="img"
          aria-label={`${title}. Check-ins by period: ${accessibleSummary}`}
          className="overflow-x-auto"
        >
          <div className="flex min-h-44 min-w-max items-end gap-2 border-b border-[var(--ds-border)] px-1 pb-1 sm:gap-3">
            {points.map((point) => {
              const height = point.value === 0 ? 0 : Math.max(5, (point.value / maxValue) * 100);
              return (
                <div
                  key={point.label}
                  title={`${point.label}: ${point.value} check-ins`}
                  className="flex h-40 w-8 flex-col items-center justify-end gap-1 sm:w-10"
                >
                  <span className="text-[10px] tabular-nums text-[var(--ds-text-muted)]">
                    {point.value}
                  </span>
                  <span className="flex h-28 w-full items-end rounded-t-sm bg-[var(--ds-bg-subtle)]">
                    <span
                      className="block w-full rounded-t-sm"
                      style={{ height: `${height}%`, backgroundColor: color }}
                    />
                  </span>
                  <span className="max-w-full truncate text-[9px] text-[var(--ds-text-muted)]">
                    {point.label}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-right text-[10px] text-[var(--ds-text-muted)]">
            Check-in sessions
          </p>
        </div>
      )}
    </Card>
  );
}

export function ReportsAnalytics() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sessions, setSessions] = useState<PairedSession[]>([]);
  const [overlapSessions, setOverlapSessions] = useState<PairedSession[]>([]);
  const [events, setEvents] = useState<ScannerEvent[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [overlapLoading, setOverlapLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const [overlapError, setOverlapError] = useState("");
  const [eventsError, setEventsError] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberPage, setMemberPage] = useState(1);

  useEffect(() => {
    const today = getTodayIST();
    startTransition(() => {
      setStartDate((current) => current || shiftDateString(today, -89));
      setEndDate((current) => current || today);
    });
  }, []);

  const invalidRange = Boolean(startDate && endDate && startDate > endDate);

  useEffect(() => {
    if (!startDate || !endDate || invalidRange) return;
    let active = true;
    startTransition(() => {
      setSessionsLoading(true);
      setOverlapLoading(true);
      setEventsLoading(true);
      setSessionsError("");
      setOverlapError("");
      setEventsError("");
    });

    fetchAttendanceSessions(startDate, endDate)
      .then((rows) => {
        if (active) setSessions(rows);
      })
      .catch((error: unknown) => {
        if (active) {
          setSessionsError(
            error instanceof Error ? error.message : "Could not load attendance sessions."
          );
        }
      })
      .finally(() => {
        if (active) setSessionsLoading(false);
      });

    fetchOverlappingSessions(startDate, endDate)
      .then((rows) => {
        if (active) setOverlapSessions(rows);
      })
      .catch((error: unknown) => {
        if (active) {
          setOverlapError(
            error instanceof Error ? error.message : "Could not calculate occupancy."
          );
        }
      })
      .finally(() => {
        if (active) setOverlapLoading(false);
      });

    fetchScannerEvents(startDate, endDate)
      .then((rows) => {
        if (active) setEvents(rows);
      })
      .catch((error: unknown) => {
        if (active) {
          setEventsError(
            error instanceof Error ? error.message : "Could not load scanner events."
          );
        }
      })
      .finally(() => {
        if (active) setEventsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [startDate, endDate, invalidRange]);

  const validSessions = useMemo(
    () => sessions.filter(isValidVisit),
    [sessions]
  );
  const completedSessions = useMemo(
    () => sessions.filter(isValidCompletedSession),
    [sessions]
  );
  const averageDuration = completedSessions.length
    ? completedSessions.reduce((total, session) => total + session.duration_minutes, 0) /
      completedSessions.length
    : null;

  const dailySessions = sessions.filter((session) => session.attendance_date === endDate);
  const dailyEntries = dailySessions.filter(isRecordedEntry).length;
  const dailyExits = dailySessions.filter(isRecordedExit).length;
  const dailyCompleted = dailySessions.filter(isValidCompletedSession);
  const dailyAverage = dailyCompleted.length
    ? dailyCompleted.reduce((total, session) => total + session.duration_minutes, 0) /
      dailyCompleted.length
    : null;

  const duplicateIds = useMemo(
    () => findPotentialDuplicateEventIds(events),
    [events]
  );
  const exitWithoutEntry = sessions.filter(isEntryMissingSession).length;
  const olderOpenSessions = sessions.filter(
    (session) =>
      session.session_status === "INSIDE" &&
      session.attendance_date < getTodayIST()
  ).length;
  const invalidSessions = sessions.filter(isInvalidSession).length;

  const memberSummaries = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    return buildMemberSummaries(sessions).filter(
      (member) =>
        !query ||
        member.name.toLowerCase().includes(query) ||
        member.registrationId.toLowerCase().includes(query)
    );
  }, [sessions, memberSearch]);
  const memberPages = Math.max(1, Math.ceil(memberSummaries.length / HISTORY_PAGE_SIZE));
  const visibleMembers = memberSummaries.slice(
    (memberPage - 1) * HISTORY_PAGE_SIZE,
    memberPage * HISTORY_PAGE_SIZE
  );
  const peakOccupancy =
    overlapLoading || overlapError
      ? null
      : getPeakOccupancy(overlapSessions, startDate, endDate);

  const dailyPoints = useMemo(
    () => getDailyTrends(sessions, startDate, endDate),
    [sessions, startDate, endDate]
  );
  const weeklyPoints = useMemo(
    () => getWeeklyTrends(sessions, startDate, endDate),
    [sessions, startDate, endDate]
  );
  const monthlyPoints = useMemo(
    () => getMonthlyTrends(sessions, startDate, endDate),
    [sessions, startDate, endDate]
  );

  function applyPreset(preset: "today" | "last7" | "month" | "last90") {
    const today = getTodayIST();
    const range =
      preset === "today"
        ? { startDate: today, endDate: today }
        : preset === "last7"
          ? { startDate: shiftDateString(today, -6), endDate: today }
          : preset === "month"
            ? getThisMonthRangeIST()
            : { startDate: shiftDateString(today, -89), endDate: today };
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setMemberPage(1);
  }

  function downloadReportCsv() {
    if (sessionsLoading || sessionsError || sessions.length === 0 || invalidRange) return;
    exportSessionsCsv(
      sessions,
      `isdlab-attendance-report-${startDate}-to-${endDate}.csv`
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-[var(--ds-border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="ds-heading text-lg">Attendance analytics</h2>
          <p className="mt-1 text-sm text-[var(--ds-text-secondary)]">
            Trends and metrics are calculated from persisted attendance sessions.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={downloadReportCsv}
          disabled={sessionsLoading || Boolean(sessionsError) || sessions.length === 0 || invalidRange}
        >
          Export attendance CSV
        </Button>
      </div>

      <Card className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="ds-label">Report period · IST</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label>
                <span className="sr-only">Report start date</span>
                <input
                  type="date"
                  aria-label="Report start date"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setMemberPage(1);
                  }}
                  className="ds-control"
                />
              </label>
              <label>
                <span className="sr-only">Report end date</span>
                <input
                  type="date"
                  aria-label="Report end date"
                  value={endDate}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setMemberPage(1);
                  }}
                  className="ds-control"
                />
              </label>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => applyPreset("today")}><CalendarDays className="h-3.5 w-3.5" />Today</Button>
            <Button size="sm" onClick={() => applyPreset("last7")}>7 days</Button>
            <Button size="sm" onClick={() => applyPreset("month")}>This month</Button>
            <Button size="sm" onClick={() => applyPreset("last90")}>90 days</Button>
          </div>
        </div>
        {invalidRange && (
          <p role="alert" className="text-xs text-[var(--ds-error)]">
            Start date must be on or before the end date.
          </p>
        )}
      </Card>

      {invalidRange ? (
        <ErrorState
          title="Invalid report range"
          description="Choose a start date that is on or before the end date."
        />
      ) : sessionsError ? (
        <ErrorState title="Attendance analytics unavailable" description={sessionsError} />
      ) : sessionsLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading report metrics">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-28" />)}
        </div>
      ) : (
        <>
          <section aria-label="Attendance summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="space-y-2">
              <p className="ds-label">Entries · {endDate}</p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ds-text)]">{dailyEntries}</p>
              <p className="text-xs text-[var(--ds-text-muted)]">Recorded entry timestamps</p>
            </Card>
            <Card className="space-y-2">
              <p className="ds-label">Exits · {endDate}</p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ds-text)]">{dailyExits}</p>
              <p className="text-xs text-[var(--ds-text-muted)]">Includes unmatched exits</p>
            </Card>
            <Card className="space-y-2">
              <p className="ds-label">Valid visits · period</p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ds-text)]">{validSessions.length}</p>
              <p className="text-xs text-[var(--ds-text-muted)]">Valid active and completed sessions</p>
            </Card>
            <Card className="space-y-2">
              <p className="ds-label">Average visit duration</p>
              <p className="text-2xl font-semibold tabular-nums text-[var(--ds-text)]">
                {averageDuration === null ? "—" : formatDuration(Math.round(averageDuration))}
              </p>
              <p className="text-xs text-[var(--ds-text-muted)]">Completed valid sessions only</p>
            </Card>
          </section>

          <section className="grid gap-3 sm:grid-cols-2">
            <Card className="flex items-center justify-between gap-4">
              <div>
                <p className="ds-label">Daily average · {endDate}</p>
                <p className="mt-2 text-xl font-semibold tabular-nums text-[var(--ds-text)]">
                  {dailyAverage === null ? "—" : formatDuration(Math.round(dailyAverage))}
                </p>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">Completed valid sessions</p>
              </div>
              <div className="border-l border-[var(--ds-border)] pl-4 text-right">
                <p className="ds-label">Peak people inside · period</p>
                <p className="mt-2 text-xl font-semibold tabular-nums text-[var(--ds-text)]">
                  {overlapLoading ? "…" : overlapError ? "Unavailable" : peakOccupancy}
                </p>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">Unique members in valid sessions</p>
              </div>
            </Card>
            {overlapError && (
              <ErrorState title="Peak occupancy unavailable" description={overlapError} className="min-h-24" />
            )}
          </section>

          <section className="grid gap-4 xl:grid-cols-3">
            <BarChart
              title="Daily attendance"
              description="Recorded valid entries per day · most recent 14 days in range"
              points={dailyPoints}
              color={CHART_COLORS.emerald}
            />
            <BarChart
              title="Weekly trend"
              description="Recorded valid entries by week · most recent 12 weeks"
              points={weeklyPoints}
              color={CHART_COLORS.blue}
            />
            <BarChart
              title="Monthly trend"
              description="Recorded valid entries by month · most recent 12 months"
              points={monthlyPoints}
              color={CHART_COLORS.violet}
            />
          </section>

          <Card className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="ds-heading text-base">Member attendance history</h2>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                  Valid sessions in the selected attendance-date range.
                </p>
              </div>
              <label className="relative w-full sm:max-w-sm">
                <span className="sr-only">Search member attendance history</span>
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ds-text-muted)]" aria-hidden="true" />
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(event) => {
                    setMemberSearch(event.target.value);
                    setMemberPage(1);
                  }}
                  placeholder="Search name or registration ID"
                  className="ds-control pl-9"
                />
              </label>
            </div>
            {memberSummaries.length === 0 ? (
              <EmptyState title="No member activity" description="No valid visits match this period and search." />
            ) : (
              <>
                <div className="overflow-x-auto rounded-md border border-[var(--ds-border)]">
                  <table className="ds-table min-w-[720px]">
                    <thead><tr><th>Member</th><th>Registration ID</th><th>Role</th><th>Valid visits</th><th>Average duration</th><th>Last entry</th></tr></thead>
                    <tbody>
                      {visibleMembers.map((member) => (
                        <tr key={member.id}>
                          <td className="font-medium text-[var(--ds-text)]">{member.name}</td>
                          <td className="font-mono text-xs">{member.registrationId}</td>
                          <td className="capitalize">{member.role}</td>
                          <td className="tabular-nums">{member.visits}</td>
                          <td className="tabular-nums">
                            {member.completedVisits
                              ? formatDuration(Math.round(member.durationMinutes / member.completedVisits))
                              : "—"}
                          </td>
                          <td className="font-mono text-xs">{formatISTDateTime(member.lastVisit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                    Showing {Math.min((memberPage - 1) * HISTORY_PAGE_SIZE + 1, memberSummaries.length)}–
                    {Math.min(memberPage * HISTORY_PAGE_SIZE, memberSummaries.length)} of {memberSummaries.length} members
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <Button size="sm" onClick={() => setMemberPage((current) => Math.max(1, current - 1))} disabled={memberPage <= 1}>Previous</Button>
                    <span className="min-w-20 text-center text-xs text-[var(--ds-text-muted)]">Page {memberPage} of {memberPages}</span>
                    <Button size="sm" onClick={() => setMemberPage((current) => Math.min(memberPages, current + 1))} disabled={memberPage >= memberPages}>Next</Button>
                  </div>
                </div>
              </>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[var(--ds-warning)]" aria-hidden="true" />
                <div>
                  <h2 className="ds-heading text-base">Attendance anomalies</h2>
                  <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                    Potential issues are surfaced for review and never corrected automatically here.
                  </p>
                </div>
              </div>
              <Link href="/attendance/records" className="text-xs font-medium text-[var(--ds-accent)] hover:underline">
                Review attendance records
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-md border border-[var(--ds-border)] p-3">
                <p className="ds-label">Exit without entry</p>
                <p className="mt-2 text-xl font-semibold tabular-nums text-[var(--ds-text)]">{exitWithoutEntry}</p>
              </div>
              <div className="rounded-md border border-[var(--ds-border)] p-3">
                <p className="ds-label">Older sessions missing exit</p>
                <p className="mt-2 text-xl font-semibold tabular-nums text-[var(--ds-text)]">{olderOpenSessions}</p>
              </div>
              <div className="rounded-md border border-[var(--ds-border)] p-3">
                <p className="ds-label">Invalid session records</p>
                <p className="mt-2 text-xl font-semibold tabular-nums text-[var(--ds-text)]">{invalidSessions}</p>
              </div>
              <div className="rounded-md border border-[var(--ds-border)] p-3">
                <p className="ds-label">Potential repeat scan records</p>
                <p className="mt-2 text-xl font-semibold tabular-nums text-[var(--ds-text)]">
                  {eventsLoading ? "…" : eventsError ? "Unavailable" : duplicateIds.size}
                </p>
              </div>
            </div>
            {eventsError && (
              <p className="text-xs text-[var(--ds-warning)]" role="status">
                Scanner-event checks are unavailable: {eventsError}
              </p>
            )}
            {!eventsError && !eventsLoading && events.some((event) => !event.members) && (
              <p className="text-xs text-[var(--ds-warning)]" role="status">
                {events.filter((event) => !event.members).length} persisted scanner events have no linked member. Unknown-card taps not persisted by the backend cannot be counted here.
              </p>
            )}
            {!sessionsLoading && validSessions.length === 0 && (
              <Badge variant="neutral">No valid visits in this period</Badge>
            )}
          </Card>
        </>
      )}
    </section>
  );
}
