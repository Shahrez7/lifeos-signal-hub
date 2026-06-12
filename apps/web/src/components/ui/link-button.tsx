"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { buttonVariants, type ButtonVariant, type ButtonSize } from "./button-variants";

type LinkButtonProps = {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
};

export function LinkButton({
  href,
  variant = "primary",
  size = "default",
  className,
  children,
}: LinkButtonProps) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant, size }), className)}>
      {children}
    </Link>
  );
}
