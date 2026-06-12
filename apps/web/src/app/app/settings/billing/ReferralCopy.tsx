"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function ReferralCopy({ referralUrl }: { referralUrl: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(`${window.location.origin}${referralUrl}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const display =
    typeof window !== "undefined" ? `${window.location.origin}${referralUrl}` : referralUrl;

  return (
    <div className="flex items-center gap-2">
      <Input readOnly value={display} className="font-mono text-xs" />
      <Button type="button" variant={copied ? "secondary" : "ghost"} className="h-10 shrink-0" onClick={copy}>
        {copied ? (
          <>
            <Check className="size-4" /> Copied
          </>
        ) : (
          <>
            <Copy className="size-4" /> Copy
          </>
        )}
      </Button>
    </div>
  );
}
