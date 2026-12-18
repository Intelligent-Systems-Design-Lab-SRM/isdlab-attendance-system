"use client";

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { MemberRole, PairedSession, RawTapLog } from "@/lib/types";
import {
  formatDuration,
  formatISTTime,
  getTodayIST,
  istDayEndUTC,
  istDayStartUTC,
} from "@/lib/date";
import {
  exportRawLogsCsv,
  exportSessionsCsv,
  sessionStatusLabel,
} from "@/lib/export";
import { PiUpdateControl } from "@/components/PiUpdateControl";
import { DeviceLiveStatus } from "@/components/DeviceLiveStatus";

const ROLE_BADGE: Record<MemberRole, string> = {
  faculty:
    "bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30",
  admin:
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30",
  student:
    "bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30",
};

async function fetchAttendanceData(
  viewMode: "sessions" | "raw",
  selectedDate: string
): Promise<{ sessions?: PairedSession[]; rawLogs?: RawTapLog[] }> {
  if (viewMode === "sessions") {
    const { data } = await supabase
      .from("paired_attendance_sessions")
      .select("*")
      .eq("attendance_date", selectedDate)
      .order("check_in_at", { ascending: false, nullsFirst: false });
    return { sessions: (data as PairedSession[]) || [] };
  }

  // IST day bounds converted to UTC query range
  const startUTC = istDayStartUTC(selectedDate);
  const endUTC = istDayEndUTC(selectedDate);
  const { data } = await supabase
    .from("attendance_logs")
    .select("event_id, rfid_uid, direction, scanned_at, members(full_name, reg_no, role)")
    .gte("scanned_at", startUTC)
    .lte("scanned_at", endUTC)
    .order("scanned_at", { ascending: false });
  return { rawLogs: (data as unknown as RawTapLog[]) || [] };
}

