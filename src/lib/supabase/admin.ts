import { createClient } from "@supabase/supabase-js";

// Server-only client with the secret key. It skips row level security, so it is
// only used for sending notifications, never for anything a person asks for.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
