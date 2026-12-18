"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Member, MemberRole } from "@/lib/types";
import { getStudentYear, getTodayIST } from "@/lib/date";
import { exportMembersCsv } from "@/lib/export";

const STUDENT_DEPARTMENTS = [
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

const FIELD_CLASS =
  "w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100";

async function fetchMembersList(): Promise<Member[]> {
  const { data } = await supabase
    .from("members")
    .select("*")
    .order("created_at", { ascending: false });
  return (data as Member[]) || [];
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

export default function MembersPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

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
    const data = await fetchMembersList();
    setMembers(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchMembersList().then((data) => {
      if (!cancelled) {
        setMembers(data);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
    if (role === "student" && (!department || !section.trim())) {
      alert("Section and department are required for students.");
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
          department: role === "student" ? department : null,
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
    if (editDraft.role === "student" && (!editDraft.department || !editDraft.section.trim())) {
      setEditError("Students must have a section and department.");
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
        department: editDraft.role === "student" ? editDraft.department : null,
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
    await supabase
      .from("members")
      .update({ is_active: !member.is_active })
      .eq("id", member.id);
    loadMembers();
  }

  function changeEdit<K extends keyof MemberDraft>(field: K, value: MemberDraft[K]) {
    setEditDraft((current) => current ? { ...current, [field]: value } : current);
  }

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const accessLabel = m.is_active ? "active" : "revoked";
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.reg_no.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        (m.department ?? "").toLowerCase().includes(q) ||
        (m.section ?? "").toLowerCase().includes(q) ||
        accessLabel.includes(q) ||
        (m.rfid_uid ?? "").toLowerCase().includes(q)
      );
    });
  }, [members, search]);

  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              Manage Lab Members
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Enroll students and staff, manage their details, and bind RFID cards remotely
            </p>
          </div>
          <span className="self-start sm:self-auto px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
            {members.length} Total Registered
          </span>
        </header>

        {/* Add Member + Trigger Pi Scan Form */}
        <form
          onSubmit={handleCreateAndScan}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 shadow-xs"
        >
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
            placeholder="Full Name (e.g. Harshil Malhotra)"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={FIELD_CLASS}
          />
          <input
            required
            placeholder="Reg / Employee ID (e.g. RA2311003010001)"
            value={regNo}
            onChange={(e) => setRegNo(e.target.value)}
            className={FIELD_CLASS}
          />
          <input
            required
            type="email"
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
            placeholder="Phone Number"
            value={phone}
            onChange={(e) => setPhone(removeIndiaCountryCode(e.target.value))}
            className={FIELD_CLASS}
          />
          {role === "student" && (
            <>
              <input
                required
                placeholder="Section"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className={FIELD_CLASS}
              />
              <select
                required
                aria-label="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={FIELD_CLASS}
              >
                <option value="">Select department</option>
                {STUDENT_DEPARTMENTS.map(({ group, departments }) => (
                  <optgroup key={group} label={group}>
                    {departments.map((name) => <option key={name} value={name}>{name}</option>)}
                  </optgroup>
                ))}
              </select>
              <div className="flex items-center rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                Year of study: {regNo ? formatStudentYear(regNo) : "Enter a registration number"}
              </div>
            </>
          )}
          <div className="flex justify-end items-center sm:col-span-2 lg:col-span-1">
            <button
              type="submit"
              className="w-full py-2.5 sm:py-2 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm transition"
            >
              Save &amp; Scan Card on Pi
            </button>
          </div>
        </form>

        {editingMember && editDraft && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
            <form
              onSubmit={saveMemberEdit}
              className="my-auto max-h-[90vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900 sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Edit member</h2>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Member ID: <span className="font-mono">{editingMember.id}</span> · Created {new Date(editingMember.created_at).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setEditingMember(null); setEditDraft(null); }}
                  aria-label="Close member editor"
                  className="rounded px-2 py-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Close
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  Member type
                  <select value={editDraft.role} onChange={(e) => changeEdit("role", e.target.value as MemberRole)} className={FIELD_CLASS}>
                    <option value="student">Student</option>
                    <option value="faculty">Faculty</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  Full name
                  <input required value={editDraft.full_name} onChange={(e) => changeEdit("full_name", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  Registration / employee ID
                  <input required value={editDraft.reg_no} onChange={(e) => changeEdit("reg_no", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  SRMIST email
                  <input required type="email" value={editDraft.email} onChange={(e) => changeEdit("email", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  Phone
                  <input type="tel" value={editDraft.phone} onChange={(e) => changeEdit("phone", e.target.value)} className={FIELD_CLASS} />
                </label>
                <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                  RFID UID
                  <input value={editDraft.rfid_uid} onChange={(e) => changeEdit("rfid_uid", e.target.value)} className={FIELD_CLASS} />
                </label>
                {editDraft.role === "student" && (
                  <>
                    <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Section
                      <input required value={editDraft.section} onChange={(e) => changeEdit("section", e.target.value)} className={FIELD_CLASS} />
                    </label>
                    <label className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                      Department
                      <select required value={editDraft.department} onChange={(e) => changeEdit("department", e.target.value)} className={FIELD_CLASS}>
                        <option value="">Select department</option>
                        {STUDENT_DEPARTMENTS.map(({ group, departments }) => (
                          <optgroup key={group} label={group}>
                            {departments.map((name) => <option key={name} value={name}>{name}</option>)}
                          </optgroup>
                        ))}
                      </select>
                    </label>
                    <p className="self-end pb-2 text-sm text-zinc-600 dark:text-zinc-400">
                      Year of study: {formatStudentYear(editDraft.reg_no)}
                    </p>
                  </>
                )}
                <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                  <input type="checkbox" checked={editDraft.is_active} onChange={(e) => changeEdit("is_active", e.target.checked)} />
                  Active access
                </label>
              </div>
              {editError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{editError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setEditingMember(null); setEditDraft(null); }} className="rounded-lg border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
                  Cancel
                </button>
                <button type="submit" disabled={savingEdit} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
                  {savingEdit ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </div>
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
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
            <div className="max-w-md w-full rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 p-6 space-y-4 text-center shadow-2xl">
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

              <button
                type="button"
                onClick={() => {
                  setScanStatus("idle");
                  activeScanCancellation.current?.();
                }}
                className="w-full py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-sm font-medium text-zinc-900 dark:text-zinc-100 transition"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* Search, Export & Members Table */}
        <div className="space-y-3">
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
              <input
                type="search"
                aria-label="Search members"
                placeholder="Search by name, registration number, department, section, or RFID UID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                {filteredMembers.length} of {members.length} members
              </span>
              <button
                type="button"
                onClick={() =>
                  exportMembersCsv(
                    filteredMembers,
                    `isdlab-attendance-members-${getTodayIST()}.csv`
                  )
                }
                disabled={loading || filteredMembers.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Export CSV
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 overflow-x-auto shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-100/80 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Name</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Reg / ID No</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Type</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Email</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Phone</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Section</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Department</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Year</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">RFID UID</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold">Access</th>
                  <th className="py-3 px-4 whitespace-nowrap font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-zinc-500">
                      Loading members...
                    </td>
                  </tr>
                ) : filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-8 text-center text-zinc-500">
                      {members.length === 0
                        ? "No members registered yet."
                        : "No members match your search."}
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => (
                    <tr
                      key={m.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-900/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {m.full_name}
                      </td>
                      <td className="py-3 px-4 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {m.reg_no}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="capitalize">{m.role}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {m.email || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {m.phone || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {m.section || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {m.department || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {m.role === "student" ? formatStudentYear(m.reg_no) : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {m.rfid_uid || (
                          <span className="text-amber-600 dark:text-amber-400">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${
                            m.is_active
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "bg-red-500/10 text-red-700 dark:text-red-400"
                          }`}
                        >
                          {m.is_active ? "Active" : "Revoked"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => startEditing(m)}
                          className="px-3 py-1 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 text-xs font-medium transition"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerPiScan(m)}
                          className="px-3 py-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 text-xs font-medium transition"
                        >
                          {m.rfid_uid ? "Re-Scan Card" : "Scan Card"}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(m)}
                          className={`px-3 py-1 rounded text-xs font-medium transition ${
                            m.is_active
                              ? "bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/20"
                              : "bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-700"
                          }`}
                        >
                          {m.is_active ? "Revoke" : "Enable"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
