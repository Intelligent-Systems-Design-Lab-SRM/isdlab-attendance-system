"use client";

import { useEffect, useState } from "react";
import type { DeviceUpdateCommand } from "@/lib/device-update";

type UpdateResponse = {
  command?: DeviceUpdateCommand | null;
  error?: string;
};

const ACTIVE_STATUSES = new Set(["requested", "running"]);

async function fetchUpdateStatus(): Promise<DeviceUpdateCommand | null> {
  const response = await fetch("/api/device-update", { cache: "no-store" });
  const result = (await response.json()) as UpdateResponse;
  if (!response.ok) {
    throw new Error(result.error || "Could not load Pi update status.");
  }
  return result.command ?? null;
}

export function PiUpdateControl() {
  const [command, setCommand] = useState<DeviceUpdateCommand | null>(null);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchUpdateStatus()
      .then((currentCommand) => {
        if (active) {
          setCommand(currentCommand);
          setError("");
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load Pi update status."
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
    if (!command || !ACTIVE_STATUSES.has(command.status)) return;
    const intervalId = window.setInterval(() => {
      fetchUpdateStatus()
        .then(setCommand)
        .then(() => setError(""))
        .catch((requestError: unknown) => {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Could not load Pi update status."
          );
        });
    }, 3000);
    return () => window.clearInterval(intervalId);
  }, [command]);

  async function requestUpdate() {
    if (!window.confirm(
      "Pull the latest main branch on the Raspberry Pi and restart the attendance service?"
    )) {
      return;
    }

    setRequesting(true);
    setError("");
    try {
      const response = await fetch("/api/device-update", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command_type: "update_software" }),
      });
      const result = (await response.json()) as UpdateResponse;
      if (result.command) setCommand(result.command);
      if (!response.ok && response.status !== 409) {
        throw new Error(result.error || "Could not request the Pi update.");
      }
      if (result.error) setError(result.error);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not request the Pi update."
      );
    } finally {
      setRequesting(false);
    }
  }

  const isActive =
    command !== null &&
    command.command_type === "update_software" &&
    ACTIVE_STATUSES.has(command.status);
  const statusText = loading
    ? "Checking Pi status..."
    : isActive
      ? command.status === "requested"
        ? "Update queued"
        : "Updating and restarting..."
      : command?.status === "succeeded"
        ? command.message || "Update complete"
        : command?.status === "failed"
          ? command.message || "The last update failed"
          : "Update the Pi from GitHub";
  const updateFailed = command?.status === "failed";

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <button
        type="button"
        onClick={requestUpdate}
        disabled={requesting || isActive}
        className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 bg-emerald-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {requesting || isActive ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        ) : null}
        {requesting ? "Requesting..." : isActive ? "Pi update in progress" : "Update Raspberry Pi"}
      </button>
      <p
        className={`max-w-xs break-words text-xs ${
          updateFailed ? "text-red-600 dark:text-red-400" : "text-zinc-600 dark:text-zinc-400"
        }`}
        aria-live="polite"
      >
        {statusText}
      </p>
      {error && (
        <p className="max-w-xs text-xs text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
