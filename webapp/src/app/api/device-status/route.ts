import { connection, NextResponse } from "next/server";
import { getDeviceUpdateClient } from "@/lib/device-update";

const ONLINE_WINDOW_MS = 90_000;

export async function GET() {
  await connection();
  try {
    const { data, error } = await getDeviceUpdateClient()
      .from("device_status")
      .select("last_seen_at,device_clock_at,software_version,commit_hash,commit_message")
      .eq("id", "attendance-pi")
      .maybeSingle();

    if (error) {
      console.error("Could not read attendance device status:", error);
      return NextResponse.json(
        { error: "Could not load device status." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const lastSeenAt = data?.last_seen_at ?? null;
    const heartbeatAge =
      typeof lastSeenAt === "string" ? Date.now() - new Date(lastSeenAt).getTime() : Number.NaN;
    const isOnline = heartbeatAge >= 0 && heartbeatAge <= ONLINE_WINDOW_MS;

    return NextResponse.json(
      {
        status: {
          is_online: isOnline,
          last_seen_at: lastSeenAt,
          device_clock_at: data?.device_clock_at ?? null,
          software_version: data?.software_version ?? null,
          commit_hash: data?.commit_hash ?? null,
          commit_message: data?.commit_message ?? null,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Could not read attendance device status:", error);
    return NextResponse.json(
      { error: "Could not load device status." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
