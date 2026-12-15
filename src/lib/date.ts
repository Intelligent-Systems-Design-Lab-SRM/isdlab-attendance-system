export function getTodayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/**
 * Shifts a YYYY-MM-DD date string by deltaDays (safe calendar arithmetic).
 */
export function shiftDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function getLast7DaysRangeIST(): { startDate: string; endDate: string } {
  const today = getTodayIST();
  return {
    startDate: shiftDateString(today, -6),
    endDate: today,
  };
}

export function getThisMonthRangeIST(): { startDate: string; endDate: string } {
  const today = getTodayIST();
  return {
    startDate: `${today.slice(0, 7)}-01`,
    endDate: today,
  };
}

export function istDayStartUTC(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00+05:30`).toISOString();
}

export function istDayEndUTC(dateStr: string): string {
  return new Date(`${dateStr}T23:59:59.999+05:30`).toISOString();
}

export function formatISTTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatISTDateTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const datePart = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const timePart = d.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  return `${datePart} ${timePart}`;
}

export function formatDuration(mins: number | null): string {
  if (mins === null || mins === undefined) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
