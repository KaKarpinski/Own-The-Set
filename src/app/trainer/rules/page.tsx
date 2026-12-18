import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { AppHeader, PageShell, PageSkeleton } from "@/components/page-shell";
import { requireRole } from "@/lib/auth/session";
import {
  appliesLabels,
  describeAction,
  describeCondition,
  parseConditionsParams,
} from "@/lib/progression/conditions";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { setDefaultRule } from "./actions";
import { DefaultButton } from "./default-button";

export const metadata: Metadata = { title: "Reguły progresji · Own The Set" };

export default function RulesPage() {
  return (
    <PageShell>
      <BackLink href="/trainer" label="Panel trenera" />
      <Suspense fallback={<PageSkeleton />}>
        <Rules />
      </Suspense>
    </PageShell>
  );
}

async function Rules() {
  const user = await requireRole("trainer", "/trainer/rules");
  const supabase = await createClient();
  const { data } = await supabase
    .from("progression_rules")
    .select("id, trainer_id, name, algorithm, params, is_default")
    .or(`trainer_id.is.null,trainer_id.eq.${user.id}`)
    .order("created_at");
  const rows = data ?? [];
  const system = rows.find((rule) => rule.trainer_id === null && rule.is_default);
  const own = rows.filter((rule) => rule.trainer_id === user.id);
  const hasOwnDefault = own.some((rule) => rule.is_default);

  return (
    <>
      <AppHeader
        title="Reguły progresji"
        subtitle="Domyślna reguła podpowiada ciężar we wszystkich Twoich planach"
      />

      {system ? (
        <section aria-labelledby="system-rule" className="flex flex-col gap-3">
          <h2 id="system-rule" className="text-sm font-semibold text-muted-foreground">
            Przykładowa reguła
          </h2>
          <RuleCard
            name={system.name}
            badges={
              <>
                <Badge>Przykładowa</Badge>
                {hasOwnDefault ? null : <Badge tone="primary">Domyślna</Badge>}
              </>
            }
          >
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              <li>
                Z ostatniej serii liczy szacowany ciężar maksymalny (e1RM), biorąc pod uwagę
                powtórzenia i zapas RIR.
              </li>
              <li>
                Za mało powtórzeń albo RIR poniżej celu: zmniejsza ciężar tak, żeby trafić w zakres
                z zaplanowanym RIR.
              </li>
              <li>Górna granica zakresu przy RIR co najmniej równym celowi: dokłada ciężar.</li>
              <li>W zakresie: bez zmian.</li>
              <li>
                Zmiana najwyżej o 10% na serię, zaokrąglona do sprzętu. Na kolejny trening dokłada
                jeden skok, jeśli wszystkie serie robocze trafiły w górną granicę.
              </li>
            </ul>
            {hasOwnDefault ? (
              <form action={setDefaultRule}>
                <DefaultButton />
              </form>
            ) : null}
          </RuleCard>
        </section>
      ) : null}

      <section aria-labelledby="own-rules" className="flex flex-col gap-3">
        <h2 id="own-rules" className="text-sm font-semibold text-muted-foreground">
          Twoje reguły
        </h2>
        {own.length === 0 ? (
          <p className="rounded-card border border-dashed border-input p-5 text-sm text-muted-foreground">
            Nie masz jeszcze własnych reguł. Ułóż regułę z warunków „jeżeli… to…”, np. jeżeli
            powtórzenia są poniżej zakresu, zmniejsz ciężar o 5 kg.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {own.map((rule) => {
              const params = parseConditionsParams(rule.params);
              return (
                <li key={rule.id}>
                  <RuleCard
                    name={rule.name}
                    href={`/trainer/rules/${rule.id}`}
                    badges={rule.is_default ? <Badge tone="primary">Domyślna</Badge> : null}
                  >
                    {params ? (
                      <>
                        <p className="text-sm text-muted-foreground">
                          Kiedy: {appliesLabels[params.applies]}
                        </p>
                        <ol className="flex flex-col gap-1.5 text-sm">
                          {params.conditions.map((condition, index) => (
                            <li key={index}>
                              <span className="text-muted-foreground">Jeżeli </span>
                              {describeCondition(condition)}
                              <span className="text-muted-foreground"> → </span>
                              {describeAction(condition)}
                            </li>
                          ))}
                        </ol>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Tej reguły nie da się wyświetlić w tej wersji aplikacji.
                      </p>
                    )}
                    {rule.is_default ? null : (
                      <form action={setDefaultRule}>
                        <input type="hidden" name="ruleId" value={rule.id} />
                        <DefaultButton />
                      </form>
                    )}
                  </RuleCard>
                </li>
              );
            })}
          </ul>
        )}
        <Link
          href="/trainer/rules/new"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Plus aria-hidden className="size-5" />
          Nowa reguła
        </Link>
      </section>
    </>
  );
}

function RuleCard({
  name,
  href,
  badges,
  children,
}: {
  name: string;
  href?: `/trainer/rules/${string}`;
  badges: ReactNode;
  children: ReactNode;
}) {
  return (
    <article aria-label={name} className="flex flex-col gap-3 rounded-card border bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
          {href ? (
            <Link
              href={href}
              className="inline-flex items-center gap-1 rounded-lg hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              {name}
              <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
            </Link>
          ) : (
            name
          )}
        </h3>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">{badges}</div>
      </div>
      {children}
    </article>
  );
}

function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "primary" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        tone === "primary" ? "bg-primary-tint text-primary" : "bg-secondary text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}
