import { supabase } from "@/lib/supabase";
import { istDayEndUTC, istDayStartUTC } from "@/lib/date";
import type { MemberRole, PairedSession, RawTapLog } from "@/lib/types";

const QUERY_PAGE_SIZE = 1000;

export type ScannerEvent = RawTapLog & {
  member_id: string | null;
};

export type AttendanceMemberDetails = {
  full_name: string;
  reg_no: string;
  role: MemberRole;
  email: string | null;
  phone: string | null;
  department: string;
  section: string | null;
  rfid_uid: string | null;
  is_active: boolean;
};

export async function fetchAttendanceSessions(
  startDate: string,
  endDate: string
): Promise<PairedSession[]> {
  const rows: PairedSession[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("paired_attendance_sessions")
      .select("*")
      .gte("attendance_date", startDate)
      .lte("attendance_date", endDate)
      .order("attendance_date", { ascending: false })
      .order("check_in_at", { ascending: false, nullsFirst: false })
      .range(from, from + QUERY_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);

    const batch = (data ?? []) as PairedSession[];
    rows.push(...batch);
    if (batch.length < QUERY_PAGE_SIZE) return rows;
    from += QUERY_PAGE_SIZE;
  }
}

export async function fetchScannerEvents(
  startDate: string,
  endDate: string
): Promise<ScannerEvent[]> {
  const rows: ScannerEvent[] = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("attendance_logs")
      .select("event_id, member_id, rfid_uid, direction, scanned_at, members(full_name, reg_no, role)")
      .gte("scanned_at", istDayStartUTC(startDate))
      .lte("scanned_at", istDayEndUTC(endDate))
      .order("scanned_at", { ascending: false })
      .range(from, from + QUERY_PAGE_SIZE - 1);
    if (error) throw new Error(error.message);

    const batch = (data ?? []) as unknown as ScannerEvent[];
    rows.push(...batch);
    if (batch.length < QUERY_PAGE_SIZE) return rows;
    from += QUERY_PAGE_SIZE;
  }
}

