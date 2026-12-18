import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type DeviceUpdateCommand = {
  id: string;
  command_type: "update_software" | "sync_time";
  status: "requested" | "running" | "succeeded" | "failed";
  requested_at: string;
  started_at: string | null;
  finished_at: string | null;
  message: string | null;
};

let client: SupabaseClient | null = null;

export function getDeviceUpdateClient(): SupabaseClient {
  if (client) return client;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_KEY;

  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_KEY environment variables."
    );
  }

  client = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}
