"use client";

import { useEffect } from "react";
import { identifyUser } from "@/lib/analytics.client";

export function PostHogIdentify({
  userId,
  email,
  plan,
}: {
  userId: string;
  email?: string | null;
  plan?: string;
}) {
  useEffect(() => {
    identifyUser(userId, { email: email ?? undefined, plan });
  }, [userId, email, plan]);

  return null;
}
