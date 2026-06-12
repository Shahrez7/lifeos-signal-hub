"use client";

import { useEffect } from "react";
import { captureEvent } from "@/lib/analytics.client";

export function SignalViewTracker({ signalId }: { signalId: string }) {
  useEffect(() => {
    captureEvent("signal.viewed", { signalId });
  }, [signalId]);

  return null;
}
