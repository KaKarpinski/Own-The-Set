import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChevronRight, ClipboardList, Dumbbell, TrendingUp } from "lucide-react";
import { AppHeader, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getRequestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";
import { createInvite, deleteInvite } from "./actions";
import { CopyLink } from "./copy-link";

export const metadata: Metadata = { title: "Panel trenera · Own The Set" };

export default function TrainerPage() {
  return (
    <PageShell>
      <Suspense fallback={<PageSkeleton />}>
        <TrainerHome />
      </Suspense>
    </PageShell>
  );
}

const dateFormat = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long" });

async function TrainerHome() {
  const user = await requireRole("trainer", "/trainer");
  const supabase = await createClient();
  const now = new Date();

  const [{ data: athletes }, { data: invites }, origin] = await Promise.all([
    supabase
      .from("trainer_athletes")
      .select(
        "athlete_id, accepted_at, athlete:profiles!trainer_athletes_athlete_id_fkey(display_name)",
      )
      .eq("trainer_id", user.id)
      .eq("status", "active")
      .order("accepted_at", { ascending: false }),
    supabase
      .from("trainer_invites")
      .select("id, token, expires_at")
      .is("accepted_at", null)
      .gt("expires_at", now.toISOString())
      .order("created_at", { ascending: false }),
    getRequestOrigin(),
  ]);

  return (
    <>
      <AppHeader title={`Cześć, ${user.displayName || "trenerze"}`} subtitle="Panel trenera" />

      <nav aria-label="Narzędzia trenera">
        <ul className="flex flex-col gap-3">
          <ToolLink
            href="/trainer/plans"
            icon={<ClipboardList aria-hidden className="size-5" />}
            title="Plany treningowe"
            description="Tygodnie, dni i ćwiczenia podopiecznych"
          />
          <ToolLink
            href="/trainer/exercises"
            icon={<Dumbbell aria-hidden className="size-5" />}
            title="Biblioteka ćwiczeń"
            description="Ćwiczenia bazowe i Twoje własne"
          />
          <ToolLink
            href="/trainer/rules"
            icon={<TrendingUp aria-hidden className="size-5" />}
            title="Reguły progresji"
            description="Jak aplikacja podpowiada ciężar podopiecznym"
          />
        </ul>
      </nav>

      <Card>
        <h2 className="text-lg font-semibold">Podopieczni</h2>
        {athletes && athletes.length > 0 ? (
          <ul className="flex flex-col divide-y divide-border" data-testid="athlete-list">
            {athletes.map((row) => (
              <li key={row.athlete_id}>
                <Link
                  href={`/trainer/athletes/${row.athlete_id}`}
                  className="flex items-center justify-between gap-3 rounded-lg py-3 hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                    {row.athlete?.display_name || "Bez nazwy"}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    {row.accepted_at ? `od ${dateFormat.format(new Date(row.accepted_at))}` : null}
                    <ChevronRight aria-hidden className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nie masz jeszcze podopiecznych. Wyślij komuś link zaproszenia.
          </p>
        )}
      </Card>

      <Card>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Zaproś podopiecznego</h2>
          <p className="text-sm text-muted-foreground">
            Link działa jeden raz i wygasa po 7 dniach. Podopieczny loguje się przez Google albo
            kodem z e-maila i od razu łączy się z Tobą.
          </p>
        </div>

        {invites && invites.length > 0 ? (
          <ul className="flex flex-col gap-4" data-testid="invite-list">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-col gap-2">
                <CopyLink url={`${origin}/invite/${invite.token}`} />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Ważny do {dateFormat.format(new Date(invite.expires_at))}</span>
                  <form action={deleteInvite}>
                    <input type="hidden" name="id" value={invite.id} />
                    <Button
                      type="submit"
                      variant="link"
                      size="xs"
                      className="px-0 text-muted-foreground"
                    >
                      Usuń link
                    </Button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        <form action={createInvite}>
          <Button type="submit" className="h-12 w-full rounded-xl text-base">
            Utwórz link zaproszenia
          </Button>
        </form>
      </Card>
    </>
  );
}

function ToolLink({
  href,
  icon,
  title,
  description,
}: {
  href: "/trainer/plans" | "/trainer/exercises" | "/trainer/rules";
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 rounded-card border bg-card p-5 transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
          {icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold">{title}</span>
          <span className="text-sm text-muted-foreground">{description}</span>
        </span>
        <ChevronRight aria-hidden className="size-5 text-muted-foreground" />
      </Link>
    </li>
  );
}
