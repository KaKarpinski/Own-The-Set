# Own The Set: plan MVP

> Status: MVP wdrożone na produkcję (https://own-the-set.vercel.app) · 2026-12-19. Plan zamknięty; otwarte punkty do powrotu w kroku 10 („Otwarte po wdrożeniu”) i w „Po MVP”. Dalsze prace jako kolejne kroki (od 11).
> Źródło: Excel trenera `Kamil_karp.xlsx` (6 tygodni × dni A–D)

## 1. Cel MVP

Web app (PWA), w której trener przygotowuje plan treningowy, a podopieczny wykonuje go na siłowni. Podopieczny loguje każdą serię, dostaje **podpowiedź ciężaru na kolejną serię w trakcie treningu** i korzysta z timera przerw.

Zakres MVP:

- Next.js + Supabase
- autoryzacja z dwiema rolami: trener układa plan, podopieczny loguje trening
- słownik ćwiczeń i dodawanie ćwiczeń do planu
- import planu z Excela trenera (format jak w załączonym pliku); **tylko plan, bez historii wyników**
- jedna przykładowa reguła automatyzująca (korekta ciężaru seria po serii)
- timer przerwy między seriami
- offline-first na ekranie treningu

Poza MVP (później): docelowe reguły progresji uzgodnione z trenerem, wykresy i statystyki, eksport do .xlsx, panel trenera do analizy wielu podopiecznych.

## 2. Ustalenia techniczne (obowiązują wszystkie kroki)

1. **Web app jest jedynym źródłem prawdy (Supabase).** Excel służy tylko jako import (a w przyszłości ewentualnie eksport). Nie robimy formuł w Excelu ani synchronizacji w obie strony.
2. **Jedna seria to jeden wiersz w bazie** (`set_logs`). Nie zapisujemy tekstów typu „10 / 8 / 8”.
3. **Logika podpowiedzi to czysty moduł TS** (`lib/progression/`), bez I/O. Działa w przeglądarce natychmiast i offline. Ten sam kod może działać na serwerze.
4. **Offline-first na ekranie treningu:** stan sesji w IndexedDB (Dexie), kolejka synchronizacji do Supabase w tle, idempotentne zapisy (UUID generowane po stronie klienta).
5. **Podpowiedź na kolejną serię** liczona z e1RM (Epley z uwzględnieniem RIR), zaokrąglona do skoku ciężaru sprzętu. Parametry reguł trzymamy w konfiguracji, nie w kodzie.
6. **Zapisujemy podpowiedzi** (`suggested_weight`, `suggested_reps`, `followed_suggestion`), żeby móc później ocenić i dostroić algorytm.
7. **RLS w Supabase od pierwszej migracji:** trzy role.
   - **admin**: zarządza biblioteką bazową ćwiczeń.
   - **trener**: czyta bibliotekę bazową, zarządza własnymi ćwiczeniami i nadpisaniami, tworzy i edytuje plany swoich podopiecznych, **widzi ich treningi, serie i notatki** (tylko odczyt).
   - **podopieczny**: widzi swoje plany i ćwiczenia z nich, loguje swoje treningi i serie, **nie może dodawać ćwiczeń**.
8. Mobile-first UI, inspiracje z Mobbin. Język interfejsu: polski.

Proponowany stack (do potwierdzenia w kroku 1): Next.js (najnowszy stabilny, App Router) · TypeScript strict · Tailwind + shadcn/ui · `@supabase/ssr` · Supabase CLI (lokalna baza + migracje) · Dexie · Serwist (service worker / PWA) · Zod · Vitest · Playwright · SheetJS lub ExcelJS (parser) · pnpm · Vercel + Supabase (region EU).

## 3. Model danych (wersja 2, 2026-12-17)

Podział własności danych: **trener** zarządza biblioteką ćwiczeń i planami, a **podopieczny** zapisuje przebieg treningu.

```
-- wspólne / system
profiles          (id = auth.users.id, role: 'admin' | 'trainer' | 'athlete', display_name, body_weight_kg?)
trainer_athletes  (trainer_id, athlete_id, status, invited_at)        -- relacja + zaproszenia
equipment         (id, name, weight_step_kg, min_kg, max_kg)          -- sztanga 2.5, stos 5, hantle 2.5 …

-- trener: biblioteka ćwiczeń
exercises         (id, owner_trainer_id | NULL = biblioteka bazowa, name, aliases[],
                   equipment_id, load_type, is_unilateral, muscle_groups[],
                   default_cues, video_url, archived_at)
  load_type: 'weight_total' | 'weight_per_hand' | 'bodyweight' | 'bodyweight_plus' | 'time'
  owner_trainer_id = NULL → biblioteka bazowa (edytuje tylko admin)
trainer_exercise_overrides (trainer_id, exercise_id, default_cues, video_url?)   -- uwagi trenera do ćwiczenia bazowego

-- trener: plany
plans             (id, trainer_id, athlete_id, name, starts_on, status, source_file?)
plan_weeks        (id, plan_id, week_no)
plan_days         (id, plan_week_id, label 'A'..'D', order)
prescriptions     (id, plan_day_id, exercise_id, order, superset_group, sets,
                   rep_min, rep_max, duration_s, rir_min, rir_max, rest_s, tempo,
                   target_weight_kg?,      -- ciężar startowy od trenera (pusty start bez historii)
                   notes)                  -- uwagi do tego planu; wyświetlane razem z exercises.default_cues
progression_rules (id, trainer_id, name, params jsonb, is_default)

-- podopieczny: przebieg treningu
workouts          (id, athlete_id, plan_day_id, started_at, finished_at,
                   status: 'in_progress' | 'finished' | 'abandoned', notes)
workout_exercises (id, workout_id, prescription_id, exercise_id,   -- faktycznie wykonane ćwiczenie
                   status: 'done' | 'skipped' | 'substituted',
                   prescription_snapshot jsonb,                    -- wytyczne z chwili treningu
                   note)
set_logs          (id, workout_exercise_id, set_no, kind: 'warmup' | 'working',
                   weight_kg, reps, duration_s, rir_actual,
                   suggested_weight, suggested_reps, followed_suggestion, rule_id,
                   note, logged_at, client_updated_at)
```

Zasady:

- Uwagi do ćwiczenia są wielopoziomowe: `exercises.default_cues` (biblioteka) → `trainer_exercise_overrides.default_cues` (trener, jeśli jest, zastępuje bazowe) → `prescriptions.notes` (do konkretnego planu).
- Biblioteka ćwiczeń: bazowa (admin) + nadpisania trenera + ćwiczenia własne trenera. Podopieczny nie dodaje ćwiczeń; przy zamianie wybiera z tej biblioteki.
- Serie `warmup` nie są brane pod uwagę przez reguły progresji ani statystyki.
- `prescription_snapshot` chroni historię przed późniejszą edycją planu przez trenera.
- Typ obciążenia (`load_type`) decyduje, co reguła podpowiada: kg, dodatkowe kg, powtórzenia czy czas.

Mapowanie z Excela (tylko plan): B–K to `prescriptions` (SERIE → `sets`, POWTÓRZENIA → `rep_min/rep_max` lub `duration_s`, RIR → `rir_min/max`, PRZERWY → `rest_s`, TEMPO, URZĄDZENIE → `equipment`, UWAGI → `notes` lub `default_cues`, do decyzji na ekranie podglądu). Kolumna „kg” z tygodnia 1 może posłużyć jako `target_weight_kg`. Kolumn „zrobione POW.”, „kg” z kolejnych tygodni oraz L/M **nie importujemy**.

## 4. Kroki do realizacji (każdy dla osobnego agenta)

Konwencja dla każdego agenta: przeczytaj ten plik i `docs/decisions.md` (jeśli istnieje), pracuj na osobnej gałęzi, nie zmieniaj ustaleń z sekcji 2 bez dopisania decyzji, a na końcu opisz, co zostało zrobione i co zostaje otwarte.

```
0 Mobbin ──┐
1 Repo ────┼─ 2 Schemat ─┬─ 3 Auth ─┬─ 5 Ćwiczenia/plan ─┐
           │             │          └─ 4 Import Excela ──┤
           │             └─ 6 Silnik reguł ──────────────┤
           └─ 7 Offline/PWA ─────────────────────────────┴─ 8 Ekran treningu (+ 9 Timer) ─ 9b Widok trenera ─ 10 QA/deploy
```

### Krok 0: Research widoków (Mobbin)

- **Cel:** zebrać referencje UI dla kluczowych ekranów.
- **Zakres:** logowanie serii w aplikacjach treningowych (Strong, Hevy, Fitbod itp.), timer przerwy, lista ćwiczeń w dniu, edytor planu po stronie trenera, onboarding/zaproszenie.
- **Rezultat:** kolekcja w Mobbin + `docs/ui-references.md` (ekran → 2–3 referencje → co bierzemy, czego unikamy) + lista ekranów MVP z ich stanami (pusty, w trakcie, offline, błąd).
- **Kryterium:** każdy ekran z kroków 3, 5, 8 i 9 ma przynajmniej jedną referencję.
- **Stan (2026-12-18):** ekran treningu i timer mają referencje i klikalny prototyp; kolor wiodący to mięta `#4FE0B5`. Szczegóły, tokeny theme i link do prototypu: `docs/ui-references.md`.

### Krok 1: Bootstrap repozytorium

- **Cel:** szkielet projektu, na którym pracują kolejne agenty.
- **Zakres:** Next.js (App Router, TS strict), Tailwind, shadcn/ui, ESLint/Prettier, Vitest, Playwright, Supabase CLI (`supabase init`, lokalny start), `.env.example`, skrypt generowania typów z bazy, CI (lint, typecheck, test), `README` z instrukcją uruchomienia.
- **Kryterium:** `pnpm dev` działa z lokalnym Supabase, a CI jest zielone na pustym projekcie.
- **Stan (2026-12-18):** zrobione na gałęzi `step-1-bootstrap`. Theme z kroku 0 wdrożony w `src/app/globals.css` (mapowanie na zmienne shadcn w `docs/ui-references.md`). Klienci Supabase w `src/lib/supabase/` (bez proxy odświeżającego sesję, to krok 3). Instrukcja uruchomienia i skrypty: `README.md`. Otwarte: pierwszy przebieg CI na GitHubie (po pushu), testy na bazie w CI (krok 2).

### Krok 2: Schemat bazy, RLS i seed

- **Cel:** migracje SQL zgodne z sekcją 3.
- **Zakres:** tabele, klucze, indeksy, polityki RLS (admin / trener / podopieczny, patrz sekcja 2 pkt 7), wygenerowane typy TS, seed: słownik sprzętu ze skokami ciężaru oraz **biblioteka bazowa** (`owner_trainer_id = NULL`) z ćwiczeń wyciągniętych z Excela (ujednolicone nazwy i aliasy, np. „Martwy ciąg” i „Martwy ciąg trap bar”).
- **Kryterium:** testy RLS (SQL lub Vitest na lokalnej bazie) potwierdzają, że: podopieczny nie widzi cudzych danych i nie może dodać ćwiczenia; trener widzi tylko swoich podopiecznych (w tym ich serie i notatki), nie może edytować biblioteki bazowej ani cudzych ćwiczeń; admin może edytować bibliotekę bazową.
- **Stan (2026-12-18):** zrobione na gałęzi `step-2-schema`. Migracja `supabase/migrations/20261218164643_init_schema.sql`, testy RLS w pgTAP (`supabase/tests/database/rls.test.sql`, 51 asercji, `pnpm db:test`), nowy job CI „Database (migracje, RLS, typy)”. Odstępstwa od sekcji 3: kolumny `order` nazywają się `position`; `trainer_athletes` ma `accepted_at`; `progression_rules.trainer_id = NULL` to reguła systemowa, a kolumna `algorithm` wskazuje implementację. Otwarte: biblioteka bazowa w seedzie jest wstępna (11 ćwiczeń z prototypu i planu), bo plik Excela nie jest w repo; uzupełnić z Excela (krok 4). Zapis do `trainer_athletes` (zaproszenia) zostaje dla kroku 3.
- **Zmiana (2026-12-18, przed wdrożeniem bazy w chmurze):** rola wybierana przy pierwszym logowaniu. `profiles.role` jest `NULL` do wyboru, RPC `public.choose_role` pozwala raz wybrać `trainer` albo `athlete`, konto bez roli nie może niczego zapisać. Testy: 63 asercje.

### Krok 3: Autoryzacja i role

- **Cel:** logowanie trenera i podopiecznego.
- **Zakres:** Supabase Auth (e-mail magic link lub hasło, do decyzji), middleware z `@supabase/ssr`, rola w `profiles` (trainer / athlete / admin; konto admina nadawane ręcznie w bazie, bez panelu admina w MVP), zaproszenie podopiecznego przez trenera (link), ochrona tras `/trainer/*` i `/app/*`.
- **Kryterium:** E2E w Playwright: trener zaprasza, podopieczny akceptuje i oboje widzą właściwe widoki.
- **Stan (2026-12-18):** zrobione na gałęzi `step-3-auth-setup`. Logowanie bez haseł: Google (OAuth) i 6-cyfrowy kod z e-maila (rozwiązuje problem magic linka w PWA, pytanie 11). Pierwsze logowanie zakłada konto bez roli, ekran `/onboarding` pozwala raz wybrać trenera albo podopiecznego. Zaproszenia: tabela `trainer_invites` (jednorazowy link, 7 dni) i RPC `get_invite` / `accept_invite` (migracja `20261218172546_trainer_invites.sql`, 20 testów pgTAP). Sesję odświeża `src/proxy.ts`, role sprawdzają strony (`src/lib/auth/session.ts`). E2E: `e2e/auth.spec.ts` (kody czytane z Mailpit), w CI job E2E startuje lokalny Supabase. Otwarte: klucze Google (konfiguracja w README), na produkcji własny SMTP do wysyłki kodów (krok 10), test logowania Google w zainstalowanej PWA na iPhonie.

### Krok 4: Import planu z Excela

- **Cel:** wczytanie pliku trenera do `plans/weeks/days/prescriptions`.
- **Zakres:** parser po stronie serwera, który:
  - wykrywa bloki „tydzień N” i nagłówki dni A–D,
  - **odkręca daty utworzone przez Excela** z powrotem na zakresy (`2026-08-12` → „8-12”, `2026-02-03` w kolumnie RIR → „2-3”),
  - rozpoznaje superserie z prefiksów „A1)”/„A2)”,
  - parsuje przerwy (`120`, `"120'"`, `"-"`), czas („30s”) i tempo,
  - dopasowuje nazwy ćwiczeń do słownika (fuzzy + aliasy).

  Następnie **ekran podglądu z możliwością poprawek** przed zapisem. Wyników (historii) nie importujemy.