export default function AttendanceDashboard() {
  const [viewMode, setViewMode] = useState<"sessions" | "raw">("sessions");
  const [todayIST, setTodayIST] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [sessions, setSessions] = useState<PairedSession[]>([]);
  const [rawLogs, setRawLogs] = useState<RawTapLog[]>([]);
  const [sessionsSearch, setSessionsSearch] = useState("");
  const [rawSearch, setRawSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const today = getTodayIST();
    startTransition(() => {
      setTodayIST(today);
      setSelectedDate((prev) => prev || today);
    });
  }, []);

  const applyFetchedData = useCallback(
    (result: { sessions?: PairedSession[]; rawLogs?: RawTapLog[] }) => {
      if (result.sessions !== undefined) setSessions(result.sessions);
      if (result.rawLogs !== undefined) setRawLogs(result.rawLogs);
      setLoading(false);
    },
    []
  );

  const loadData = useCallback(async () => {
    if (!selectedDate) return;
    setLoading(true);
    const result = await fetchAttendanceData(viewMode, selectedDate);
    applyFetchedData(result);
  }, [viewMode, selectedDate, applyFetchedData]);

  useEffect(() => {
    if (!selectedDate) return;
    let cancelled = false;

    startTransition(() => {
      setLoading(true);
    });

    fetchAttendanceData(viewMode, selectedDate).then((result) => {
      if (!cancelled) {
        applyFetchedData(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [viewMode, selectedDate, applyFetchedData]);

  const insideCount = sessions.filter((s) => s.session_status === "INSIDE").length;
  const isToday = todayIST !== "" && selectedDate === todayIST;

  const filteredSessions = useMemo(() => {
    const q = sessionsSearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => {
      const statusText = sessionStatusLabel(s.session_status).toLowerCase();
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.reg_no.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.session_status.toLowerCase().includes(q) ||
        statusText.includes(q) ||
        (s.rfid_uid ?? "").toLowerCase().includes(q)
      );
    });
  }, [sessions, sessionsSearch]);

  const filteredRawLogs = useMemo(() => {
    const q = rawSearch.trim().toLowerCase();
    if (!q) return rawLogs;
    return rawLogs.filter((log) => {
      const name = (log.members?.full_name ?? "Unknown").toLowerCase();
      const regNo = (log.members?.reg_no ?? "").toLowerCase();
      const role = (log.members?.role ?? "").toLowerCase();
      const directionLabel = log.direction === "IN" ? "check in" : "check out";
      return (
        name.includes(q) ||
        regNo.includes(q) ||
        role.includes(q) ||
        log.direction.toLowerCase().includes(q) ||
        directionLabel.includes(q) ||
        (log.rfid_uid ?? "").toLowerCase().includes(q)
      );
    });
  }, [rawLogs, rawSearch]);

  function handleQuickExport() {
    const dateSuffix = selectedDate || getTodayIST();
    if (viewMode === "sessions") {
      exportSessionsCsv(
        filteredSessions,
        `isdlab-attendance-sessions-${dateSuffix}.csv`
      );
    } else {
      exportRawLogsCsv(
        filteredRawLogs,
        `isdlab-attendance-raw-events-${dateSuffix}.csv`
      );
    }
  }

  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Page Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Attendance Dashboard
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              attendance.isdlabsrm.in • Dual-Scanner Entry &amp; Exit Tracking
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {isToday && viewMode === "sessions" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {insideCount} Inside Lab Now
              </span>
            )}
            <DeviceLiveStatus compact />
            <PiUpdateControl />
          </div>
        </header>

        {/* Controls Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-col sm:flex-row gap-1.5 bg-zinc-100 dark:bg-zinc-900 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setViewMode("sessions")}
              className={`px-4 py-2 sm:py-1.5 rounded-md text-sm font-medium transition text-center ${
                viewMode === "sessions"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              Check-In / Check-Out Sessions
            </button>
            <button
              type="button"
              onClick={() => setViewMode("raw")}
              className={`px-4 py-2 sm:py-1.5 rounded-md text-sm font-medium transition text-center ${
                viewMode === "raw"
                  ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                  : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              Raw Scanner Events
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => {
                const today = getTodayIST();
                setTodayIST(today);
                setSelectedDate(today);
              }}
              className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium border transition ${
                isToday
                  ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-800 dark:border-zinc-700 dark:text-white"
                  : "bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-800 text-zinc-700 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              }`}
            >
              Today
            </button>
            <input
              type="date"
              aria-label="Filter attendance by date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="flex-1 sm:flex-none min-w-0 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm text-zinc-700 dark:text-zinc-200 transition"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Table Search + Quick Export Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <svg
              className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
            </svg>
            {viewMode === "sessions" ? (
              <input
                type="search"
                aria-label="Search Check-In / Check-Out Sessions"
                placeholder="Search sessions by name, ID, role, status, or UID..."
                value={sessionsSearch}
                onChange={(e) => setSessionsSearch(e.target.value)}
                className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            ) : (
              <input
                type="search"
                aria-label="Search Raw Scanner Events"
                placeholder="Search raw events by name, ID, role, scanner, or UID..."
                value={rawSearch}
                onChange={(e) => setRawSearch(e.target.value)}
                className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
              {viewMode === "sessions"
                ? `${filteredSessions.length} of ${sessions.length} sessions`
                : `${filteredRawLogs.length} of ${rawLogs.length} events`}
            </span>
            <button
              type="button"
              onClick={handleQuickExport}
              disabled={
                loading ||
                (viewMode === "sessions"
                  ? filteredSessions.length === 0
                  : filteredRawLogs.length === 0)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Export CSV
            </button>
          </div>
        </div>

        {/* Data Table */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 overflow-x-auto shadow-xs">
          {viewMode === "sessions" ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Member</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Reg / ID No</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Role</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Check-In (IST)</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Check-Out (IST)</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Duration</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-zinc-500 dark:text-zinc-500">
                      Loading attendance sessions...
                    </td>
                  </tr>
                ) : filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-zinc-500 dark:text-zinc-500">
                      {sessions.length === 0
                        ? `No sessions found for ${selectedDate}.`
                        : "No sessions match your search."}
                    </td>
                  </tr>
                ) : (
                  filteredSessions.map((s) => (
                    <tr
                      key={s.session_id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-900/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {s.full_name}
                      </td>
                      <td className="py-3 px-4 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {s.reg_no}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-xs capitalize ${ROLE_BADGE[s.role]}`}
                        >
                          {s.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-emerald-700 dark:text-emerald-300 font-mono text-xs whitespace-nowrap">
                        {formatISTTime(s.check_in_at)}
                      </td>
                      <td className="py-3 px-4 text-amber-700 dark:text-amber-300 font-mono text-xs whitespace-nowrap">
                        {formatISTTime(s.check_out_at)}
                      </td>
                      <td className="py-3 px-4 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatDuration(s.duration_minutes)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {s.session_status === "INSIDE" && (
                          <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                            Inside Lab
                          </span>
                        )}
                        {s.session_status === "COMPLETED" && (
                          <span className="px-2 py-0.5 rounded text-xs bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                            Checked Out
                          </span>
                        )}
                        {s.session_status === "MISSED_ENTRY" && (
                          <span className="px-2 py-0.5 rounded text-xs bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/25">
                            Exit Only (No Entry)
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Member</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Reg / ID No</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Role</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Scanner</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Card UID</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Time (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-500 dark:text-zinc-500">
                      Loading raw taps...
                    </td>
                  </tr>
                ) : filteredRawLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-500 dark:text-zinc-500">
                      {rawLogs.length === 0
                        ? `No raw scans recorded for ${selectedDate}.`
                        : "No raw events match your search."}
                    </td>
                  </tr>
                ) : (
                  filteredRawLogs.map((log) => (
                    <tr
                      key={log.event_id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-900/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {log.members?.full_name ?? "Unknown"}
                      </td>
                      <td className="py-3 px-4 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {log.members?.reg_no ?? "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {log.members?.role ? (
                          <span
                            className={`px-2 py-0.5 rounded text-xs capitalize ${
                              ROLE_BADGE[log.members.role]
                            }`}
                          >
                            {log.members.role}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold ${
                            log.direction === "IN"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {log.direction === "IN" ? "CHECK IN" : "CHECK OUT"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {log.rfid_uid}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatISTTime(log.scanned_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}
