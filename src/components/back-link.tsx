import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/** Small "‹ Back" link above a page header. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-mb-2 inline-flex w-fit items-center gap-1 rounded-lg text-sm text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ChevronLeft aria-hidden className="size-4" />
      {label}
    </Link>
  );
}