- **Kryterium:** testy jednostkowe na załączonym pliku, w którym wszystkie 6 tygodni i 4 dni są poprawnie zmapowane, a nierozpoznane komórki trafiają do listy ostrzeżeń.
- **Stan (2026-12-18):** zmiana zakresu: zamiast funkcji importu w aplikacji (upload, podgląd, poprawki) jednorazowe przeniesienie planu do bazy. Plik ma 8 tygodni × 4 dni, 214 pozycji (tydzień 1 bez nagłówka, od tygodnia 7 inny układ kolumn wyników; litery kolumn z sekcji 3 nie pasowały: TEMPO to L, URZĄDZENIE M, UWAGI N, a O/P to notatki z treningów). Wynik: skrypt SQL `fixtures/private/plan-seed.sql` (poza gitem, bo repo jest publiczne), uruchamiany raz lokalnie i raz na produkcji. Skrypt wiąże podopiecznego z trenerem, zapisuje linki do filmów z nazw ćwiczeń jako nadpisania trenera (`trainer_exercise_overrides.video_url`) i tworzy plan. Uwagi trafiają do `prescriptions.notes`, ciężar startowy tylko z kolumny „kg” tygodnia 1. Biblioteka bazowa w `supabase/seed.sql` obejmuje wszystkie ćwiczenia z pliku (aliasy z pisownią trenera) oraz sprzęt „Maszyna Smitha”. Otwarte: kolumna „kg” z tygodni 7–8 wygląda na ciężary zadane przez trenera, a przeniesiony jest tylko tydzień 1 (do potwierdzenia z trenerem).

### Krok 5: Ćwiczenia i edytor planu (trener)

