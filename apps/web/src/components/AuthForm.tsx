"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/auth.client";
import { safeCallbackUrl } from "@/lib/auth-redirect";
import Link from "next/link";
import { TRIAL_DAYS } from "@/lib/trial";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Mode = "signin" | "signup";

export function AuthForm({
  mode: initialMode,
  redirectTo = "/onboarding",
}: {
  mode: Mode;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (mode === "signin") {
        const { error } = await authClient.signIn.email({ email, password });
        if (error) throw new Error(error.message ?? "Sign in failed");
      } else {
        const { error } = await authClient.signUp.email({
          email,
          password,
          name: name.trim() || email.split("@")[0] || "Operator",
        });
        if (error) throw new Error(error.message ?? "Sign up failed");
        router.refresh();
        await fetch("/api/referrals/claim", { method: "POST" }).catch(() => {});
      }
      const destination =
        mode === "signup" ? "/onboarding" : safeCallbackUrl(redirectTo, "/app/feed");
      router.push(destination);
      router.refresh();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-[var(--shadow-card-hover)]">
      <CardHeader>
        <CardTitle className="text-xl">
          {mode === "signin" ? "Sign in" : "Start your free trial"}
        </CardTitle>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          {mode === "signin"
            ? "Access your intelligence workspace"
            : `${TRIAL_DAYS}-day free trial · upgrade for Pro features`}
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="block text-xs font-medium text-[var(--color-muted-foreground)] mb-1.5">
                Name
              </label>
              <Input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[var(--color-muted-foreground)] mb-1.5">
              Email
            </label>
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-muted-foreground)] mb-1.5">
              Password
            </label>
            <Input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          {err && (
            <p className="text-sm text-[var(--color-destructive)] rounded-md bg-red-50 px-3 py-2">
              {err}
            </p>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        {mode === "signup" && (
          <p className="mt-4 text-center text-xs text-[var(--color-muted-foreground)] leading-relaxed">
            By creating an account, you agree to our{" "}
            <Link href="/legal/terms" className="text-[var(--color-accent)] hover:underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/legal/privacy" className="text-[var(--color-accent)] hover:underline">
              Privacy Policy
            </Link>
            .
          </p>
        )}
        <p className="mt-6 text-center text-sm text-[var(--color-muted-foreground)]">
          {mode === "signin" ? (
            <>
              New here?{" "}
              <button
                type="button"
                className="font-medium text-[var(--color-accent)] hover:underline"
                onClick={() => setMode("signup")}
              >
                Start free trial
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="font-medium text-[var(--color-accent)] hover:underline"
                onClick={() => setMode("signin")}
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </CardContent>
    </Card>
  );
}
