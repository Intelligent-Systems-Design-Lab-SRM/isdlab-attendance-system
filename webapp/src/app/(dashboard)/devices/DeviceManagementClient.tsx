"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Clock3, RefreshCw, Wifi } from "lucide-react";
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton, StatusIndicator } from "@/components/ui";
import { DeviceTimeSyncControl } from "@/components/DeviceTimeSyncControl";
import { PiUpdateControl } from "@/components/PiUpdateControl";
import { supabase } from "@/lib/supabase";
import { formatISTDateTime } from "@/lib/date";
import { getDeviceConnectionState } from "@/lib/device-status";
import type { DeviceStatus, RawTapLog } from "@/lib/types";

const DEVICE_ID = "attendance-pi";
const DEVICE_NAME = "Attendance Raspberry Pi";

type DeviceEvent = Pick<RawTapLog, "event_id" | "direction" | "scanned_at">;
type StatusResponse = { status?: DeviceStatus; error?: string };
function formatDeviceTime(timestamp: string | null): string {
  if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return "Not reported";
  return `${formatISTDateTime(timestamp)} IST`;
}

async function fetchDeviceStatus(): Promise<DeviceStatus> {
  const response = await fetch("/api/device-status", { cache: "no-store" });
  const result = (await response.json()) as StatusResponse;
  if (!response.ok || !result.status) {
    throw new Error(result.error || "Could not retrieve device status.");
  }
  return result.status;
}

async function fetchRecentEvents(): Promise<DeviceEvent[]> {
  const { data, error } = await supabase
    .from("attendance_logs")
    .select("event_id,direction,scanned_at")
    .order("scanned_at", { ascending: false })
    .limit(8);
  if (error) throw new Error(error.message);
  return (data ?? []) as DeviceEvent[];
}

const connectionLabels: Record<ReturnType<typeof getDeviceConnectionState>, string> = {
  online: "Online",
  offline: "Offline",
  unavailable: "Unavailable",
  unknown: "Unknown",
};

const connectionTones: Record<ReturnType<typeof getDeviceConnectionState>, "success" | "error" | "info" | "warning"> = {
  online: "success",
  offline: "error",
  unavailable: "info",
  unknown: "warning",
};

