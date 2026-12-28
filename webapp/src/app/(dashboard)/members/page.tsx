"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpDown,
  Search,
  UserRound,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Member, MemberRole, PairedSession } from "@/lib/types";
import {
  formatDuration,
  formatISTDateTime,
  getStudentYear,
  getTodayIST,
  shiftDateString,
} from "@/lib/date";
import { exportMembersCsv } from "@/lib/export";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Skeleton,
} from "@/components/ui";

type RoleFilter = MemberRole | "all";
type RfidFilter = "all" | "assigned" | "unassigned";
type SortOption = "recent" | "name" | "registration" | "activity";
type MemberActivityRow = Pick<
  PairedSession,
  "member_id" | "session_status" | "check_in_at" | "check_out_at" | "duration_minutes"
>;
type MemberActivity = { entries: number; lastEntryAt: string | null };

const PAGE_SIZE = 20;
const DEPARTMENTS = [
  {
    group: "Computing & IT",
    departments: [
      "Computing Technologies",
      "Computational Intelligence",
      "Networking & Communications",
      "Data Science & Business Systems",
    ],
  },
  {
    group: "Mechanical & Core Engineering",
    departments: ["Mechanical", "Automobile", "Aerospace", "Mechatronics", "Civil"],
  },
  {
    group: "Electrical & Electronics",
    departments: [
      "Electrical & Electronics",
      "Electronics & Communication",
      "Electronics & Instrumentation",
    ],
  },
  {
    group: "Bio & Chemical Sciences",
    departments: ["Biotechnology", "Biomedical", "Genetic Engineering", "Food & Chemical"],
  },
  {
    group: "Architecture & Foundational Sciences",
    departments: [
      "Architecture & Interior Design",
      "Physics & Nanotechnology",
      "Chemistry",
      "Mathematics",
      "English",
      "Language, Culture & Society",
    ],
  },
];

type MemberDraft = {
  full_name: string;
  reg_no: string;
  role: MemberRole;
  email: string;
  phone: string;
  section: string;
  department: string;
  rfid_uid: string;
  is_active: boolean;
};

const FIELD_CLASS = "ds-control";

async function fetchMembersList(): Promise<Member[]> {
  const { data, error } = await supabase
    .from("members")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Member[]) ?? [];
}

function isValidMemberVisit(session: MemberActivityRow): boolean {
  if (!session.member_id || !session.check_in_at) return false;
  const checkIn = Date.parse(session.check_in_at);
  if (!Number.isFinite(checkIn) || checkIn > Date.now()) return false;

  if (session.session_status === "INSIDE") {
    return session.check_out_at === null;
  }
  if (session.session_status !== "COMPLETED" || !session.check_out_at) return false;
  const checkOut = Date.parse(session.check_out_at);
  return (
    Number.isFinite(checkOut) &&
    checkOut >= checkIn &&
    checkOut <= Date.now() &&
    typeof session.duration_minutes === "number" &&
    Number.isFinite(session.duration_minutes) &&
    session.duration_minutes >= 0
  );
}

async function fetchMemberActivity(): Promise<Record<string, MemberActivity>> {
  const today = getTodayIST();
  const startDate = shiftDateString(today, -29);
  const visits = new Map<string, MemberActivity>();
  const pageSize = 1000;
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from("paired_attendance_sessions")
      .select("member_id,session_status,check_in_at,check_out_at,duration_minutes")
      .gte("attendance_date", startDate)
      .lte("attendance_date", today)
      .order("attendance_date", { ascending: false })
      .order("check_in_at", { ascending: false, nullsFirst: false })
      .range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as MemberActivityRow[];
    for (const row of rows) {
      if (!isValidMemberVisit(row) || !row.check_in_at) continue;
      const current = visits.get(row.member_id) ?? { entries: 0, lastEntryAt: null };
      current.entries += 1;
      if (
        !current.lastEntryAt ||
        Date.parse(row.check_in_at) > Date.parse(current.lastEntryAt)
      ) {
        current.lastEntryAt = row.check_in_at;
      }
      visits.set(row.member_id, current);
    }

    if (rows.length < pageSize) {
      return Object.fromEntries(visits.entries());
    }
    from += pageSize;
  }
}

