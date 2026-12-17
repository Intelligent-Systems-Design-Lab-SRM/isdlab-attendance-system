import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import {
  getDeviceUpdateClient,
  type DeviceUpdateCommand,
} from "@/lib/device-update";

const COMMAND_FIELDS =
  "id,status,requested_at,started_at,finished_at,message";

async function isAuthorized(request: NextRequest): Promise<boolean> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token, process.env.ADMIN_PASSWORD);
}

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;

  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

function serverError() {
  return NextResponse.json(
    { error: "Could not communicate with the Raspberry Pi update service." },
    { status: 503, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const { data, error } = await getDeviceUpdateClient()
      .from("device_update_commands")
      .select(COMMAND_FIELDS)
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("Could not read Raspberry Pi update status:", error);
      return serverError();
    }

    return NextResponse.json(
      { command: (data as DeviceUpdateCommand | null) ?? null },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Could not read Raspberry Pi update status:", error);
    return serverError();
  }
}

export async function POST(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const client = getDeviceUpdateClient();
    const { data: activeCommand, error: activeError } = await client
      .from("device_update_commands")
      .select(COMMAND_FIELDS)
      .in("status", ["requested", "running"])
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (activeError) {
      console.error("Could not check for an active Raspberry Pi update:", activeError);
      return serverError();
    }

    if (activeCommand) {
      return NextResponse.json(
        {
          error: "A Raspberry Pi update is already in progress.",
          command: activeCommand as DeviceUpdateCommand,
        },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { data, error } = await client
      .from("device_update_commands")
      .insert({ status: "requested" })
      .select(COMMAND_FIELDS)
      .single();

    if (error) {
      if (error.code === "23505") {
        const { data: latestActiveCommand, error: latestActiveError } = await client
          .from("device_update_commands")
          .select(COMMAND_FIELDS)
          .in("status", ["requested", "running"])
          .order("requested_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (latestActiveError || !latestActiveCommand) {
          console.error(
            "Could not resolve a concurrent Raspberry Pi update request:",
            latestActiveError ?? error
          );
          return serverError();
        }
        return NextResponse.json(
          {
            error: "A Raspberry Pi update is already in progress.",
            command: latestActiveCommand as DeviceUpdateCommand,
          },
          { status: 409, headers: { "Cache-Control": "no-store" } }
        );
      }
      console.error("Could not request a Raspberry Pi update:", error);
      return serverError();
    }

    return NextResponse.json(
      { command: data as DeviceUpdateCommand },
      { status: 202, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Could not request a Raspberry Pi update:", error);
    return serverError();
  }
}
