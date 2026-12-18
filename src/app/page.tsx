import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageShell, PageSkeleton } from "@/components/page-shell";
import { homePathFor, LOGIN_PATH } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/session";

// Entry point: sends signed-out users to /login and everyone else to their role's home.
export default function Home() {
  return (
    <PageShell>
      <Suspense fallback={<PageSkeleton />}>
        <RedirectByRole />
      </Suspense>
    </PageShell>
  );
}

async function RedirectByRole(): Promise<null> {
  const user = await getCurrentUser();
  redirect(user ? homePathFor(user.role) : LOGIN_PATH);
}
