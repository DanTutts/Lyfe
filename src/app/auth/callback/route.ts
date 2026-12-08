import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Handles the sign-in link in the email, for when it's opened in a browser.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(`${origin}/`);
}
