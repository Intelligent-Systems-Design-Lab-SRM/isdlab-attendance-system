"use client";

import { useEffect, useState } from "react";
import type { DeviceStatus } from "@/lib/types";
import { formatISTDateTime } from "@/lib/date";

type StatusResponse = { status?: DeviceStatus; error?: string };

async function loadStatus(): Promise<DeviceStatus> {
  const response = await fetch("/api/device-status", { cache: "no-store" });
  const result = (await response.json()) as StatusResponse;
  if (!response.ok || !result.status) {
    throw new Error(result.error || "Could not load device status.");
  }
  return result.status;
}

export function DeviceLiveStatus({ compact = false }: { compact?: boolean }) {
  const [status, setStatus] = useState<DeviceStatus | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = () => {
      loadStatus()
        .then((nextStatus) => {
          if (!active) return;
          setStatus(nextStatus);
          setError("");
        })
        .catch((statusError: unknown) => {
          if (!active) return;
          setError(statusError instanceof Error ? statusError.message : "Could not load device status.");
        });
    };

    refresh();
    const intervalId = window.setInterval(refresh, 15_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  if (!status) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400" aria-live="polite">
        {error || "Checking device status…"}
      </p>
    );
  }

  const statusLabel = status.is_online ? "Online" : "Offline";
  return (
    <div className={compact ? "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" : "space-y-3"}>
      <p className="flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            status.is_online ? "animate-pulse bg-emerald-500" : "bg-red-500"
          }`}
          aria-hidden="true"
        />
        Device {statusLabel}
        {compact && status.last_seen_at && (
          <span className="font-normal text-zinc-500 dark:text-zinc-400">
            · Seen {formatISTDateTime(status.last_seen_at)} IST
          </span>
        )}
      </p>
      {!compact && (
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Last heartbeat</dt>
            <dd className="mt-1 text-zinc-800 dark:text-zinc-200">
              {status.last_seen_at ? `${formatISTDateTime(status.last_seen_at)} IST` : "Not reported"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Device clock</dt>
            <dd className="mt-1 text-zinc-800 dark:text-zinc-200">
              {status.device_clock_at ? `${formatISTDateTime(status.device_clock_at)} IST` : "Not reported"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Software version</dt>
            <dd className="mt-1 break-all font-mono text-zinc-800 dark:text-zinc-200">
              {status.software_version || "Not reported"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Latest commit</dt>
            <dd className="mt-1 break-all font-mono text-zinc-800 dark:text-zinc-200">
              {status.commit_hash || "Not reported"}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">Commit message</dt>
            <dd className="mt-1 text-zinc-800 dark:text-zinc-200">
              {status.commit_message || "Not reported"}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}
