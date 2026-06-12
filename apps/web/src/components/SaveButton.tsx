"use client";

import { useState } from "react";
import { Bookmark } from "lucide-react";
import { captureEvent } from "@/lib/analytics.client";
import { Button } from "@/components/ui/button";

export function SaveButton({ signalId, initialSaved }: { signalId: string; initialSaved: boolean }) {
  const [saved, setSaved] = useState(initialSaved);
  const [pending, setPending] = useState(false);

  async function toggle() {
    if (pending) return;
    setPending(true);
    const next = !saved;
    setSaved(next);
    try {
      await fetch(`/api/signals/${signalId}/save`, { method: next ? "POST" : "DELETE" });
      if (next) captureEvent("signal.saved", { signalId });
    } catch {
      setSaved(!next);
    }
    setPending(false);
  }

  return (
    <Button
      type="button"
      variant={saved ? "secondary" : "ghost"}
      onClick={toggle}
      disabled={pending}
      className="h-9 px-3 text-xs"
    >
      <Bookmark className={`size-3.5 ${saved ? "fill-current" : ""}`} />
      {saved ? "Saved" : "Save"}
    </Button>
  );
}