- **Cel:** ręczne dodawanie i edycja ćwiczeń oraz planu.
- **Zakres:** CRUD biblioteki ćwiczeń (nazwa, sprzęt, typ obciążenia, jednostronne, partie mięśniowe, link do wideo, domyślne uwagi; przeglądanie biblioteki bazowej i dopisywanie własnych uwag do ćwiczeń bazowych przez `trainer_exercise_overrides`), edytor dnia (w tym opcjonalny ciężar startowy) (dodaj ćwiczenie, serie, zakres powtórzeń, RIR, przerwa, tempo, superseria, kolejność), duplikowanie tygodnia, przypisanie planu podopiecznemu.
- **Kryterium:** trener potrafi bez Excela odtworzyć dzień A z tygodnia 1.
- **Podział na podkroki (2026-12-18).** Każdy podkrok to osobny PR na gałęzi `step-5-plan-editor` (lub gałęziach od niej), z testami i sprawdzeniem UI w przeglądarce (1440 i 375 px). Wygląd: ciemny theme i komponenty z makiety ekranu treningu (`docs/ui-references.md`), układ wzorowany na referencjach z Mobbin podanych przy podkrokach. Teksty UI po polsku.

  - **5.1 Biblioteka ćwiczeń (lista).** Route `/trainer/exercises`, link z panelu trenera. Jedna lista: ćwiczenia bazowe i własne trenera (oznaczone „Własne”), bez zarchiwizowanych. Wyszukiwarka po nazwie i aliasach, filtry partii mięśniowej i sprzętu jako chipy z możliwością usunięcia, grupowanie alfabetyczne, pod nazwą sprzęt i typ obciążenia. Przycisk „Dodaj własne ćwiczenie”. Lista jest komponentem wielokrotnego użytku: w 5.4 służy też do wyboru ćwiczeń do dnia (zaznaczanie kilku naraz). Referencje: [WHOOP – Select exercises](https://mobbin.com/screens/714c18bc-6212-45ed-b7f7-fcfe82f73ca6), [Bevel – Library](https://mobbin.com/screens/a2370c2a-85dd-4931-acdd-17010a84a01a). Kryterium: trener znajduje „Martwy ciąg trap bar” po aliasie i filtruje po sprzęcie; podopieczny nie ma dostępu do trasy. **Stan (2026-12-18):** zrobione. Logika wyszukiwania i filtrów w `src/lib/exercises/library.ts` (testy jednostkowe), strona `src/app/trainer/exercises/`, E2E `e2e/exercise-library.spec.ts`. Przycisk „Dodaj własne ćwiczenie” dochodzi w 5.2 razem z formularzem.
  - **5.2 Formularz ćwiczenia.** Dodawanie i edycja własnego ćwiczenia: nazwa, „Skopiuj z ćwiczenia” (wypełnia pola z istniejącego, np. bazowego), sprzęt, typ obciążenia (przełącznik: ciężar / na rękę / masa ciała / masa ciała + kg / czas), jednostronne, partie mięśniowe (chipy), link do wideo, wskazówki dla podopiecznego (`default_cues`). Usunięcie to archiwizacja (`archived_at`), bo ćwiczenie może być w planach. Ćwiczenie bazowe otwiera się tylko do odczytu, z edycją własnych wskazówek i wideo trenera (`trainer_exercise_overrides`). Bez reguł progresji (patrz log decyzji). Walidacja zod po stronie serwera. Referencje: [Bevel – Add custom exercise](https://mobbin.com/screens/121c312e-6acf-4c1c-893b-e3a91b65593a) (układ), [WHOOP – Custom exercise](https://mobbin.com/screens/1b15e455-dd35-4bd2-8406-53bdb386f34c) (pole opisu). Kryterium: E2E: trener dodaje, edytuje i archiwizuje własne ćwiczenie; dopisuje wskazówkę do ćwiczenia bazowego i widzi ją zamiast domyślnej. **Stan (2026-12-18):** zrobione. Trasy `/trainer/exercises/new` (z `?from=<id>` dla „Utwórz własną wersję”) i `/trainer/exercises/[exerciseId]` (własne: edycja i archiwizacja; bazowe: podgląd i własne wskazówki/wideo). Walidacja `src/lib/exercises/form.ts` (testy jednostkowe), E2E `e2e/exercise-form.spec.ts`. Next 16 trzyma odwiedzone strony ukryte w DOM (`<Activity>`), więc formularze mają `id` z `useId` i czyszczą szkic po wyjściu ze strony.
  - **5.3 Plany: lista i szkielet planu.** Route `/trainer/plans`: lista planów (nazwa, podopieczny, status, liczba tygodni). Tworzenie planu: nazwa, podopieczny (z aktywnych), data startu, liczba tygodni, dni w tygodniu (A–D domyślnie), status `draft`. Widok planu: przełącznik tygodni, w tygodniu lista dni z liczbą ćwiczeń, wejście do edytora dnia. Zmiana nazwy, podopiecznego i statusu (szkic / aktywny / zarchiwizowany); aktywacja to „przypisanie” planu, które zobaczy podopieczny. Plan przeniesiony skryptem z kroku 4 musi się tu poprawnie wyświetlić. Kryterium: E2E: trener tworzy plan 2 tygodnie × 2 dni dla podopiecznego i aktywuje go. **Stan (2026-12-18):** zrobione. Szkielet planu tworzy RPC `public.create_plan` (migracja `20261218204313_create_plan.sql`, jedna transakcja, uprawnienia z RLS, 10 testów pgTAP). Trasy `/trainer/plans`, `/trainer/plans/new`, `/trainer/plans/[planId]?week=N` (podgląd dni z receptami, numeracja 1, 2, A1, A2; ustawienia planu w rozwijanej karcie). Plan ze skryptu z kroku 4 wyświetla się poprawnie (8 tygodni, 214 pozycji). E2E `e2e/plans.spec.ts`. Jeden aktywny plan na podopiecznego: unikalny indeks częściowy i trigger (migracja `20261218205628_one_active_plan_per_athlete.sql`, 6 testów pgTAP). Aktywacja nowego planu archiwizuje poprzedni aktywny plan tego samego trenera; formularz uprzedza o tym przed zapisem.
  - **5.4 Edytor dnia.** Karty ćwiczeń jak w Bevelu, w stylu makiety. Karta pokazuje nazwę, sprzęt i receptę w jednej linii („4 × 8–12 · RIR 2 · 120 s · tempo 3121 · 70 kg”). Kliknięcie otwiera arkusz edycji recepty: liczba serii, zakres powtórzeń (albo czas dla `time`), RIR (zakres), przerwa, tempo, ciężar startowy (ukryty dla `bodyweight` i `time`), uwagi do planu. Recepta jest jedna na ćwiczenie w dniu (jak w modelu danych), bez osobnych wierszy na każdą serię. Dodawanie ćwiczeń przez listę z 5.1 (kilka naraz). Superseria: zaznaczone ćwiczenia łączone w grupę (przerywana ramka, etykiety A1/A2), „Rozłącz”. Kolejność: przyciski w górę / w dół (bez biblioteki drag and drop w MVP). Usuwanie ćwiczenia z dnia. Zapis całego dnia jednym przyciskiem „Zapisz”, w jednej transakcji w bazie. Referencje: [Bevel – Create workout](https://mobbin.com/screens/982aa542-5b90-4a06-8e9e-05c2f8cbf628), [WHOOP – superseria](https://mobbin.com/screens/4d41548e-41bc-45c5-8e4e-2a9204a6d18d). Kryterium: trener odtwarza dzień A z tygodnia 1 bez Excela (E2E na danych testowych). **Stan (2026-12-18):** zrobione. Trasa `/trainer/plans/[planId]/days/[dayId]`, link „Edytuj dzień” w widoku planu. Zapis przez RPC `public.save_plan_day` (migracja `20261218210015_save_plan_day.sql`, 9 testów pgTAP): istniejące recepty są aktualizowane w miejscu, nie kasowane, więc historia treningów (`workout_exercises.prescription_id`) zostaje podpięta. Superserie i kolejność jako bloki (cała superseria przesuwa się razem, w środku można zmienić kolejność), logika i walidacja recepty w `src/lib/plans/day.ts` (testy jednostkowe). Wybór ćwiczeń: biblioteka z 5.1 w trybie zaznaczania. E2E `e2e/day-editor.spec.ts` na ćwiczeniach bazowych.
  - **5.5 Duplikowanie tygodnia.** W widoku planu „Duplikuj tydzień”: kopia wszystkich dni i recept jako nowy tydzień na końcu planu, potem edycja jak zwykle. Kopiowanie w bazie (RPC w jednej transakcji), test pgTAP. Kryterium: E2E: tydzień 1 skopiowany jako tydzień 2 ma te same ćwiczenia, recepty i superserie. **Stan (2026-12-18):** zrobione. Przycisk „Duplikuj tydzień N” pod dniami w widoku planu, RPC `public.duplicate_plan_week` (migracja `20261218221941_duplicate_plan_week.sql`, 6 testów pgTAP) dopisuje kopię jako ostatni tydzień (najwyżej 52) i otwiera ją. E2E `e2e/duplicate-week.spec.ts` sprawdza też, że edycja kopii nie zmienia oryginału.

### Krok 6: Silnik reguł (przykładowa reguła)

- **Cel:** `suggestNextSet()` jako czysty moduł z testami.
- **Zakres:**

  ```ts
  suggestNextSet({ prescription, doneThisSession, history, equipment, params })
    → { weightKg, repTarget, reason, ruleId }
  ```

  Reguła przykładowa „e1RM-autoreg”:
  1. e1RM = waga × (1 + (powt. + RIR) / 30)
  2. ciężar docelowy dla `rep_min + rir_target`
  3. zaokrąglenie w dół do `equipment.weight_step_kg`
  4. poprawka na zmęczenie między seriami (parametr)
  5. w drugą stronę: powyżej `rep_max` przy RIR ≥ cel → dołożenie ciężaru
  6. ćwiczenia z masą ciała/czasem → podpowiedź powtórzeń/czasu zamiast kg

  Do tego `suggestFirstSet()`: kolejność źródeł to poprzednia sesja tego ćwiczenia, potem `target_weight_kg` od trenera, a gdy nie ma żadnego, brak podpowiedzi (pusty start). Serie `warmup` są pomijane. Reguła jest wymienna przez `ruleId`, a parametry pochodzą z `progression_rules.params`.

- **Kryterium:** testy na prawdziwych seriach z Excela, np. 70 kg × 6 przy RIR 2 i zakresie 8–12 → 65 kg; 75/80/85 kg × 12/12/12 przy wyproście kolan → podpowiedź dołożenia. Czytelne `reason` po polsku.

- **Podział na podkroki (2026-12-18).** Każdy podkrok to osobny commit na gałęzi `step-6-progression-engine`, z testami jednostkowymi (Vitest). Krok 6 nie ma UI: podpowiedzi pokaże ekran treningu w kroku 8. Kod w `src/lib/progression/`, czyste funkcje bez Supabase i bez Reacta, żeby działały też offline (krok 7).

  - **6.1 Podstawy obliczeń.** Typy wejścia i wyjścia (`SetLog`, `PrescriptionInput`, `EquipmentInput`, `Suggestion`). e1RM Epleya z RIR: `waga × (1 + (powt. + RIR) / 30)` i odwrotność (ciężar dla danej liczby powtórzeń + RIR). Zaokrąglanie w dół do `weight_step_kg` z `min_kg`/`max_kg` sprzętu (hantle: kg na jedną hantlę). Cel RIR z recepty (`rir_min`, a gdy brak, parametr domyślny). Parametry reguły z `progression_rules.params` przez zod z wartościami domyślnymi, więc `'{}'` z seeda działa. Kryterium: testy e1RM, zaokrągleń i parametrów.
  - **6.2 Podpowiedź na kolejną serię: `suggestNextSet()` (reguła „e1rm-autoreg”).** Na podstawie ostatniej serii roboczej z tej sesji (rozgrzewka pominięta): powtórzenia poniżej `rep_min` albo RIR poniżej celu → mniejszy ciężar z e1RM; `rep_max` osiągnięte przy RIR ≥ cel → dołożenie; w zakresie → bez zmian. Poprawka na zmęczenie między seriami (parametr). Bezpiecznik: zmiana najwyżej o `maxChangePct` (parametr) na serię. `bodyweight` → cel powtórzeń, `time` → cel czasu, `bodyweight_plus` → liczymy tylko dociążenie. Brak RIR w serii → przyjmujemy cel (bez korekty z RIR). `reason` po polsku, np. „6 powt. przy RIR 2, poniżej zakresu 8–12: zmniejsz do 65 kg”. Kryterium: oba przypadki z Excela powyżej plus ćwiczenie z masą ciała i na czas.
  - **6.3 Pierwsza seria: `suggestFirstSet()`.** Źródła po kolei: poprzednia sesja tego ćwiczenia (ostatnia seria robocza, z dołożeniem, jeśli wszystkie serie robocze trafiły w `rep_max` przy RIR ≥ cel), potem `target_weight_kg` od trenera, potem brak podpowiedzi (pusty start). Kryterium: testy trzech źródeł i pominięcia rozgrzewki.
  - **6.4 Wymienność reguł.** Rejestr reguł po `progression_rules.algorithm` (na razie jedna: `e1rm-autoreg`), funkcja wybierająca regułę trenera albo systemową domyślną, opis parametrów w komentarzu modułu. Nieznany `algorithm` → brak podpowiedzi zamiast błędu. Kryterium: test rejestru i nieznanej reguły; `pnpm check` zielony.

  - **6.5 Reguła warunkowa (silnik).** Drugi algorytm w rejestrze: `conditions`. Parametry w `progression_rules.params` (zod): `version` (numer schematu, żeby późniejsza zmiana struktury warunków dała się przekonwertować migracją), `applies` (`next_set` | `next_session`) i lista do 4 warunków sprawdzanych po kolei, pierwszy pasujący wygrywa, żaden → bez zmian. Warunek: część „jeżeli” `reps` (`below_range` | `in_range` | `at_top`, opcjonalnie) i `rir` (`below_target` | `at_target` | `above_target`, opcjonalnie), łączone przez „i”; część „to” `action` (`decrease` | `increase` | `keep`), `amount`, `unit` (`kg` | `percent` | `step`, czyli skok sprzętu). Progi zawsze względem recepty (zakres powtórzeń, cel RIR), nie liczby wpisane na sztywno, bo jedna reguła obsługuje wszystkie ćwiczenia. Wynik zawsze zaokrąglony do sprzętu i obcięty do `min_kg`/`max_kg`. Ćwiczenia z masą ciała i na czas: reguła warunkowa nie podpowiada (MVP). Kryterium: testy, m.in. „jeżeli powtórzenia poniżej zakresu, to ciężar −5 kg” i „jeżeli górna granica i RIR powyżej celu, to +1 skok”.
  - **6.6 Panel reguł.** Route `/trainer/rules`, kafel na panelu trenera. Lista: reguła systemowa „e1RM-autoreg” jako przykładowa (tylko do odczytu, opis prostym językiem, co robi), pod nią reguły trenera. Znaczek „Domyślna” i akcja „Ustaw jako domyślną”: trener ma jedną domyślną regułę dla wszystkich swoich planów (bez wyboru reguły per ćwiczenie, patrz log decyzji); bez własnej domyślnej działa systemowa. Przełączenie domyślnej w jednej transakcji (indeks `progression_rules_one_default_key` już pilnuje jednej). Kryterium: E2E: trener widzi przykładową regułę i ustawia swoją jako domyślną.
  - **6.7 Kreator reguły warunkowej.** Formularz w formie zdania, wzorowany głównie na rozwijanych polach w linii z Linktree ([Rules](https://mobbin.com/screens/babfd250-764a-4950-b6bd-0f5cec447694), wybór użytkownika), z podziałem „Jeżeli / To” jak w SmartThings ([Edit routine](https://mobbin.com/screens/2043483e-3ffc-4a75-bf67-72874dbdf917)): „Jeżeli [powtórzenia ▾] [poniżej zakresu ▾] [i RIR ▾ …] to [zmniejsz ▾] ciężar o [5] [kg ▾]”. Pola stałe (np. „ciężar”) są tekstem, wybieralne to chipy/listy; „i RIR” dodaje się przyciskiem. Do 4 warunków, „Dodaj warunek”, usuwanie, kolejność przyciskami. Nad warunkami nazwa i „Kiedy: następna seria / następny trening”. Na dole „Sprawdź na przykładzie” (jak „Preview” w Monarch, [Create rule](https://mobbin.com/screens/2c8bb220-e5a6-48fb-825f-18d75147701f)): recepta 8–12, RIR 2, seria np. 70 kg × 6 przy RIR 2 → wynik i `reason` z prawdziwego silnika, obok wynik reguły przykładowej dla porównania. Zapis, edycja, usunięcie (`set_logs.rule_id` → null). Walidacja zod na serwerze. Kryterium: E2E: trener tworzy regułę z przykładu, sprawdza ją na przykładzie, ustawia jako domyślną.

  Założenia do potwierdzenia z trenerem (pytania 7–10 z sekcji 6), przyjęte na MVP: `bodyweight_plus` liczy tylko dociążenie, bez masy ciała; kg przy hantlach to jedna hantla; przy zakresie RIR cel to dolna granica; ćwiczenia jednostronne liczą powtórzenia na stronę (dla reguły bez znaczenia).

  **Stan (2026-12-18):** zrobione 6.1–6.7 na gałęzi `step-6-progression-engine`. Silnik w `src/lib/progression/` (czyste funkcje, 51 testów Vitest): `math.ts` (e1RM, zaokrąglanie do sprzętu), `e1rm-autoreg.ts` (reguła przykładowa, parametry w komentarzu modułu: `defaultRirTarget` 2, `fatiguePct` 1, `maxChangePct` 10, `defaultStepKg` 2,5), `conditions.ts` (reguła warunkowa), `index.ts` (rejestr, `suggestNextSet`, `suggestFirstSet`, `pickRule`). Oba przypadki z Excela w testach: 70 kg × 6 przy RIR 2 → 65 kg; wyprost kolan 75/80/85 × 12 (8–12, RIR 3, stos co 5 kg) → 80, 85, 90 kg. Panel `/trainer/rules` (kafel na panelu trenera) i kreator `/trainer/rules/new`, `/trainer/rules/[ruleId]` z podglądem „Sprawdź na przykładzie” liczonym prawdziwym silnikiem. Domyślną regułę przełącza RPC `public.set_default_progression_rule` (migracja `20261218225414_default_progression_rule.sql`, `NULL` = wraca systemowa, 10 testów pgTAP). Walidacja reguły `src/lib/rules/form.ts` (testy jednostkowe), E2E `e2e/rules.spec.ts`. Otwarte: założenia z pytań 7–10 do potwierdzenia z trenerem; podpowiedzi pokaże ekran treningu (krok 8).

### Krok 7: Warstwa offline i PWA

- **Cel:** trening działa bez sieci.
- **Zakres:** Dexie (lokalne tabele: aktywny plan, ćwiczenia, workout, set_logs), pobranie planu na urządzenie przed treningiem, kolejka synchronizacji (retry, backoff, idempotencja po UUID, strategia konfliktów: last-write-wins po `client_updated_at`), Serwist (cache app shell), manifest PWA i instalacja na ekranie głównym, wskaźnik stanu synchronizacji.
- **Kryterium:** E2E w trybie offline: rozpoczęcie treningu, zapis 3 serii, powrót sieci i dane w Supabase bez duplikatów.

- **Podział na podkroki (2026-12-19, propozycja).** Gałąź `step-7-offline-pwa`, jeden podkrok na raz, commit po akceptacji. Ekran treningu zostaje bez zmian wizualnych poza wskaźnikiem synchronizacji; podmieniamy tylko zapis i źródło danych (`src/lib/workout/persist.ts`, nowy moduł `src/lib/offline/`).
  - **7.1 Kolejka zapisów w Dexie.** Efekty z `session.ts` trafiają do tabeli `outbox` w IndexedDB (ze znacznikiem `client_updated_at` z chwili zmiany), pętla synchronizacji wysyła je po kolei z retry i backoffem, wznawia po zdarzeniu `online`. Zapis odrzucony przez bazę na stałe (błędy danych, brak uprawnień) trafia do tabeli `rejected` i nie blokuje reszty kolejki; ekran sprawdza te same limity co baza (powtórzenia, czas, ciężar). Zakończenie treningu też idzie przez kolejkę. Wskaźnik w nagłówku: „Zapisano”, ikona braku sieci z liczbą niewysłanych zmian, „Ponów zapis” przy błędzie. Testy Vitest kolejki (`fake-indexeddb`).
  - **7.2 Last-write-wins w bazie.** Migracja: trigger na `set_logs`, `workout_exercises`, `workouts`, który ignoruje zapis starszy niż zapisany `client_updated_at` (spóźniona kolejka nie nadpisze nowszych danych). Testy pgTAP.
  - **7.3 Trening na urządzeniu.** Stan trwającego treningu (serie, wpisane wartości, zakończenie czekające na sieć) w tabeli `workouts` w Dexie, zapisywany przy każdej zmianie; po przeładowaniu ekran bierze lokalną kopię zamiast danych z serwera, więc niewysłane serie nie znikają. Kopia znika, gdy zakończenie dotrze do serwera. Pobieranie dnia na telefon przeniesione do 7.4 (potrzebne dopiero do startu offline).
  - **7.4 Paczka dnia na telefonie.** Strona `/app` liczy „paczkę” następnego dnia planu (`loadDayPack`: recepty w formie snapshotu jak w `start_workout`, ćwiczenia, reguła, historia, biblioteka do zamiennika) i zapisuje ją w tabeli `dayPacks` w Dexie; trzymamy tylko najnowszą paczkę podopiecznego. Bez UI. (Podzielone z dawnego 7.4, 2026-12-19.)
  - **7.5 Start treningu offline.** `start_workout` przyjmuje czas startu i UUID ćwiczeń treningu z telefonu (migracja `start_workout_offline` + pgTAP; ćwiczenia dostają czas startu jako `client_updated_at`, żeby zmiany zrobione offline nie przegrały z triggerem z 7.2). „Rozpocznij” buduje trening z paczki dnia, zapisuje go w Dexie i wrzuca start do kolejki jako pierwszą operację; bez paczki start idzie prosto do Supabase jak wcześniej. Strona treningu, gdy serwer go jeszcze nie zna, pokazuje kopię z telefonu (albo „Nie znaleziono treningu”). Zapis do kolejki i stan treningu w jednej transakcji IndexedDB. Pełne przeładowanie bez sieci dopiero w 7.6.
  - **7.6 PWA.** `app/manifest.ts` (start w `/app`), ikony w `public/icons`, Serwist w wariancie dla Turbopacka (`src/app/sw.ts`, trasa `/serwist/sw.js`, tylko w buildzie produkcyjnym). Service worker trzyma ostatnią kopię każdej strony `/app…` (najpierw sieć, po 4 s kopia), a gdy kopii nie ma, podaje stronę `/offline`, która otwiera trening z kopii na telefonie albo mówi „Brak połączenia”. „Rozpocznij” otwiera niezakończony trening tego dnia zapisany na telefonie zamiast zakładać drugi, a strona główna sama wysyła zaległe zmiany i po wysyłce się odświeża. Strona logowania czyści zapisane strony, żeby po wylogowaniu nie zostały na telefonie. `experimental.useOffline` celowo nie włączony: wstrzymuje nieudaną nawigację zamiast przejść na pełne przeładowanie, które obsługuje service worker. E2E `e2e/pwa.spec.ts` (tylko w CI).
  - **7.7 E2E offline i dokumentacja.** Playwright: offline → rozpoczęcie treningu → 3 serie → powrót sieci → dane w Supabase bez duplikatów. README, status kroku.

  **Stan (2026-12-19):** zrobione 7.1–7.7 na gałęzi `step-7-offline-pwa`. Kolejka zapisów w Dexie (`src/lib/offline/sync-queue.ts`, odrzucone zapisy w tabeli `rejected`, limity wartości serii), last-write-wins w bazie (migracja `20261219003610_last_write_wins.sql`, 9 testów pgTAP), trening trzymany na telefonie (`src/lib/workout/local.ts`), paczka następnego dnia (`src/lib/workout/day-pack.ts`), start offline (migracja `20261219010714_start_workout_offline.sql`, 8 testów pgTAP), PWA z Serwistem (`src/app/sw.ts`, strona `/offline`, manifest). Kryterium kroku sprawdza `e2e/pwa.spec.ts` na buildzie produkcyjnym: bez sieci przeładowanie strony głównej, start, 3 serie, przeładowanie, powrót sieci, w podsumowaniu z bazy każda seria raz i jeden trening. Opis w README („Offline and PWA”). Otwarte: offline da się rozpocząć tylko następny dzień planu (paczka jednego dnia); usuwanie nie jest objęte last-write-wins; porzucone kopie treningów zostają w IndexedDB (pomijane po 12 h); testy na fizycznym telefonie w sekcji QA kroku 10.

### Krok 8: Ekran treningu (podopieczny)

- **Cel:** główny ekran MVP.
- **Zakres:** lista ćwiczeń dnia (superserie zgrupowane), karta ćwiczenia z wytycznymi trenera (serie, zakres, RIR, tempo, domyślne uwagi + uwagi z planu), wpis serii (kg, powtórzenia, RIR jednym tapem, przełącznik rozgrzewka/robocza), po zapisie: podpowiedź z kroku 6 z przyciskami „Przyjmij” / „Zmień”, prefill z podpowiedzi, notatka do serii (np. „ból w prawym ramieniu”), pominięcie ćwiczenia lub zamiennik („żurawie zamiast tego”), zakończenie treningu z czasem trwania.
- **Kryterium:** cały dzień A da się przejść na telefonie, a dane trafiają do Dexie i synchronizują się.

- **Zmiana kolejności (2026-12-19).** Krok 8 robimy przed krokiem 7. Ekran treningu zapisuje na razie prosto do Supabase (klient przeglądarkowy, UUID generowane na telefonie, zapisy idempotentne), a krok 7 przeniesie te zapisy do Dexie i kolejki synchronizacji. Kryterium kroku 8 na teraz: cały dzień A da się przejść na telefonie, a dane są w Supabase. Timer przerwy to nadal krok 9.

- **Podział na podkroki (2026-12-19).** Gałąź `step-8-workout-screen`, osobny commit na podkrok, testy i sprawdzenie UI (375 i 1440 px). Wygląd według prototypu ekranu treningu (`docs/ui-references.md`). Stan sesji i podpowiedzi w czystym module `src/lib/workout/` (testy Vitest), żeby krok 7 podmienił tylko zapis.
  - **8.1 Start treningu.** Strona główna podopiecznego `/app`: aktywny plan, tydzień z dniami (zrobiony, w trakcie, do zrobienia), przycisk „Rozpocznij” przy następnym dniu i „Kontynuuj” dla treningu w trakcie. RPC `public.start_workout(p_workout_id, p_plan_day_id)` tworzy trening i ćwiczenia ze snapshotem recepty w jednej transakcji, idempotentnie po UUID z klienta (test pgTAP).
  - **8.2 Ekran treningu i wpis serii.** Trasa `/app/workouts/[workoutId]`. Nagłówek (tydzień i dzień, czas treningu, „Teraz: …”, pasek postępu ćwiczeń), kafelki ćwiczeń z linią wytycznych, superserie w przerywanej ramce. Tabela serii jak w prototypie: „Zalicz”, seria, powtórzenia (albo czas), kg, RIR. Po zaliczeniu RIR jednym tapem (0–4+). „+ Rozgrzewka” i „+ Seria”. Cofnięcie zaliczenia usuwa wpis.
  - **8.3 Podpowiedzi.** Pierwsza seria z `suggestFirstSet`, kolejne z `suggestNextSet` (reguła trenera albo systemowa). Podpowiedź wpisana na szaro: zaliczenie bez zmian = „Przyjmij”, wpisanie innej liczby = „Zmień”. Pod tabelą `reason`. Zapis `suggested_weight`, `suggested_reps`, `followed_suggestion`, `rule_id`.
  - **8.4 Notatki, historia, pominięcie, zamiennik.** Arkusz „Notatki”: wskazówki trenera (nadpisanie trenera albo bazowe), uwagi z planu, notatka podopiecznego do ćwiczenia (widzi ją trener). Arkusz „Historia”: dwa ostatnie treningi z tym ćwiczeniem. „Pomiń ćwiczenie” i „Zamień” (wybór z biblioteki dostępnej podopiecznemu).
  - **8.5 Zakończenie.** „Zakończ trening · x/y serii” z potwierdzeniem, podsumowanie z czasem trwania i liczbą serii. E2E: podopieczny przechodzi cały dzień planu (rozgrzewka, serie z podpowiedzią i bez, RIR, notatka, pominięcie, zamiennik, zakończenie), dane w Supabase.

  **Stan (2026-12-19):** zrobione 8.1–8.5 na gałęzi `step-8-workout-screen`. Start treningu przez RPC `public.start_workout` (migracja `20261218232827_start_workout.sql`, 8 testów pgTAP). Strona główna podopiecznego `/app` z tygodniami planu i stanem dni. Ekran `/app/workouts/[workoutId]`: logika sesji w `src/lib/workout/session.ts` (czyste funkcje zwracające stan i efekty zapisu, testy Vitest), zapis efektów po kolei w `src/lib/workout/persist.ts` z „Ponów zapis” przy błędzie (krok 7 podmieni go na Dexie i kolejkę). Historia ćwiczenia z dwóch ostatnich zakończonych treningów (`src/lib/workout/history.ts`), zamiennik wczytuje historię nowego ćwiczenia. Podsumowanie po zakończeniu na tej samej trasie. E2E `e2e/workout.spec.ts` (cały dzień, przeładowanie strony, dane z bazy). Modal przeniesiony do `src/components/modal.tsx`. `allowedDevOrigins: ["127.0.0.1"]` w `next.config.ts`, bez tego Playwright na serwerze dev nie hydratował stron (to była przyczyna wcześniejszych losowych błędów E2E). Otwarte: timer przerwy (krok 9), offline (krok 7).

### Krok 9: Timer przerwy

- **Cel:** timer przerwy uruchamiany ręcznie przez podopiecznego. Zapis serii nie uruchamia go automatycznie.
- **Flow:** podopieczny widzi, którą serię robi teraz → wykonuje ją → sam uruchamia przerwę klikiem w timer. Sugerowany czas pochodzi z `rest_s` ćwiczenia. W trakcie może dodać lub odjąć 15 s albo zakończyć przerwę wcześniej. Po końcu przerwy timer pokazuje „koniec przerwy” i niczego nie uruchamia. Nowa przerwa startuje dopiero po kolejnym kliknięciu.
- **Zakres:** sugerowany czas z `rest_s` (w superserii przerwa wypada po ostatnim ćwiczeniu grupy), liczenie od znacznika czasu (`endsAt`), a nie przez `setInterval`, żeby timer przetrwał zablokowanie ekranu i przełączenie aplikacji, +/−15 s, „Zakończ wcześniej”, wibracja i dźwięk na koniec, Wake Lock API w trakcie treningu, timer przypięty u góry ekranu treningu (układ z prototypu z kroku 0).
- **Rozstrzygnięte (2026-12-19):** sugerowany czas przerwy bierzemy jak w prototypie, z ćwiczenia ostatnio zaliczonej serii (szczegóły w podziale niżej).
- **Kryterium:** po zablokowaniu telefonu na 60 s timer pokazuje poprawny pozostały czas, a po końcu przerwy nie startuje nowy timer bez kliknięcia.

- **Podział na podkroki (2026-12-19).** Gałąź `step-9-rest-timer`, jeden podkrok na raz, commit po akceptacji. Wygląd według prototypu (`docs/prototypes/ekran-treningu.dc.html`, trzy stany: „Dotknij, aby uruchomić przerwę”, odliczanie, „KONIEC PRZERWY”).
  - **Decyzja (sugerowany czas):** jak w prototypie, `rest_s` ćwiczenia ostatnio zaliczonej serii; gdy to ćwiczenie jest w superserii, `rest_s` ostatniego ćwiczenia grupy (A1 → A2, przerwa po A2). Przed pierwszym zaliczeniem: ćwiczenie z „Teraz: …”. Gdy `rest_s` jest puste: 90 s.
  - **9.1 Logika i panel timera.** Czysty moduł `src/lib/workout/rest-timer.ts`: stan `{ endsAt, totalS, exerciseId }`, start, ±15 s, zakończenie, pozostały czas i faza liczone z `endsAt` i bieżącego czasu, wybór sugerowanego czasu (zasada wyżej). Testy Vitest. Komponent `rest-timer.tsx` w przypiętym nagłówku ekranu treningu: trzy stany, pasek postępu, ±15 s, „Zakończ wcześniej”. Zapis serii nie uruchamia timera.
  - **9.2 Koniec przerwy i ekran.** Wibracja i krótki dźwięk (Web Audio, bo iOS nie obsługuje wibracji) raz na koniec przerwy, także gdy koniec minął przy zablokowanym ekranie (sprawdzenie po `visibilitychange`). Wake Lock w trakcie treningu (ponowne założenie po powrocie do aplikacji, zdjęcie po zakończeniu). Stan timera zapisany na telefonie przy treningu, więc przeładowanie lub zamknięcie aplikacji go nie gubi.
  - **9.3 E2E i dokumentacja.** Playwright z zegarem (`page.clock`): start przerwy, ±15 s, przesunięcie czasu o 60 s przy ukrytej stronie → poprawny pozostały czas, koniec przerwy → „KONIEC PRZERWY” i brak nowego odliczania bez kliknięcia, zaliczenie serii nie startuje timera. README, status kroku.

  **Stan (2026-12-19):** zrobione 9.1–9.3 na gałęzi `step-9-rest-timer`. Logika w czystym module `src/lib/workout/rest-timer.ts` (czas z `endsAt`, ±15 s, wybór sugerowanego czasu, jednorazowy sygnał końca; testy Vitest). Panel w przypiętym nagłówku ekranu treningu (`rest-timer.tsx`), stan timera zapisany w kopii treningu na telefonie (`use-rest-timer.ts`), wibracja i dźwięk na koniec (`rest-alert.ts`), Wake Lock (`use-wake-lock.ts`). Kryterium sprawdza `e2e/rest-timer.spec.ts`: zaliczenie serii nie startuje przerwy, po 60 s „blokady” i po przeładowaniu czas się zgadza, po końcu jeden sygnał, „KONIEC PRZERWY” i brak nowego odliczania bez kliknięcia. Opis w README („Rest timer”). Otwarte: przy zablokowanym ekranie nie ma dźwięku ani wibracji (sygnał po powrocie; powiadomienia w tle po MVP), iOS bez wibracji, a dźwięk po powrocie z tła może wymagać dotknięcia; test na fizycznym telefonie w kroku 10. Poza krokiem: dwa testy `e2e/workout-offline.spec.ts` na profilu „mobile” przekraczają czas na serwerze dev (także na `main`).

### Krok 9b: Widok trenera: treningi podopiecznego

- **Cel:** trener widzi, jak podopieczny realizuje plan.
- **Zakres:** lista treningów podopiecznego (data, dzień planu, czas trwania, status), szczegóły treningu: serie (kg, powtórzenia, RIR, rozgrzewka/robocza), czy podpowiedź została przyjęta, zamiany i pominięcia, notatki (wyróżnione, np. ból). Tylko odczyt.
- **Zależności:** kroki 2, 3, 8.
- **Kryterium:** po zakończeniu i synchronizacji treningu przez podopiecznego trener widzi go w swoim panelu z notatkami.

- **Podział na podkroki (2026-12-19).** Gałąź `step-9b-trainer-workouts`, jeden podkrok na raz, commit po akceptacji. Bez migracji: odczyt treningów, ćwiczeń i serii przez trenera dają już polityki RLS z kroku 2 (`private.can_read_athlete_data`, testy w `rls.test.sql`: trener widzi treningi i serie aktywnego podopiecznego, nie widzi cudzych ani zaproszonych, nie może ich edytować). Wygląd w stylu istniejących ekranów trenera (`PageShell`, `Card`), układ serii jak w tabeli z ekranu treningu, tylko do odczytu.
  - **9b.1 Lista treningów podopiecznego.** Nazwa podopiecznego na `/trainer` staje się linkiem do `/trainer/athletes/[athleteId]`. Strona: aktywny plan, lista treningów od najnowszego (data, tydzień i dzień planu, czas trwania, status: zakończony, w trakcie, przerwany), liczba serii roboczych i znacznik „notatka”, gdy trening ma jakąkolwiek notatkę. `notFound()`, gdy to nie jest aktywny podopieczny trenera. Zapytanie w `src/lib/workout/trainer-queries.ts`, formatowanie (czas trwania, status) w czystej funkcji z testami Vitest.
  - **9b.2 Szczegóły treningu.** Trasa `/trainer/athletes/[athleteId]/workouts/[workoutId]`. Nagłówek (data, dzień, czas trwania, status, notatka do treningu). Ćwiczenia w kolejności z planu z linią wytycznych ze snapshotu recepty, oznaczenia „pominięte” i „zamiennik: X zamiast Y”. Tabela serii: rozgrzewka/robocza, kg, powtórzenia albo czas, RIR, podpowiedź przyjęta albo zmieniona (z wartością podpowiedzi). Notatki do ćwiczenia i do serii wyróżnione. Mapowanie wierszy na widok w czystej funkcji z testami.
  - **9b.3 E2E i dokumentacja.** Playwright: podopieczny przechodzi dzień (rozgrzewka, seria z przyjętą i zmienioną podpowiedzią, notatka do serii, pominięcie, zamiennik), kończy trening, trener widzi go na liście i w szczegółach z notatkami; inny trener dostaje 404. README, status kroku.

  **Stan (2026-12-19):** zrobione 9b.1–9b.3 na gałęzi `step-9b-trainer-workouts`, bez migracji. Nazwa podopiecznego na `/trainer` prowadzi do `/trainer/athletes/[athleteId]` (aktywny plan, treningi od najnowszego z czasem polskim, czasem trwania, statusem, liczbą serii roboczych i znacznikiem „Notatka”). Szczegóły w `/trainer/athletes/[athleteId]/workouts/[workoutId]`: wytyczne ze snapshotu (ta sama linia co u podopiecznego, `guidelineText`), zamiennik i pominięcie, notatki w żółtej ramce, tabela serii z rozgrzewkami, RIR i wynikiem podpowiedzi („Przyjęta” albo „Zmieniona” z sugerowaną wartością). Zapytania w `src/lib/workout/trainer-queries.ts`, formatowanie w czystym `src/lib/workout/review.ts` (testy Vitest), wspólny znacznik `src/components/status-pill.tsx`. Kryterium sprawdza `e2e/trainer-workouts.spec.ts`: trening w trakcie widać od razu po synchronizacji, po zakończeniu lista i szczegóły pokazują serie, podpowiedzi, notatkę, zamiennik i pominięcie, a inny trener dostaje 404. Otwarte: ekran podopiecznego nie ma notatek do pojedynczej serii ani do całego treningu (widok trenera je pokaże, gdy powstaną); 404 przy strumieniowaniu ma kod HTTP 200, jak na innych stronach.

### Krok 10: QA i wdrożenie

- **Cel:** działająca wersja dla trenera i podopiecznego.
- **Zakres:** projekt Supabase (region EU), Vercel, zmienne środowiskowe, migracje na produkcję, test na fizycznym iPhonie i Androidzie (instalacja PWA, offline, timer), podstawowy monitoring błędów (np. Sentry).
- **Kryterium:** trener importuje prawdziwy plik, a podopieczny przechodzi cały trening na siłowni.
- **Zmiana kolejności (2026-12-19).** Krok 10 dzielimy na dwie części: najpierw wdrożenie na produkcję (10.1–10.5), QA na fizycznych telefonach i monitoring błędów (Sentry) później. Gałąź `step-10-deploy`. Wdrażamy z `main` po merge'u PR #10. Większość kroków to konfiguracja w panelach (Supabase, Vercel, Google, dostawca e-maili), którą robi użytkownik; agent podaje dokładne wartości, robi to, co da się z CLI, i sprawdza wynik.
  - **10.1 Projekt Supabase i baza.** Nowy projekt w regionie EU (Frankfurt). `supabase link`, `supabase db push --include-seed` (wszystkie migracje i biblioteka bazowa ćwiczeń, sprzęt, reguła systemowa), `supabase migration list` zgodne z repo. Hasło bazy w menedżerze haseł. Dodatkowo migracja `grant_api_privileges` z testem pgTAP: nowe projekty Supabase nie dają już rolom API (`authenticated`, `service_role`) dostępu do nowych tabel, więc migracja nadaje go jawnie, dokładnie tak jak w lokalnej bazie (lokalnie nic nie zmienia).
  - **10.2 Vercel.** Import repozytorium, Node 24, pnpm, region funkcji `fra1` (blisko bazy). Zmienne `NEXT_PUBLIC_SUPABASE_URL` i `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` tylko dla Production, a podglądy (preview) wyłączone albo bez tych zmiennych, żeby gałęzie nie pisały do produkcyjnej bazy. Produkcja budowana z `main`. Wynik: adres aplikacji.
  - **10.3 Logowanie.** W Supabase: Site URL i Redirect URLs na adres z 10.2. Szablony maili „Magic Link” i „Confirm signup” z `supabase/templates/otp-code.html` (6-cyfrowy kod zamiast linku; lokalny `config.jsonc` nie przenosi się na produkcję). Własny SMTP (Gmail z hasłem aplikacji; Supabase bez własnego SMTP nie pozwala edytować szablonów, a domyślna poczta wysyła tylko do członków zespołu projektu). Google: klient OAuth z redirect URI `https://<ref>.supabase.co/auth/v1/callback`, osobny klient produkcyjny, klucze w Authentication → Providers → Google; ekran zgody w trybie „Testowanie” z listą użytkowników testowych (publikacja w 10.6).
  - **10.4 Pierwsze konta i plan.** Trener i podopieczny logują się na produkcji i wybierają role (podopieczny przez link zaproszenia). Jednorazowo `fixtures/private/plan-seed.sql` w SQL Editorze (README: „Trainer's plan”). Sprawdzenie: trener widzi plan, podopieczny widzi tydzień 1.
  - **10.5 Test dymny i dokumentacja.** Na produkcji: logowanie kodem i przez Google, start treningu, zaliczenie serii, zakończenie, trening u trenera, instalacja PWA. README: sekcja „Deployment” (gdzie co jest ustawione, jak wgrać nową migrację). Status kroku.
  - **Stan (2026-12-19):** wdrożenie zrobione, 10.1–10.3 w PR #11 (`step-10-deploy`), 10.4 i 10.5 sprawdzone ręcznie przez użytkownika na produkcji (konta trenera i podopiecznego, plan, trening, widok trenera). Produkcja: Vercel `fra1`, Supabase `eu-central-1`; opis w README („Deployment”). Dalej poprawki błędów poza planem.
- **Otwarte po wdrożeniu (do powrotu):**
  - **QA na fizycznych telefonach.** iPhone i Android: instalacja PWA, offline, timer, plus punkty z „Do sprawdzenia ręcznie po całym MVP” niżej.
  - **Monitoring błędów (Sentry).** Podstawowe zbieranie błędów z przeglądarki i serwera.
  - **10.6 Publikacja aplikacji Google.** Na razie klient OAuth jest w trybie „Testowanie”: logują się przez Google tylko dopisani użytkownicy testowi, a Google pokazuje ostrzeżenie „Google nie zweryfikował tej aplikacji”. Publikacja wymaga strony głównej i polityki prywatności na autoryzowanej domenie: podstrona `/privacy` z treścią zatwierdzoną przez użytkownika (dane osobowe: e-mail, waga ciała, treningi) i najlepiej własna domena (subdomeny `vercel.app` mogą nie przejść weryfikacji w Search Console). Potem strona marki w Google Auth Platform i „Opublikuj aplikację”.
- **Do sprawdzenia ręcznie po całym MVP:**
  - **Paczka dnia na telefonie (7.4).** Podopieczny wchodzi na `/app` → w DevTools → Application → IndexedDB → `own-the-set` → `dayPacks` jest jeden wpis dla dnia oznaczonego jako następny: zgodne `dayLabel` i `weekNo`, ćwiczenia w kolejności z planu z receptą (serie, powtórzenia, ciężar startowy) i historią, niepusta `library`. Po zakończeniu treningu tego dnia i powrocie na `/app` wpis zmienia się na kolejny dzień, a stary znika. Na telefonie sprawdzić też, że trening tego dnia da się rozpocząć bez sieci.
  - **Start treningu offline (7.5).** Na fizycznym telefonie, po wydaniu: wejść na `/app` przy sieci, włączyć tryb samolotowy, „Rozpocznij” przy następnym dniu → ekran treningu się otwiera, w `outbox` jest `startWorkout`. Zaliczyć kilka serii (też rozgrzewkę, notatkę, pominięcie i zamiennik), zamknąć i otworzyć aplikację → wszystko jest. Wyłączyć tryb samolotowy → wskaźnik ✓; w Supabase trening z czasem startu z chwili kliknięcia (nie z chwili wysłania), ćwiczenia i serie bez duplikatów, notatka, pominięcie i zamiennik zapisane (nie odrzucone przez last-write-wins). Zakończyć → podsumowanie, dzień „Zrobiony”. Sprawdzić też: trener zmienia receptę dnia po pobraniu paczki, a podopieczny startuje offline (trening powstaje z receptami serwera, serie nie giną); zegar telefonu przestawiony do przodu (czas startu nie jest w przyszłości).

### Krok 11: Reguły progresji per ćwiczenie (po MVP)

- **Cel:** trener wybiera regułę dla każdego ćwiczenia w planie i ustawia przy nim, o ile dokładać i o ile odejmować (np. martwy ciąg +5 kg / −2,5 kg, wiosłowanie na maszynie +1 skok sprzętu).
- **Ustalenia (2026-12-19):**
  - Reguła w panelu reguł to wzór: logika („jeśli powtórzenia/RIR … → dokładaj / odejmuj / zostaw”), kiedy działa (między seriami albo między treningami) i wartości domyślne. Progi już dziś liczą się względem recepty, więc ta sama reguła pasuje do zakresu 6–8 i 12–15.
  - Wzór ma najwyżej jeden warunek „dokładaj” i jeden „odejmuj” (warunków „zostaw” może być więcej). Później można przejść na mnożniki „1× / 2× podstawy” bez psucia ustawień.
  - Reguła i wartości są ustawiane dla ćwiczenia w całym planie (wszystkie tygodnie i dni). Przy ćwiczeniu są dwie wartości: „dokładaj o” i „odejmuj o”, każda z jednostką kg, % albo skok sprzętu; puste pole oznacza wartość ze wzoru. Ćwiczenie bez reguły dostaje domyślną regułę trenera, czyli działa jak dziś.
  - Zmiana wzoru albo wartości działa od najbliższego treningu (offline: od odświeżenia paczki dnia). Nadpisań w pojedynczym tygodniu na razie nie ma.
  - Zamiennik bierze regułę i wartości ćwiczenia z planu. Ćwiczenia z masą ciała i na czas nadal bez podpowiedzi.
- **Podkroki** (gałąź `step-11-exercise-rules`):
  - **11.1 Wzór reguły: jeden warunek dokładania i odejmowania.** Walidacja w Zod (`src/lib/progression/conditions.ts`) i w kreatorze (`src/app/trainer/rules/rule-builder.tsx`) z czytelnym komunikatem. Sprawdzenie (tylko odczyt) reguł na produkcji, czy któraś łamie limit. Testy jednostkowe.
  - **11.2 Reguła przy ćwiczeniu w planie (trener).** Migracja: tabela `plan_exercise_progressions` (plan, ćwiczenie, `rule_id` z `on delete set null`, `params` jsonb z wartościami i jednostkami, klucz unikalny plan + ćwiczenie), RLS (trener planu, reguła własna albo systemowa), testy pgTAP. Zapis przez akcję serwera i walidacja nadpisań w Zod. W arkuszu recepty (`prescription-sheet.tsx`) sekcja „Progresja” z dopiskiem „dotyczy tego ćwiczenia we wszystkich dniach planu”; dla reguły e1RM i ćwiczeń bez ciężaru pola wartości ukryte.
  - **11.3 Podpowiedzi z reguły ćwiczenia (podopieczny).** Czysta funkcja: reguła ćwiczenia, potem domyślna trenera, potem systemowa, z nadpisanymi kwotami (testy jednostkowe). Zapytania treningu (`src/lib/workout/queries.ts`), paczka dnia (`day-pack.ts`) i ekran treningu biorą regułę per ćwiczenie, także dla zamiennika. `set_logs.rule_id` jak dotąd.
  - **11.4 Przegląd i domknięcie.** W widoku planu lista ćwiczeń z ich regułami i wartościami; przy usuwaniu reguły ostrzeżenie „używana w N ćwiczeniach”; nazwa reguły przy ćwiczeniu w widoku treningu u trenera. Spec e2e (trener ustawia regułę, podopieczny dostaje podpowiedź z kwotą ćwiczenia), README, status kroku.

  **Stan (2026-12-19):** zrobione 11.1–11.4 na gałęzi `step-11-exercise-rules`. Reguła ma najwyżej jeden warunek „zwiększ” i jeden „zmniejsz” (na produkcji żadna reguła nie łamała limitu). Ustawienie ćwiczenia w planie: tabela `plan_exercise_progressions` i trzeci argument `save_plan_day` (migracja `20261219103552_plan_exercise_progressions.sql`, 12 testów pgTAP), zapis razem z dniem w edytorze. Logika w `src/lib/plans/progression.ts` i `ruleForExercise` w `src/lib/progression/index.ts` (testy Vitest). Każde ćwiczenie treningu i paczki dnia ma swoją regułę; zamiennik bierze regułę ćwiczenia z planu. Widok planu ma kartę „Progresja ćwiczeń”, widok treningu u trenera linię „Reguła: …”, a usuwanie reguły podaje, przy ilu ćwiczeniach jest ustawiona. E2E `e2e/exercise-rules.spec.ts` i test w `e2e/day-editor.spec.ts`. Opis w README („Progression rules”). Przy okazji: kreator reguł nie resetuje już pól po odrzuconym zapisie (reset formularza w React 19), a test pgTAP `last_write_wins` nie zależy od dzisiejszej daty. Otwarte: ustawienie ćwiczenia usuniętego ze wszystkich dni zostaje w bazie (nie jest pokazywane); dwa testy `e2e/workout-offline.spec.ts` na profilu „mobile” nadal przekraczają czas (jak w kroku 9).

### Po MVP

- Docelowe reguły progresji po konsultacji z trenerem (między seriami i między tygodniami).
- Wykresy: e1RM per ćwiczenie, tonaż per partia/tydzień, realizacja planu, RIR faktyczny vs zalecany.
- Eksport .xlsx dla trenera.
- Powiadomienia (koniec przerwy w tle, nowy plan od trenera, notatka podopiecznego o bólu dla trenera).
- Panel admina do zarządzania biblioteką bazową (w MVP przez seed + Supabase Studio).
- **Wydanie komercyjne (do rozważenia).** Zanim aplikacja trafi do osób spoza pary trener–podopieczny:
  - **Sklepy.** Czy PWA wystarczy, czy App Store i Google Play. Google Play: PWA jako Trusted Web Activity (np. Bubblewrap), konto deweloperskie 25 USD jednorazowo. App Store: opakowanie natywne (np. Capacitor), konto 99 USD rocznie; Apple odrzuca aplikacje, które są tylko stroną w ramce (wytyczna 4.2), wymaga usuwania konta w aplikacji i „Sign in with Apple”, gdy jest logowanie przez Google. Płatności za treści cyfrowe w aplikacji idą przez system sklepu (prowizja).
  - **RODO (koniecznie).** Notatki o bólu i kontuzjach oraz waga ciała to dane o zdrowiu (art. 9): wyraźna zgoda, polityka prywatności, rejestr czynności przetwarzania, umowy powierzenia (DPA) z Supabase, Vercel i dostawcą poczty, dane w EU, usunięcie konta i eksport danych, okresy przechowywania, ocena skutków (DPIA) przy większej skali. Rola trenera wobec danych podopiecznych (administrator czy podmiot przetwarzający).
  - **Pozostałe kwestie prawne.** Regulamin, zastrzeżenie, że aplikacja nie jest poradą medyczną, prawa konsumenta przy płatnej subskrypcji (odstąpienie, faktury, VAT), forma działalności. Konsultacja z prawnikiem przed startem.
  - **Technicznie.** Własna domena, poczta transakcyjna (np. Resend zamiast Gmaila), publikacja aplikacji Google (10.6), płatny plan Supabase (kopie zapasowe), monitoring i QA z sekcji kroku 10.

## 5. Luki i pytania otwarte (do konsultacji)

**Produkt / role**

1. ~~Kto używa aplikacji w MVP?~~ **Rozstrzygnięte (2026-12-17):** dwie role, trener układa plan, podopieczny loguje trening.
2. Czy trener ma wielu podopiecznych już w MVP, czy na start jest jedna para trener–Kamil?
3. Czy trener nadal będzie wysyłał Excela, czy docelowo przechodzi na edytor w aplikacji? To wpływa na priorytet kroków 4 i 5.
4. Czy podpowiedź może zmieniać tylko ciężar, czy też docelową liczbę powtórzeń lub serii? Co robić, gdy podopieczny zignoruje podpowiedź?

**Dane z Excela** 5. ~~Czy importujemy historię?~~ **Rozstrzygnięte (2026-12-17):** nie, startujemy od zera. Pusty start obsługuje `target_weight_kg` od trenera. 6. ~~Interpretacja „pass”, „5.5”, „6/5//6”~~: nieistotne po rezygnacji z importu historii. W appce zastępują je statusy `skipped` / `substituted` i pole notatki. 7. Ćwiczenia `bodyweight_plus` (podciąganie +5/10 kg): czy reguła ma uwzględniać masę ciała w e1RM (wtedy potrzebne `profiles.body_weight_kg`), czy liczymy tylko obciążenie dodatkowe? 8. Hantle: potwierdzić z trenerem, że kg w planie oznacza jedną hantlę (`weight_per_hand`). 9. Kolumna RIR ma czasem zakres („2-3”), a czasem liczbę. Czy przy zakresie cel to dolna granica? 10. Ćwiczenia jednostronne (wiosłowanie jednorącz, bułgarski, plank „na stronę”): czy liczymy powtórzenia na stronę?

**Technika** 11. Logowanie: magic link czy hasło? Magic link jest niewygodny na telefonie w PWA (otwiera się w przeglądarce, a nie w zainstalowanej aplikacji). 12. Powiadomienie o końcu przerwy przy zablokowanym ekranie: web push na iOS działa tylko w zainstalowanej PWA i nie jest natychmiastowy. Czy w MVP wystarczy dźwięk/wibracja przy otwartej aplikacji? 13. Skoki ciężaru zależą od konkretnej siłowni. Czy sprzęt konfiguruje podopieczny, trener, czy zostają wartości domyślne? 14. Konflikty: czy ten sam trening może być edytowany na dwóch urządzeniach? Zakładamy, że nie, i stosujemy last-write-wins.

**Model danych (nowe, 2026-12-17)** 16. ~~Biblioteka bazowa~~ **Rozstrzygnięte (2026-12-17):** wspólna, prowadzona przez admina; trener ma nadpisania uwag i własne ćwiczenia. 17. ~~Czy podopieczny może dodawać ćwiczenia?~~ **Rozstrzygnięte (2026-12-17):** nie; zamiana tylko na ćwiczenie z istniejącej biblioteki. 18. ~~Czy trener widzi notatki?~~ **Rozstrzygnięte (2026-12-17):** tak (krok 9b). Powiadomienia po MVP. 19. Czy trener może zaproponować adminowi dodanie ćwiczenia do biblioteki bazowej (przeniesienie własnego ćwiczenia do bazy)? Do decyzji po MVP.

**Prawne** 15. Notatki o bólu czy kontuzjach to dane o zdrowiu w rozumieniu RODO (art. 9). Potrzebne: zgoda użytkownika, region EU, polityka prywatności, możliwość usunięcia konta.

## 6. Log decyzji

| Data       | Decyzja                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-16 | Web app jako źródło prawdy; Excel tylko import (później ewentualnie eksport).                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-16 | Podpowiedzi seria po serii, liczone lokalnie; trening offline-first.                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-16 | MVP na podstawie załączonego Excela; docelowe reguły po konsultacji z trenerem.                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-17 | Dwie role: trener (tworzy i edytuje plany), podopieczny (loguje serie, dostaje podpowiedzi).                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-17 | Nie importujemy historii z Excela; start od zera, ciężar startowy opcjonalnie od trenera.                                                                                                                                                                                                                                                                                                                                                           |
| 2026-12-17 | Model danych v2: typ obciążenia, serie rozgrzewkowe, zamiany/pominięcia, snapshot wytycznych, uwagi dwupoziomowe.                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-17 | Trzecia rola: admin prowadzi wspólną bibliotekę bazową; trener ma nadpisania uwag i własne ćwiczenia; podopieczny nie dodaje ćwiczeń.                                                                                                                                                                                                                                                                                                               |
| 2026-12-17 | Trener ma wgląd (odczyt) w treningi, serie i notatki podopiecznych; nowy krok 9b.                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-18 | Timer przerwy uruchamiany ręcznie klikiem (sugerowany czas z `rest_s`), z opcją „Zakończ wcześniej”; po końcu przerwy nic nie startuje samo. Zastępuje automatyczny start po zapisie serii.                                                                                                                                                                                                                                                         |
| 2026-12-18 | Kolor wiodący aplikacji: mięta `#4FE0B5` na ciemnym tle (limonka odrzucona jako zbyt bliska Ladderowi). Tokeny theme w `docs/ui-references.md`.                                                                                                                                                                                                                                                                                                     |
| 2026-12-18 | Krok 1: Node 24, pnpm przez Corepack, shadcn/ui w stylu `base-nova` (Base UI), klucze Supabase w nowym formacie (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), Zod do walidacji env, Vitest domyślnie w środowisku Node.                                                                                                                                                                                                                                 |
| 2026-12-18 | Krok 2: admin zarządza tylko biblioteką bazową i sprzętem, nie widzi treningów (dane o zdrowiu). Podopieczny nie widzi szkiców planów. Uprawnienia trenera do podopiecznego tylko przy relacji `active`; po zakończeniu relacji trener nadal czyta swoje plany, ale ich nie edytuje i nie widzi nowych treningów. Rola wybierana przez użytkownika na ekranie po pierwszym logowaniu (`trainer` albo `athlete`, raz; admin tylko ręcznie).          |
| 2026-12-18 | Krok 3: logowanie przez Google i kodem z e-maila (bez haseł i magic linków). Rolę wybiera użytkownik raz po pierwszym logowaniu; link zaproszenia od trenera od razu nadaje rolę podopiecznego.                                                                                                                                                                                                                                                     |
| 2026-12-18 | Krok 4: bez funkcji importu Excela w aplikacji; plan trenera przeniesiony jednorazowo skryptem SQL trzymanym poza repo (dane prywatne). Nowe plany powstają w edytorze (krok 5).                                                                                                                                                                                                                                                                    |
| 2026-12-18 | Krok 5: edytor dnia trzyma jedną receptę na ćwiczenie (serie, zakres powtórzeń, RIR, przerwa, tempo, ciężar startowy), zgodnie z modelem danych, bez osobnych wierszy na każdą serię. Układ edytora i formularza ćwiczenia wzorowany na Bevelu, biblioteka na WHOOP.                                                                                                                                                                                |
| 2026-12-18 | Reguły progresji nie są częścią formularza ćwiczenia: należą do trenera (`progression_rules`) i zależą od recepty, nie od ćwiczenia. Ewentualny wybór reguły dla ćwiczenia w planie trafi do edytora dnia po konsultacji reguł z trenerem (po MVP).                                                                                                                                                                                                 |
| 2026-12-18 | Podopieczny ma jeden aktywny plan naraz (ma jednego trenera). Szkiców może być dowolnie wiele, żeby trener przygotował kolejny blok przed końcem obecnego; aktywacja nowego planu archiwizuje poprzedni. Pilnuje tego baza (unikalny indeks), nie tylko UI.                                                                                                                                                                                         |
| 2026-12-18 | Kreator reguł w MVP to zdanie z polami do wyboru, nie dowolny edytor: warunki tylko na powtórzeniach (względem zakresu z recepty) i RIR (względem celu), akcja tylko na ciężarze (kg, %, skok sprzętu), do 4 warunków, pierwszy pasujący wygrywa. Progi względne, bo jedna reguła obsługuje wszystkie ćwiczenia. Reguła e1RM zostaje jako przykładowa reguła systemowa. Jedna domyślna reguła na trenera.                                           |
| 2026-12-18 | Krok 6, szczegóły silnika: zmiana ciężaru zawsze o co najmniej jeden skok sprzętu w wybranym kierunku (inaczej zaokrąglenie zjada małe zmiany); „w zakresie” w regule warunkowej nie obejmuje górnej granicy, a „na górnej granicy” obejmuje też więcej powtórzeń; seria bez RIR liczy się jako RIR równy celowi; reguła warunkowa „następny trening” ocenia ostatnią serię roboczą poprzedniego treningu i w trakcie treningu nie zmienia ciężaru. |
| 2026-12-19 | Krok 8 przed krokiem 7: najpierw ekran treningu z zapisem prosto do Supabase (UUID z telefonu, zapisy idempotentne), potem warstwa offline, która podmieni tylko sposób zapisu.                                                                                                                                                                                                                                                                     |
| 2026-12-19 | Ekran treningu łączy prototyp z planem: RIR w tabeli to cel od trenera (tylko do odczytu), a faktyczny RIR podopieczny zaznacza jednym tapem po zaliczeniu serii (opcjonalnie; bez tapu `rir_actual` zostaje puste, a reguła przyjmuje cel). „Przyjmij / Zmień” to podpowiedź wpisana na szaro: zaliczenie bez zmian przyjmuje ją, wpisanie innej liczby ją zmienia.                                                                                |

MVP makieta na https://claude.ai/artifact/FVjuLJVkdMSWdeX1Xqi6YQ?sk=bZf3U0myt8km2N-jQxSCRA#play-15dd8cd198dd
Sugerowana ladder https://mobbin.com/screens/3daed3ec-2832-48af-9f73-0aab0d428f51?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp
