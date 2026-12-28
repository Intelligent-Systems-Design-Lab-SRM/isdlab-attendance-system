"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import { ArrowDownToLine, CalendarDays, Search } from "lucide-react";
import {
  fetchAttendanceSessions,
  fetchScannerEvents,
  findPotentialDuplicateEventIds,
  findSessionForEvent,
  type ScannerEvent,
} from "@/lib/attendance-data";
import {
  formatISTDateTime,
  getLast7DaysRangeIST,
  getTodayIST,
} from "@/lib/date";
import { exportRawLogsCsv } from "@/lib/export";
import { Badge, Button, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import type { PairedSession } from "@/lib/types";

type DirectionFilter = "all" | "IN" | "OUT";
type ProcessingFilter = "all" | "matched" | "unmatched";
type SortOrder = "newest" | "oldest";
const PAGE_SIZE = 25;

export function ScannerActivityClient() {
  const [today, setToday] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [events, setEvents] = useState<ScannerEvent[]>([]);
  const [sessions, setSessions] = useState<PairedSession[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState<DirectionFilter>("all");
  const [processing, setProcessing] = useState<ProcessingFilter>("all");
  const [sort, setSort] = useState<SortOrder>("newest");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const currentDay = getTodayIST();
    startTransition(() => {
      setToday(currentDay);
      setStartDate((current) => current || currentDay);
      setEndDate((current) => current || currentDay);
    });
  }, []);

  useEffect(() => {
    if (!startDate || !endDate || startDate > endDate) return;
    let active = true;
    startTransition(() => {
      setEventsLoading(true);
      setSessionsLoading(true);
      setEventsError(null);
      setSessionsError(null);
    });

    const loadEvents = fetchScannerEvents(startDate, endDate)
      .then((rows) => {
        if (active) setEvents(rows);
      })
      .catch((error: unknown) => {
        if (active) {
          setEvents([]);
          setEventsError(error instanceof Error ? error.message : "Could not load scanner events.");
        }
      })
      .finally(() => {
        if (active) setEventsLoading(false);
      });

    const loadSessions = fetchAttendanceSessions(startDate, endDate)
      .then((rows) => {
        if (active) setSessions(rows);
      })
      .catch((error: unknown) => {
        if (active) {
          setSessions([]);
          setSessionsError(error instanceof Error ? error.message : "Could not load session links.");
        }
      })
      .finally(() => {
        if (active) setSessionsLoading(false);
      });

    void Promise.all([loadEvents, loadSessions]);
    return () => {
      active = false;
    };
  }, [startDate, endDate]);

  const duplicateIds = useMemo(() => findPotentialDuplicateEventIds(events), [events]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return events
      .filter((event) => {
        if (direction !== "all" && event.direction !== direction) return false;
        if (processing === "matched" && !event.members) return false;
        if (processing === "unmatched" && event.members) return false;
        if (!query) return true;
        return (
          event.rfid_uid.toLowerCase().includes(query) ||
          event.event_id.toLowerCase().includes(query) ||
          (event.members?.full_name ?? "").toLowerCase().includes(query) ||
          (event.members?.reg_no ?? "").toLowerCase().includes(query)
        );
      })
      .sort((left, right) => {
        const difference = Date.parse(right.scanned_at) - Date.parse(left.scanned_at);
        return sort === "newest" ? difference : -difference;
      });
  }, [events, search, direction, processing, sort]);

  const invalidRange = Boolean(startDate && endDate && startDate > endDate);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function applyDateRange(from: string, to: string) {
    setStartDate(from);
    setEndDate(to);
    setPage(1);
  }

  function exportEvents() {
    if (!filtered.length) return;
    exportRawLogsCsv(
      filtered,
      `isdlab-scanner-activity-${startDate}-to-${endDate}.csv`
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <header className="flex flex-col gap-3 border-b border-[var(--ds-border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-[var(--ds-text-secondary)]">
              Inspect persisted RFID events and their member/session associations.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={exportEvents}
            disabled={eventsLoading || filtered.length === 0 || invalidRange}
          >
            <ArrowDownToLine className="h-4 w-4" />
            Export events
          </Button>
        </header>

        <section className="space-y-3 rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="ds-label">From date</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => applyDateRange(event.target.value, endDate)}
                  aria-label="Scanner activity start date"
                  className="ds-control"
                />
              </label>
              <label className="space-y-1">
                <span className="ds-label">To date</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(event) => applyDateRange(startDate, event.target.value)}
                  aria-label="Scanner activity end date"
                  className="ds-control"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => applyDateRange(today || getTodayIST(), today || getTodayIST())}
                aria-pressed={startDate === today && endDate === today}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Today
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const range = getLast7DaysRangeIST();
                  applyDateRange(range.startDate, range.endDate);
                }}
              >
                Last 7 days
              </Button>
            </div>
          </div>

          <div className="grid gap-3 border-t border-[var(--ds-border)] pt-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="relative sm:col-span-2 xl:col-span-2">
              <span className="sr-only">Search member, registration ID, RFID UID, or event ID</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ds-text-muted)]" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Member, registration ID, RFID UID, event ID"
                className="ds-control pl-9"
              />
            </label>
            <label>
              <span className="sr-only">Filter by event type</span>
              <select
                value={direction}
                onChange={(event) => {
                  setDirection(event.target.value as DirectionFilter);
                  setPage(1);
                }}
                className="ds-control"
              >
                <option value="all">All event types</option>
                <option value="IN">Entry (IN)</option>
                <option value="OUT">Exit (OUT)</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by member association</span>
              <select
                value={processing}
                onChange={(event) => {
                  setProcessing(event.target.value as ProcessingFilter);
                  setPage(1);
                }}
                className="ds-control"
              >
                <option value="all">All associations</option>
                <option value="matched">Member linked</option>
                <option value="unmatched">No member linked</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ds-border)] pt-3">
            <p className="max-w-3xl text-[11px] leading-4 text-[var(--ds-text-muted)]">
              This view reflects rows persisted in <code>attendance_logs</code>. The source does
              not record a scanner/device identifier or a processing-state field. Rejected unknown
              card taps are not persisted by the current ingestion pipeline and cannot be shown here.
            </p>
            <label className="flex items-center gap-2 text-xs text-[var(--ds-text-secondary)]">
              Sort
              <select
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value as SortOrder);
                  setPage(1);
                }}
                className="ds-control w-auto"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
              </select>
            </label>
          </div>
          {invalidRange && (
            <p className="text-xs text-[var(--ds-error)]" role="alert">
              Start date must be on or before the end date.
            </p>
          )}
        </section>

        {invalidRange ? (
          <ErrorState
            title="Invalid date range"
            description="Choose a start date that is on or before the end date."
          />
        ) : eventsLoading ? (
          <div className="space-y-3 rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-4" aria-label="Loading scanner activity">
            <Skeleton className="h-8 w-full" />
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : eventsError ? (
          <ErrorState title="Scanner events could not be loaded" description={eventsError} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No scanner events found"
            description="No persisted events match this date range and filter. Rejected unknown-card taps are not available in the current event source."
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)]">
              <table className="ds-table min-w-[1160px]">
                <thead>
                  <tr>
                    <th>Event timestamp</th>
                    <th>RFID UID</th>
                    <th>Scanner / device</th>
                    <th>Event type</th>
                    <th>Processing status</th>
                    <th>Associated member</th>
                    <th>Attendance session</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((event) => {
                    const session =
                      sessionsLoading || sessionsError
                        ? null
                        : findSessionForEvent(event, sessions);
                    return (
                      <tr key={event.event_id}>
                        <td className="font-mono text-xs tabular-nums">
                          {formatISTDateTime(event.scanned_at)} IST
                        </td>
                        <td className="font-mono text-xs">{event.rfid_uid}</td>
                        <td className="text-xs text-[var(--ds-text-muted)]">Not captured</td>
                        <td>
                          <Badge variant={event.direction === "IN" ? "success" : "info"}>
                            {event.direction === "IN" ? "Entry · IN" : "Exit · OUT"}
                          </Badge>
                        </td>
                        <td>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="neutral">Recorded</Badge>
                            {event.members ? (
                              <span className="text-[11px] text-[var(--ds-success)]">Member linked</span>
                            ) : (
                              <Badge variant="warning">No member linked</Badge>
                            )}
                            {duplicateIds.has(event.event_id) && (
                              <Badge variant="warning">Potential repeat</Badge>
                            )}
                          </div>
                        </td>
                        <td>
                          {event.members ? (
                            <div>
                              <p className="font-medium text-[var(--ds-text)]">{event.members.full_name}</p>
                              <p className="mt-0.5 font-mono text-[11px] text-[var(--ds-text-muted)]">
                                {event.members.reg_no}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--ds-warning)]">No linked member</span>
                          )}
                        </td>
                        <td className="text-xs">
                          {sessionsLoading
                            ? "Checking…"
                            : sessionsError
                              ? "Lookup unavailable"
                              : session
                                ? `${session.attendance_date} · ${session.session_status.toLowerCase().replace("_", " ")}`
                                : "No paired session"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {sessionsError && (
              <p className="text-xs text-[var(--ds-warning)]" role="status">
                Events are available, but session associations could not be loaded: {sessionsError}
              </p>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                Showing {Math.min((page - 1) * PAGE_SIZE + 1, filtered.length)}–
                {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} events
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
          </>
        )}
      </div>
    </div>
  );
}
