export type MemberRole = "member" | "admin" | "faculty";

export type Member = {
  id: string;
  reg_no: string;
  full_name: string;
  role: MemberRole;
  email: string | null;
  phone: string | null;
  rfid_uid: string | null;
  is_active: boolean;
  created_at: string;
};

export type PairedSession = {
  session_id: string;
  member_id: string;
  full_name: string;
  reg_no: string;
  role: MemberRole;
  rfid_uid: string;
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  duration_minutes: number | null;
  session_status: "INSIDE" | "COMPLETED" | "MISSED_ENTRY";
};

export type RawTapLog = {
  event_id: string;
  rfid_uid: string;
  direction: "IN" | "OUT";
  scanned_at: string;
  members: {
    full_name: string;
    reg_no: string;
    role: MemberRole;
  } | null;
};