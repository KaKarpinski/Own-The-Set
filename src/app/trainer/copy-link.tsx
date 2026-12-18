"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Invite link with a copy button (falls back to selecting the text when clipboard is blocked). */
export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        value={url}
        aria-label="Link zaproszenia"
        onFocus={(event) => event.currentTarget.select()}
        className="h-10 min-w-0 flex-1 truncate rounded-field border border-input bg-field px-3 font-mono text-xs text-muted-foreground outline-none focus-visible:border-ring"
      />
      <Button type="button" onClick={copy} className="h-10 rounded-field px-4">
        {copied ? "Skopiowano" : "Kopiuj"}
      </Button>
    </div>
  );
}
