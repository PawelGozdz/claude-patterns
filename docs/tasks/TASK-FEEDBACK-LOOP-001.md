---
id: TASK-FEEDBACK-LOOP-001
title: 'Skrzynka zgłoszeń: sygnatura z pól, zamykanie z commita, wygaszanie i przegląd reguł do lintu'
type: feature
status: in-progress
priority: P2
story_points: 5
created_date: 2026-11-28
updated_date: 2026-11-28
assignee: '@unassigned'
labels: [feedback, inbox, orchestrate, analyze]
depends_on: []
related: [TASK-ENGINE-EFFICIENCY-001]
source: 'program TASK-ENGINE-EFFICIENCY-001, analiza telemetrii 2026-10..11 i przegląd kodu silnika (2026-11-28)'
---

# TASK-FEEDBACK-LOOP-001: Skrzynka zgłoszeń: sygnatura z pól, zamykanie z commita, wygaszanie i przegląd reguł do lintu

**Stan (2026-11-28): zaimplementowane, kryterium 1 niespełnione** (patrz „Pomiar migracji"). Fala A programu `TASK-ENGINE-EFFICIENCY-001`.

## Cel

Skrzynka ma 519 zgłoszeń, z czego 472 jednorazowe, i żadnego ze statusem `resolved`. Sygnatura liczona z pierwszych 50 znaków prozy nie łączy powtórzeń, a nic nie zamyka zgłoszenia po poprawce.

## Zakres

- [x] `deviation_note` w schematach kroków jako obiekt: `category` (enum), `card`, `ruleId`, `file`, `text`. Wolny tekst zostaje tylko w `text`.
- [x] `report-deviation.mjs`: sygnatura z `category+card+ruleId`, a dla zgłoszeń bez reguły z `category+plik`.
- [x] Jednorazowa migracja: ponowne policzenie sygnatur istniejących rekordów i scalenie duplikatów (`scripts/migrate-inbox-signatures.mjs`; narzędzie gotowe, efekt na obecnych danych: 0 scaleń).
- [x] Znacznik `Fixes: DEV-…` w commicie ustawia `resolved` (rozszerzenie `inbox-claims.mjs`; wywołanie: `scripts/inbox-housekeeping.mjs`).
- [x] Jednorazowe `proposed` bez ruchu przez 30 dni przechodzą na `expired` (`scripts/inbox-housekeeping.mjs`; na dziś 7 kandydatów, niezapisane).
- [x] `telemetry-report --weekly`: lista 10 najczęstszych reguł z NO_GO jako kandydatów na regułę lintu (piąta sekcja raportu; źródło: `findings` weryfikatora i bramki).

## Kryteria akceptacji

- [ ] Po migracji udział zgłoszeń jednorazowych spada poniżej 50% — dowód: `report-deviation --list` przed i po.
- [x] Commit ze znacznikiem zamyka zgłoszenie — dowód: przypadek w `tests/flow-evals` (`inbox-housekeeping`: `fixes-commit-resolves-proposed-and-promoted`).
- [x] Notatka implementera i weryfikatora z tego samego kroku trafiają do skrzynki obie — dowód: przypadek w `orchestrate-flow` (`implementer-and-verifier-notes-of-one-layer-both-reach-the-inbox`).

## Pomiar migracji (2026-11-28)

Miara: udział rekordów z `occurrences ≤ 1` w całej skrzynce (`report-deviation --list`, `oneOffStats`).

| | rekordów | jednorazowych | udział |
|---|---|---|---|
| Przed migracją | 526 | 479 | 91,1% |
| Po migracji (`--write`, tylko scalenia) | 526 | 479 | 91,1% |

Dla porównania, ta sama skrzynka inaczej liczona: tylko rekordy `proposed` 183 z 210 (87,1%); ważone liczbą wystąpień 479 z 835 (57,4%).

**Kryterium 1 (poniżej 50%) nie jest spełnione i migracja tego nie zmieni.** Stare rekordy mają sygnaturę z prozy i nie mają pól,
po których dałoby się je połączyć. Ścisłe wydobycie pól z prozy (karta `*.md` z jednym identyfikatorem reguły albo jedna pełna
ścieżka) daje wynik tylko dla części rekordów i żadne dwa rekordy nie wychodzą z tą samą sygnaturą: 0 scaleń. 316 z 526
rekordów nie jest `proposed` (to decyzje człowieka, a ich id są cytowane w taskach), 16 `proposed` jest cytowanych poza skrzynką,
181 nie ma pól albo ma regułę silnika. 13 rekordów dałoby się przemianować na sygnaturę z pól, ale przemianowanie nic nie scala,
a część wydobytych nazw jest wyraźnie błędna, więc jest za flagą `--rename` i nie zostało zastosowane. Skrzynka nie została zmieniona.

Udział spadnie dopiero od nowych zgłoszeń z polami (część 1 tego zadania). Pomiar po wdrożeniu: ponowić `report-deviation --list`
po 2 tygodniach przebiegów i policzyć udział jednorazowych wśród rekordów utworzonych po 2026-11-28.

### Decyzja właściciela

**Rozstrzygnięte 2026-11-28: opcja (a).** Kryterium 1 mierzymy na rekordach utworzonych po 2026-11-28, po 2 tygodniach
przebiegów (ok. 2026-12-12). Opcje (b) (scalenie starych rekordów klasyfikacją modelu, etap 9 programu) i (c) (zmiana miary,
np. udział wystąpień 57,4% albo rekordy `proposed`) odrzucone na teraz. 7 jednorazowych `proposed` czeka na `expired`:
`node scripts/inbox-housekeeping.mjs` pokazuje plan, `--write` go stosuje.
