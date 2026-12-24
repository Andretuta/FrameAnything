import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const styles = cva("inline-flex items-center rounded-md px-2 py-0.5 text-xs", {
  variants: { variant: { default: "bg-primary text-primary-foreground", outline: "border border-solid border-current" } },
  defaultVariants: { variant: "default" },
});
export function Badge({ className, asChild, variant, ...props }: ComponentProps<"span"> & VariantProps<typeof styles> & {asChild?: boolean}) {
  const Element = asChild ? Slot : "span";
  return <Element className={cn(styles({variant}), className)} {...props} />;
}
