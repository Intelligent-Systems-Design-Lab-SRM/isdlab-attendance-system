"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpDown,
  CalendarDays,
  Clock3,
  Search,
} from "lucide-react";
import {
  fetchAttendanceMember,
  fetchAttendanceSessions,
  fetchScannerEvents,
  findPotentialDuplicateEventIds,
  findSessionForEvent,
  getSessionAnomalies,
  isEntryMissingSession,
  isValidCompletedSession,
  isValidInsideSession,
  type AttendanceMemberDetails,
  type ScannerEvent,
} from "@/lib/attendance-data";
import {
  formatDuration,
  formatISTDateTime,
  formatISTTime,
  getLast7DaysRangeIST,
  getTodayIST,
} from "@/lib/date";
import { exportSessionsCsv } from "@/lib/export";
import type { MemberRole, PairedSession } from "@/lib/types";
import { Badge, Button, Dialog, EmptyState, ErrorState, Skeleton } from "@/components/ui";

type StatusFilter = "all" | "inside" | "checked_out" | "entry_missing" | "review";
type SortOption = "newest" | "oldest" | "member" | "duration";

const PAGE_SIZE = 20;

function getStatus(
  session: PairedSession,
  today: string
): { label: string; tone: "success" | "warning" | "error" | "neutral" } {
  if (isValidInsideSession(session)) {
    return { label: session.attendance_date === today ? "Currently inside" : "Exit missing", tone: "warning" };
  }
  if (isValidCompletedSession(session)) return { label: "Checked out", tone: "neutral" };
  if (isEntryMissingSession(session)) return { label: "Entry missing", tone: "warning" };
  return { label: "Needs review", tone: "error" };
}

function matchesStatus(session: PairedSession, filter: StatusFilter): boolean {
  switch (filter) {
    case "inside":
      return isValidInsideSession(session);
    case "checked_out":
      return isValidCompletedSession(session);
    case "entry_missing":
      return isEntryMissingSession(session);
    case "review":
      return !isValidInsideSession(session) &&
        !isValidCompletedSession(session) &&
        !isEntryMissingSession(session);
    default:
      return true;
  }
}

function includesSearch(session: PairedSession, query: string): boolean {
  if (!query) return true;
  return (
    session.full_name.toLowerCase().includes(query) ||
    session.reg_no.toLowerCase().includes(query) ||
    session.role.toLowerCase().includes(query) ||
    (session.rfid_uid ?? "").toLowerCase().includes(query)
  );
}

