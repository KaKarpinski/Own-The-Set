# Own The Set: referencje UI i theme

Rezultat kroku 0 z `docs/plan-mvp.md`. Uzupełniany w miarę kolejnych ekranów.

## Theme (obowiązuje przy tworzeniu theme aplikacji)

**Kolor wiodący (akcent): mięta `#4FE0B5`.** Wybrany 2026-12-18 spośród limonki, pomarańczu i niebieskiego. Limonkę odrzuciliśmy, bo była zbyt bliska kolorowi Laddera (`#E5FF00`). Aplikacja ma ciemny motyw.

| Token            | Wartość                                                            | Użycie                                                  |
| ---------------- | ------------------------------------------------------------------ | ------------------------------------------------------- |
| `accent`         | `#4FE0B5`                                                          | główne akcje, aktywny timer, zaliczona seria, postęp    |
| `on-accent`      | `#0E0F0C`                                                          | tekst i ikony na akcencie                               |
| `accent-tint`    | akcent z alfą 0.08–0.10                                            | tło zaliczonej serii, ramka „koniec przerwy”            |
| `accent-partial` | akcent z alfą 0.45                                                 | częściowy postęp ćwiczenia                              |
| `bg`             | `#0E0F0C`                                                          | tło ekranu                                              |
| `surface`        | `#1A1B17`                                                          | kafelki ćwiczeń, panele od dołu                         |
| `surface-2`      | `#22241D` / `#24261F`                                              | chipy, wewnętrzne bloki                                 |
| `input-bg`       | `#121310`                                                          | pola kg i powtórzeń                                     |
| `border`         | `#2A2C24` / `#2E3027` / `#34362D`                                  | obramowania kart, przycisków, pól                       |
| `text`           | `#F2F2EE`                                                          | tekst główny                                            |
| `text-muted`     | `#A3A59B`                                                          | etykiety, meta, nagłówki kolumn                         |
| `text-suggested` | `#7E8175`                                                          | wartości podpowiedzi (jeszcze nieedytowane)             |
| `warmup`         | `#E8C547`                                                          | oznaczenie serii rozgrzewkowych (R1, R2)                |
| `rir-scale`      | `#6FD08C` `#B5E05A` `#E8C547` `#F0954A` `#EE5D4B`, pusty `#34362D` | mini-skala RIR (bliskość upadku), niezależna od akcentu |

**Kolory zapasowe** (gdyby trzeba było zmienić akcent; oba sprawdzone w prototypie na tym samym ciemnym tle, tekst na akcencie `#0E0F0C`):

| Kolor                 | Hex       | Uwagi                                                                                                                                  |
| --------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Elektryczny niebieski | `#7B9CFF` | spokojniejszy, bardziej „pro”; dobrze odseparowany od skali RIR                                                                        |
| Pomarańcz             | `#FF7A2F` | energetyczny, „siłowniany”; może zlewać się z pomarańczowym segmentem skali RIR (`#F0954A`), więc przy wyborze trzeba by zmienić skalę |

Limonka `#C8F03C` jest odrzucona, bo jest zbyt bliska Ladderowi. Przy zmianie akcentu wystarczy podmienić token `accent`, bo odcienie `accent-tint` i `accent-partial` są wyliczane z niego.

Typografia: **Inter** (UI) i **Space Grotesk** (liczby: timer, kg, powtórzenia, RIR). Zaokrąglenia: karta 18 px, panel od dołu 22 px, pole 10 px, przycisk 12–14 px. Cele dotykowe mają co najmniej 44 px.

### Tokeny w kodzie (`src/app/globals.css`)

shadcn/ui ma własne nazwy, w tym `accent` jako tło hover, więc nasz akcent nazywa się w kodzie `primary`.

