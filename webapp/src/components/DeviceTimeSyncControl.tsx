"use client";

import { useCallback, useEffect, useState } from "react";
import type { DeviceUpdateCommand } from "@/lib/device-update";

type CommandResponse = { command?: DeviceUpdateCommand | null; error?: string };
const ACTIVE_STATUSES = new Set(["requested", "running"]);

async function fetchTimeSyncStatus(): Promise<DeviceUpdateCommand | null> {
  const response = await fetch("/api/device-update?command_type=sync_time", { cache: "no-store" });
  const result = (await response.json()) as CommandResponse;
  if (!response.ok) throw new Error(result.error || "Could not load time-sync status.");
  return result.command ?? null;
}

export function DeviceTimeSyncControl() {
  const [command, setCommand] = useState<DeviceUpdateCommand | null>(null);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setCommand(await fetchTimeSyncStatus());
      setError("");
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not load time-sync status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchTimeSyncStatus()
      .then((currentCommand) => {
        if (active) {
          setCommand(currentCommand);
          setError("");
        }
      })
      .catch((statusError: unknown) => {
        if (active) {
          setError(statusError instanceof Error ? statusError.message : "Could not load time-sync status.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!command || !ACTIVE_STATUSES.has(command.status)) return;
    const intervalId = window.setInterval(() => void refresh(), 3000);
    return () => window.clearInterval(intervalId);
  }, [command, refresh]);

  async function synchronizeTime() {
    if (!window.confirm("Ask the Raspberry Pi to resynchronize its system clock using NTP?")) return;
    setRequesting(true);
    setError("");
    try {
      const response = await fetch("/api/device-update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command_type: "sync_time" }),
      });
      const result = (await response.json()) as CommandResponse;
      if (result.command) setCommand(result.command);
      if (!response.ok) throw new Error(result.error || "Could not request clock synchronization.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not request clock synchronization.");
    } finally {
      setRequesting(false);
    }
  }

  const active =
    command !== null &&
    command.command_type === "sync_time" &&
    ACTIVE_STATUSES.has(command.status);
  const statusText = loading
    ? "Checking time-sync status…"
    : active
      ? command.status === "requested" ? "Time sync queued." : "Synchronizing device clock…"
      : command?.message || "Request an NTP clock resynchronization.";

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={synchronizeTime}
        disabled={requesting || active}
        className="rounded-lg border border-sky-600 bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {requesting ? "Requesting…" : active ? "Time sync in progress" : "Force device time sync"}
      </button>
      <p className="text-xs text-zinc-600 dark:text-zinc-400" aria-live="polite">{statusText}</p>
      {error && <p className="text-xs text-red-600 dark:text-red-400" role="alert">{error}</p>}
    </div>
  );
}
