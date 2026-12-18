import { formatDuration, formatISTDateTime, getStudentYear } from "@/lib/date";
import { Member, PairedSession, RawTapLog } from "@/lib/types";

export type ExportFormat = "csv" | "excel";

function sanitizeCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  // Prevent CSV formula injection in Excel/Sheets while preserving normal values
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
  format: ExportFormat = "csv"
): string {
  const lineEnding = format === "excel" ? "\r\n" : "\n";
  const lines = [
    headers.map((h) => sanitizeCell(h)).join(","),
    ...rows.map((row) => row.map((cell) => sanitizeCell(cell)).join(",")),
  ];
  const body = lines.join(lineEnding);
  return format === "excel" ? `\uFEFF${body}` : body;
}

export function triggerCsvDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function sessionStatusLabel(status: PairedSession["session_status"]): string {
  switch (status) {
    case "INSIDE":
      return "Inside Lab";
    case "COMPLETED":
      return "Checked Out";
    case "MISSED_ENTRY":
      return "Exit Only (No Entry)";
    default:
      return status;
  }
}

export function exportSessionsCsv(
  sessions: PairedSession[],
  filename: string,
  format: ExportFormat = "csv"
): void {
  const headers = [
    "Session ID",
    "Member Name",
    "Reg / ID No",
    "Role",
    "Card UID",
    "Attendance Date (IST)",
    "Check-In (IST)",
    "Check-Out (IST)",
    "Duration",
    "Duration (Minutes)",
    "Status",
  ];
  const rows = sessions.map((s) => [
    s.session_id,
    s.full_name,
    s.reg_no,
    s.role,
    s.rfid_uid,
    s.attendance_date,
    formatISTDateTime(s.check_in_at),
    formatISTDateTime(s.check_out_at),
    formatDuration(s.duration_minutes),
    s.duration_minutes ?? "",
    sessionStatusLabel(s.session_status),
  ]);
  triggerCsvDownload(filename, buildCsvContent(headers, rows, format));
}

export function exportRawLogsCsv(
  logs: RawTapLog[],
  filename: string,
  format: ExportFormat = "csv"
): void {
  const headers = [
    "Event ID",
    "Member Name",
    "Reg / ID No",
    "Role",
    "Direction",
    "Card UID",
    "Scanned At (IST)",
  ];
  const rows = logs.map((log) => [
    log.event_id,
    log.members?.full_name ?? "Unknown",
    log.members?.reg_no ?? "",
    log.members?.role ?? "",
    log.direction === "IN" ? "CHECK IN" : "CHECK OUT",
    log.rfid_uid,
    formatISTDateTime(log.scanned_at),
  ]);
  triggerCsvDownload(filename, buildCsvContent(headers, rows, format));
}

export function exportMembersCsv(
  members: Member[],
  filename: string,
  format: ExportFormat = "csv"
): void {
  const headers = [
    "Member ID",
    "Full Name",
    "Reg / ID No",
    "Member Type",
    "Email",
    "Phone",
    "Section",
    "Department",
    "Year of Study",
    "RFID UID",
    "Access Status",
    "Registered At (IST)",
  ];
  const rows = members.map((m) => [
    m.id,
    m.full_name,
    m.reg_no,
    m.role,
    m.email ?? "",
    m.phone ?? "",
    m.section ?? "",
    m.department ?? "",
    m.role === "student" ? getStudentYear(m.reg_no) ?? "" : "",
    m.rfid_uid ?? "Unassigned",
    m.is_active ? "Active" : "Revoked",
    formatISTDateTime(m.created_at),
  ]);
  triggerCsvDownload(filename, buildCsvContent(headers, rows, format));
}
