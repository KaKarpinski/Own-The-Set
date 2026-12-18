import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { chooseRole } from "@/lib/auth/actions";
import { homePathFor, ONBOARDING_PATH } from "@/lib/auth/paths";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Kim jesteś? · Own The Set" };

const ROLE_OPTIONS = [
  {
    role: "athlete",
    title: "Podopiecznym",
    description: "Trenuję według planu od trenera i zapisuję serie na siłowni.",
  },
  {
    role: "trainer",
    title: "Trenerem",
    description: "Układam plany dla podopiecznych i sprawdzam, jak im idzie.",
  },
] as const;

export default function OnboardingPage() {
  return (
    <PageShell>
      <Suspense fallback={<PageSkeleton />}>
        <Onboarding />
      </Suspense>
    </PageShell>
  );
}

async function Onboarding() {
  const user = await requireUser(ONBOARDING_PATH);
  if (user.role) redirect(homePathFor(user.role));

  return (
    <>
      <AppHeader
        title="Kim jesteś?"
        subtitle="Wybierasz raz. Później zmieni to tylko administrator."
      />
      <form action={chooseRole} className="flex flex-col gap-3">
        {ROLE_OPTIONS.map((option) => (
          <Button
            key={option.role}
            type="submit"
            name="role"
            value={option.role}
            variant="outline"
            className="h-auto flex-col items-start gap-1 rounded-card px-5 py-4 text-left whitespace-normal"
          >
            <span className="text-lg font-semibold">{option.title}</span>
            <span className="text-sm font-normal text-muted-foreground">{option.description}</span>
          </Button>
        ))}
      </form>
      <p className="text-sm text-muted-foreground">
        Masz link zaproszenia od trenera? Otwórz go, a konto podopiecznego połączy się z trenerem
        automatycznie.
      </p>
    </>
  );
}
