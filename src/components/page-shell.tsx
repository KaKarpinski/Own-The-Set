import type { ReactNode } from "react";
import { signOut } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

/** Mobile-first page column used by every screen. */
export function PageShell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-5 py-10">
      {children}
    </main>
  );
}

export function BrandMark() {
  return <p className="text-sm font-semibold tracking-wide text-primary">Own The Set</p>;
}

/** Header of signed-in screens: brand, greeting and a sign-out button. */
export function AppHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <BrandMark />
        <h1 className="text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{title}</h1>
        {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      <form action={signOut} className="shrink-0">
        <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
          Wyloguj
        </Button>
      </form>
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col gap-4 rounded-card border bg-card p-5 ${className}`}>
      {children}
    </section>
  );
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Ładowanie">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-muted" />
      <div className="h-32 animate-pulse rounded-card bg-muted" />
    </div>
  );
}
