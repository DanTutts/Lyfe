import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";

export type PushMessage = { title: string; body: string; url: string };

export function pushEnabled() {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.SUPABASE_SECRET_KEY,
  );
}

let configured = false;
function configure() {
  if (configured) return;
  setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:hello@lyfe.app",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
}

// Sends a notification to every phone a member has switched on.
// Returns how many phones it reached.
export async function sendToMembers(memberIds: string[], message: PushMessage): Promise<number> {
  if (!pushEnabled() || memberIds.length === 0) return 0;
  configure();
  const admin = createAdminClient();
  const { data: subs } = await admin.from("push_subscriptions").select("*").in("member_id", memberIds);

  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(message),
          { TTL: 60 * 60 * 6 },
        );
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        // The phone has turned notifications off or the app was removed.
        if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
      }
    }),
  );
  return sent;
}