export async function fetchAttendanceMember(
  memberId: string
): Promise<AttendanceMemberDetails | null> {
  const { data, error } = await supabase
    .from("members")
    .select("full_name,reg_no,role,email,phone,department,section,rfid_uid,is_active")
    .eq("id", memberId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as AttendanceMemberDetails | null;
}

export function isValidTimestamp(value: string | null): value is string {
  return value !== null && Number.isFinite(Date.parse(value));
}

export function isValidCompletedSession(
  session: PairedSession
): session is PairedSession & {
  check_in_at: string;
  check_out_at: string;
  duration_minutes: number;
} {
  return (
    Boolean(session.member_id.trim()) &&
    session.session_status === "COMPLETED" &&
    isValidTimestamp(session.check_in_at) &&
    isValidTimestamp(session.check_out_at) &&
    Date.parse(session.check_out_at) >= Date.parse(session.check_in_at) &&
    Date.parse(session.check_out_at) <= Date.now() &&
    typeof session.duration_minutes === "number" &&
    Number.isFinite(session.duration_minutes) &&
    session.duration_minutes >= 0
  );
}

export function isValidInsideSession(session: PairedSession): boolean {
  return (
    Boolean(session.member_id.trim()) &&
    session.session_status === "INSIDE" &&
    isValidTimestamp(session.check_in_at) &&
    Date.parse(session.check_in_at) <= Date.now() &&
    session.check_out_at === null
  );
}

export function isEntryMissingSession(session: PairedSession): boolean {
  return (
    Boolean(session.member_id.trim()) &&
    session.session_status === "MISSED_ENTRY" &&
    session.check_in_at === null &&
    isValidTimestamp(session.check_out_at) &&
    Date.parse(session.check_out_at) <= Date.now()
  );
}

export function getSessionAnomalies(
  session: PairedSession,
  events: ScannerEvent[]
): string[] {
  const anomalies: string[] = [];
  const checkInAt = isValidTimestamp(session.check_in_at) ? session.check_in_at : null;
  const checkOutAt = isValidTimestamp(session.check_out_at) ? session.check_out_at : null;

  if (isEntryMissingSession(session)) {
    anomalies.push("Exit recorded without a matching entry.");
  } else if (isValidInsideSession(session)) {
    anomalies.push("Entry recorded without a matching exit.");
  } else if (session.session_status === "INSIDE") {
    anomalies.push("Active session has inconsistent entry or exit timestamps.");
  } else if (session.session_status === "MISSED_ENTRY") {
    anomalies.push("Exit-without-entry status has inconsistent timestamps.");
  } else if (session.session_status === "COMPLETED" && (!checkInAt || !checkOutAt)) {
    anomalies.push("Completed status is missing a valid entry or exit timestamp.");
  }

  if (!session.member_id.trim()) {
    anomalies.push("The attendance session has no valid member reference.");
  }
  if (session.check_in_at !== null && !checkInAt) {
    anomalies.push("Entry timestamp is invalid.");
  }
  if (session.check_out_at !== null && !checkOutAt) {
    anomalies.push("Exit timestamp is invalid.");
  }
  if (
    checkInAt &&
    checkOutAt &&
    Date.parse(checkOutAt) < Date.parse(checkInAt)
  ) {
    anomalies.push("Exit timestamp precedes entry timestamp.");
  }
  if (
    (checkInAt && Date.parse(checkInAt) > Date.now()) ||
    (checkOutAt && Date.parse(checkOutAt) > Date.now())
  ) {
    anomalies.push("One or more session timestamps are in the future.");
  }
  if (session.session_status === "COMPLETED" && session.duration_minutes === null) {
    anomalies.push("Completed session has no recorded duration.");
  }
  if (
    session.duration_minutes !== null &&
    (!Number.isFinite(session.duration_minutes) || session.duration_minutes < 0)
  ) {
    anomalies.push("Recorded duration is invalid.");
  }
  if (events.some((event) => !event.members)) {
    anomalies.push("One or more persisted scanner events have no linked member.");
  }
  if (findPotentialDuplicateEventIds(events).size > 0) {
    anomalies.push("Potential duplicate scanner events need review.");
  }

  return anomalies;
}

export function findPotentialDuplicateEventIds(
  events: ScannerEvent[],
  debounceWindowMs = 4_000
): Set<string> {
  const ordered = [...events].sort(
    (left, right) => Date.parse(left.scanned_at) - Date.parse(right.scanned_at)
  );
  const duplicates = new Set<string>();

  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    const elapsed = Date.parse(current.scanned_at) - Date.parse(previous.scanned_at);
    if (
      previous.rfid_uid === current.rfid_uid &&
      previous.direction === current.direction &&
      elapsed >= 0 &&
      elapsed <= debounceWindowMs
    ) {
      duplicates.add(previous.event_id);
      duplicates.add(current.event_id);
    }
  }

  return duplicates;
}

export function findSessionForEvent(
  event: ScannerEvent,
  sessions: PairedSession[]
): PairedSession | null {
  if (!event.member_id || !isValidTimestamp(event.scanned_at)) return null;
  const eventTime = Date.parse(event.scanned_at);

  return (
    sessions.find((session) => {
      if (session.member_id !== event.member_id) return false;
      if (
        event.direction === "IN" &&
        isValidTimestamp(session.check_in_at) &&
        Date.parse(session.check_in_at) === eventTime
      ) {
        return true;
      }
      if (
        event.direction === "OUT" &&
        isValidTimestamp(session.check_out_at) &&
        Date.parse(session.check_out_at) === eventTime
      ) {
        return true;
      }
      const checkInTime = isValidTimestamp(session.check_in_at)
        ? Date.parse(session.check_in_at)
        : null;
      const checkOutTime = isValidTimestamp(session.check_out_at)
        ? Date.parse(session.check_out_at)
        : null;
      if (checkInTime === null) {
        return (
          event.direction === "OUT" &&
          checkOutTime !== null &&
          Math.abs(eventTime - checkOutTime) <= 4_000
        );
      }
      const afterEntry = eventTime >= checkInTime;
      const beforeExit = checkOutTime === null || eventTime <= checkOutTime;
      const repeatedEntry =
        event.direction === "IN" &&
        eventTime < checkInTime &&
        checkInTime - eventTime <= 4_000;
      const repeatedExit =
        event.direction === "OUT" &&
        checkOutTime !== null &&
        eventTime > checkOutTime &&
        eventTime - checkOutTime <= 4_000;
      return (afterEntry && beforeExit) || repeatedEntry || repeatedExit;
    }) ?? null
  );
}