async function fetchMemberAttendanceHistory(memberId: string): Promise<PairedSession[]> {
  const { data, error } = await supabase
    .from("paired_attendance_sessions")
    .select("session_id,member_id,full_name,reg_no,role,rfid_uid,attendance_date,check_in_at,check_out_at,duration_minutes,session_status")
    .eq("member_id", memberId)
    .order("attendance_date", { ascending: false })
    .order("check_in_at", { ascending: false, nullsFirst: false })
    .limit(10);
  if (error) throw new Error(error.message);
  return (data ?? []) as PairedSession[];
}

function removeIndiaCountryCode(phone: string): string {
  return phone.replace(/^\s*\+91[\s().-]*/, "").replace(/\s+/g, "");
}

function formatStudentYear(regNo: string): string {
  const year = getStudentYear(regNo);
  if (year === null) return "Unavailable";
  const lastTwoDigits = year % 100;
  const suffix =
    lastTwoDigits >= 11 && lastTwoDigits <= 13
      ? "th"
      : ({ 1: "st", 2: "nd", 3: "rd" }[year % 10] ?? "th");
  return `${year}${suffix} year`;
}

function maskRfidUid(uid: string | null): string {
  if (!uid) return "Not assigned";
  return `••••${uid.slice(-4)}`;
}

