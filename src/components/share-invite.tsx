"use client";

import { useState } from "react";
import { primaryButton, secondaryButton } from "@/components/ui";

// Sends an invite through the phone's own share sheet, email app or clipboard,
// so Lyfe doesn't need its own email service.
export function ShareInvite({ link, message, email, subject }: { link: string; message: string; email: string | null; subject: string }) {
  const [copied, setCopied] = useState(false);
  const mailto = `mailto:${email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;

  async function share() {
    if (!("share" in navigator)) return copy();
    try {
      await navigator.share({ title: subject, text: message });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex flex-col gap-2">
      <button onClick={share} className={primaryButton}>
        Send by message
      </button>
      <a href={mailto} className={secondaryButton}>
        Send by email
      </a>
      <button onClick={copy} className={secondaryButton}>
        {copied ? "Copied" : "Copy the invite"}
      </button>
      <p className="sr-only">{link}</p>
    </div>
  );
}
