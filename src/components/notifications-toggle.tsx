"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/app/actions";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type Status = "checking" | "unsupported" | "install" | "off" | "on" | "blocked" | "not-set-up";

export function NotificationsToggle() {
  const [status, setStatus] = useState<Status>("checking");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!PUBLIC_KEY) return setStatus("not-set-up");
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        const standalone = window.matchMedia("(display-mode: standalone)").matches;
        return setStatus(standalone ? "unsupported" : "install");
      }
      if (Notification.permission === "denied") return setStatus("blocked");
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setStatus(sub ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) });
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const { ok } = await savePushSubscription(json);
      setStatus(ok ? "on" : "off");
      if (!ok) setMessage("Couldn't save this phone. Try again.");
    } catch {
      setMessage("Something went wrong turning notifications on.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
    setStatus("off");
    setBusy(false);
  }

  async function test() {
    setBusy(true);
    const { reached } = await sendTestPush();
    setMessage(reached ? "Test sent. It should arrive in a few seconds." : "No phone reached. Try turning notifications off and on.");
    setBusy(false);
  }

  const note: Partial<Record<Status, string>> = {
    "not-set-up": "Notifications aren't switched on for Lyfe yet (see the setup guide).",
    install: "To get nudges on iPhone, add Lyfe to your home screen first (Share, then Add to Home Screen), and open it from there.",
    unsupported: "This browser can't show Lyfe notifications.",
    blocked: "Notifications are blocked. Allow them for Lyfe in your phone's Settings, then come back.",
  };

  return (
    <div className="flex flex-col gap-2 rounded-[20px] bg-white p-4 shadow-[0_1px_0_var(--color-line)]">
      <p className="font-extrabold">Nudges on this phone</p>
      {status === "checking" && <p className="text-sm text-muted">Checking...</p>}
      {note[status] && <p className="text-sm text-muted">{note[status]}</p>}
      {status === "off" && (
        <button disabled={busy} onClick={turnOn} className="h-11 rounded-full bg-coral text-sm font-extrabold text-white">
          Turn on notifications
        </button>
      )}
      {status === "on" && (
        <div className="grid grid-cols-2 gap-2">
          <button disabled={busy} onClick={test} className="h-11 rounded-full bg-ink text-sm font-extrabold text-white">
            Send a test
          </button>
          <button disabled={busy} onClick={turnOff} className="h-11 rounded-full border-2 border-line text-sm font-extrabold">
            Turn off
          </button>
        </div>
      )}
      {message && <p className="text-sm font-bold text-rust">{message}</p>}
    </div>
  );
}
