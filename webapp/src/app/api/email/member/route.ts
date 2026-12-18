import { NextResponse } from "next/server";
import { sendBrevoEmail } from "@/lib/brevo";
import { formatISTDateTime } from "@/lib/date";
import { Member, MemberRole } from "@/lib/types";

type NotificationKind = "pending" | "welcome";
type NotificationMember = Omit<Member, "email"> & { email: string };

const ISD_LAB_LOGO_URL =
  "https://res.cloudinary.com/dm3azwr4x/image/upload/fl_preserve_transparency/v1776830097/isd_lab_logo_bg_removed_xwnjxn_vhxqye.jpg?_s=public-apps";

const ROLE_LABELS: Record<MemberRole, string> = {
  student: "Student",
  admin: "Admin",
  faculty: "Faculty",
};

function isMemberRole(value: unknown): value is MemberRole {
  return value === "student" || value === "admin" || value === "faculty";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMember(value: unknown): value is NotificationMember {
  if (!isRecord(value)) return false;
  const member = value;
  return (
    typeof member.id === "string" &&
    typeof member.full_name === "string" &&
    typeof member.reg_no === "string" &&
    isMemberRole(member.role) &&
    typeof member.email === "string" &&
    /^[^\s@]+@srmist\.edu\.in$/i.test(member.email) &&
    (member.phone === null || typeof member.phone === "string") &&
    (member.rfid_uid === null || typeof member.rfid_uid === "string") &&
    typeof member.is_active === "boolean" &&
    typeof member.created_at === "string"
  );
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function buildMemberEmailHtml(params: {
  kind: NotificationKind;
  heading: string;
  instruction: string;
  details: Array<[string, string]>;
  isActive: boolean;
  hasCard: boolean;
}): string {
  const isPending = params.kind === "pending";

  const accentBorder = isPending ? "#f59e0b" : "#10b981";
  const badgeBg = isPending ? "#451a03" : "#064e3b";
  const badgeBorder = isPending ? "#b45309" : "#047857";
  const badgeColor = isPending ? "#fcd34d" : "#6ee7b7";
  const badgeText = isPending ? "Action Required" : "Registered";

  const calloutBg = isPending ? "#fffbeb" : "#ecfdf5";
  const calloutBorder = isPending ? "#fde68a" : "#a7f3d0";
  const calloutColor = isPending ? "#92400e" : "#065f46";
  const calloutTitle = isPending
    ? "Complete Your RFID Card Tap"
    : "Mandatory Lab Entry & Exit Policy";

  const detailRowsHtml = params.details
    .map(([label, value], index) => {
      const borderTop = index === 0 ? "" : "border-top:1px solid #f4f4f5;";
      let valueStyle = "color:#18181b;font-weight:500;";

      if (label === "RFID UID") {
        valueStyle = params.hasCard
          ? "color:#059669;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-weight:600;"
          : "color:#d97706;font-weight:600;";
      } else if (label === "Access Status") {
        valueStyle = params.isActive
          ? "color:#059669;font-weight:600;"
          : "color:#dc2626;font-weight:600;";
      } else if (label === "Registration No") {
        valueStyle =
          "color:#18181b;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-weight:600;";
      }

      return `<tr>
        <td style="padding:7px 0;color:#71717a;width:38%;${borderTop}">${escapeHtml(label)}</td>
        <td style="padding:7px 0;text-align:right;word-break:break-word;${valueStyle}${borderTop}">${escapeHtml(value)}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f4f5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:16px;overflow:hidden;">

          <!-- Dark Brand Header -->
          <tr>
            <td style="background-color:#09090b;padding:28px 32px;border-bottom:3px solid ${accentBorder};">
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
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${badgeBg};border:1px solid ${badgeBorder};color:${badgeColor};font-size:11px;font-weight:600;letter-spacing:0.02em;white-space:nowrap;">
                      ${badgeText}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:32px 32px 24px 32px;">
              <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:700;color:#18181b;letter-spacing:-0.01em;">
                ${escapeHtml(params.heading)}
              </h1>

              <!-- Policy / Action Callout Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${calloutBg};border:1px solid ${calloutBorder};border-radius:12px;margin-bottom:24px;">
                <tr>
                  <td style="padding:14px 16px;font-size:13px;line-height:1.55;color:${calloutColor};">
                    <div style="font-weight:700;margin-bottom:4px;">${calloutTitle}</div>
                    <div>${escapeHtml(params.instruction)}</div>
                  </td>
                </tr>
              </table>

              <!-- Registered Details Card -->
              <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#71717a;margin-bottom:8px;">
                Your Registered Details
              </div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafafa;border:1px solid #e4e4e7;border-radius:12px;margin-bottom:24px;">
                <tr>
                  <td style="padding:12px 20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-size:13px;">
                      ${detailRowsHtml}
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Support Note -->
              <p style="margin:0;font-size:13px;line-height:1.55;color:#52525b;">
                For any issues or card replacements, contact your lab heads or email
                <a href="mailto:isdlab@srmist.edu.in" style="color:#047857;font-weight:600;text-decoration:underline;">isdlab@srmist.edu.in</a>.
              </p>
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

  if (
    (body.kind !== "pending" && body.kind !== "welcome") ||
    !isMember(body.member)
  ) {
    return NextResponse.json({ error: "Invalid member notification details." }, { status: 400 });
  }

  const member = body.member;
  const kind: NotificationKind = body.kind;

  const subject =
    kind === "pending"
      ? "Action required: Complete your ISD Lab tag registration"
      : "Welcome to ISD Lab — RFID attendance registration complete";

  const heading =
    kind === "pending"
      ? `Hi ${member.full_name}, complete your tag registration`
      : `Welcome to ISD Lab, ${member.full_name}`;

  const cardUid = member.rfid_uid || "Not registered";
  const registeredAtIST = formatISTDateTime(member.created_at) || member.created_at;

  const attendanceInstruction =
    kind === "pending"
      ? "Please tap your SRM ID card at the lab enrollment scanner to complete tag registration. Card registration is required for attendance and lab access. Failure to complete registration may result in access restrictions or further action under lab policy."
      : "Your ID card is now registered. Tap it on the scanner when entering and leaving the lab; this is mandatory for attendance and lab access. Failure to do so may result in access restrictions or further action under lab policy.";

  const details: Array<[string, string]> = [
    ["Name", member.full_name],
    ["Registration No", member.reg_no],
    ["RFID UID", cardUid],
    ["Role", ROLE_LABELS[member.role]],
    ["Email", member.email],
    ["Phone", member.phone || "Not provided"],
    ["Access Status", member.is_active ? "Active" : "Revoked"],
    ["Registered (IST)", registeredAtIST],
  ];

  const textDetails = details.map(([label, value]) => `${label}: ${value}`).join("\n");

  const htmlContent = buildMemberEmailHtml({
    kind,
    heading,
    instruction: attendanceInstruction,
    details,
    isActive: member.is_active,
    hasCard: Boolean(member.rfid_uid),
  });

  try {
    await sendBrevoEmail({
      to: [{ email: member.email, name: member.full_name }],
      subject,
      htmlContent,
      textContent: [
        heading,
        "",
        attendanceInstruction,
        "",
        "Your registered details:",
        textDetails,
        "",
        "For any issues, contact your lab heads or email isdlab@srmist.edu.in.",
        "",
        "ISD Lab Internal Tool • attendance.islab.in",
      ].join("\n"),
    });
    return NextResponse.json({ sent: true });
  } catch (error) {
    console.error("Failed to send member notification email:", error);
    return NextResponse.json(
      { error: "The member email could not be sent. Check the Brevo configuration and try again." },
      { status: 502 }
    );
  }
}