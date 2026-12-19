import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { BrandMark, PageShell, PageSkeleton } from "@/components/page-shell";
import { safeNextPath } from "@/lib/auth/paths";
import { getCurrentUser } from "@/lib/auth/session";
import { ForgetOfflinePages } from "@/components/forget-offline-pages";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Logowanie · Own The Set" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <PageShell>
      <ForgetOfflinePages />
      <header className="flex flex-col gap-2 pt-6">
        <BrandMark />
        <h1 className="text-3xl font-semibold tracking-tight">Zaloguj się</h1>
        <p className="text-muted-foreground">
          Pierwsze logowanie zakłada konto. Bez haseł: Google albo kod z e-maila.
        </p>
      </header>
      <Suspense fallback={<PageSkeleton />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function LoginContent({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(params.next);

  const user = await getCurrentUser();
  if (user) redirect(next ?? "/");

  return <LoginForm next={next} oauthError={params.error === "oauth"} />;
}
