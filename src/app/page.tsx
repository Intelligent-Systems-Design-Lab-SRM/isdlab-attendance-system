"use client";

import { startTransition, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { MemberRole, PairedSession, RawTapLog } from "@/lib/types";

const ROLE_BADGE: Record<MemberRole, string> = {
  faculty: "bg-purple-500/15 text-purple-300 border border-purple-500/30",
  admin: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
  member: "bg-sky-500/15 text-sky-300 border border-sky-500/30",
};

function formatIST(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDuration(mins: number | null) {
  if (mins === null || mins === undefined) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function getTodayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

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
  const startUTC = new Date(`${selectedDate}T00:00:00+05:30`).toISOString();
  const endUTC = new Date(`${selectedDate}T23:59:59.999+05:30`).toISOString();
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

  return (
    <main className="min-h-screen p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">ISD Lab Attendance</h1>
            <p className="text-sm text-zinc-400">
              attendance.isdlab.in • Dual-Scanner Entry &amp; Exit Tracking
            </p>
          </div>
          <div className="flex items-center gap-3">
            {isToday && viewMode === "sessions" && (
              <span className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
                ● {insideCount} Inside Lab Now
              </span>
            )}
            <Link
              href="/members"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-medium transition"
            >
              + Add / Manage Members
            </Link>
          </div>
        </header>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2 bg-zinc-900 p-1 rounded-lg border border-zinc-800">
            <button
              onClick={() => setViewMode("sessions")}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition ${
                viewMode === "sessions" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              Check-In / Check-Out Sessions
            </button>
            <button
              onClick={() => setViewMode("raw")}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition ${
                viewMode === "raw" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              Raw Scanner Events
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const today = getTodayIST();
                setTodayIST(today);
                setSelectedDate(today);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                isToday
                  ? "bg-zinc-800 border-zinc-700 text-white"
                  : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white"
              }`}
            >
              Today
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm"
            />
            <button
              onClick={loadData}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-sm"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Data Table */}
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 overflow-x-auto">
          {viewMode === "sessions" ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-900 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Reg / ID No</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Check-In (IST)</th>
                  <th className="py-3 px-4">Check-Out (IST)</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-zinc-500">
                      Loading attendance sessions...
                    </td>
                  </tr>
                ) : sessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-zinc-500">
                      No sessions found for {selectedDate}.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.session_id} className="hover:bg-zinc-900/80">
                      <td className="py-3 px-4 font-medium">{s.full_name}</td>
                      <td className="py-3 px-4 text-zinc-300">{s.reg_no}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs capitalize ${ROLE_BADGE[s.role]}`}
                        >
                          {s.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-emerald-300 font-mono text-xs">
                        {formatIST(s.check_in_at)}
                      </td>
                      <td className="py-3 px-4 text-amber-300 font-mono text-xs">
                        {formatIST(s.check_out_at)}
                      </td>
                      <td className="py-3 px-4 text-zinc-300">
                        {formatDuration(s.duration_minutes)}
                      </td>
                      <td className="py-3 px-4">
                        {s.session_status === "INSIDE" && (
                          <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/15 text-emerald-300">
                            Inside Lab
                          </span>
                        )}
                        {s.session_status === "COMPLETED" && (
                          <span className="px-2 py-0.5 rounded text-xs bg-zinc-800 text-zinc-300">
                            Checked Out
                          </span>
                        )}
                        {s.session_status === "MISSED_ENTRY" && (
                          <span className="px-2 py-0.5 rounded text-xs bg-red-500/15 text-red-300">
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
              <thead className="bg-zinc-900 text-zinc-400 border-b border-zinc-800">
                <tr>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Reg / ID No</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Scanner</th>
                  <th className="py-3 px-4">Card UID</th>
                  <th className="py-3 px-4">Time (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-500">
                      Loading raw taps...
                    </td>
                  </tr>
                ) : rawLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-500">
                      No raw scans recorded for {selectedDate}.
                    </td>
                  </tr>
                ) : (
                  rawLogs.map((log) => (
                    <tr key={log.event_id} className="hover:bg-zinc-900/80">
                      <td className="py-3 px-4 font-medium">
                        {log.members?.full_name ?? "Unknown"}
                      </td>
                      <td className="py-3 px-4 text-zinc-300">{log.members?.reg_no ?? "—"}</td>
                      <td className="py-3 px-4">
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
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold ${
                            log.direction === "IN"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {log.direction === "IN" ? "CHECK IN" : "CHECK OUT"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-zinc-400">{log.rfid_uid}</td>
                      <td className="py-3 px-4 font-mono text-xs text-zinc-300">
                        {formatIST(log.scanned_at)}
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