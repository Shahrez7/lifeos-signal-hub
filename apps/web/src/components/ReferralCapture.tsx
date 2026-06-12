"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export function ReferralCapture() {
  const params = useSearchParams();
  const ref = params.get("ref");

  useEffect(() => {
    if (!ref) return;
    fetch("/api/referrals/capture", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ referrerId: ref }),
    }).catch(() => {});
  }, [ref]);

  return null;
}