function formatMemberRole(role: MemberRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function AttendanceRecordsClient() {
  const [today, setToday] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sessions, setSessions] = useState<PairedSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<MemberRole | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortOption>("newest");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PairedSession | null>(null);
  const [memberDetails, setMemberDetails] = useState<AttendanceMemberDetails | null>(null);
  const [associatedEvents, setAssociatedEvents] = useState<ScannerEvent[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [eventsError, setEventsError] = useState<string | null>(null);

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
      setLoading(true);
      setError(null);
    });
    void fetchAttendanceSessions(startDate, endDate)
      .then((rows) => {
        if (active) setSessions(rows);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load attendance records.");
          setSessions([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [startDate, endDate]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    startTransition(() => {
      setDetailLoading(true);
      setMemberDetails(null);
      setAssociatedEvents([]);
      setMemberError(null);
      setEventsError(null);
    });

    const loadDetails = async () => {
      const [memberResult, eventResult] = await Promise.allSettled([
        fetchAttendanceMember(selected.member_id),
        fetchScannerEvents(selected.attendance_date, selected.attendance_date),
      ]);
      if (!active) return;

      if (memberResult.status === "fulfilled") {
        setMemberDetails(memberResult.value);
      } else {
        setMemberError(
          memberResult.reason instanceof Error
            ? memberResult.reason.message
            : "Could not load member information."
        );
      }

      if (eventResult.status === "fulfilled") {
        setAssociatedEvents(
          eventResult.value.filter((event) => findSessionForEvent(event, [selected]))
        );
      } else {
        setEventsError(
          eventResult.reason instanceof Error
            ? eventResult.reason.message
            : "Could not load scanner events."
        );
      }
      setDetailLoading(false);
    };

    void loadDetails().catch((detailLoadError: unknown) => {
      if (!active) return;
      setEventsError(
        detailLoadError instanceof Error
          ? detailLoadError.message
          : "Could not load attendance details."
      );
      setDetailLoading(false);
    });

    return () => {
      active = false;
    };
  }, [selected]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = sessions.filter(
      (session) =>
        (roleFilter === "all" || session.role === roleFilter) &&
        matchesStatus(session, statusFilter) &&
        includesSearch(session, query)
    );
    return rows.sort((left, right) => {
      if (sort === "member") return left.full_name.localeCompare(right.full_name);
      if (sort === "duration") {
        return (right.duration_minutes ?? -1) - (left.duration_minutes ?? -1);
      }
      const leftTime = Date.parse(left.check_in_at ?? left.check_out_at ?? "");
      const rightTime = Date.parse(right.check_in_at ?? right.check_out_at ?? "");
      return sort === "newest" ? rightTime - leftTime : leftTime - rightTime;
    });
  }, [sessions, search, roleFilter, statusFilter, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const invalidRange = Boolean(startDate && endDate && startDate > endDate);
  const relatedDuplicateIds = findPotentialDuplicateEventIds(associatedEvents);
  const anomalies = selected ? getSessionAnomalies(selected, associatedEvents) : [];

  function applyDateRange(from: string, to: string) {
    setStartDate(from);
    setEndDate(to);
    setPage(1);
  }

  function openRecord(session: PairedSession) {
    setSelected(session);
  }

  function downloadCsv() {
    if (filtered.length === 0) return;
    exportSessionsCsv(
      filtered,
      `isdlab-attendance-records-${startDate}-to-${endDate}.csv`
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <header className="flex flex-col gap-3 border-b border-[var(--ds-border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-[var(--ds-text-secondary)]">
              Review paired check-in and check-out sessions. Records are read-only; investigate anomalies before taking action.
            </p>
          </div>
          <Button
            variant="primary"
            onClick={downloadCsv}
            disabled={loading || filtered.length === 0 || invalidRange}
          >
            <ArrowDownToLine className="h-4 w-4" />
            Export CSV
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
                  aria-label="Attendance start date"
                  className="ds-control"
                />
              </label>
              <label className="space-y-1">
                <span className="ds-label">To date</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(event) => applyDateRange(startDate, event.target.value)}
                  aria-label="Attendance end date"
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
            <label className="relative sm:col-span-2 xl:col-span-1">
              <span className="sr-only">Search member, registration ID, or RFID UID</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ds-text-muted)]" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Name, registration ID, RFID UID"
                className="ds-control pl-9"
              />
            </label>
            <label>
              <span className="sr-only">Filter by role</span>
              <select
                value={roleFilter}
                onChange={(event) => {
                  setRoleFilter(event.target.value as MemberRole | "all");
                  setPage(1);
                }}
                className="ds-control"
              >
                <option value="all">All roles</option>
                <option value="student">Student</option>
                <option value="faculty">Faculty</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Filter by attendance status</span>
              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as StatusFilter);
                  setPage(1);
                }}
                className="ds-control"
              >
                <option value="all">All statuses</option>
                <option value="inside">Currently inside</option>
                <option value="checked_out">Checked out</option>
                <option value="entry_missing">Entry missing</option>
                <option value="review">Needs review</option>
              </select>
            </label>
            <label className="relative">
              <span className="sr-only">Sort attendance records</span>
              <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ds-text-muted)]" aria-hidden="true" />
              <select
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value as SortOption);
                  setPage(1);
                }}
                className="ds-control pl-8"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="member">Member name</option>
                <option value="duration">Longest duration</option>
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
        ) : loading ? (
          <div className="space-y-3 rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-4" aria-label="Loading attendance records">
            <Skeleton className="h-8 w-full" />
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Attendance records could not be loaded"
            description={error}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No attendance records found"
            description="Try a different date range, search term, role, or status filter."
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)]">
              <table className="ds-table min-w-[1000px]">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Registration ID</th>
                    <th>Role</th>
                    <th>Check-in time</th>
                    <th>Check-out time</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((session) => {
                    const status = getStatus(session, today);
                    return (
                      <tr key={session.session_id}>
                        <td className="font-medium text-[var(--ds-text)]">{session.full_name}</td>
                        <td className="font-mono text-xs">{session.reg_no}</td>
                        <td>{formatMemberRole(session.role)}</td>
                        <td className="font-mono text-xs tabular-nums">
                          {formatISTTime(session.check_in_at)}
                        </td>
                        <td className="font-mono text-xs tabular-nums">
                          {formatISTTime(session.check_out_at)}
                        </td>
                        <td className="tabular-nums">
                          {isValidCompletedSession(session)
                            ? formatDuration(session.duration_minutes)
                            : "—"}
                        </td>
                        <td>
                          <Badge variant={status.tone}>{status.label}</Badge>
                        </td>
                        <td>
                          <Button size="sm" onClick={() => openRecord(session)}>
                            Review
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                Showing {Math.min((page - 1) * PAGE_SIZE + 1, filtered.length)}–
                {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} sessions
              </p>
              <div className="flex items-center justify-end gap-2">
                <Button
                  size="sm"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page <= 1}
                >
                  Previous
                </Button>
                <span className="min-w-20 text-center text-xs text-[var(--ds-text-muted)]">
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

        <Dialog
          open={selected !== null}
          title="Attendance record details"
          description={selected ? `${selected.full_name} · ${selected.reg_no} · ${selected.attendance_date}` : undefined}
          onClose={() => setSelected(null)}
          className="max-w-3xl"
        >
          {selected && (
            <div className="space-y-5">
              {detailLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-28 w-full" />
                </div>
              ) : (
                <>
                  <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--ds-text-muted)]">
                      Member information
                    </h3>
                    {memberError ? (
                      <ErrorState title="Member details unavailable" description={memberError} className="min-h-24" />
                    ) : memberDetails ? (
                      <dl className="grid gap-x-6 gap-y-3 rounded-md border border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] p-3 text-xs sm:grid-cols-2">
                        <div><dt className="text-[var(--ds-text-muted)]">Name</dt><dd className="mt-1 text-[var(--ds-text)]">{memberDetails.full_name}</dd></div>
                        <div><dt className="text-[var(--ds-text-muted)]">Registration ID</dt><dd className="mt-1 font-mono text-[var(--ds-text)]">{memberDetails.reg_no}</dd></div>
                        <div><dt className="text-[var(--ds-text-muted)]">Role</dt><dd className="mt-1 text-[var(--ds-text)]">{formatMemberRole(memberDetails.role)}</dd></div>
                        <div><dt className="text-[var(--ds-text-muted)]">RFID UID</dt><dd className="mt-1 break-all font-mono text-[var(--ds-text)]">{memberDetails.rfid_uid || "Not assigned"}</dd></div>
                        <div><dt className="text-[var(--ds-text-muted)]">Email</dt><dd className="mt-1 break-all text-[var(--ds-text)]">{memberDetails.email || "Not provided"}</dd></div>
                        <div><dt className="text-[var(--ds-text-muted)]">Phone</dt><dd className="mt-1 text-[var(--ds-text)]">{memberDetails.phone || "Not provided"}</dd></div>
                        <div><dt className="text-[var(--ds-text-muted)]">Department / section</dt><dd className="mt-1 text-[var(--ds-text)]">{memberDetails.department}{memberDetails.section ? ` · ${memberDetails.section}` : ""}</dd></div>
                        <div><dt className="text-[var(--ds-text-muted)]">Access</dt><dd className="mt-1 text-[var(--ds-text)]">{memberDetails.is_active ? "Active" : "Revoked"}</dd></div>
                      </dl>
                    ) : (
                      <p className="text-xs text-[var(--ds-text-muted)]">Member profile not found.</p>
                    )}
                  </section>

                  <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--ds-text-muted)]">
                      Session
                    </h3>
                    <dl className="grid gap-x-6 gap-y-3 rounded-md border border-[var(--ds-border)] p-3 text-xs sm:grid-cols-2">
                      <div><dt className="text-[var(--ds-text-muted)]">Entry timestamp</dt><dd className="mt-1 font-mono text-[var(--ds-text)]">{formatISTDateTime(selected.check_in_at) || "Not recorded"}</dd></div>
                      <div><dt className="text-[var(--ds-text-muted)]">Exit timestamp</dt><dd className="mt-1 font-mono text-[var(--ds-text)]">{formatISTDateTime(selected.check_out_at) || "Not recorded"}</dd></div>
                      <div><dt className="text-[var(--ds-text-muted)]">Total duration</dt><dd className="mt-1 text-[var(--ds-text)]">{isValidCompletedSession(selected) ? formatDuration(selected.duration_minutes) : "Incomplete / unavailable"}</dd></div>
                      <div><dt className="text-[var(--ds-text-muted)]">Session status</dt><dd className="mt-1 text-[var(--ds-text)]">{getStatus(selected, today).label}</dd></div>
                    </dl>
                  </section>

                  <section>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ds-text-muted)]">
                        Associated scanner events
                      </h3>
                      <span className="text-[11px] text-[var(--ds-text-muted)]">
                        Device identifier is not stored in the event source
                      </span>
                    </div>
                    {eventsError ? (
                      <ErrorState title="Scanner events unavailable" description={eventsError} className="min-h-24" />
                    ) : associatedEvents.length === 0 ? (
                      <p className="rounded-md border border-[var(--ds-border)] p-3 text-xs text-[var(--ds-text-muted)]">
                        No linked scanner events were found for this session.
                      </p>
                    ) : (
                      <div className="overflow-x-auto rounded-md border border-[var(--ds-border)]">
                        <table className="ds-table min-w-[620px]">
                          <thead><tr><th>Timestamp</th><th>RFID UID</th><th>Event</th><th>Processing</th></tr></thead>
                          <tbody>
                            {associatedEvents.map((event) => (
                              <tr key={event.event_id}>
                                <td className="font-mono text-xs">{formatISTDateTime(event.scanned_at)} IST</td>
                                <td className="font-mono text-xs">{event.rfid_uid}</td>
                                <td>{event.direction === "IN" ? "Entry" : "Exit"}</td>
                                <td>{relatedDuplicateIds.has(event.event_id) ? "Potential repeat — review" : event.members ? "Recorded · member matched" : "Recorded · no member linked"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section>
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--ds-text-muted)]">
                      <Clock3 className="h-3.5 w-3.5" />
                      Anomalies and review notes
                    </h3>
                    {anomalies.length === 0 && !eventsError ? (
                      <p className="rounded-md border border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] p-3 text-xs text-[var(--ds-text-muted)]">
                        No anomalies were identified from the available session and event data.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 rounded-md border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-200">
                        {anomalies.map((anomaly) => <li key={anomaly}>• {anomaly}</li>)}
                        {eventsError && (
                          <li>• Scanner event anomalies could not be evaluated because event data was unavailable.</li>
                        )}
                      </ul>
                    )}
                    <p className="mt-2 text-[11px] leading-4 text-[var(--ds-text-muted)]">
                      No attendance correction controls are provided because the current backend does not expose a correction audit trail.
                    </p>
                  </section>
                </>
              )}
            </div>
          )}
        </Dialog>
      </div>
    </div>
  );
}