export default function MembersPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [membersError, setMembersError] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [rfidFilter, setRfidFilter] = useState<RfidFilter>("all");
  const [sort, setSort] = useState<SortOption>("recent");
  const [page, setPage] = useState(1);
  const [memberActivity, setMemberActivity] = useState<Record<string, MemberActivity>>({});
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [attendanceHistory, setAttendanceHistory] = useState<PairedSession[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [confirmingMember, setConfirmingMember] = useState<Member | null>(null);
  const [updatingAccess, setUpdatingAccess] = useState(false);
  const [accessError, setAccessError] = useState("");

  // Form State
  const [fullName, setFullName] = useState("");
  const [regNo, setRegNo] = useState("");
  const [role, setRole] = useState<MemberRole>("student");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [section, setSection] = useState("");
  const [department, setDepartment] = useState("");
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editDraft, setEditDraft] = useState<MemberDraft | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  // Live Pi Scan Modal State
  const [scanStatus, setScanStatus] = useState<
    "idle" | "waiting" | "completed" | "duplicate_card" | "expired"
  >("idle");
  const [scannedUid, setScannedUid] = useState<string | null>(null);
  const [activeMemberName, setActiveMemberName] = useState("");
  const [emailNotice, setEmailNotice] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const activeScanCancellation = useRef<(() => void) | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setMembersError("");
    try {
      setMembers(await fetchMembersList());
    } catch (loadError) {
      setMembersError(
        loadError instanceof Error ? loadError.message : "Could not load members."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchMembersList()
      .then((data) => {
        if (active) {
          setMembers(data);
          setMembersError("");
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setMembersError(
            loadError instanceof Error ? loadError.message : "Could not load members."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchMemberActivity()
      .then((activity) => {
        if (active) setMemberActivity(activity);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setActivityError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load attendance activity."
          );
        }
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedMember) return;
    let active = true;
    fetchMemberAttendanceHistory(selectedMember.id)
      .then((history) => {
        if (active) setAttendanceHistory(history);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setHistoryError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load member attendance history."
          );
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMember]);

  async function sendMemberNotification(kind: "pending" | "welcome", member: Member) {
    if (!member.email) {
      throw new Error("No email address is saved for this member.");
    }
    const response = await fetch("/api/email/member", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, member }),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      throw new Error(result.error || "Could not send member email.");
    }
  }

  async function triggerPiScan(member: Member) {
    const shouldSendWelcome = !member.rfid_uid;
    let cancelRequested = false;
    activeScanCancellation.current = () => {
      cancelRequested = true;
    };
    setActiveMemberName(member.full_name);
    setScannedUid(null);
    setEmailNotice(null);
    setScanStatus("waiting");

    if (!member.rfid_uid) {
      sendMemberNotification("pending", member)
        .then(() =>
          setEmailNotice({ message: "Pending tag-registration email sent.", error: false })
        )
        .catch((notificationError: unknown) =>
          setEmailNotice({
            message:
              notificationError instanceof Error
                ? notificationError.message
                : "Could not send the pending tag-registration email.",
            error: true,
          })
        );
    }

    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    const { data: session, error } = await supabase
      .from("enrollment_sessions")
      .insert({ member_id: member.id, status: "waiting", expires_at: expiresAt })
      .select()
      .single();

    if (error || !session) {
      activeScanCancellation.current = null;
      alert("Failed to send scan trigger: " + error?.message);
      setScanStatus("idle");
      return;
    }

    if (cancelRequested) {
      const { error: cancelError } = await supabase
        .from("enrollment_sessions")
        .update({ expires_at: new Date().toISOString() })
        .eq("id", session.id)
        .eq("status", "waiting");
      activeScanCancellation.current = null;
      if (cancelError) {
        console.error("Failed to cancel enrollment scan:", cancelError);
        alert("Could not stop the enrollment scan: " + cancelError.message);
      }
      return;
    }

    let scanFinished = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`enroll-${session.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "enrollment_sessions",
          filter: `id=eq.${session.id}`,
        },
        (payload) => {
          const updated = payload.new as { status: string; scanned_uid: string | null };
          if (updated.status === "completed" && !scanFinished) {
            scanFinished = true;
            cleanupRealtimeScan();
            setScannedUid(updated.scanned_uid);
            setScanStatus("completed");
            loadMembers();
            if (shouldSendWelcome) {
              sendMemberNotification("welcome", {
                ...member,
                rfid_uid: updated.scanned_uid,
              })
                .then(() => setEmailNotice({ message: "Welcome email sent.", error: false }))
                .catch((notificationError: unknown) =>
                  setEmailNotice({
                    message:
                      notificationError instanceof Error
                        ? notificationError.message
                        : "Could not send the welcome email.",
                    error: true,
                  })
                );
            }
          } else if (updated.status === "duplicate_card" && !scanFinished) {
            scanFinished = true;
            cleanupRealtimeScan();
            setScannedUid(updated.scanned_uid);
            setScanStatus("duplicate_card");
          }
        }
      )
      .subscribe();

    let cancelActiveScan: (() => void) | null = null;
    function cleanupRealtimeScan() {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (activeScanCancellation.current === cancelActiveScan) {
        activeScanCancellation.current = null;
      }
      void supabase.removeChannel(channel);
    }

    cancelActiveScan = () => {
      if (scanFinished) return;
      scanFinished = true;
      cleanupRealtimeScan();
      void supabase
        .from("enrollment_sessions")
        .update({ expires_at: new Date().toISOString() })
        .eq("id", session.id)
        .eq("status", "waiting")
        .then(({ error: cancelError }) => {
          if (cancelError) {
            console.error("Failed to cancel enrollment scan:", cancelError);
            alert("Could not stop the enrollment scan: " + cancelError.message);
          }
        });
    };
    activeScanCancellation.current = cancelActiveScan;

    timeoutId = setTimeout(() => {
      if (scanFinished) return;
      scanFinished = true;
      cleanupRealtimeScan();
      setScanStatus("expired");
    }, 60_000);
  }

  async function handleCreateAndScan(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@srmist\.edu\.in$/i.test(email.trim())) {
      alert("Use your @srmist.edu.in email address.");
      return;
    }
    const normalizedPhone = removeIndiaCountryCode(phone).trim();
    if (!normalizedPhone) {
      alert("Phone number is required.");
      return;
    }
    if (!department) {
      alert("Department is required for every member.");
      return;
    }
    if (role === "student" && !section.trim()) {
      alert("Section is required for students.");
      return;
    }

    const { data: member, error } = await supabase
      .from("members")
      .upsert(
        {
          reg_no: regNo.trim().toUpperCase(),
          full_name: fullName.trim(),
          role,
          email: email.trim(),
          phone: normalizedPhone,
          section: role === "student" ? section.trim() : null,
          department,
          is_active: true,
        },
        { onConflict: "reg_no" }
      )
      .select()
      .single();

    if (error || !member) {
      alert("Error saving member: " + error?.message);
      return;
    }

    setFullName("");
    setRegNo("");
    setRole("student");
    setEmail("");
    setPhone("");
    setSection("");
    setDepartment("");
    loadMembers();
    await triggerPiScan(member);
  }

  function startEditing(member: Member) {
    setEditingMember(member);
    setEditDraft({
      full_name: member.full_name,
      reg_no: member.reg_no,
      role: member.role,
      email: member.email ?? "",
      phone: member.phone ?? "",
      section: member.section ?? "",
      department: member.department ?? "",
      rfid_uid: member.rfid_uid ?? "",
      is_active: member.is_active,
    });
    setEditError("");
  }

  async function saveMemberEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMember || !editDraft) return;
    if (!editDraft.department.trim()) {
      setEditError("Department is required for every member.");
      return;
    }
    if (editDraft.role === "student" && !editDraft.section.trim()) {
      setEditError("Section is required for students.");
      return;
    }
    if (!/^[^\s@]+@srmist\.edu\.in$/i.test(editDraft.email.trim())) {
      setEditError("Use an @srmist.edu.in email address.");
      return;
    }

    setSavingEdit(true);
    setEditError("");
    const { error } = await supabase
      .from("members")
      .update({
        full_name: editDraft.full_name.trim(),
        reg_no: editDraft.reg_no.trim().toUpperCase(),
        role: editDraft.role,
        email: editDraft.email.trim(),
        phone: removeIndiaCountryCode(editDraft.phone).trim(),
        section: editDraft.role === "student" ? editDraft.section.trim() : null,
        department: editDraft.department.trim(),
        rfid_uid: editDraft.rfid_uid.trim() ? editDraft.rfid_uid.trim().toUpperCase() : null,
        is_active: editDraft.is_active,
      })
      .eq("id", editingMember.id);

    setSavingEdit(false);
    if (error) {
      setEditError(error.message);
      return;
    }
    setEditingMember(null);
    setEditDraft(null);
    await loadMembers();
  }

  async function toggleActive(member: Member) {
    if (updatingAccess) return;
    setUpdatingAccess(true);
    setAccessError("");
    try {
      const { error } = await supabase
        .from("members")
        .update({ is_active: !member.is_active })
        .eq("id", member.id);
      if (error) {
        setAccessError(error.message);
        return;
      }
      setConfirmingMember(null);
      await loadMembers();
    } catch (updateError: unknown) {
      setAccessError(
        updateError instanceof Error ? updateError.message : "Could not update member access."
      );
    } finally {
      setUpdatingAccess(false);
    }
  }

  function changeEdit<K extends keyof MemberDraft>(field: K, value: MemberDraft[K]) {
    setEditDraft((current) => current ? { ...current, [field]: value } : current);
  }

  function openMemberDetails(member: Member) {
    setAttendanceHistory([]);
    setHistoryLoading(true);
    setHistoryError("");
    setSelectedMember(member);
  }

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter((member) => {
        const matchesSearch = !q || (
          member.full_name.toLowerCase().includes(q) ||
          member.reg_no.toLowerCase().includes(q) ||
          member.role.toLowerCase().includes(q) ||
          (member.department ?? "").toLowerCase().includes(q) ||
          (member.section ?? "").toLowerCase().includes(q) ||
          (member.rfid_uid ?? "").toLowerCase().includes(q)
        );
        return (
          matchesSearch &&
          (roleFilter === "all" || member.role === roleFilter) &&
          (rfidFilter === "all" ||
            (rfidFilter === "assigned" ? Boolean(member.rfid_uid) : !member.rfid_uid))
        );
      })
      .sort((left, right) => {
        if (sort === "name") return left.full_name.localeCompare(right.full_name);
        if (sort === "registration") return left.reg_no.localeCompare(right.reg_no);
        if (sort === "activity") {
          return (
            (memberActivity[right.id]?.entries ?? 0) -
            (memberActivity[left.id]?.entries ?? 0)
          );
        }
        return Date.parse(right.created_at) - Date.parse(left.created_at);
      });
  }, [members, search, roleFilter, rfidFilter, sort, memberActivity]);

  const pageCount = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const visibleMembers = filteredMembers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1440px] space-y-6">
        <header className="flex flex-col gap-3 border-b border-[var(--ds-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-[var(--ds-text-secondary)]">
              Directory, access and RFID enrollment for lab members.
            </p>
          </div>
          <span className="text-xs text-[var(--ds-text-muted)]">
            {members.length} registered · {members.filter((member) => member.is_active).length} active
          </span>
        </header>

        <form
          onSubmit={handleCreateAndScan}
          className="grid grid-cols-1 gap-4 rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3"
        >
          <div className="sm:col-span-2 lg:col-span-3">
            <h2 className="text-sm font-semibold text-[var(--ds-text)]">Enroll a member</h2>
            <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
              Saving a member starts a 60-second RFID card enrollment session.
            </p>
          </div>
          <select
            aria-label="Member type"
            value={role}
            onChange={(e) => setRole(e.target.value as MemberRole)}
            className={FIELD_CLASS}
          >
            <option value="student">Member type: Student</option>
            <option value="faculty">Member type: Faculty</option>
            <option value="admin">Member type: Admin</option>
          </select>
          <input
            required
            aria-label="Full name"
            placeholder="Full Name (e.g. Harshil Malhotra)"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={FIELD_CLASS}
          />
          <input
            required
            aria-label="Registration or employee ID"
            placeholder="Reg / Employee ID (e.g. RA2311003010001)"
            value={regNo}
            onChange={(e) => setRegNo(e.target.value)}
            className={FIELD_CLASS}
          />
          <input
            required
            type="email"
            aria-label="SRMIST email"
            pattern="[^@]+@[sS][rR][mM][iI][sS][tT][.]edu[.]in"
            title="Use an @srmist.edu.in email address"
            placeholder="name@srmist.edu.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={FIELD_CLASS}
          />
          <input
            required
            type="tel"
            aria-label="Phone number"
            placeholder="Phone Number"
            value={phone}
            onChange={(e) => setPhone(removeIndiaCountryCode(e.target.value))}
            className={FIELD_CLASS}
          />
          {role === "student" && (
            <>
              <input
                required
                aria-label="Student section"
                placeholder="Section"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className={FIELD_CLASS}
              />
              <div className="flex items-center rounded-md border border-[var(--ds-border)] px-3 py-2 text-sm text-[var(--ds-text-secondary)]">
                Year of study: {regNo ? formatStudentYear(regNo) : "Enter a registration number"}
              </div>
            </>
          )}
          <select
            required
            aria-label="Department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className={FIELD_CLASS}
          >
            <option value="">Select department</option>
            {DEPARTMENTS.map(({ group, departments }) => (
              <optgroup key={group} label={group}>
                {departments.map((name) => <option key={name} value={name}>{name}</option>)}
              </optgroup>
            ))}
          </select>
          <div className="flex justify-end items-center sm:col-span-2 lg:col-span-1">
            <button
              type="submit"
              className="ds-button ds-button-primary w-full"
            >
              Save &amp; Scan Card on Pi
            </button>
          </div>
        </form>

        {editingMember && editDraft && (
          <Dialog
            open
            title="Edit member"
            description={`${editingMember.reg_no} · Created ${formatISTDateTime(editingMember.created_at)}`}
            onClose={() => { setEditingMember(null); setEditDraft(null); }}
            className="max-w-3xl"
          >
            <form
              onSubmit={saveMemberEdit}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="ds-label space-y-1">
                  Member type
                  <select value={editDraft.role} onChange={(e) => changeEdit("role", e.target.value as MemberRole)} className={FIELD_CLASS}>
                    <option value="student">Student</option>
                    <option value="faculty">Faculty</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
                <label className="ds-label space-y-1">
                  Full name
                  <input required value={editDraft.full_name} onChange={(e) => changeEdit("full_name", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="ds-label space-y-1">
                  Registration / employee ID
                  <input required value={editDraft.reg_no} onChange={(e) => changeEdit("reg_no", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="ds-label space-y-1">
                  SRMIST email
                  <input required type="email" value={editDraft.email} onChange={(e) => changeEdit("email", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="ds-label space-y-1">
                  Phone
                  <input type="tel" value={editDraft.phone} onChange={(e) => changeEdit("phone", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="ds-label space-y-1">
                  RFID UID
                  <input value={editDraft.rfid_uid} onChange={(e) => changeEdit("rfid_uid", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="ds-label space-y-1">
                  Department
                  <select required value={editDraft.department} onChange={(e) => changeEdit("department", e.target.value)} className={FIELD_CLASS}>
                    <option value="">Select department</option>
                    {DEPARTMENTS.map(({ group, departments }) => (
                      <optgroup key={group} label={group}>
                        {departments.map((name) => <option key={name} value={name}>{name}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </label>
                {editDraft.role === "student" && (
                  <>
                    <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Section
                      <input required value={editDraft.section} onChange={(e) => changeEdit("section", e.target.value)} className={FIELD_CLASS} />
                    </label>
                    <p className="self-end pb-2 text-sm text-[var(--ds-text-secondary)]">
                      Year of study: {formatStudentYear(editDraft.reg_no)}
                    </p>
                  </>
                )}
                <label className="flex items-center gap-2 text-sm text-[var(--ds-text-secondary)]">
                  <input type="checkbox" checked={editDraft.is_active} onChange={(e) => changeEdit("is_active", e.target.checked)} />
                  Active access
                </label>
              </div>
              {editError && <p role="alert" className="text-sm text-[var(--ds-error)]">{editError}</p>}
              <div className="flex justify-end gap-2 border-t border-[var(--ds-border)] pt-4">
                <Button type="button" onClick={() => { setEditingMember(null); setEditDraft(null); }}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={savingEdit}>
                  {savingEdit ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}

        {emailNotice && (
          <p
            role={emailNotice.error ? "alert" : "status"}
            className={`text-sm ${emailNotice.error ? "text-red-600 dark:text-red-400" : "text-zinc-600 dark:text-zinc-300"}`}
          >
            {emailNotice.message}
          </p>
        )}

        {/* Live Scan Status Modal */}
        {scanStatus !== "idle" && (
          <Dialog
            open
            title="RFID card enrollment"
            onClose={() => {
              setScanStatus("idle");
              activeScanCancellation.current?.();
            }}
            className="max-w-md"
          >
            <div className="space-y-4 text-center">
              {scanStatus === "waiting" && (
                <>
                  <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/20 border-2 border-amber-400 animate-pulse" />
                  <h2 className="text-lg font-semibold text-amber-600 dark:text-amber-300">
                    Yellow LED ON — Tap Card Now
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    Tap ID card on either scanner for <strong>{activeMemberName}</strong> (60s
                    timeout)...
                  </p>
                </>
              )}

              {scanStatus === "completed" && (
                <>
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-600 dark:text-emerald-400 text-xl">
                    ✓
                  </div>
                  <h2 className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                    Card Enrolled!
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    Yellow LED turned OFF. Bound UID{" "}
                    <span className="font-mono text-emerald-700 dark:text-emerald-300">
                      {scannedUid}
                    </span>{" "}
                    to <strong>{activeMemberName}</strong>.
                  </p>
                </>
              )}

              {scanStatus === "duplicate_card" && (
                <>
                  <h2 className="text-lg font-semibold text-red-600 dark:text-red-400">
                    Duplicate Card Rejected
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-300">
                    Card <span className="font-mono">{scannedUid}</span> is already bound to
                    another member.
                  </p>
                </>
              )}

              {scanStatus === "expired" && (
                <>
                  <h2 className="text-lg font-semibold text-zinc-700 dark:text-zinc-300">
                    Scan Timed Out
                  </h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    No card was tapped within 60 seconds. Click &quot;Scan Card&quot; next to the
                    member to try again.
                  </p>
                </>
              )}

              <Button
                className="w-full"
                onClick={() => {
                  setScanStatus("idle");
                  activeScanCancellation.current?.();
                }}
              >
                Close
              </Button>
            </div>
          </Dialog>
        )}

        {accessError && (
          <ErrorState title="Member access could not be updated" description={accessError} />
        )}
        {membersError && (
          <ErrorState title="Member directory could not be refreshed" description={membersError} />
        )}

        <section className="space-y-4">
          <div className="grid gap-3 rounded-lg border border-[var(--ds-border)] bg-[var(--ds-surface)] p-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="relative sm:col-span-2 xl:col-span-1">
              <span className="sr-only">Search member, registration ID, or RFID UID</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ds-text-muted)]" aria-hidden="true" />
              <input
                type="search"
                placeholder="Name, registration ID, RFID UID"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                className="ds-control pl-9"
              />
            </label>
            <label>
              <span className="sr-only">Filter members by role</span>
              <select
                value={roleFilter}
                onChange={(event) => {
                  setRoleFilter(event.target.value as RoleFilter);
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
              <span className="sr-only">Filter by RFID assignment</span>
              <select
                value={rfidFilter}
                onChange={(event) => {
                  setRfidFilter(event.target.value as RfidFilter);
                  setPage(1);
                }}
                className="ds-control"
              >
                <option value="all">All RFID states</option>
                <option value="assigned">Card assigned</option>
                <option value="unassigned">Card unassigned</option>
              </select>
            </label>
            <label className="relative">
              <span className="sr-only">Sort member directory</span>
              <ArrowUpDown className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ds-text-muted)]" aria-hidden="true" />
              <select
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value as SortOption);
                  setPage(1);
                }}
                className="ds-control pl-8"
              >
                <option value="recent">Recently added</option>
                <option value="name">Name</option>
                <option value="registration">Registration ID</option>
                <option value="activity">Most attendance activity</option>
              </select>
            </label>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--ds-border)] pt-3 sm:col-span-2 xl:col-span-4">
              <p className="text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                {filteredMembers.length} of {members.length} members
              </p>
              <Button
                variant="primary"
                onClick={() =>
                  exportMembersCsv(
                    filteredMembers,
                    `isdlab-attendance-members-${getTodayIST()}.csv`
                  )
                }
                disabled={loading || filteredMembers.length === 0}
              >
                <ArrowDownToLine className="h-4 w-4" />
                Export CSV
              </Button>
            </div>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="ds-table min-w-[980px]">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Registration ID</th>
                    <th>Role</th>
                    <th>RFID status</th>
                    <th>Attendance activity · 30 days</th>
                    <th>Access</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 6 }, (_, index) => (
                      <tr key={index}>
                        <td colSpan={7}><Skeleton className="h-5 w-full" /></td>
                      </tr>
                    ))
                  ) : membersError && members.length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-[var(--ds-text-muted)]">Member directory is unavailable.</td></tr>
                  ) : filteredMembers.length === 0 ? (
                    <tr><td colSpan={7} className="py-8 text-center text-[var(--ds-text-muted)]">
                      {members.length === 0 ? "No members registered yet." : "No members match these filters."}
                    </td></tr>
                  ) : (
                    visibleMembers.map((member) => {
                      const activity = memberActivity[member.id];
                      return (
                        <tr key={member.id}>
                          <td>
                            <button
                              type="button"
                              onClick={() => openMemberDetails(member)}
                              className="text-left font-medium text-[var(--ds-text)] hover:text-[var(--ds-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ds-accent)]"
                            >
                              {member.full_name}
                            </button>
                            <p className="mt-1 text-[11px] text-[var(--ds-text-muted)]">
                              {member.department}{member.section ? ` · ${member.section}` : ""}
                            </p>
                          </td>
                          <td className="font-mono text-xs">{member.reg_no}</td>
                          <td className="capitalize">{member.role}</td>
                          <td>
                            <Badge variant={member.rfid_uid ? "success" : "warning"}>
                              {member.rfid_uid ? "Assigned" : "Unassigned"}
                            </Badge>
                          </td>
                          <td>
                            {activityLoading ? (
                              <span className="text-xs text-[var(--ds-text-muted)]">Loading…</span>
                            ) : activityError ? (
                              <span className="text-xs text-[var(--ds-error)]" title={activityError}>Unavailable</span>
                            ) : (
                              <div>
                                <span className="tabular-nums">{activity?.entries ?? 0} entries</span>
                                <p className="mt-1 text-[11px] text-[var(--ds-text-muted)]">
                                  Last: {activity?.lastEntryAt ? formatISTDateTime(activity.lastEntryAt) : "No recent visit"}
                                </p>
                              </div>
                            )}
                          </td>
                          <td>
                            <Badge variant={member.is_active ? "success" : "neutral"}>
                              {member.is_active ? "Active" : "Revoked"}
                            </Badge>
                          </td>
                          <td>
                            <div className="flex items-center gap-1.5">
                              <Button size="sm" onClick={() => openMemberDetails(member)}>View</Button>
                              <Button size="sm" onClick={() => startEditing(member)}>Edit</Button>
                              <Button size="sm" onClick={() => triggerPiScan(member)}>
                                {member.rfid_uid ? "Re-scan" : "Scan"}
                              </Button>
                              {member.is_active ? (
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => {
                                    setAccessError("");
                                    setConfirmingMember(member);
                                  }}
                                >
                                  Revoke
                                </Button>
                              ) : (
                                <Button size="sm" onClick={() => { void toggleActive(member); }}>
                                  Enable
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {!loading && filteredMembers.length > 0 && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                Showing {Math.min((page - 1) * PAGE_SIZE + 1, filteredMembers.length)}–
                {Math.min(page * PAGE_SIZE, filteredMembers.length)} of {filteredMembers.length} members
              </p>
              <div className="flex items-center justify-end gap-2">
                <Button size="sm" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1}>
                  Previous
                </Button>
                <span className="min-w-20 text-center text-xs text-[var(--ds-text-muted)]" aria-live="polite">
                  Page {page} of {pageCount}
                </span>
                <Button size="sm" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </section>

        <Dialog
          open={selectedMember !== null}
          title="Member details"
          description={selectedMember ? `${selectedMember.full_name} · ${selectedMember.reg_no}` : undefined}
          onClose={() => setSelectedMember(null)}
          className="max-w-3xl"
        >
          {selectedMember && (
            <div className="space-y-5">
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--ds-text-muted)]">
                  Profile
                </h3>
                <dl className="grid gap-x-6 gap-y-3 rounded-md border border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] p-3 text-xs sm:grid-cols-2">
                  <div><dt className="text-[var(--ds-text-muted)]">Role</dt><dd className="mt-1 capitalize text-[var(--ds-text)]">{selectedMember.role}</dd></div>
                  <div><dt className="text-[var(--ds-text-muted)]">Access</dt><dd className="mt-1 text-[var(--ds-text)]">{selectedMember.is_active ? "Active" : "Revoked"}</dd></div>
                  <div><dt className="text-[var(--ds-text-muted)]">Department / section</dt><dd className="mt-1 text-[var(--ds-text)]">{selectedMember.department}{selectedMember.section ? ` · ${selectedMember.section}` : ""}</dd></div>
                  <div><dt className="text-[var(--ds-text-muted)]">RFID card</dt><dd className="mt-1 font-mono text-[var(--ds-text)]">{maskRfidUid(selectedMember.rfid_uid)}</dd></div>
                  <div><dt className="text-[var(--ds-text-muted)]">Email</dt><dd className="mt-1 break-all text-[var(--ds-text)]">{selectedMember.email || "Not provided"}</dd></div>
                  <div><dt className="text-[var(--ds-text-muted)]">Phone</dt><dd className="mt-1 text-[var(--ds-text)]">{selectedMember.phone || "Not provided"}</dd></div>
                </dl>
              </section>

              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ds-text-muted)]">
                    Attendance history
                  </h3>
                  <span className="text-xs text-[var(--ds-text-muted)]">
                    {activityLoading
                      ? "Loading recent activity…"
                      : activityError
                        ? "Recent activity unavailable"
                        : `${memberActivity[selectedMember.id]?.entries ?? 0} valid entries in the last 30 days`}
                  </span>
                </div>
                {historyLoading ? (
                  <div className="space-y-2"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>
                ) : historyError ? (
                  <ErrorState title="Attendance history unavailable" description={historyError} className="min-h-24" />
                ) : attendanceHistory.length === 0 ? (
                  <EmptyState title="No attendance history" description="No paired attendance sessions were found for this member." />
                ) : (
                  <div className="overflow-x-auto rounded-md border border-[var(--ds-border)]">
                    <table className="ds-table min-w-[620px]">
                      <thead><tr><th>Date</th><th>Entry</th><th>Exit</th><th>Duration</th><th>Status</th></tr></thead>
                      <tbody>
                        {attendanceHistory.map((session) => (
                          <tr key={session.session_id}>
                            <td className="font-mono text-xs">{session.attendance_date}</td>
                            <td className="font-mono text-xs">{formatISTDateTime(session.check_in_at) || "—"}</td>
                            <td className="font-mono text-xs">{formatISTDateTime(session.check_out_at) || "—"}</td>
                            <td>{session.session_status === "COMPLETED" && isValidMemberVisit({
                              member_id: session.member_id,
                              session_status: session.session_status,
                              check_in_at: session.check_in_at,
                              check_out_at: session.check_out_at,
                              duration_minutes: session.duration_minutes,
                            }) ? formatDuration(session.duration_minutes) : "—"}</td>
                            <td><Badge variant={session.session_status === "COMPLETED" ? "neutral" : "warning"}>{session.session_status.toLowerCase().replace("_", " ")}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--ds-border)] pt-4">
                <Button onClick={() => { setSelectedMember(null); startEditing(selectedMember); }}>Edit member</Button>
                <Button variant="primary" onClick={() => { setSelectedMember(null); void triggerPiScan(selectedMember); }}>
                  <UserRound className="h-4 w-4" />
                  {selectedMember.rfid_uid ? "Re-scan card" : "Enroll RFID"}
                </Button>
              </div>
            </div>
          )}
        </Dialog>

        <ConfirmDialog
          open={confirmingMember !== null}
          title="Revoke member access?"
          description={
            confirmingMember
              ? `This disables RFID access for ${confirmingMember.full_name}. You can re-enable access later.`
              : "This disables RFID access for this member."
          }
          confirmLabel={updatingAccess ? "Revoking…" : "Revoke access"}
          destructive
          onConfirm={() => {
            if (confirmingMember) void toggleActive(confirmingMember);
          }}
          onCancel={() => {
            if (!updatingAccess) setConfirmingMember(null);
          }}
        />
      </div>
    </main>
  );
}