| Token z tabeli                   | Klasa Tailwind                                                  |
| -------------------------------- | --------------------------------------------------------------- |
| `accent` / `on-accent`           | `bg-primary` / `text-primary-foreground`                        |
| `accent-tint` / `accent-partial` | `bg-primary-tint` / `bg-primary-partial`                        |
| `bg` / `surface` / `surface-2`   | `bg-background` / `bg-card` / `bg-secondary` (`bg-muted`)       |
| `input-bg`                       | `bg-field`                                                      |
| `border`                         | `border-border` (pola: `border-input`)                          |
| `text` / `text-muted`            | `text-foreground` / `text-muted-foreground`                     |
| `text-suggested` / `warmup`      | `text-suggested` / `text-warmup`                                |
| `rir-scale`                      | `bg-rir-1` … `bg-rir-5`, `bg-rir-empty`                         |
| fonty                            | `font-sans` (Inter), `font-numeric` (Space Grotesk)             |
| zaokrąglenia                     | `rounded-card` (18), `rounded-sheet` (22), `rounded-field` (10) |

Zmiana koloru wiodącego: podmień `--mint` w `globals.css`.

## Prototyp ekranu treningu

- Klikalny prototyp (prywatny canvas na claude.ai, wariant mięta jako pierwszy): https://claude.ai/artifact/FVjuLJVkdMSWdeX1Xqi6YQ
- Kopia źródła w repo (na wypadek, gdyby link przestał działać): `docs/prototypes/ekran-treningu.dc.html`. To format canvasa Claude, nie uruchomi się samodzielnie. Służy jako dokumentacja układu, danych i logiki.
- Implementacja w aplikacji: route `/my-trening`. Po wdrożeniu dodamy tu screenshoty (375 px).

## Ekran treningu (kroki 8 i 9)

Układ: timer u góry, pod nim lista kafelków, jedno ćwiczenie w jednym kafelku, superseria w przerywanej ramce.

| Element                                           | Referencja                                                                                                                                                                 | Co bierzemy                                                           | Czego unikamy                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------- |
| Szablon ekranu, timer u góry, kafelek = ćwiczenie | [Ladder (log serii)](https://mobbin.com/screens/3daed3ec-2832-48af-9f73-0aab0d428f51), [Ladder (kafelki)](https://mobbin.com/screens/68512f15-98b2-412d-a78e-95e044723fa0) | kolumna „Log It” (u nas „Zalicz”), przyciski Notatki / Historia       | ich koloru akcentu                            |
| Powtórzenia i ciężar podpowiadane, edytowalne     | [WHOOP](https://mobbin.com/screens/e40a3f82-a819-4035-b68b-dae1a52ebb6b)                                                                                                   | wartości z formuły trenera wpisane z góry, superseria w ramce         | —                                             |
| Wytyczne trenera pod nazwą ćwiczenia              | [Gymshark](https://mobbin.com/screens/25eebc84-2d43-4fdd-8474-2f05dea50098)                                                                                                | linia „sprzęt · serie · zakres · RIR · przerwa · tempo”               | —                                             |
| RIR tylko do odczytu                              | [The Outsiders](https://mobbin.com/screens/190e39ba-aeea-44cf-b8c7-455bd516fcca)                                                                                           | kolorowa skala wysiłku, u nas jako 5-segmentowy mini-pasek pod liczbą | suwaka i edycji                               |
| Timer przerwy                                     | [Gymshark](https://mobbin.com/screens/f4cdbd47-9666-4c67-ae63-c75f2094254d), [Fitbit](https://mobbin.com/screens/e6319ff3-94ff-490a-bb8d-92f80e7a42be)                     | ±15 s, wyraźny przycisk zakończenia, informacja co dalej              | automatycznego startu (decyzja: start ręczny) |

Zachowanie timera opisuje krok 9 w `docs/plan-mvp.md`.

## Do zrobienia w kroku 0

- Edytor planu trenera (krok 5), onboarding i zaproszenie, import (krok 3).
- Lista ekranów MVP ze stanami (pusty, w trakcie, offline, błąd).
