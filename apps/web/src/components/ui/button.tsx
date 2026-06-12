"use client";

import { cn } from "@/lib/cn";
import { buttonVariants, type ButtonVariant, type ButtonSize } from "./button-variants";

export type { ButtonVariant, ButtonSize };
export { buttonVariants };

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({ className, variant = "primary", size = "default", ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
