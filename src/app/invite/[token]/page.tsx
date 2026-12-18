import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BrandMark, Card, PageShell, PageSkeleton } from "@/components/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { homePathFor, loginPathWithNext } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteForm } from "./accept-form";

export const metadata: Metadata = { title: "Zaproszenie · Own The Set" };

const bigButton = "h-12 w-full rounded-xl text-base";

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <PageShell>
      <header className="pt-6">
        <BrandMark />
      </header>
      <Suspense fallback={<PageSkeleton />}>
        <Invite params={params} />
      </Suspense>
    </PageShell>
  );
}

async function Invite({ params }: Pick<PageProps<"/invite/[token]">, "params">) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data: rows }, user] = await Promise.all([
    supabase.rpc("get_invite", { p_token: token }),
    getCurrentUser(),
  ]);
  const invite = rows?.[0];
  const homeLink = user ? (
    <Link
      href={homePathFor(user.role)}
      className={buttonVariants({ variant: "outline", className: bigButton })}
    >
      Przejdź do aplikacji
    </Link>
  ) : null;

  if (!invite) {
    return (
      <Message
        title="Nieprawidłowy link"
        body="Ten link zaproszenia nie istnieje. Sprawdź, czy skopiowałeś go w całości."
      >
        {homeLink}
      </Message>
    );
  }
  if (invite.status === "used") {
    return (
      <Message
        title="Link już wykorzystany"
        body="Każdy link zaproszenia działa tylko raz. Jeśli to nie Ty z niego skorzystałeś, poproś trenera o nowy."
      >
        {homeLink}
      </Message>
    );
  }
  if (invite.status === "expired") {
    return (
      <Message
        title="Link wygasł"
        body={`Poproś trenera (${invite.trainer_name}) o nowy link zaproszenia.`}
      >
        {homeLink}
      </Message>
    );
  }

  const intro = (
    <div className="flex flex-col gap-2">
      <h1 className="text-3xl font-semibold tracking-tight">Zaproszenie od trenera</h1>
      <p className="text-muted-foreground">
        <span className="text-foreground">{invite.trainer_name}</span> zaprasza Cię do Own The Set.
        Dostaniesz plan treningowy i będziesz zapisywać w aplikacji swoje serie.
      </p>
    </div>
  );

  if (!user) {
    return (
      <>
        {intro}
        <Link
          href={loginPathWithNext(`/invite/${token}`)}
          className={buttonVariants({ className: bigButton })}
        >
          Zaloguj się i dołącz
        </Link>
      </>
    );
  }

  if (user.role === "trainer" || user.role === "admin") {
    return (
      <>
        {intro}
        <Card>
          <p className="text-sm text-muted-foreground">
            Jesteś zalogowany jako {user.role === "trainer" ? "trener" : "administrator"} (
            {user.email}). Zaproszenie jest dla konta podopiecznego. Wyloguj się i otwórz link
            ponownie.
          </p>
          <form action={signOut}>
            <button
              type="submit"
              className={buttonVariants({ variant: "outline", className: bigButton })}
            >
              Wyloguj
            </button>
          </form>
        </Card>
      </>
    );
  }

  return (
    <>
      {intro}
      <AcceptInviteForm token={token} trainerName={invite.trainer_name} />
      <p className="text-xs text-muted-foreground">Zalogowano jako {user.email}.</p>
    </>
  );
}

function Message({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{body}</p>
      </div>
      {children}
    </>
  );
}
