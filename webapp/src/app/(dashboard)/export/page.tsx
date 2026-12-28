"use client";

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Member, MemberRole, PairedSession, RawTapLog } from "@/lib/types";
import {
  formatDuration,
  formatISTTime,
  getLast7DaysRangeIST,
  getThisMonthRangeIST,
  getTodayIST,
  istDayEndUTC,
  istDayStartUTC,
} from "@/lib/date";
import {
  ExportFormat,
  exportMembersCsv,
  exportRawLogsCsv,
  exportSessionsCsv,
  sessionStatusLabel,
} from "@/lib/export";
import { ReportsAnalytics } from "./ReportsAnalytics";

type DatasetType = "sessions" | "raw" | "members";
type DateMode = "single" | "range";
type RoleFilter = "all" | MemberRole;

const PREDEFINED_EXPORT_EMAILS = [
  "isdlab@srmist.edu.in",
  "sowmiyab@srmist.edu.in",
  "poovamme@srmist.edu.in",
  "idaserab@srmist.edu.in",
  "aswathyc1@srmist.edu.in",
  "vidhyalm1@srmist.edu.in",
  "sangeetn1@srmist.edu.in",
  "hm3673@srmist.edu.in",
];

const PAGE_SIZE = 1000;

async function fetchExportData(params: {
  dataset: DatasetType;
  dateMode: DateMode;
  singleDate: string;
  startDate: string;
  endDate: string;
  filterMembersByDate: boolean;
  roleFilter: RoleFilter;
}): Promise<{
  sessions?: PairedSession[];
  rawLogs?: RawTapLog[];
  members?: Member[];
  error?: string;
}> {
  const effectiveStart = params.dateMode === "single" ? params.singleDate : params.startDate;
  const effectiveEnd = params.dateMode === "single" ? params.singleDate : params.endDate;

  if (params.dataset === "sessions") {
    const allRows: PairedSession[] = [];
    let from = 0;
    while (true) {
      let query = supabase
        .from("paired_attendance_sessions")
        .select("*")
        .gte("attendance_date", effectiveStart)
        .lte("attendance_date", effectiveEnd)
        .order("attendance_date", { ascending: false })
        .order("check_in_at", { ascending: false, nullsFirst: false })
        .range(from, from + PAGE_SIZE - 1);

      if (params.roleFilter !== "all") {
        query = query.eq("role", params.roleFilter);
      }

      const { data, error } = await query;
      if (error) return { error: error.message };
      const batch = (data as PairedSession[]) || [];
      allRows.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
    return { sessions: allRows };
  }

  if (params.dataset === "raw") {
    const startUTC = istDayStartUTC(effectiveStart);
    const endUTC = istDayEndUTC(effectiveEnd);
    const allRows: RawTapLog[] = [];
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from("attendance_logs")
        .select("event_id, rfid_uid, direction, scanned_at, members(full_name, reg_no, role)")
        .gte("scanned_at", startUTC)
        .lte("scanned_at", endUTC)
        .order("scanned_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      if (error) return { error: error.message };
      const batch = (data as unknown as RawTapLog[]) || [];
      allRows.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }

    const filtered =
      params.roleFilter === "all"
        ? allRows
        : allRows.filter((row) => row.members?.role === params.roleFilter);

    return { rawLogs: filtered };
  }

  // Registered Lab Members
  const allRows: Member[] = [];
  let from = 0;
  while (true) {
    let query = supabase
      .from("members")
      .select("*")
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (params.filterMembersByDate) {
      query = query
        .gte("created_at", istDayStartUTC(effectiveStart))
        .lte("created_at", istDayEndUTC(effectiveEnd));
    }

    if (params.roleFilter !== "all") {
      query = query.eq("role", params.roleFilter);
    }

    const { data, error } = await query;
    if (error) return { error: error.message };
    const batch = (data as Member[]) || [];
    allRows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return { members: allRows };
}

export default function ExportPage() {
  const [dataset, setDataset] = useState<DatasetType>("sessions");
  const [dateMode, setDateMode] = useState<DateMode>("single");
  const [todayIST, setTodayIST] = useState<string>("");
  const [singleDate, setSingleDate] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [filterMembersByDate, setFilterMembersByDate] = useState(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [format, setFormat] = useState<ExportFormat>("csv");

  const [sessions, setSessions] = useState<PairedSession[]>([]);
  const [rawLogs, setRawLogs] = useState<RawTapLog[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [emailAddress, setEmailAddress] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailResult, setEmailResult] = useState<{ message: string; error: boolean } | null>(null);

  useEffect(() => {
    const today = getTodayIST();
    startTransition(() => {
      setTodayIST(today);
      setSingleDate((prev) => prev || today);
      setStartDate((prev) => prev || today);
      setEndDate((prev) => prev || today);
    });
  }, []);

  const isDateReady =
    dateMode === "single" ? Boolean(singleDate) : Boolean(startDate && endDate);

  const isInvalidRange =
    dateMode === "range" && Boolean(startDate && endDate && startDate > endDate);

  const applyResult = useCallback(
    (res: {
      sessions?: PairedSession[];
      rawLogs?: RawTapLog[];
      members?: Member[];
      error?: string;
    }) => {
      if (res.error) {
        setError(res.error);
        setSessions([]);
        setRawLogs([]);
        setMembers([]);
      } else {
        setError(null);
      }
      if (res.sessions !== undefined) setSessions(res.sessions);
      if (res.rawLogs !== undefined) setRawLogs(res.rawLogs);
      if (res.members !== undefined) setMembers(res.members);
      setLoading(false);
    },
    []
  );

  useEffect(() => {
    if (!isDateReady) return;
    if (isInvalidRange) {
      startTransition(() => {
        setError("Start date cannot be after end date.");
        setLoading(false);
      });
      return;
    }

    let cancelled = false;
    startTransition(() => {
      setLoading(true);
      setError(null);
    });

    fetchExportData({
      dataset,
      dateMode,
      singleDate,
      startDate,
      endDate,
      filterMembersByDate,
      roleFilter,
    }).then((res) => {
      if (!cancelled) applyResult(res);
    }).catch((loadError: unknown) => {
      if (!cancelled) {
        applyResult({
          error: loadError instanceof Error ? loadError.message : "Could not load export data.",
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    dataset,
    dateMode,
    singleDate,
    startDate,
    endDate,
    filterMembersByDate,
    roleFilter,
    isDateReady,
    isInvalidRange,
    applyResult,
  ]);

  function applyPreset(preset: "today" | "last7" | "month") {
    if (dataset === "members") {
      setFilterMembersByDate(true);
    }
    if (preset === "today") {
      const today = getTodayIST();
      setDateMode("single");
      setSingleDate(today);
      setStartDate(today);
      setEndDate(today);
    } else if (preset === "last7") {
      const range = getLast7DaysRangeIST();
      setDateMode("range");
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    } else {
      const range = getThisMonthRangeIST();
      setDateMode("range");
      setStartDate(range.startDate);
      setEndDate(range.endDate);
    }
  }

  const recordCount = useMemo(() => {
    if (dataset === "sessions") return sessions.length;
    if (dataset === "raw") return rawLogs.length;
    return members.length;
  }, [dataset, sessions.length, rawLogs.length, members.length]);

  const filename = useMemo(() => {
    const datasetSlug =
      dataset === "sessions"
        ? "sessions"
        : dataset === "raw"
        ? "raw-events"
        : "members";

    let dateSlug = todayIST || "date";
    if (dataset === "members" && !filterMembersByDate) {
      dateSlug = "all";
    } else if (dateMode === "single") {
      dateSlug = singleDate || todayIST || "date";
    } else {
      dateSlug = `${startDate}-to-${endDate}`;
    }

    return `isdlab-attendance-${datasetSlug}-${dateSlug}.csv`;
  }, [dataset, dateMode, singleDate, startDate, endDate, filterMembersByDate, todayIST]);

  function handleDownload() {
    if (loading || Boolean(error) || isInvalidRange || recordCount === 0) return;
    if (dataset === "sessions") {
      exportSessionsCsv(sessions, filename, format);
    } else if (dataset === "raw") {
      exportRawLogsCsv(rawLogs, filename, format);
    } else {
      exportMembersCsv(members, filename, format);
    }
  }

  function addExportEmail(email: string) {
    const currentEmails = emailAddress
      .split(",")
      .map((address) => address.trim())
      .filter(Boolean);
    if (currentEmails.some((address) => address.toLowerCase() === email.toLowerCase())) {
      return;
    }
    setEmailAddress([...currentEmails, email].join(", "));
    setEmailResult(null);
  }

  async function handleEmailExport(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || Boolean(error) || isInvalidRange || recordCount === 0) return;

    setSendingEmail(true);
    setEmailResult(null);
    const records = dataset === "sessions" ? sessions : dataset === "raw" ? rawLogs : members;

    try {
      const response = await fetch("/api/email/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          dataset,
          email: emailAddress.trim(),
          filename: filename.replace(/\.csv$/i, ".xlsx"),
          records,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Could not email the Excel report.");
      }
      setEmailResult({ message: `Excel report sent to ${emailAddress.trim()}.`, error: false });
    } catch (emailError) {
      setEmailResult({
        message:
          emailError instanceof Error
            ? emailError.message
            : "Could not email the Excel report.",
        error: true,
      });
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleRefresh() {
    if (!isDateReady || isInvalidRange) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchExportData({
        dataset,
        dateMode,
        singleDate,
        startDate,
        endDate,
        filterMembersByDate,
        roleFilter,
      });
      applyResult(res);
    } catch (loadError: unknown) {
      applyResult({
        error: loadError instanceof Error ? loadError.message : "Could not refresh export data.",
      });
    }
  }

  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1440px] space-y-7">
        <header className="border-b border-[var(--ds-border)] pb-5">
          <p className="text-sm text-[var(--ds-text-secondary)]">
            Attendance trends, anomaly review, member history and export delivery.
          </p>
        </header>

        <ReportsAnalytics />

        <section>
          <h2 className="ds-heading text-lg">Exports &amp; email delivery</h2>
          <p className="mt-1 text-sm text-[var(--ds-text-secondary)]">
            Download or email the existing attendance, scanner-event and member datasets.
          </p>
        </section>

        {/* Export Configuration Card */}
        <section className="space-y-6 rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-4 sm:p-6">
          {/* Dataset Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              1. Dataset
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: "sessions" as const,
                  title: "Check-In / Check-Out Sessions",
                  desc: "Paired entry, exit & durations",
                },
                {
                  id: "raw" as const,
                  title: "Raw Scanner Events",
                  desc: "Every individual RFID tap",
                },
                {
                  id: "members" as const,
                  title: "Registered Lab Members",
                  desc: "Directory, roles & card UIDs",
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDataset(opt.id)}
                  className={`text-left p-3.5 rounded-xl border transition ${
                    dataset === opt.id
                      ? "bg-emerald-500/10 border-emerald-500/50 text-zinc-900 dark:text-zinc-100"
                      : "bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700"
                  }`}
                >
                  <div className="font-semibold text-sm">{opt.title}</div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Date Selection Mode & Presets */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                2. Date Selection (IST • Asia/Kolkata)
              </label>

              {dataset === "members" && (
                <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterMembersByDate}
                    onChange={(e) => setFilterMembersByDate(e.target.checked)}
                    className="rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 focus:ring-emerald-500"
                  />
                  Filter by registration date
                </label>
              )}
            </div>

            <div
              className={`space-y-3 ${
                dataset === "members" && !filterMembersByDate
                  ? "opacity-50 pointer-events-none"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Single vs Range */}
                <div className="inline-flex bg-zinc-100 dark:bg-zinc-950 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setDateMode("single")}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                      dateMode === "single"
                        ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    Single Date
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateMode("range")}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                      dateMode === "range"
                        ? "bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs"
                        : "text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    Date Range
                  </button>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset("today")}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("last7")}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition"
                  >
                    Last 7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("month")}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition"
                  >
                    This Month
                  </button>
                </div>
              </div>

              {dateMode === "single" ? (
                <div className="max-w-xs">
                  <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    aria-label="Single export date"
                    value={singleDate}
                    onChange={(e) => setSingleDate(e.target.value)}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
                  <div>
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      aria-label="Export start date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      aria-label="Export end date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Role Filter & Format */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="role-filter"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
              >
                3. Role Filter (Optional)
              </label>
              <select
                id="role-filter"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              >
                <option value="all">All Roles</option>
                <option value="student">Student</option>
                <option value="admin">Admin</option>
                <option value="faculty">Faculty</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="format-select"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
              >
                4. File Format
              </label>
              <select
                id="format-select"
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              >
                <option value="csv">CSV (.csv)</option>
                <option value="excel">Excel-compatible CSV (.csv with BOM)</option>
              </select>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Preview Count & Download Action */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {loading
                  ? "Querying Supabase records..."
                  : `${recordCount} matching ${recordCount === 1 ? "record" : "records"} ready`}
              </div>
              <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 break-all">
                {filename}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading || isInvalidRange}
                className="px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-medium text-zinc-700 dark:text-zinc-200 transition disabled:opacity-50"
              >
                Refresh Count
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={loading || Boolean(error) || isInvalidRange || recordCount === 0}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download Export
              </button>
            </div>
          </div>
          <form
            onSubmit={handleEmailExport}
            className="flex flex-col sm:flex-row sm:items-end gap-3 border-t border-zinc-200 dark:border-zinc-800 pt-4"
          >
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="export-email"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-400"
              >
                Email this Excel report
              </label>
              <input
                id="export-email"
                type="email"
                multiple
                required
                value={emailAddress}
                onChange={(event) => setEmailAddress(event.target.value)}
                placeholder="name@example.com, another@example.com"
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
              <div className="space-y-1">
                <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                  Quick add:
                </span>
                <div className="flex flex-wrap gap-2">
                  {PREDEFINED_EXPORT_EMAILS.map((address) => (
                    <button
                      key={address}
                      type="button"
                      onClick={() => addExportEmail(address)}
                      disabled={sendingEmail}
                      className="rounded-full border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
                    >
                      {address}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || Boolean(error) || isInvalidRange || recordCount === 0 || sendingEmail}
              className="px-5 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sendingEmail ? "Sending..." : "Send Excel by email"}
            </button>
            {emailResult && (
              <p
                role={emailResult.error ? "alert" : "status"}
                className={`text-sm ${emailResult.error ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}
              >
                {emailResult.message}
              </p>
            )}
          </form>
        </section>

        {/* Compact Preview Table (first 10 rows) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Preview {recordCount > 10 ? `(Showing first 10 of ${recordCount})` : `(${recordCount})`}
            </h2>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 overflow-x-auto shadow-xs">
            {dataset === "sessions" && (
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Date</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Member</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Reg / ID No</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Role</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Check-In</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Check-Out</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Duration</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-zinc-500">
                        Loading preview...
                      </td>
                    </tr>
                  ) : sessions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-zinc-500">
                        No matching sessions for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    sessions.slice(0, 10).map((s) => (
                      <tr key={s.session_id}>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">{s.attendance_date}</td>
                        <td className="py-2.5 px-4 font-medium whitespace-nowrap">{s.full_name}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{s.reg_no}</td>
                        <td className="py-2.5 px-4 capitalize whitespace-nowrap">{s.role}</td>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">{formatISTTime(s.check_in_at)}</td>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">{formatISTTime(s.check_out_at)}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{formatDuration(s.duration_minutes)}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{sessionStatusLabel(s.session_status)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {dataset === "raw" && (
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Member</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Reg / ID No</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Role</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Scanner</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Card UID</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Time (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-500">
                        Loading preview...
                      </td>
                    </tr>
                  ) : rawLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-500">
                        No matching scanner events for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    rawLogs.slice(0, 10).map((log) => (
                      <tr key={log.event_id}>
                        <td className="py-2.5 px-4 font-medium whitespace-nowrap">
                          {log.members?.full_name ?? "Unknown"}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{log.members?.reg_no ?? "—"}</td>
                        <td className="py-2.5 px-4 capitalize whitespace-nowrap">{log.members?.role ?? "—"}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {log.direction === "IN" ? "CHECK IN" : "CHECK OUT"}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">{log.rfid_uid}</td>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                          {formatISTTime(log.scanned_at)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {dataset === "members" && (
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Name</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Reg / ID No</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Role</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">RFID UID</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-zinc-500">
                        Loading preview...
                      </td>
                    </tr>
                  ) : members.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-zinc-500">
                        No matching members for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    members.slice(0, 10).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 px-4 font-medium whitespace-nowrap">{m.full_name}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{m.reg_no}</td>
                        <td className="py-2.5 px-4 capitalize whitespace-nowrap">{m.role}</td>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                          {m.rfid_uid ?? "Unassigned"}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {m.is_active ? "Active" : "Revoked"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
