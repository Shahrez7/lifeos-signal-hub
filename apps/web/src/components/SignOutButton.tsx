"use client";

import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth/auth.client";
import { cn } from "@/lib/cn";

export function SignOutButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      title="Sign out"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)] hover:text-[var(--color-foreground)] transition",
        className,
      )}
      onClick={() =>
        authClient.signOut({
          fetchOptions: { onSuccess: () => { window.location.href = "/"; } },
        })
      }
    >
      <LogOut className="size-4" />
    </button>
  );
}
