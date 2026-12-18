import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Administrator · Own The Set" };

// No admin panel in the MVP: the base exercise library is managed through the seed and Studio.
export default function AdminPage() {
  return (
    <PageShell>
      <Suspense fallback={<PageSkeleton />}>
        <AdminHome />
      </Suspense>
    </PageShell>
  );
}

async function AdminHome() {
  await requireRole("admin", "/admin");
  return (
    <>
      <AppHeader title="Administrator" />
      <Card>
        <p className="text-sm text-muted-foreground">
          Panel administratora pojawi się po MVP. Bibliotekę bazową ćwiczeń edytujesz w Supabase
          Studio.
        </p>
      </Card>
    </>
  );
}