export function DeviceManagementClient({ detail = false }: { detail?: boolean }) {
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [statusLoading, setStatusLoading] = useState(true);
  const [events, setEvents] = useState<DeviceEvent[]>([]);
  const [eventsError, setEventsError] = useState("");
  const [eventsLoading, setEventsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await fetchDeviceStatus());
      setStatusError("");
    } catch (error: unknown) {
      setStatusError(
        error instanceof Error ? error.message : "Could not retrieve device status."
      );
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const refreshEvents = useCallback(async () => {
    try {
      setEvents(await fetchRecentEvents());
      setEventsError("");
    } catch (error: unknown) {
      setEventsError(
        error instanceof Error ? error.message : "Could not load recent device activity."
      );
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const pollStatus = async () => {
      try {
        const nextStatus = await fetchDeviceStatus();
        if (active) {
          setStatus(nextStatus);
          setStatusError("");
        }
      } catch (error: unknown) {
        if (active) {
          setStatusError(
            error instanceof Error ? error.message : "Could not retrieve device status."
          );
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    };
    void pollStatus();
    const intervalId = window.setInterval(() => void pollStatus(), 15_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchRecentEvents()
      .then((recentEvents) => {
        if (active) {
          setEvents(recentEvents);
          setEventsError("");
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setEventsError(
            error instanceof Error ? error.message : "Could not load recent device activity."
          );
        }
      })
      .finally(() => {
        if (active) setEventsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const connectionState = getDeviceConnectionState(status, Boolean(statusError));
  const lastEvent = events[0] ?? null;
  const latestEventLabel = useMemo(
    () =>
      lastEvent
        ? `${lastEvent.direction === "IN" ? "Entry" : "Exit"} · ${formatDeviceTime(lastEvent.scanned_at)}`
        : "No recorded event",
    [lastEvent]
  );

  async function refreshAll() {
    setRefreshing(true);
    await Promise.all([refreshStatus(), refreshEvents()]);
    setRefreshing(false);
  }

  return (
    <main className="flex-1 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1200px] space-y-6">
        <header className="flex flex-col gap-3 border-b border-[var(--ds-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {detail ? (
              <Link
                href="/devices"
                className="mb-2 inline-flex items-center gap-1.5 text-xs text-[var(--ds-text-muted)] hover:text-[var(--ds-text)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Devices
              </Link>
            ) : null}
            <p className="text-sm text-[var(--ds-text-secondary)]">
              {detail
                ? "Live connection, persisted attendance events and supported device controls."
                  : "Monitor the attendance device connection and recent persisted activity."}
            </p>
          </div>
          <Button onClick={() => void refreshAll()} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </header>

        <Card className="space-y-5">
          <div className="flex flex-col gap-3 border-b border-[var(--ds-border)] pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="rounded-md border border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] p-2 text-[var(--ds-text-secondary)]">
                <Wifi className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[var(--ds-text)]">{DEVICE_NAME}</h2>
                <p className="mt-1 font-mono text-xs text-[var(--ds-text-muted)]">
                  Device ID: {DEVICE_ID}
                </p>
              </div>
            </div>
            <StatusIndicator
              status={statusLoading ? "neutral" : connectionTones[connectionState]}
              label={statusLoading ? "Checking connection…" : connectionLabels[connectionState]}
              pulse={connectionState === "online"}
            />
          </div>

          {statusError && (
            <ErrorState
              title="Device status unavailable"
              description={`${statusError} The connection state could not be retrieved; this is not evidence that the device is offline.`}
              className="min-h-24"
            />
          )}

          {!statusLoading && !statusError && connectionState === "unknown" && (
            <p className="rounded-md border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-[var(--ds-warning)]" role="status">
              No valid heartbeat is available, so the device connection state is unknown.
            </p>
          )}

          {!statusError && connectionState === "offline" && (
            <p className="rounded-md border border-[var(--ds-error)]/25 bg-[var(--ds-error)]/5 p-3 text-xs text-[var(--ds-error)]" role="alert">
              The last heartbeat is outside the online window. Live attendance may be stale until the device reconnects.
            </p>
          )}

          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="ds-label">Last heartbeat</dt>
              <dd className="mt-1 text-sm text-[var(--ds-text)]">
                {formatDeviceTime(status?.last_seen_at ?? null)}
              </dd>
            </div>
            <div>
              <dt className="ds-label">Latest persisted attendance event</dt>
              <dd className="mt-1 text-sm text-[var(--ds-text)]">
                {eventsLoading ? "Loading…" : eventsError ? "Unavailable" : latestEventLabel}
              </dd>
            </div>
            <div>
              <dt className="ds-label">Software / firmware</dt>
              <dd className="mt-1 break-all font-mono text-sm text-[var(--ds-text)]">
                {status?.software_version || "Not reported"}
              </dd>
            </div>
            <div>
              <dt className="ds-label">Device clock</dt>
              <dd className="mt-1 text-sm text-[var(--ds-text)]">
                {formatDeviceTime(status?.device_clock_at ?? null)}
              </dd>
            </div>
          </dl>
        </Card>

        {detail ? (
          <>
            <section className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
              <Card className="space-y-4">
                <div>
                  <h2 className="ds-heading text-base">Recent recorded activity</h2>
                  <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                    Persisted attendance events. The source does not identify a scanner/device, and includes system-generated checkout records.
                  </p>
                </div>
                {eventsError ? (
                  <ErrorState title="Recent activity unavailable" description={eventsError} className="min-h-24" />
                ) : eventsLoading ? (
                  <div className="space-y-2"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>
                ) : events.length === 0 ? (
                  <EmptyState title="No recorded activity" description="No persisted attendance events are available in the event log." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="ds-table min-w-[440px]">
                      <thead><tr><th>Timestamp</th><th>Event</th><th>Record</th></tr></thead>
                      <tbody>
                        {events.map((event) => (
                          <tr key={event.event_id}>
                            <td className="font-mono text-xs">{formatDeviceTime(event.scanned_at)}</td>
                            <td><Badge variant={event.direction === "IN" ? "success" : "info"}>{event.direction === "IN" ? "Entry" : "Exit"}</Badge></td>
                            <td className="text-xs text-[var(--ds-text-secondary)]">Persisted</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              <Card className="space-y-4">
                <div>
                  <h2 className="ds-heading text-base">Connection diagnostics</h2>
                  <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                    Values reported by the existing device status source.
                  </p>
                </div>
                <dl className="space-y-3 text-sm">
                  <div><dt className="ds-label">Last successful communication</dt><dd className="mt-1 text-[var(--ds-text)]">{formatDeviceTime(status?.last_seen_at ?? null)}</dd></div>
                  <div><dt className="ds-label">Device clock</dt><dd className="mt-1 text-[var(--ds-text)]">{formatDeviceTime(status?.device_clock_at ?? null)}</dd></div>
                  <div><dt className="ds-label">Software version</dt><dd className="mt-1 break-all font-mono text-[var(--ds-text)]">{status?.software_version || "Not reported"}</dd></div>
                  <div><dt className="ds-label">Connection transport</dt><dd className="mt-1 text-[var(--ds-text)]">Not reported by the status source</dd></div>
                  {status?.commit_hash && (
                    <div><dt className="ds-label">Build reference</dt><dd className="mt-1 break-all font-mono text-xs text-[var(--ds-text)]">{status.commit_hash}</dd></div>
                  )}
                </dl>
                {statusError && <p className="text-xs text-[var(--ds-error)]" role="status">Diagnostics may be stale because the status endpoint is unavailable.</p>}
              </Card>
            </section>

            <Card className="space-y-5">
              <div>
                <h2 className="ds-heading text-base">Supported device controls</h2>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                  These controls use the existing backend commands. No other remote restart or configuration actions are available.
                </p>
              </div>
              <div className="grid gap-5 border-t border-[var(--ds-border)] pt-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-[var(--ds-text)]">Clock synchronization</h3>
                  <DeviceTimeSyncControl />
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-[var(--ds-text)]">Software update</h3>
                  <PiUpdateControl />
                </div>
              </div>
            </Card>
          </>
        ) : (
          <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Clock3 className="mt-0.5 h-4 w-4 text-[var(--ds-text-muted)]" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-medium text-[var(--ds-text)]">Recent device activity</h3>
                <p className="mt-1 text-xs text-[var(--ds-text-muted)]">
                  {eventsLoading ? "Loading recent events…" : eventsError ? "Recent events could not be retrieved." : latestEventLabel}
                </p>
                <p className="mt-1 text-[11px] text-[var(--ds-text-muted)]">
                  Latest persisted attendance log entry; its source is not recorded.
                </p>
              </div>
            </div>
            <Link
              href={`/devices/${DEVICE_ID}`}
              className="inline-flex items-center gap-1 text-sm font-medium text-[var(--ds-accent)] hover:underline"
            >
              Device details
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        )}
      </div>
    </main>
  );
}
