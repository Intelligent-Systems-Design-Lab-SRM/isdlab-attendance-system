import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { sendBrevoEmail } from "@/lib/brevo";
import {
  formatDuration,
  formatISTDateTime,
  getStudentYear,
} from "@/lib/date";
import { sessionStatusLabel } from "@/lib/export";
import { Member, PairedSession, RawTapLog } from "@/lib/types";

type SpreadsheetCell = string | number;
type ExportDataset = "sessions" | "raw" | "members";

const ISD_LAB_LOGO_URL =
  "https://res.cloudinary.com/dm3azwr4x/image/upload/fl_preserve_transparency/v1776830097/isd_lab_logo_bg_removed_xwnjxn_vhxqye.jpg?_s=public-apps";

const DATASET_LABELS: Record<ExportDataset, string> = {
  sessions: "Check-In / Check-Out Sessions",
  raw: "Raw Scanner Events",
  members: "Registered Lab Members",
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildExportEmailHtml(params: {
  datasetLabel: string;
  filename: string;
  recordCount: number;
  generatedAtIST: string;
}): string {
  const safeDataset = escapeHtml(params.datasetLabel);
  const safeFilename = escapeHtml(params.filename);
  const safeTimestamp = escapeHtml(params.generatedAtIST);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your ISD Lab Attendance Export</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f4f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:16px;overflow:hidden;">
          
          <!-- Dark Brand Header -->
          <tr>
            <td style="background-color:#09090b;padding:28px 32px;border-bottom:3px solid #10b981;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td width="52" valign="middle">
                    <div style="width:44px;height:44px;border-radius:10px;background-color:#18181b;border:1px solid #27272a;text-align:center;line-height:44px;overflow:hidden;">
                      <img src="${ISD_LAB_LOGO_URL}" alt="ISD Lab Logo" width="36" height="36" style="display:inline-block;vertical-align:middle;border:0;outline:none;text-decoration:none;max-width:36px;max-height:36px;" />
                    </div>
                  </td>
                  <td valign="middle" style="padding-left:14px;">
                    <div style="font-size:17px;font-weight:700;color:#fafafa;letter-spacing:-0.01em;line-height:1.25;">
                      ISD Lab Attendance
                    </div>
                    <div style="font-size:12px;color:#a1a1aa;margin-top:2px;">
                      ISD Research Laboratory &bull; SRMIST
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#064e3b;border:1px solid #047857;color:#6ee7b7;font-size:11px;font-weight:600;letter-spacing:0.02em;">
                      XLSX Report
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:32px 32px 24px 32px;">
              <h1 style="margin:0 0 10px 0;font-size:20px;font-weight:700;color:#18181b;letter-spacing:-0.01em;">
                Your attendance export is ready
              </h1>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#52525b;">
                We have generated your requested <strong>ISD Lab Attendance</strong> report and attached it to this email as a formatted Microsoft Excel workbook (<code>.xlsx</code>).
              </p>

              <!-- Export Metadata Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafafa;border:1px solid #e4e4e7;border-radius:12px;margin-bottom:24px;">
                <tr>
                  <td style="padding:16px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:13px;">
                      <tr>
                        <td style="padding:5px 0;color:#71717a;width:36%;">Dataset</td>
                        <td style="padding:5px 0;color:#18181b;font-weight:600;text-align:right;">${safeDataset}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#71717a;border-top:1px solid #f4f4f5;">Records Exported</td>
                        <td style="padding:5px 0;color:#059669;font-weight:600;text-align:right;border-top:1px solid #f4f4f5;">${params.recordCount.toLocaleString("en-IN")} ${params.recordCount === 1 ? "row" : "rows"}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#71717a;border-top:1px solid #f4f4f5;">Attached File</td>
                        <td style="padding:5px 0;color:#18181b;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;text-align:right;border-top:1px solid #f4f4f5;word-break:break-all;">${safeFilename}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#71717a;border-top:1px solid #f4f4f5;">Generated (IST)</td>
                        <td style="padding:5px 0;color:#3f3f46;text-align:right;border-top:1px solid #f4f4f5;">${safeTimestamp}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Support Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;">
                <tr>
                  <td style="padding:14px 16px;font-size:13px;line-height:1.5;color:#065f46;">
                    <strong>Need help or spotted a discrepancy?</strong><br />
                    Reach out to your lab heads or email us at
                    <a href="mailto:isdlab@srmist.edu.in" style="color:#047857;font-weight:600;text-decoration:underline;">isdlab@srmist.edu.in</a>.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 32px 24px 32px;background-color:#fafafa;border-top:1px solid #e4e4e7;text-align:center;">
              <p style="margin:0;font-size:12px;color:#71717a;line-height:1.5;">
                ISD Lab Internal Tool &bull; <a href="https://attendance.islab.in" style="color:#52525b;text-decoration:none;font-weight:500;">attendance.islab.in</a>
              </p>
              <p style="margin:4px 0 0 0;font-size:11px;color:#a1a1aa;">
                Built by <a href="https://harshilmalhotra.in" style="color:#71717a;text-decoration:underline;">Harshil Malhotra</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMember(value: unknown): value is Member {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.reg_no === "string" &&
    typeof value.full_name === "string" &&
    isMemberRole(value.role) &&
    (value.email === null || typeof value.email === "string") &&
    (value.phone === null || typeof value.phone === "string") &&
    (value.rfid_uid === null || typeof value.rfid_uid === "string") &&
    typeof value.is_active === "boolean" &&
    typeof value.created_at === "string"
  );
}

function isPairedSession(value: unknown): value is PairedSession {
  if (!isRecord(value)) return false;
  return (
    typeof value.session_id === "string" &&
    typeof value.full_name === "string" &&
    typeof value.reg_no === "string" &&
    isMemberRole(value.role) &&
    typeof value.rfid_uid === "string" &&
    typeof value.attendance_date === "string" &&
    (value.check_in_at === null || typeof value.check_in_at === "string") &&
    (value.check_out_at === null || typeof value.check_out_at === "string") &&
    (value.duration_minutes === null || typeof value.duration_minutes === "number") &&
    ["INSIDE", "COMPLETED", "MISSED_ENTRY"].includes(String(value.session_status))
  );
}

function isRawTapLog(value: unknown): value is RawTapLog {
  if (!isRecord(value)) return false;
  const member = value.members;
  const validMember =
    member === null ||
    (isRecord(member) &&
      typeof member.full_name === "string" &&
      typeof member.reg_no === "string" &&
      isMemberRole(member.role));
  return (
    typeof value.event_id === "string" &&
    typeof value.rfid_uid === "string" &&
    (value.direction === "IN" || value.direction === "OUT") &&
    typeof value.scanned_at === "string" &&
    validMember
  );
}

function safeCell(value: SpreadsheetCell): SpreadsheetCell {
  return typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function isMemberRole(value: unknown): value is Member["role"] {
  return value === "student" || value === "admin" || value === "faculty";
}

function getSessionRows(sessions: PairedSession[]): {
  headers: string[];
  rows: SpreadsheetCell[][];
} {
  return {
    headers: [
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
    ],
    rows: sessions.map((session) =>
      [
        session.session_id,
        session.full_name,
        session.reg_no,
        session.role,
        session.rfid_uid,
        session.attendance_date,
        formatISTDateTime(session.check_in_at),
        formatISTDateTime(session.check_out_at),
        formatDuration(session.duration_minutes),
        session.duration_minutes ?? "",
        sessionStatusLabel(session.session_status),
      ].map((value) => safeCell(value))
    ),
  };
}

function getRawLogRows(logs: RawTapLog[]): {
  headers: string[];
  rows: SpreadsheetCell[][];
} {
  return {
    headers: [
      "Event ID",
      "Member Name",
      "Reg / ID No",
      "Role",
      "Direction",
      "Card UID",
      "Scanned At (IST)",
    ],
    rows: logs.map((log) =>
      [
        log.event_id,
        log.members?.full_name ?? "Unknown",
        log.members?.reg_no ?? "",
        log.members?.role ?? "",
        log.direction === "IN" ? "CHECK IN" : "CHECK OUT",
        log.rfid_uid,
        formatISTDateTime(log.scanned_at),
      ].map((value) => safeCell(value))
    ),
  };
}

function getMemberRows(members: Member[]): {
  headers: string[];
  rows: SpreadsheetCell[][];
} {
  return {
    headers: [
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
    ],
    rows: members.map((member) =>
      [
        member.id,
        member.full_name,
        member.reg_no,
        member.role,
        member.email ?? "",
        member.phone ?? "",
        member.section ?? "",
        member.department ?? "",
        member.role === "student" ? getStudentYear(member.reg_no) ?? "" : "",
        member.rfid_uid ?? "Unassigned",
        member.is_active ? "Active" : "Revoked",
        formatISTDateTime(member.created_at),
      ].map((value) => safeCell(value))
    ),
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const { dataset, email, filename, records } = body;
  const recipients =
    typeof email === "string"
      ? [...new Set(email.split(",").map((address) => address.trim()).filter(Boolean))]
      : [];
  if (
    (dataset !== "sessions" && dataset !== "raw" && dataset !== "members") ||
    recipients.length === 0 ||
    recipients.length > 50 ||
    recipients.some((address) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) ||
    typeof filename !== "string" ||
    !Array.isArray(records) ||
    records.length === 0 ||
    records.length > 10_000
  ) {
    return NextResponse.json({ error: "Invalid export details." }, { status: 400 });
  }

  let spreadsheet: { headers: string[]; rows: SpreadsheetCell[][] };
  if (dataset === "sessions") {
    const sessions = records.filter(isPairedSession);
    if (sessions.length !== records.length) {
      return NextResponse.json({ error: "Export contains invalid records." }, { status: 400 });
    }
    spreadsheet = getSessionRows(sessions);
  } else if (dataset === "raw") {
    const logs = records.filter(isRawTapLog);
    if (logs.length !== records.length) {
      return NextResponse.json({ error: "Export contains invalid records." }, { status: 400 });
    }
    spreadsheet = getRawLogRows(logs);
  } else {
    const members = records.filter(isMember);
    if (members.length !== records.length) {
      return NextResponse.json({ error: "Export contains invalid records." }, { status: 400 });
    }
    spreadsheet = getMemberRows(members);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ISD Lab Attendance System";
  const worksheet = workbook.addWorksheet("Attendance Export");
  worksheet.addRow(spreadsheet.headers.map((header) => safeCell(header)));
  worksheet.getRow(1).font = { bold: true };
  spreadsheet.rows.forEach((row) => worksheet.addRow(row));
  worksheet.views = [{ state: "frozen", ySplit: 1 }];
  spreadsheet.headers.forEach((header, index) => {
    const width = spreadsheet.rows.reduce(
      (maximum, row) => Math.max(maximum, String(row[index] ?? "").length),
      header.length
    );
    worksheet.getColumn(index + 1).width = Math.min(width + 2, 40);
  });

  const file = Buffer.from(await workbook.xlsx.writeBuffer());
  if (file.byteLength > 4 * 1024 * 1024) {
    return NextResponse.json(
      { error: "This Excel file is too large to email. Narrow the date range or filters and try again." },
      { status: 413 }
    );
  }

  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/\.csv$/i, ".xlsx");
  const datasetLabel = DATASET_LABELS[dataset];
  const generatedAtIST = formatISTDateTime(new Date().toISOString());

  try {
    await sendBrevoEmail({
      to: recipients.map((address) => ({ email: address })),
      subject: `Your ISD Lab Attendance Export — ${datasetLabel}`,
      htmlContent: buildExportEmailHtml({
        datasetLabel,
        filename: safeFilename,
        recordCount: spreadsheet.rows.length,
        generatedAtIST,
      }),
      textContent: [
        "ISD Lab Attendance — Report Export",
        "",
        "Your requested ISD Lab Attendance export is attached as an Excel workbook (.xlsx).",
        "",
        `Dataset: ${datasetLabel}`,
        `Records Exported: ${spreadsheet.rows.length}`,
        `Attached File: ${safeFilename}`,
        `Generated (IST): ${generatedAtIST}`,
        "",
        "For any issues, contact your lab heads or email isdlab@srmist.edu.in.",
        "",
        "ISD Lab Internal Tool • attendance.islab.in",
      ].join("\n"),
      attachment: [{ name: safeFilename, content: file.toString("base64") }],
    });
    return NextResponse.json({ sent: true });
  } catch (error) {
    console.error("Failed to email attendance export:", error);
    return NextResponse.json(
      { error: "The Excel report could not be emailed. Check the Brevo configuration and try again." },
      { status: 502 }
    );
  }
}