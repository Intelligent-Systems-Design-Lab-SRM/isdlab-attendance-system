import type { DeviceStatus } from "@/lib/types";

export type DeviceConnectionState = "online" | "offline" | "unavailable" | "unknown";

export function getDeviceConnectionState(
  status: DeviceStatus | null,
  unavailable = false
): DeviceConnectionState {
  if (unavailable) return "unavailable";
  if (!status?.last_seen_at) return "unknown";

  const lastSeenAt = Date.parse(status.last_seen_at);
  if (!Number.isFinite(lastSeenAt) || lastSeenAt > Date.now()) return "unknown";
  return status.is_online ? "online" : "offline";
}
