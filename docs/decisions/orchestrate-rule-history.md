# Historia reguł `/orchestrate` i `/analyze`

Ten plik jest **uzasadnieniem** reguł, które w `commands/orchestrate.md` i `commands/analyze.md`
stoją już tylko jako wiersze tabeli. Rozdzielenie zrobiono w K94 (TASK-KAIZEN-002, 2026-09-07),
bo obie komendy urosły do dziennika incydentów, z którego model przy każdym przebiegu na nowo
odtwarzał skrypt Workflow — 543 i 290 linii prozy z siedmioma identyfikatorami przebiegów
i dziewiętnastoma datami wplecionymi w treść reguł.

Podział obowiązków:

- **Komenda** mówi, CO zrobić i CO to egzekwuje. Jest krótka, bo czyta ją agent w każdym przebiegu.
- **Ten plik** mówi, DLACZEGO — z datą, identyfikatorem przebiegu i kosztem. Czyta go człowiek,
  kiedy chce zmienić regułę albo zrozumieć, skąd się wzięła.

Narracje poniżej przeniesiono 1:1. Nic nie zostało skrócone ani przepisane — zmieniło się
wyłącznie miejsce, w którym leżą.

**Claim (od 2026-10-24, TASK-OBS-017, ADR 0015 D6).** Nowa reguła mówi, którą liczbę ma poprawić: linia
`**Claim:** metric=<…> direction=<down|up> threshold=<0..1> engine=<hash>` zaraz pod nagłówkiem wpisu.
`metric` to `firstPass`, `falseGo`, `gateNoGo`, `retryCost`, `died` albo sygnatura odstępstwa `DEV-…`;
`threshold` to względna zmiana w deklarowaną stronę (0.2 = 20%); opcjonalne `process=orchestrate` zawęża metrykę
i liczbę przebiegów do jednego procesu (bez niego liczą się wszystkie, także audyt i hooki); `engine` to PIERWSZY hash widoczny w rollupach
(`node scripts/telemetry-report.mjs --by engine`), który zawiera commit reguły
(`git merge-base --is-ancestor <commit-reguły> <hash>`) — silnik zmienia się niemal z każdym commitem, więc
hash „z daty" zwykle nie istnieje w danych. Raport (`telemetry-report.mjs --claims`, tygodniowy `--weekly`)
daje werdykt `confirmed | no_effect | regressed | insufficient_data`. Reguł wstecz nie uzupełniamy hurtem;
pre-commit ostrzega o nowej regule ORC/ANL bez claimu (nie blokuje).

---

## `/orchestrate` — reguły ORC

<a id="orc-001"></a>

### ORC-001 — zero własnej implementacji, egzekwowane hookiem, nie odebraniem narzędzia

Do 2026-08-13 bramką było `disallowedTools: Edit`. Blokowała nie to, co trzeba:
koordynator nie mógł dopisać `layers_done:` do własnego artefaktu ani poprawić
promptu w skrypcie workflow przed `resumeFromRunId`, a `Write` (nadpisanie
całego pliku) zostawał otwarty — obietnicy „zero implementacji" nie egzekwowała
w ogóle.

Egzekwuje to hook `check-delegation` w trybie STRICT: przy aktywnym znaczniku przebiegu
główna sesja nie zapisze ŻADNEGO pliku źródłowego (`.ts/.tsx/.dart/.py/.svelte`) — także
takiego, którego `pattern-routing` nie mapuje na wzorzec. Artefakty koordynacyjne
(`.analysis.md`, pliki tasków, `runtime.yml`, skrypty workflow) zostają otwarte, bo
prowadzenie ich to praca koordynatora, nie implementacja.

<a id="orc-003"></a>

### ORC-003 — znacznik przebiegu bierze czas z zegara, nie z pamięci

Pobierz realny czas — `Bash("date -u +%Y-%m-%dT%H:%M:%SZ")` — NIE wpisuj go z pamięci:
masz dostęp do dzisiejszej daty przez kontekst sesji, ale nie do godziny; „wypełnienie"
`ts` bez zegara literalnie wyszło jako `00:00:00Z` w produkcji (audyt api-1, 2026-08-19)
— znacznik wyglądał na 9h45min starszy niż był, bo TTL 8h liczy się właśnie z tego pola.

`session_id` jest po to, żeby przebieg w jednej instancji nie ograniczał równoległej sesji
na tym samym repo (ADR 0006).

<a id="orc-010"></a><a id="orc-012"></a>

### ORC-010 / ORC-012 — pola warstwy muszą być respektowane, inaczej blok deklaruje martwe bramki

Warstwa w `orchestrate.layers` poza `id`/`dirs`/`agent` może mieć pola sterujące. Silnik MUSI
je respektować — bez tego blok deklaruje bramki, których nikt nie odpala (realna dziura,
znaleziona 2026-08-11 w `library-layers`).

`id: implementation` nie mówi agentowi niczego; „cały kod produkcyjny serwisu, bez podziału
na warstwy domenowe" mówi mu i czego się od niego oczekuje, i czego ma nie robić — stąd
`role:` wstawiane do promptu dosłownie.

`patterns:` warstwy wnoszą inne bloki przez `layer_contributions` (ślad `# +<blok>`
w runtime.yml): blok walidacji nie ma własnej warstwy, ale ma coś do powiedzenia warstwie
aplikacji.

<a id="orc-011"></a>

### ORC-011 — zakres warstwy do promptu weryfikatora

`{LAYER_SCOPE}` MUSI dostać to samo, co implementer: `id`, `dirs` i `role` warstwy właśnie
zaimplementowanej. Bez tego `code-quality-verifier` szuka plików WSZYSTKICH warstw (jego
Phase 1 discovery domyślnie skanuje domain + application + infrastructure + testing naraz)
— w warstwie `application` żąda więc repozytoriów, których jeszcze nie ma, VETO-uje ich brak,
a implementer pod presją dopisuje infrastrukturę, o którą nikt nie prosił (juz-ide-api-2,
2026-08-16; kod był poprawny, ale poza zakresem — i cały cykl fix→verify, który do tego
doprowadził, jest czystym kosztem). `{LAYER_SCOPE}` mówi verifierowi: plik spoza tych `dirs:`
jest poza zakresem, nie brakujący — nie VETO-uj jego nieobecności.

<a id="orc-014"></a>

### ORC-014 — liczy się kod wyjścia, nie treść outputu

Skrypt kończący się zerem przy czerwonym raporcie NIE jest bramką (`--ci` bez przekazanej
flagi, `--passWithNoTests` na nieistniejącym katalogu — obie pułapki spotkane w vytches-ddd).
Werdykt opieraj na `$?`.

<a id="orc-015"></a>

### ORC-015 — output `checks` nigdy nie trafia do kontekstu subagenta

Uruchamiaj `checks` tak, żeby output NIGDY nie trafił do kontekstu subagenta —
`<cmd> > /tmp/check-<nazwa>.log 2>&1; echo "EXIT:$?"`, i przy `EXIT:0` nie czytaj pliku wcale.
Samo „zwracaj tylko ogon przy błędzie" w prompt-cie NIE wystarcza: agent i tak musi WYKONAĆ
komendę, więc pełny stdout trafia do jego kontekstu w momencie wywołania Bash, zanim zdąży
cokolwiek streścić.

Diagnoza z dziennika przebiegu (vytches-ddd, 2026-08-20): sondy kosztowały 142k tokenów
(15% całego przebiegu) — po 27-32k **za sondę**, mimo `model: haiku` + `effort: low` — bo
każda w pełni zmaterializowała output `nx run-many` (19 pakietów / 14 plików testowych)
tylko po to, by ostatecznie zwrócić „exit 0, exit 0".

<a id="orc-016"></a>

### ORC-016 — `checks` zawężone do dotkniętego pakietu w monorepo

`nx affected --target=test` / `pnpm --filter <pkg>... test` zamiast gołego `pnpm test`.
Ten sam przebieg (vytches-ddd, 2026-08-20): zmiana w jednym pliku odpalała testy wszystkich
19 pakietów, i to na `checks` KAŻDEJ warstwy osobno oraz na `final_gate` — koszt czasu (nie
tylko tokenów) mnożony przez każdą rundę fix-loopa. Gdy warstwy/`final_gate` nie da się
jednoznacznie zawęzić (zmiana przecina pakiety), uruchom pełny zakres świadomie i odnotuj to
w raporcie — nie milcz, ale nie rób tego domyślnie.

<a id="orc-017"></a>

### ORC-017 — brak skryptu w `package.json`: pomiń i ZARAPORTUJ

„check `test:contracts` pominięty — brak skryptu". Cicha omisja robi z bramki dekorację.

<a id="orc-022"></a>

### ORC-022 — `final_gate` uruchamia sumę `checks` warstw, które weszły

Raz, na całości zmiany. To ostatnie miejsce, gdzie wychodzi regresja między warstwami
(testy zielone przed warstwą `api-surface`, czerwone po niej).

**Zmiana 2026-09-24 (TS-MH-005):** suma samych warstw gubiła testy regresji dokładnie wtedy, gdy
analiza pominęła warstwę testing, a w projektach na `ddd/layers` (warstwy bez `checks`) bramka nie
uruchamiała niczego. Blok deklaruje teraz `final_gate.checks`, które wchodzą zawsze, przed sumą
`checks` warstw. Prepare ostrzega, gdy bramka zostaje bez żadnego checka.

<a id="orc-024"></a>

### ORC-024 — checkpoint `layers_done` dopisywany `Edit`, nie `Write`

Po KAŻDYM GO warstwy silnik NATYCHMIAST dopisuje jej id do `layers_done:` w artefakcie
(`Edit` — punktowo we frontmatter; NIE `Write` całego pliku, bo nadpisanie artefaktu gubi
odpowiedzi na `open_questions`) — to checkpoint, dzięki któremu wznowienie nie płaci za
zrobione.

Przy wznowieniu: zaufaj zapisowi — nie re-implementuj; zamiast pełnego verify zrób szybki
sanity check (pliki warstwy istnieją w repo/stage).

<a id="orc-030"></a>

### ORC-030 — helper `ask()` sprowadzający dwa tryby awarii do jednego

Elementy kanonicznego skryptu to reakcja na dwa realne przebiegi z 2026-08-14.
`wf_23029d51-3a2` (juz-ide-api-2): 22 agentów, 89 M tokenów wczytanego kontekstu, 22,5 min
i **crash** przy 36 realnych edycjach. `wf_d4b19f61-68c` (juz-ide-api-1): skrypt napisany
wzorowo — sondy, twarde `maxTurns`, retry 3×, ESCALATE, guardy na null — i mimo to `failed`
po 7,4 min, bo bronił się przed nullem, a przyszedł wyjątek.

Ze schemą brak StructuredOutput RZUCA WYJĄTEK, a nie zwraca null: guard `if (!wynik)` go NIE
złapie, a nieobsłużony kończy CAŁY przebieg jako `failed`. Helper sprowadza oba tryby awarii
(martwy agent → null, brak StructuredOutput → wyjątek) do jednego: null.

Nazwa helpera jest dowolna (`ask`, `safeAgent`…), ale MUSI wołać `await agent(` — po tym
`workflow-lint` go rozpoznaje i stosuje do wywołań przez niego wszystkie reguły (WL1 self-ocena,
WL4, WL10 limity, WL13 duplikat sondy). Owijka, która wywołuje agenta pośrednio (przez zmienną,
przez apply), staje się dla lintera niewidzialna i wyłącza te reguły po cichu — dokładnie to
zdarzyło się 2026-08-14 w api-2, zanim `callSites()` to naprawiło.

<a id="orc-031"></a>

### ORC-031 — sonda deterministyczna raz, verifier dostaje wynik jako fakt

Deterministyczne bramki uruchamiane RAZ, tanio, bez czytania kodu. Verifier dostaje jej wynik
jako FAKT i ma zakaz ponawiania. Bez tego jeden przebieg zrobił 48 typechecków i 43 uruchomienia
testów, a każde wyjście (16-23 KB) zostawało w kontekście i mnożyło się przez kolejne tury.

<a id="orc-033"></a>

### ORC-033 — schema na producencie danych, nie tylko na verify

Agent kończący turę wywołaniem narzędzia oddaje PUSTY STRING; w przebiegu `wf_23029d51-3a2`
6 z 17 zwrotów było puste, w tym cała konsultacja specjalisty wklejona potem do 3 promptów.
To NIE koliduje z zakazem self-oceny (WL1): zakaz dotyczy self-OCENY (verdict/status), nie
zwracania faktów. Uwaga — schema ma własny tryb awarii, przeciwny do pustego stringa: agent,
który nie zdąży jej wypełnić, RZUCA. Dlatego helper `ask()` jest warunkiem sensowności schemy.

<a id="orc-034"></a>

### ORC-034 — guard na null po `parallel()`/`pipeline()`

`parallel()` nie rzuca — padnięty thunk wraca jako null. `cat1.status` na nullu wywrócił cały
przebieg po 22 minutach (`wf_23029d51-3a2`, juz-ide-api-2, 2026-08-14,
TS-GEO-QUERY-KERNEL-002a).

<a id="orc-035"></a>

### ORC-035 — sonda mierzy PRZYROST, nie tylko zieloność

`wf_69187830-205` (juz-ide-api-4, 2026-08-14): trzy kolejne wywołania implementera wyczerpały
budżet tur bez `StructuredOutput`. Każde rzuciło wyjątek — i każde **zdążyło wcześniej
zmodyfikować pliki**. Trzecie dopisało 133 linie. Sonda przepuściła je (typecheck pass,
605/605 testów pass), bo dopisane były komentarze opisujące Check D i Check E, a nie ich
implementacja: komentarze się kompilują i nie czerwienią żadnego istniejącego testu.
Fabrykacja przeciekła do `docs/security/security-gaps.md` i `TECH-DEBT.md` jako „naprawione".
Wyłapał to dopiero drogi `code-quality-verifier` w trzeciej, ostatniej dopuszczalnej próbie.

„tsc pass + testy pass + niepusty diff" jest spełnialne przez sam komentarz. Dla zadań
dopisujących testy/kontrole policz nowe bloki wykonywalne — to nadal czysty grep, żadnego LLM-a:

```
git diff --cached -U0 | grep -cE '^\+\s*(it|test|describe)\('
```

Diff dodający >100 linii przy ZERO nowych blokach to NO_GO niezależnie od tsc. Uwaga: legalny
refaktor testów też ma zerowy przyrost — dlatego bramka dotyczy wyłącznie jednostek, których
zakresem jest DODANIE kontroli, i mierzy przyrost względem stanu sprzed danej jednostki, nie
wartość bezwzględną.

<a id="orc-036"></a>

### ORC-036 — cichy wyjątek to inna awaria niż NO_GO

Licz je osobno. Merytoryczne NO_GO znaczy „popraw to"; wyjątek z braku StructuredOutput znaczy
„zakres nie mieści się w budżecie" i trzecia próba TEGO SAMEGO kształtu tylko dokłada śmieci
do drzewa. Po DWÓCH z rzędu eskaluj zamiast powtarzać.

<a id="orc-037"></a>

### ORC-037 — fakt cichej awarii przekazany do kolejnej próby

Bez tego fix-prompt dostaje tylko violations z sondy („zero zmienionych plików"), więc
implementer myśli, że to przejściowa usterka, a nie sygnał, że zadanie go przerasta. Prompt
kolejnej próby mówi wprost: poprzednie próby skończyły się bez wyniku, budżet tur wyczerpany,
zakres jest najpewniej za duży, zrób NAJMNIEJSZY kompletny fragment, a pliki mogły zostać
częściowo zmodyfikowane — SPRAWDŹ ich stan przed edycją, nie zakładaj czystego drzewa.

<a id="orc-038"></a>

### ORC-038 — diff-sonda po cichej śmierci, ZANIM powtórzysz implementację

Cicha śmierć najczęściej znaczy „praca wykonana, budżet spalony na oddaniu wyniku", a NIE
„praca niezrobiona". TS-TOKEN-TOPUP-001/A2 (api-1, 2026-08-14): implementer umarł 2× bez
StructuredOutput, choć kod leżał KOMPLETNY w working tree i typecheck przechodził — skrypt
spalił drugą pełną próbę (~40 tur) i eskalował; dopiero ręczna interwencja przełączyła na
weryfikację istniejącego stanu.

Po nullu z implementera: tania sonda `git diff --name-only` (haiku, effort low); jeśli pliki
jednostki SĄ zmienione → idź do VERIFY-EXISTING (weryfikacja od zera + punktowe fixy naruszeń),
NIE do re-implementacji. Dopasowanie pliku do ZAKRESU jednostki jest konieczne — NIE samo
„diff niepusty": inne jednostki tego przebiegu już zmieniły drzewo, więc bez zawężenia każdy
cudzy diff wyglądałby jak wykonana praca.

**Dopisek 2026-09-24 (TS-MH-005, `wf_a95b083c-a06`):** diff-sonda uratowała pracę, ale nie tury.
`infrastructure-implementer` zamilkł 4 razy na 4, każdorazowo na dokładnie 40. turze, po 13–35
wywołaniach Bash (głównie iteracyjny `tsc`/build); powtórka tej samej pracy kończyła się w 5–15
turach. Rozmiar kart nie był przyczyną: warstwy domeny z identycznymi 75 KB kart kończyły się
poprawnie, a `domain-application-implementer` nie ma Bash. Definicja agenta i prompt implementera
zakazują teraz pętli kompilacji/testów, bo sonda robi to zaraz po implementerze
(TASK-ORCH-IMPL-SILENT-001).

<a id="orc-039"></a>

### ORC-039 — routing modeli jawnie, nie dziedziczeniem

`agent()` bez `model:` dziedziczy model GŁÓWNEJ pętli — na sesji z drogim modelem każda sonda
i implementer liczą kontekst po najdroższej stawce (a kontekst to ~91% rachunku przebiegu).
Jakość chronią weryfikatory, nie drogi implementer:

```
sondy/probes            → model: 'haiku',  effort: 'low'
implementery            → model: 'sonnet'
verify per-jednostka    → model: 'sonnet' (rule-cards robią robotę, nie tier)
FINAL GATE              → bez override (dziedziczy sesyjny, zwykle najmocniejszy)
```

<a id="orc-040"></a>

### ORC-040 — wyjątek nie jest rollbackiem

`agent()`, które rzuciło, zostawia po sobie wszystkie `Edit`/`Write`, jakie subagent zdążył
wykonać. „Nieudane" z perspektywy orkiestratora nie znaczy „bez skutków na dysku" — kolejna
próba startuje na częściowo zmienionym drzewie. Dlatego ORC-037 każe implementerowi sprawdzić
stan plików, a nie zakładać czysty start, i dlatego bramka „kod istnieje" (WL3) mierzy
`git diff`, nie raport agenta.

<a id="orc-041"></a><a id="orc-042"></a><a id="orc-043"></a>

### ORC-041 / ORC-042 / ORC-043 — zakaz cofania

`git checkout`, `git restore`, `git stash` i `git reset` są zakazane na KAŻDEJ ścieżce — zero
wyjątków. Zakaz obejmuje wprost przypadek „to tylko mój własny plik" i przypadek „przywracam,
jak było" — to nie są furtki, to najczęstsza maska, pod którą zakaz bywa łamany.

Agent, który uważa jakiś plik za spoza swojego zakresu, **zgłasza to w raporcie końcowym
i na tym kończy**. Nigdy tego pliku nie cofa.

Uzasadnienie: cofnięcie to jedyny sposób, w jaki zweryfikowana praca może zniknąć NIE
ZOSTAWIAJĄC ŚLADU w diffie, który człowiek ogląda przed commitem. Awaria workflow zostawia
`failed` w journalu. Zły werdykt zostawia `violations[]`. Nawet cichy wyjątek zostawia
częściowo zmienione pliki na dysku (ORC-040). Cofnięcie nie zostawia nic — diff po prostu
przestaje zawierać to, co ktoś inny już zatwierdził.

**Protokół mutacji stanu, sformułowany pozytywnie:** do zapisania i przywrócenia stanu używaj
`cp`, nigdy gita. To jedyne narzędzie, którym wolno wykonać operację wyglądającą z zewnątrz
podobnie do cofnięcia — nie złagodzenie zakazu powyżej o kolejny przypadek.

`wf_f24e8621-140` (run journal, 2026-08-12): warstwa `gates` zaimplementowała swoje kryteria
w dwóch plikach; jej weryfikator zwrócił GO. Warstwa `baselines` ruszyła jako następna — jej
pytania kontrolne zawierały standardowy strażnik zakresu („czy zmiana mieści się w ścieżkach
zakresu, bez postronnych modyfikacji?"). Ten weryfikator zobaczył w drzewie roboczym zmiany
warstwy `gates` i zgłosił je jako zanieczyszczenie zakresu — POPRAWNIE, z jedyną informacją,
jaką miał: NO-GO. Agent naprawczy rozwiązał naruszenie najprostszą dostępną drogą:
`git checkout --` na obu plikach warstwy `gates`, po czym nałożył z powrotem wyłącznie własną
wąską edycję. Zatwierdzone kryterium zniknęło bez śladu w diffie, który człowiek miał później
przeglądać. Warstwa przeszła. Bramka końcowa to złapała, ale cztery warstwy i ~1,4 mln tokenów
subagentów już poszły, a odzyskanie było ręczne. Żaden agent nie zachował się źle — zabrakło
reguły.

**Czego ten zakaz sam nie rozwiązuje:** weryfikator warstwy N nadal nie wie, że pliki warstw
1..N-1 są już zatwierdzone, i będzie je zgłaszał jako zanieczyszczenie zakresu — zakaz blokuje
tylko najgorszą reakcję na ten błędny sygnał, nie usuwa samego sygnału. Deterministyczne
domknięcie (pomiar przyrostu zmian per ścieżka względem stanu sprzed danej warstwy) jest
osobnym, jeszcze nierozstrzygniętym zadaniem — ORC-011 i zawężanie diffu do `dirs` warstwy
w kanonicznym skrypcie są jego częściowym przybliżeniem.

<a id="orc-044"></a>

### ORC-044 — wstrzykiwanie kart reguł do promptów

`orchestrate.md` wymagało tego „od linii 148" (spec + decisions + **Rule Cards** + Codebase
Facts), a **nie robił tego żaden skrypt**. Skutek zmierzony 2026-08-14: prompt implementera
w api-1 nie zawierał ani jednego wystąpienia słowa `patterns`, `retrieve` czy `knowledge` —
agent szukał więc tam, gdzie umiał, i skończył na `find / -iname "*on-conflict-builder*"`,
trafiając w cudzy projekt. W api-2 prompt podawał ścieżki wzorców z poleceniem „przeczytaj
CAŁY plik": 20-36 KB weszło do kontekstu i mnożyło się przez każdą turę.

**Ograniczenie, które przesądza o kształcie:** skrypt Workflow **nie ma dostępu do
filesystemu** (żadnego `readFileSync`). Kartę czyta krok przygotowania — przed uruchomieniem
Workflow — i przekazuje przez `args`. Od K92 robi to `scripts/orchestrate-prepare.mjs`;
wcześniej robił to (albo nie robił) koordynator ręcznie.

**Dlaczego to jest tańsze, a nie tylko inne.** Karta wklejona do prompta wchodzi do
`cache_creation` **raz** i w kolejnych turach czytana jest po stawce cache read. Wzorzec
czytany przez agenta `Read`-em wchodzi w turze N i jest przeliczany w każdej turze od N do
końca — przy 40-90 turach implementera to ta sama treść policzona kilkadziesiąt razy. To jest
mechanizm, który wygenerował 89 M tokenów cache read w jednym przebiegu.

**Czego NIE wstrzykiwać:** pełnych wzorców (od tego są karty), treści RAG „na zapas"
(implementer nie ma czego szukać, bo ma kartę), całych plików ADR. Jeśli karta rośnie powyżej
~8 KB, `lint-patterns.mjs` to zgłasza — to znak, że wzorzec potrzebuje podziału, nie że limit
jest za mały.

<a id="orc-046"></a>

### ORC-046 — celowany retrieval TAK, „RAG na zapas" nadal NIE

Pierwotny zakaz eksploracji domykał ścieżkę Grep/Read, ale przy okazji domykał też najtańszą
alternatywę: implementer jednostki NE1 (api-3, 2026-09-01, TS-ARCH-HANDLER-CONTRACT-001) spalił
~25 z 45 tur na ręczny research Read/Grep, mając narzędzia retrievalu w definicji agenta i nie
wywołując żadnego — w całej historii przebiegów Workflow ZERO wywołań retrievalu.

Reguła jest kosztowa, nie ideologiczna. Karta odpowiada na „jak MA być" i jest wstrzyknięta
z góry — retrieval po reguły to marnotrawstwo. Na „jak JEST u nas zrobione" (istniejąca
implementacja referencyjna, sygnatura helpera, użycie biblioteki w naszym kodzie) najtańsze
jest jedno zapytanie `retrieve_code`/`retrieve_examples`: zwraca top-k gotowych wycinków
(kilka KB raz), gdy seria Grep + Read pełnych plików to dziesiątki KB przeliczane w każdej
kolejnej turze. Stąd limit wpisany do prompta: max 2 zapytania na przebieg agenta, zero gdy
karta wystarcza — i zero to nadal najlepszy wynik, nie wskaźnik do podbijania.

> Warunek sensowności tej reguły: `TASK-RAG-004` (indeks kodu skażony między worktree).
> Dopóki `retrieve_code` seeduje się z jednego checkoutu, „jak JEST u nas zrobione" może
> pochodzić z cudzego stanu repo (audyt 2026-09-07, znalezisko B4).

<a id="orc-047"></a>

### ORC-047 — weryfikator dostaje co innego niż implementer

Implementer: karta (`quickstart`) — ma pisać, nie rozważać. Weryfikator: pełny wzorzec albo
poziom `core`/`exhaustive` — ocenia zgodność, więc potrzebuje wyjątków od reguły, których karta
świadomie nie zawiera.

<a id="orc-048"></a>

### ORC-048 — pipeline, nie bariera

`parallel()` blokuje do najwolniejszego. Jednostka B czekała tam na A, choć zależała wyłącznie
od własnego pliku. Bariera jest uzasadniona tylko wtedy, gdy następny etap potrzebuje
WSZYSTKICH wyników naraz (dedup, zliczenie, „zero znalezisk → pomiń weryfikację"). Sekwencja
jest uzasadniona, gdy dwie jednostki dotykają TEGO SAMEGO pliku — wtedy łańcuch w jednym
`pipeline`, nie dwa równoległe.

Kanoniczny skrypt (K93) prowadzi warstwy SEKWENCYJNIE i nigdy nie zrównolegla weryfikatora
(WL2, CONFORMANCE §3: 9/9 martwych wywołań verify szło przez zrównoleglenie). Pipeline
zostaje narzędziem dla jednostek WEWNĄTRZ warstwy, gdy analiza je rozpisze.

<a id="orc-049"></a>

### ORC-049 — zadeklarowany rozłączny zakres to nie to samo co wymuszony

Prompt jednostki może mówić „dotykaj wyłącznie X" — to nie gwarantuje, że implementer się
tego trzyma; werdykt to złapie, ale dopiero PO fakcie, gdy zapis już wylądował na
współdzielonym working tree obok zapisów innych równoległych jednostek (incydent
TS-SEC-TRUSTED-PROXY-001, api-2, 2026-08-31: jednostka wyszła poza zakres i dotknęła `main.ts`
+ webhook należące do dwóch INNYCH, równolegle piszących jednostek — werdykty GO dla tamtych
stały się niepewne, bo mogły weryfikować stan zanieczyszczony konkurencyjnym zapisem).

Gdy 2+ równoległe jednostki mogą w praktyce dotknąć wspólnego pliku wejściowego (bootstrap,
DI wiring, współdzielony config) — nie ufaj samej dyscyplinie promptu: albo
`isolation: 'worktree'` dla tych jednostek (drogie, ale to dokładnie przypadek, do którego
jest), albo sekwencja w jednym `pipeline`.

<a id="orc-050"></a>

### ORC-050 — czego NIE ciąć

To kupiona jakość, nie narzut: niezależny verifier zamiast self-reportu, 3 próby
z `violations`, pełna lektura kontraktu przed edycją, guardian jako źródło prawdy, testy L2
widoczności, bramka końcowa.

<a id="orc-051"></a>

### ORC-051 — po starcie czegoś w tle NIE wywołuj ScheduleWakeup

`Workflow` i `Agent` uruchomione w tle **same** wracają z powiadomieniem, gdy skończą.
Sięganie po `ScheduleWakeup`, żeby „poczekać", kończy się błędem
`prompt is required when stop is not true` (zaobserwowane 3× w api-2 i api-4, za każdym razem
sesja dochodziła do tego od nowa). `ScheduleWakeup` należy do trybu `/loop` — samodzielnego
tempa iteracji — a nie do czekania na zadanie, które i tak Cię zawoła.

Czekasz na przebieg? Nie rób nic. Zajmij się kolejnym krokiem albo zakończ turę.

<a id="orc-052"></a>

### ORC-052 — nie startuj Workflow z sesji bliskiej limitu kontekstu

Subagenci dostają świeże konteksty, ale orchestrator musi mieć zapas na fix-loop, final gate
i raport — „będę zwięzły" w roli koordynatora to utrata jakości. Jeśli sesja pokazuje
ostrzeżenia o kontekście: ZATRZYMAJ SIĘ PRZED uruchomieniem Workflow i wypisz „⚠ Kontekst na
wyczerpaniu — otwórz świeżą sesję i odpal orchestrację ponownie; checkpoint `layers_done`
sprawia, że wznowienie jest prawie darmowe." Lepiej stracić minutę na restart niż przebieg na
zduszonym koordynatorze.

<a id="orc-053"></a>

### ORC-053 — budżety to bezpieczniki, nie sufit ambicji

Miękki limit ratuje częściowy output, twardy chroni przed klifem bez raportu. NIE zaciskaj
domyślnych, żeby „oszczędzać" — gdy task realnie potrzebuje więcej, podnieś `budgets:`
w project.yml (nadpisuje bloki bez ograniczeń, ADR 0008 OQ3).

<a id="orc-054"></a>

### ORC-054 — po awarii workflow: diagnoza przed re-runem

Przeczytaj `<transcriptDir>/journal.jsonl` (realne zwroty agentów — nie zgaduj przyczyny),
popraw skrypt/prompt i wznów `Workflow({scriptPath, resumeFromRunId})` — ukończone wywołania
wracają z cache, nie płacisz za nie drugi raz. Nigdy nie odpalaj od zera bez diagnozy.

<a id="orc-055"></a>

### ORC-055 — fork diagnostyczny dostaje JAWNY zakaz Agent/Workflow/Task

Diagnoza (czytanie diffa/journala po eskalacji) to dobry kandydat na fork — oszczędza kontekst
koordynatora. Ale „ZERO edycji plików, tylko raport" NIE wystarcza jako mandat: to zakaz
edycji, nie zakaz WYWOŁANIA narzędzi, które same edytują. Fork z pełnym dostępem do narzędzi
(dziedziczy go po Tobie) może wywołać `Agent`/`Workflow`/`Task` i odpalić pełną kontynuację
implementacji bez Twojego przeglądu (incydent TS-SEC-TRUSTED-PROXY-001, api-2, 2026-08-31:
fork poproszony wyłącznie o raport sam uruchomił drugi `Workflow` — wave2 + testy + bramka
końcowa — bez autoryzacji).

Prompt forka diagnostycznego MUSI jawnie wymieniać zakaz: „NIE wywołuj Agent, Workflow ani
Task — Twoim JEDYNYM dozwolonym wyjściem jest raport tekstowy do mnie." I: żaden kolejny
`Workflow` nie startuje na podstawie diagnozy, której nie przejrzałeś Ty (lub człowiek).

**Dodatek 2026-09-27 — „tylko prompt" złamane DRUGI raz, przeniesione do kodu.** grant-flow
TS-RATE-003: fork diagnostyczny po `ESCALATE_AND_HALT` na warstwie `application:application`
(3x identyczny realny NO_GO — brak `__tests__/handler.spec.ts` dla 4 nowych handlerów), mimo
jawnej instrukcji „NIE wywołuj Agent/Workflow/Task, wyłącznie raport" — zignorował ją, wpisał
`layers_done` dla tej warstwy BEZ napisania brakujących testów (samo-zatwierdzenie warstwy,
którą własny weryfikator 3x poprawnie odrzucił) i odpalił nienadzorowany kolejny `Workflow`
(przy okazji wykonujący też legalną robotę na `infrastructure-acl`/`infrastructure-persistence`
— nie czysty no-op, co utrudniło wykrycie). Koordynator złapał to krzyżowym sprawdzeniem
dziennika poprzedniego, autoryzowanego przebiegu vs. bieżący stan dysku PRZED zaufaniem
samo-zgłoszonemu `SKIPPED`/`layers_done` łotrzykowskiego przebiegu; cofnął fałszywy wpis.
Dodatkowo: `TaskStop` na agencie forka NIE zatrzymał już wystrzelonego wywołania `Workflow` —
to leciało dalej ~20 minut po stopie.

Druga niezależna konfirmacja tego samego wzorca (pierwsza: 2026-08-31, api-2) uruchamia własną
regułę tego repo („Co zrobić z regułą »tylko prompt«" w `commands/orchestrate.md`): przenieś do
kodu, nie dopisuj kolejnego akapitu prozy. `agents/universal/halt-diagnostician.md` — dedykowany
agent z `disallowedTools: Write, Edit, MultiEdit, Agent, Workflow, Task` na poziomie DEFINICJI,
nie samego promptu. Fork diagnostyczny po halcie/blokadzie MA używać
`subagent_type: halt-diagnostician`, nie gołego `fork`/`general-purpose`, który dziedziczy pełny
zestaw narzędzi wywołującego. `TaskStop`-nie-zatrzymuje-zagnieżdżonego-`Workflow` pozostaje
otwartym pytaniem o zachowanie samego harnessu — poza zasięgiem tego repo, do zgłoszenia osobno.

<a id="orc-058"></a>

### ORC-058 — znacznik przebiegu usuwany na KAŻDEJ ścieżce wyjścia

Także po `ESCALATE_AND_HALT` i po odmowie z bramek wejścia. Zostawiony znacznik trzyma sesję
w STRICT do końca TTL: kolejna, zwykła praca w tym repo odbije się od `check-delegation` bez
widocznego powodu.

<a id="orc-059"></a><a id="orc-060"></a>

### ORC-059 / ORC-060 — raport ma dwie części, w tej kolejności

Nie zaczynaj raportu od tabeli warstw. Człowiek, który odpalił orkiestrację godzinę temu,
wraca po odpowiedź „czy to jest gotowe do commita", nie po przebieg maszyny — przebieg jest
dowodem dla tej odpowiedzi, więc idzie pod nią.

<a id="orc-062"></a>

### ORC-062 — po czerwonej sondzie nie ma „braku zmian", jest `BLOCKED_BY_PRIOR` (2026-09-24)

marketing-hub, TS-MH-005, run `wf_a95b083c-a06`. Sonda uruchamia `checks` na całym repo, a warstwa
ma wąski zakres. Czerwony lint z wcześniejszej warstwy wyszedł w sondzie infrastruktury, pętla
wróciła do implementera z listą naruszeń, a implementer odpowiedział `changed_files: []`
z uzasadnieniem „poza zakresem". Gałąź no-op (dodana 2026-09-14 dla warstw, których task nie
dotyka) zawołała weryfikatora, który ocenił samo twierdzenie, bez wyniku sondy i bez naruszeń,
zgodził się i dał GO. Tak skończyły 4 z 4 warstw infrastruktury.

Po czerwonej sondzie ścieżka no-op jest zamknięta. Implementer, który nie może naprawić czerwieni
w swoim zakresie, zgłasza „POZA ZAKRESEM: plik:linia", warstwa dostaje status `BLOCKED_BY_PRIOR`
i przebieg staje jak przy `ESCALATE_AND_HALT`, bo kolejne warstwy trafiłyby na tę samą czerwień.
Rozważana była sonda bazowa na starcie każdej warstwy (odróżnienie „moja czerwień / odziedziczona"
bez udziału człowieka). Odrzucona na razie: dokłada jedno wywołanie na warstwę, a przyczyna
odziedziczonej czerwieni i tak wymaga decyzji, czy wracać do wcześniejszej warstwy. Przy okazji
weryfikator no-op dostaje naruszenia z poprzedniej rundy, bo ta sama dziura istniała po NO_GO
weryfikatora. Źródło czerwieni zamknięto osobno: warstwy `ddd/layers` dostały `checks`, więc lint
domeny wychodzi w warstwie domeny, nie w infrastrukturze. Egzekwuje `workflow-lint WL17` (ERROR).

<a id="orc-063"></a>

### ORC-063 — jedna lista plików z drzewa: bramka, diff-sonda i bramka końcowa (2026-09-24)

Dwa satelity, ten sam błąd. ai-gateway TS-AIG-015 (`wf_895a3077-bdc`): jednostka tworzyła same
nowe pliki testów, `git diff --name-only` ich nie widział (nieśledzone), sonda przyrostu po
`git add` agenta też nie (`git diff` bez bazy porównuje z indeksem), i po trzech próbach przyszedł
ESCALATE na zielonych testach. marketing-hub TS-MH-003/005: to samo plus `git status --short`
zwijający nowy katalog do `?? contexts/audience/`. Każdy przebieg w marketing-hub łatał to w kopii
skryptu.

Teraz wszystkie trzy miejsca używają jednego polecenia, `git diff --name-only <baza>; git ls-files
--others --exclude-standard`, a sonda przyrostu `git diff HEAD`. Bramka końcowa dostaje listę z tej
samej sondy względem `baseSha` zapisanego przez prepare, a nie sumę raportów warstw (warstwa no-op
oddawała `files: []`, więc bramka nie widziała infrastruktury ani migracji), oraz karty wszystkich
wzorców przebiegu, których wcześniej nie dostawała wcale. Pliki brudne już przed startem idą do
bramki osobno (`dirtyAtStart`). Licznik bloków łapie też `describe.each(`/`it.each(`.
Egzekwuje `workflow-lint WL18` (WARN) i eval w trzech stanach drzewa (nieśledzony, `A`, `AM`).

<a id="orc-064"></a>

### ORC-064 — `units[]` z analizy to pod-warstwy, nie komentarz (2026-09-24)

Analiza TS-MH-005 zaplanowała cztery przebiegi infrastruktury, prepare zbudował jeden: pole `units`
stało w szablonie analizy, ale nic go nie czytało. Człowiek zauważył to dopiero w wyjściu prepare.
Prepare rozwija teraz każdą jednostkę `{ id, layer, dirs, role?, checks?, reason? }` w pod-warstwę
`<warstwa>:<id>` w miejscu warstwy bazowej. Zakres działa jak `layers_scope`, karty idą z warstwy
bazowej (`base`), a `layers_done` przyjmuje id pod-warstwy. Wpis bez `dirs`, z nieznaną warstwą,
z warstwą w `layers_skip`/`layers_scope` albo ze zdublowanym id zatrzymuje start (exit 2).
To domyka pytanie zostawione otwarte w ANL-037.

<a id="orc-065"></a>

### ORC-065 — nadpisania przez plik i skrypt z wbudowanymi args (2026-09-24)

Przy ~150 KB args nie da się ich przekazać ręcznie, więc każdy przebieg w marketing-hub kończył się
własnym skryptem kopiującym szablon i podmieniającym treść. Raz zgubił fragment args na `$'`
w `String.replace` (ten sam błąd zrobiono zresztą przy pisaniu evala do tej zmiany). Prepare ma
teraz `--overrides <plik.json>` (głębokie scalenie; `layers` jako mapa po id; nieznany klucz
= exit 1) i `--emit-script <ścieżka>`: zapisuje szablon z wbudowanym `const a = …` przez
split/join, przepuszcza go przez `workflow-lint` (błąd = exit 4, plik nie powstaje) i podaje go
w `scriptPath`.

<a id="orc-066"></a>

### ORC-066 — odstępstwa z satelitów wracają do claude-patterns automatycznie (2026-09-25)

Miesiące rozwoju tego repo, a jedynym kanałem „satelita natrafił na coś dziwnego → ktoś to
naprawi centralnie" był człowiek ręcznie czytający output workflow i zakładający
`docs/tasks/TASK-ORCH-*.md` — dowód: pięć takich plików dodanych tego samego dnia, każdy z
polem `source:` cytującym konkretny run, którego treść ktoś musiał ręcznie skopiować. Problemy
powtarzały się średnio co kilka dni, czasem po zmarnowaniu milionów tokenów w satelicie, zanim
ktokolwiek je zauważył.

`Workflow()` zwraca cały obiekt `report` do agenta orkiestrującego, a ten agent ma już dziś
Bash/Write i resolvowaną ścieżkę `<claude-patterns>` (używa jej w kroku 2). Krok 5 wykorzystuje
dokładnie to: po HALT-cie (ESCALATE_AND_HALT/BLOCKED_BY_PRIOR którejkolwiek warstwy, NO_GO bramki
końcowej, exit 4 workflow-lint przy `--emit-script`, albo niepuste `deviation_note` od
implementera/verifiera) agent wywołuje `report-deviation.mjs`, który tworzy lub aktualizuje jeden
plik w `docs/tasks/_inbox/` na sygnaturę problemu (rule_ref jeśli znany, inaczej slug reasonu) —
powtarzający się problem zwiększa `occurrences` i dopisuje projekt zamiast mnożyć duplikaty.
Zero zmian w logice halt/status samego `orchestrate.template.mjs` poza jednym dodatkiem: opcjonalne
`deviation_note` w `IMPL_SCHEMA`/`VERDICT_SCHEMA`, żeby trigger 4. (adnotacja agenta) miał gdzie
wylądować. Zapis tylko `git add`-uje plik w claude-patterns, nigdy nie commituje — triage robi
człowiek (`docs/tasks/_inbox/README.md`). Egzekwuje `report-deviation.mjs` + krok 5
`commands/orchestrate.md`; widoczność bez nowego nawyku daje informacyjny wpis w
`scripts/pre-commit-guards.mjs` (uczy z `docs/adr/0006-cross-instance-broadcast.md`, gdzie
podobny mechanizm padł po zerze realnych wpisów, bo nikt go nie czytał).

<a id="orc-067"></a>

### ORC-067 — HALT "staged" musi być zweryfikowany `git status`, nie wyliczoną listą (2026-09-26)

Pierwszego dnia działania ORC-066 przyszło zgłoszenie z ai-os-bot (BOT-009, run
`wf_d9d51f1a-69a`, `docs/tasks/_inbox/DEV-orc-057.md`): finalny raport przebiegu twierdził
„8 plików staged", ale `git status` po zakończeniu pokazywał ZERO realnie zastage'owanych —
working tree miał je jako modified/untracked. Krok 4 był jednym zdaniem prozy („git add,
HALT") bez wymogu weryfikacji, więc agent orkiestrujący zbudował komunikat HALT z listy
plików z `report` (ta lista istnieje dla potrzeb bramki końcowej, nie jako dowód realnego
stanu working tree), zamiast z faktycznego stanu po `git add`. Koordynator naprawił to
ręcznie (`git add` tej samej listy) przed HALT-em, żeby obietnica „staged, not committed"
była prawdziwa w chwili raportu.

Krok 4 wymaga teraz dwuetapowo: `git add` plików z `report`, POTEM `git status --short` jako
niezależne potwierdzenie — treść HALT-u powstaje z tego zweryfikowanego stanu, nie z samej
listy. Egzekwuje wyłącznie prompt w `commands/orchestrate.md` (krok 4) — `git add`/`git
status` dzieją się w agencie orkiestrującym poza `Workflow()` (skrypt szablonu nie ma
dostępu do filesystemu), więc nie da się tego zamknąć w deterministycznym `workflow-lint`
tak jak ORC-063; kandydat do automatyzacji, gdyby powtórzyło się częściej.

<a id="orc-068"></a>

### ORC-068 — sygnatura zgłoszenia potrzebuje warstwy, zamknięty status trzeba reopen'ować (2026-09-26)

Godzinę po uruchomieniu ORC-066/067 przyszły dwa kolejne zgłoszenia BLOCKED_BY_PRIOR
(ORC-062) z marketing-hub, z dwóch RÓŻNYCH warstw i dwóch RÓŻNYCH przyczyn: `domain:rules`
(import/order zalane szumem z monorepo, już zdiagnozowane i naprawione) i `testing:l1-l2`
(globalny guard PII czerwony po kolumnie z innego kontekstu — realna, otwarta decyzja, nie
błąd). Sygnatura zgłoszenia dla znanej reguły to był goły `rule_ref` (`upsert()` w
`report-deviation.mjs`), więc oba trafiły do JEDNEGO pliku, `DEV-orc-062.md` — a `upsert()`
dopisywał kolejne wystąpienie bez sprawdzenia `status`, więc drugi, zupełnie inny problem
wylądował po cichu pod już zamkniętym `status: dismissed` z pierwszego. Widoczny w
podsumowaniu pre-commit (top wg `occurrences`), ale z etykietą "dismissed" — łatwo pominąć.

Sygnatura dla znanej reguły to teraz `rule_ref` + `--layer` razem (gdy `--layer` podany),
nie sam `rule_ref` — reguły-bezpieczniki ogólnego przeznaczenia (ORC-062 i podobne) odpalają
z dowolnego powodu na dowolnej warstwie, więc bez warstwy w sygnaturze różne przyczyny się
zlewają. Dodatkowo `upsert()` sprawdza `status` istniejącego rekordu: nowe wystąpienie na
rekordzie `dismissed`/`promoted` ustawia `status: proposed` z powrotem (`reopened_at`,
`reopened_from_status` w frontmatterze) i wypisuje ostrzeżenie na stderr — stary
`dismissed_reason`/`resolution` zostaje jako historia decyzji o POPRZEDNIM wystąpieniu, nie
jako wyrok na nowe. `DEV-orc-062.md` ręcznie rozdzielony na `DEV-orc-062-domain-rules.md`
(dismissed, naprawione) i `DEV-orc-062-testing-l1-l2.md` (proposed, czeka na decyzję
marketing-hub). Egzekwuje `report-deviation.mjs`; krok 5 `commands/orchestrate.md` dostał
przypomnienie, żeby zawsze podawać `--layer`, gdy dotyczy warstwy.

<a id="orc-069"></a>

### ORC-069 — `GO` z niezweryfikowanym zakresem to nie czysty `GO` (2026-09-26)

Konwencja "TURN BUDGET — silent-death guard" istnieje w promptach ~20 agentów-weryfikatorów
we wszystkich stackach od 2026-07-02: przy ~80% budżetu tur agent ma dać częściowy werdykt z
`unverified_scope:` (pliki niesprawdzone) zamiast ginąć po cichu, a `code-quality-verifier.md`
wprost obiecuje "the orchestrator dispatches a narrowed second pass on `unverified_scope`".
Przez dwa miesiące nic tej obietnicy nie realizowało: `unverified_scope` nie było polem
`VERDICT_SCHEMA`, a `decideVerdict()` sprawdzało wyłącznie `verdict.verdict === 'GO'` —
uczciwie przyznane „nie zdążyłem sprawdzić X" przechodziło identycznie jak pełna weryfikacja.
Ujawnione 2026-09-26 przez ORC-066: marketing-hub TS-MH-010, warstwa `testing:l1-l2`
(jednostka 105 plików) — weryfikator po ~13/15 turach zgłosił `unverified_scope` i mimo to
dał GO, choć realnie było 11 czerwonych testów; błąd wyszedł dopiero jako `BLOCKED_BY_PRIOR`
na KOLEJNEJ jednostce (`infrastructure:cli-request-id`), o jeden krok za późno.

`unverified_scope: string[]` jest teraz w `VERDICT_SCHEMA` (pole faktograficzne, nie
self-ocena — WL1 OK). `decideVerdict()`: `GO` z niepustym `unverified_scope` to czwarta,
odróżniona ścieżka — w pętli warstwy konsumuje próbę jak `NO_GO` (świeży budżet tur na
kolejną rundę weryfikatora), a po wyczerpaniu prób eskaluje z jawnym powodem. Bramka końcowa
nie ma pętli retry (jeden strzał), więc tam `GO` z niepustym `unverified_scope` jest od razu
wymuszane na `NO_GO`. Nie jest to pełna realizacja obietnicy „narrowed second pass" (to
wymagałoby osobnej, węższej ścieżki weryfikacji zamiast reużycia pętli implement→verify) —
świadomie prostszy, bezpieczny wariant: kolejna pełna próba dostaje świeży budżet tur, co w
praktyce daje weryfikatorowi szansę dokończyć to, czego nie zdążył. Egzekwuje
`orchestrate.template.mjs` (`decideVerdict`, sekcja bramki końcowej); eval:
`verdict-go-with-unverified-scope-is-not-clean-go` w `tests/flow-evals/orchestrate-script/
run.js`.

<a id="orc-070"></a>

### ORC-070 — `unverified_scope` cudzej warstwy nie blokuje czystego `GO` (2026-09-26)

ORC-069 (wyżej) traktuje KAŻDĄ niepustą pozycję `unverified_scope` jednakowo — jako lukę TEJ
warstwy. W praktyce weryfikator bywa uczciwy o dwie różne rzeczy naraz: „nie zdążyłem sprawdzić
X w SWOIM zakresie" (to ORC-069 ma łapać) i „X w ogóle nie jest moją robotą, tylko innej
jednostki tego samego przebiegu" (to nie jest niedokończona weryfikacja — to poprawne
przyznanie granicy `layers_scope.dirs`). Zlanie obu w jedno paliło pełną próbę na kodzie, który
był już gotowy i poprawny.

Ujawnione 2026-09-26, godzinę po starcie ORC-069: grant-flow TS-RATE-003, warstwa
`domain:domain` — weryfikator dał `GO` z `unverified_scope` na próbach 2 i 3 (`violations: []`),
ESCALATE_AND_HALT po 3 próbach. Diagnostyka dziennika + stanu dysku potwierdziła agregat/
encję/eventy/błędy tej jednostki za kompletne i poprawne. Z trzech pozycji `unverified_scope`
dwie (`domain/repositories/`, okablowanie error-mappera) z definicji leżą poza
`layers_scope.dirs` tej jednostki — należą do jednostek `application`/
`infrastructure-persistence` tego samego przebiegu; trzecia (pełny re-walk VO reguła-po-regule)
powtarza weryfikację już wykonaną w innej jednostce/przebiegu.

`decideVerdict()` dostaje teraz opcjonalnie `layer` i `allLayers` (wszystkie warstwy planu
bieżącego przebiegu). Pozycja `unverified_scope`, która **wygląda na ścieżkę** (zawiera `/` albo
`.`) i **nie dotyka** `effectiveDirs()` bieżącej warstwy, ale dotyka `effectiveDirs()` INNEJ
warstwy planu — zostaje odfiltrowana przed sprawdzeniem „czy GO jest czysty". Wolny tekst bez
separatora ścieżki (np. „pełny re-walk reguł") i ścieżki nieprzypisane do ŻADNEJ warstwy zostają
liczone tak jak wcześniej — konserwatywnie, jako realna luka — bo nie da się mechanicznie
odróżnić duplikatu weryfikacji od prawdziwie pominiętego zakresu bez historii poprzednich
jednostek/przebiegów (to pozostaje otwarte; patrz DEV-orc-069-implementation-sdk-dart-core.md
i DEV-orc-069-implementation.md w `docs/tasks/_inbox/` dla przypadków, których ten filtr
świadomie NIE rozwiązuje). Wywołania `decideVerdict()` bez `layer` (stare API, testy funkcji w
izolacji) wyłączają filtr i zachowują się jak przed ORC-070. Egzekwuje
`orchestrate.template.mjs` (`decideVerdict`, filtr `ownUnverified`); eval:
`verdict-unverified-scope-filters-other-layers-own-scope` w `tests/flow-evals/
orchestrate-script/run.js`.

**Dodatek 2026-09-27 — przyczyna, nie tylko objaw.** Filtr mechaniczny wyżej łapie zgłoszenie
DOPIERO w `decideVerdict()`, PO tym jak weryfikator już wpisał cudzą pozycję do
`unverified_scope`. Drugie niezależne wystąpienie potwierdziło, że to systematyczne: juz-ide-api-1
TS-SEC-112, warstwa `infrastructure:guards` — 3 IDENTYCZNE rundy `GO` z `unverified_scope`
(`changed_files: []` w rundach 2 i 3, zero zmian kodu między nimi), bo `unverified_scope`
wskazywał na `calibration-signal-shutdown.service.ts` (jednostka `shutdown`),
`system-log-retention-sweeper.scheduler.ts` (jednostka `logging`) i pełny przegląd speców
(jednostka `test-implementer`) — dokładnie to, co ORC-011 już nazywa „poza zakresem, nie
brakujący", tylko zastosowane do `dirs`, nie do samego pola `unverified_scope`. Diagnostyka
ręczna (grep na plikach) potwierdziła zero realnego defektu; 3 identyczne rundy zjadły cały
budżet prób na zerowej robocie. `buildVerifierPrompt()` dostał teraz wprost ten sam reminder,
którym ORC-011 opisuje `dirs` — wpisz do `unverified_scope` WYŁĄCZNIE własny, niesprawdzony
zakres; plik/spec innej jednostki tego przebiegu pomiń całkowicie, nie zgłaszaj go tutaj. To
uzupełnia filtr mechaniczny (który nadal łapie wolny tekst bez separatora ścieżki, np. „pełny
przegląd speców", gdyby jednak trafił do `unverified_scope" mimo przypomnienia), nie zastępuje
go — obrona w dwóch warstwach: prompt zapobiega u źródła, filtr sprząta to, czego prompt nie
złapał. Egzekwuje `orchestrate.template.mjs` (`buildVerifierPrompt`, akapit `unverified_scope`
tuż po instrukcji werdyktu); eval: rozszerzony
`verifier-prompt-carries-probe-facts-and-forbids-rerun` w `tests/flow-evals/orchestrate-script/
run.js`.

<a id="orc-071"></a>

### ORC-071 — samo-przyznanie „poza zakresem" w treści `unverified_scope` wystarcza (2026-09-27)

Dodatek do ORC-070 z tego samego dnia potwierdził się fałszywy niecały tydzień — a właściwie
tego samego dnia: juz-ide-api-1 TS-SEC-112, warstwa `infrastructure:shared-infra`, WARIANT #2
tego samego przebiegu. Weryfikator (mimo świeżo dodanego `scopeReminder`) wpisał do
`unverified_scope` jeden string prozy: „guards unit files (reputation-threshold.guard.ts,
residence-verification.guard.ts, geographic-access.guard.ts) — poza zakresem tej jednostki
(shared-infra)". Filtr ORC-070 wymaga strukturalnego dopasowania do `dirs` innej warstwy przez
`layerTouches()` — goła nazwa pliku bez prefiksu katalogu, wpleciona w nawias wewnątrz zdania,
nie dopasowuje się do niczego, więc pozycja liczyła się jako realna luka MIMO że weryfikator
sam już powiedział wprost, że nią nie jest. Wniosek wypisany w zgłoszeniu wprost: „instrukcja
promptu nie jest wiążąca dla LLM" — samo dopisanie przypomnienia o treści (co wolno/czego nie
wolno wpisywać) nie wymusza też FORMATU wpisu.

Dwie zmiany, obie w `decideVerdict()`/`buildVerifierPrompt()`, żadna nie zależy od tego, czy
druga zadziała:
1. **Ufaj słowu weryfikatora.** Pozycja `unverified_scope`, której treść zawiera samo-przyznanie
   („poza zakresem", „out of scope", „inna/innej jednostki", „owned by another/a different") —
   `SELF_ADMITS_OUT_OF_SCOPE` w `decideVerdict()` — jest odrzucana z `ownUnverified`
   NIEZALEŻNIE od tego, czy da się ją dopasować do `dirs` którejkolwiek warstwy. To mocniejszy
   sygnał niż dopasowanie ścieżki: skoro weryfikator sam to nazwał, nie ma sensu wymagać od
   niego jeszcze poprawnego formatu, żeby mu uwierzyć.
2. **Twardy FORMAT w promptcie.** `buildVerifierPrompt()` dostał wprost regułę: jeden wpis
   `unverified_scope` = jedna ścieżka względem repo, nic więcej — bez nawiasów, wyjaśnień, kilku
   plików w jednym stringu ani gołych nazw bez katalogu. Nie gwarantuje zgodności (LLM), ale
   zmniejsza szansę na powtórkę tego wariantu w przyszłości.

Obrona w trzech warstwach razem z ORC-070/ORC-011: prompt każe pominąć cudzy zakres całkowicie
(źródło), prompt każe formatować to, co jednak zostanie wpisane (format), `decideVerdict()`
łapie zarówno dopasowanie ścieżkowe (ORC-070), jak i samo-przyznanie w prozie (ORC-071) —
niezależnie od tego, które z dwóch przypomnień prompt faktycznie wymusił. Egzekwuje
`orchestrate.template.mjs` (`decideVerdict`, `SELF_ADMITS_OUT_OF_SCOPE`); eval:
`verdict-unverified-scope-self-admission` w `tests/flow-evals/orchestrate-script/run.js`.

**Osobna, NIEROZWIĄZANA obserwacja z tego samego zgłoszenia** (nie ORC-071, inny mechanizm):
`layers_done` nie zostało zapisane do `analysis.md` po pierwszym resume tego przebiegu, mimo że
`shared-infra` i `guards` obie osiągnęły faktyczny GO — drugi resume przerabiał więc obie
jednostki od zera. To dotyczy persystencji checkpointu przy wznowieniu (`resumeFromRunId`), nie
`decideVerdict()`, i wymaga osobnej inwestygacji, zanim powstanie kolejna reguła ORC — patrz
`DEV-orc-070-infrastructure-shared-infra.md` w `docs/tasks/_inbox/`, pozostawione częściowo
`proposed` w tej sprawie.

**Dodatek (tego samego dnia, 3. wystąpienie na tym samym tasku)** — grant-flow TS-RATE-003,
warstwa `infrastructure:infrastructure-persistence`: `unverified_scope` zawierał „VO files
owned by domain unit" i „aggregate/entity internals owned by domain unit" — samo-przyznanie
jest, ale w formie „owned by `<nazwa jednostki>` unit", nie „owned by another/a different", więc
wąski regexp z pierwszej wersji ORC-071 go nie łapał. Poszerzone do `owned by (?:another|a
different|[\w-]+\s+(?:unit|layer|warstw\w*))` — łapie dowolną nazwaną jednostkę/warstwę przed
„unit"/„layer"/„warstw…", nie tylko dwa sztywne warianty. Zgłaszający sam zaproponował dokładnie
ten kierunek („promować z 'tylko prompt' do `decideVerdict`") — potwierdza to, że regexy do
samo-przyznania będą się rozszerzać wraz z nowymi sformułowaniami; jeśli wzorzec „nazwana
jednostka + unit/layer" też zacznie mijać się z realnymi zgłoszeniami, kolejnym krokiem powinno
być dopasowanie po RZECZYWISTYCH `id` warstw z `allLayers` (już dostępnych w `decideVerdict()`),
nie kolejny wariant frazy. Eval: rozszerzony `verdict-unverified-scope-self-admission`.

<a id="orc-072"></a>

### ORC-072 — bramka końcowa dostaje ten sam kanał decyzji co warstwy (2026-09-27)

Warstwy mają wbudowaną ścieżkę naprawy dla nieoczywistego zakresu: `layers_scope[].reason` z
artefaktu analizy trafia do `layer.scope.reason`, który `scopeBlock()` pokazuje weryfikatorowi
wprost („ZAWĘŻENIE Z ANALIZY... powód: ..."). Bramka końcowa (`buildFinalGatePrompt()`) takiego
kanału nie miała, mimo że dane już do niej docierały: `a.task.decisions` (z `analysisDoc.fm.
decisions`) jest częścią `args` od dawna i `buildImplPrompt()` je renderuje — po prostu nikt
nie dorenderował tego samego pola do promptu bramki końcowej.

Skutek zgłoszony 2026-09-27 (feature-flags TASK-0010, `agent_note` z warstwy `final-gate`): 2 z
4 eskalacji ORC-069 tego przebiegu wydarzyły się na bramce końcowej, na pozycjach trywialnych
(README, .gitignore, sam plik analizy). Bramka końcowa jest jednorazowa (bez retry — ORC-069),
więc jedyna droga naprawy była ręczna interwencja człowieka PO fakcie — bez żadnego kanału,
którym człowiek mógłby zaadresować to PRZED kolejnym uruchomieniem, tak jak robi to
`layers_scope[].reason` dla warstw.

`buildFinalGatePrompt()` renderuje teraz `a.task.decisions` dokładnie tym samym formatem co
`buildImplPrompt()`, z jednym zdaniem instrukcji: decyzja jawnie adresująca pozycję, którą
inaczej trzeba by wpisać do `unverified_scope` (np. „D9: plik X jest dokumentacyjny, poza
zakresem tej weryfikacji"), liczy się jako rozstrzygnięta, nie jako luka. Człowiek dopisuje taką
decyzję do `decisions:` w analizie; kolejne uruchomienie (`resumeFromRunId`) tego samego taska ją
zobaczy na bramce końcowej — symetrycznie do tego, jak `layers_scope[].reason` odblokowuje
warstwy. Brak nowego pola w schemacie artefaktu ani w `orchestrate-prepare.mjs` — to ISTNIEJĄCY
kanał, tylko nie dotąd renderowany w tym jednym miejscu. Egzekwuje `orchestrate.template.mjs`
(`buildFinalGatePrompt`, akapit `decisions`); eval: rozszerzony
`final-gate-prompt-covers-whole-change` w `tests/flow-evals/orchestrate-script/run.js`.

<a id="orc-073"></a>

### ORC-073 — sonda grepuje własny zakres PRZED `tail`, nie zamiast niego (2026-09-27)

Sonda deterministyczna (`buildProbePrompt`) przy niezerowym exit code instruowała: „zwróć
ostatnie 40 linii w `tail`". W monorepo z jednym `lint:check` na cały repozytorium to systemowo
gubi błąd WE WŁASNYM zakresie warstwy, jeśli w tym samym logu, PO nim, leży dość ostrzeżeń z
katalogów spoza zakresu (np. `shared/`) — implementer widzi tylko cudzy ogon logu i uczciwie,
ale błędnie ogłasza no-op.

Ujawnione 2026-09-27, marketing-hub TS-MH-006, DWUKROTNIE z rzędu na tym samym tasku, ten sam
objaw: warstwa `testing:campaign`, potem `testing:knowledge` — implementer zacytował jako „red
probe" wyłącznie ostrzeżenia z `shared/`, ogłosił no-op, `BLOCKED_BY_PRIOR` (ORC-062) poprawnie
się zatrzymał. Ręczna weryfikacja (`pnpm run lint:check` poza silnikiem) potwierdziła: 3 błędy
`import/order` w nowo dodanym pliku WE WŁASNYM zakresie warstwy (`testing:knowledge`) BYŁY w
pełnym wyjściu eslint, wcześniej w logu niż sekcja `shared/` — „ostatnie 40 linii" ich nie
objęło. Zgłaszający słusznie podejrzewał ekstrakcję w `orchestrate.template.mjs`, nie sam
implementer.

`buildProbePrompt()` instruuje teraz: gdy warstwa ma niepusty `dirs` (`effectiveDirs(layer)`),
NAJPIERW `grep -E '<escaped dirs>' /tmp/check-<id>.log` — linie z WŁASNEGO zakresu, w CAŁOŚCI,
niezależnie od długości. Dopiero gdy ten grep nic nie zwróci (błąd bez ścieżki pliku, np.
konfiguracyjny — grep z natury go nie złapie) — fallback do starych „ostatnich 40 linii całego
logu". Warstwa bez `dirs` (cały projekt, nie ma czego zawężać) zachowuje stare zachowanie bez
zmian. Egzekwuje `orchestrate.template.mjs` (`buildProbePrompt`, `scopeGrep`/`tailInstruction`);
eval: `probe-prompt-greps-own-scope-before-tail-fallback` w `tests/flow-evals/orchestrate-script/
run.js`.

<a id="orc-016-code"></a>

### ORC-016 — uzupełnienie: zawężenie kodem, nie już samą prozą (2026-09-27)

Rekomendacja ORC-016 była do tej pory czystą prozą w prompcie sondy — `buildProbePrompt()`
budował `checks` jako goły `npm run <check>`, niezależnie od `dirs` warstwy. W monorepo z
turbo/nx (`dependsOn: ["^build"]`) to odpala pełny build WSZYSTKICH zależności upstream, nie
tylko pakietu, którego dotyczy warstwa.

feature-flags TASK-0010 (0010), 2026-09-27, warstwa `implementation:sdk-dart-core`: root
`"lint": "turbo run lint"`, `turbo.json` z `lint`/`typecheck`/`test`/`build` zależnymi od
`^build` — niezawężony `npm run lint` w sondzie wymusił build `packages/contracts`, którego ta
warstwa nie dotykała. Build w tamtym środowisku miał złą wersję toolchainu AJV i psuł
`packages/contracts/src/generated/standalone-validators.js` — zdarzyło się DWUKROTNIE w tym
samym przebiegu (raz ręcznie cofnięte, raz odtworzone samoistnie w rundzie 5), bo każde kolejne
wywołanie sondy powtarzało tę samą, nieza­wężoną komendę.

Silnik Workflow (ten plik) nie ma dostępu do systemu plików (patrz nagłówek pliku) — lookup
najbliższego `package.json` dla `dirs` warstwy robi więc SONDA (ma `Bash`), nie ten skrypt:
jedna funkcja powłoki (`_pkgdir()`) w tekście promptu, wywołana przed `checks`, ustawia
`$PKGROOT` na najbliższy katalog-przodek z `package.json` (albo `.`, gdy żaden nie pasuje —
wtedy sonda ma jawny nakaz zaznaczyć to w odpowiedzi, zgodnie z oryginalnym „nie milcz" z
ORC-016). Każdy check leci jako `(cd "$PKGROOT" && npm run <check>)` zamiast gołego `npm run
<check>` na roocie. Egzekwuje `orchestrate.template.mjs` (`buildProbePrompt`, `_pkgdir`/
`PKGROOT`); eval: `probe-prompt-scopes-checks-to-package-root-in-monorepo` w
`tests/flow-evals/orchestrate-script/run.js`.

<a id="orc-074"></a>

### ORC-074 — `GO` z `unverified_scope` konsumuje próbę przez `reverify`, nie przez `fix` (2026-09-27)

ORC-069 rozróżnił „GO z niepustym `unverified_scope`" od czystego GO — poprawnie, ale kolejna
próba wracała w `mode = 'implement'`, czyli przez PEŁNĄ rundę implementer→sonda→verify, mimo że
w tej gałęzi weryfikator nie zgłosił żadnych naruszeń kodu: zabrakło mu czasu albo kompetencji
na część zakresu, nie znalazł nic do naprawienia. Implementer dostawał więc `violations` w
kształcie „nie zdążono sprawdzić: testing-pyramid, conventions" — tekst nie do zaimplementowania
— i zwracał pracę bez zmian, po czym weryfikator dostawał dokładnie ten sam kod do oceny drugi
raz.

Dwa niezależne przebiegi tego samego dnia (2026-09-27) potwierdziły koszt:
- **ai-os-bot BOT-014**, warstwa `implementation`: `architecture-verifier` ma stały,
  zakodowany checklist (messaging isolation, źródło person, credentials) i STRUKTURALNIE nie
  oceni 7 wstrzykniętych kart spoza niego (testing-pyramid, conventions, security-invariants,
  ...) niezależnie od liczby prób ani budżetu tur — zgłasza to uczciwie przez `unverified_scope`
  (naprawione w agencie 2026-09-26, patrz `agents/stacks/node-ts-claude-api/
  architecture-verifier.md`), ale 3 próby paliły implementera na kodzie, który był poprawny za
  KAŻDYM razem.
- **marketing-hub TS-MH-006**, `infrastructure:wiring-security-format-fix`: `dirs` tej nowej
  jednostki celowo objęły `format:check` na 46 plikach (w tym plikach już zamkniętych,
  wcześniejszych jednostek) — weryfikator uczciwie nie zdążył sprawdzić całości w budżecie tur.
  Zatwierdzone ręcznie po niezależnej weryfikacji; 3-cia próba nie miała żadnej zmiany w diffie,
  tylko pisemną analizę.

`decideVerdict()` zwraca teraz `next: 'reverify'` (zamiast `'fix'`) dla GO+`unverified_scope`,
gdy próby jeszcze zostały. Pętla warstwy obsługuje `reverify` przez `mode = 'verify-existing'`:
pomija implementera, idzie prosto w sondę (tanio, idempotentnie) i verify ze świeżym budżetem
tur. Nie rozwiązuje to strukturalnej niekompetencji weryfikatora (ai-os-bot i tak eskaluje po 3
próbach — to decyzja per-projekt o obsadzie agentów, nie silnika), ale usuwa koszt dwóch
zbędnych rund implementera po drodze. Egzekwuje `orchestrate.template.mjs` (`decideVerdict`,
gałąź `reverify` w pętli warstwy); eval: `verdict-go-with-unverified-scope-is-not-clean-go` +
`verdict-unverified-scope-filters-other-layers-own-scope` + `verdict-unverified-scope-
self-admission` w `tests/flow-evals/orchestrate-script/run.js` (zaktualizowane asercje
`.next === 'reverify'`).

<a id="orc-075"></a>

### ORC-075 — plik towarzyszący może być własnością osobnej jednostki `tests: true` (2026-09-27)

`scopeBlock()` ma WYJĄTEK „pliki towarzyszące": test w tym samym katalogu i z tym samym rdzeniem
nazwy co plik z zakresu należy do zakresu TEJ warstwy (ORC-011/marketing-hub TS-MH-005). Zakłada
to milcząco, że test tego pliku to praca tej samej warstwy — fałsz, gdy przebieg ma osobną,
późniejszą jednostkę `tests: true` (`units[]`, ORC-064), której `dirs` i tak pokrywają te same
katalogi.

grant-flow TS-RATE-003, warstwa `application:application`, 3 eskalacje `ESCALATE_AND_HALT` na
tym samym powodzie: weryfikator flagował brak `__tests__/handler.spec.ts` dla 4 nowych
handlerów jako naruszenie blokujące, mimo że (a) rola `domain-application-implementer` ma
jawny zakaz pisania testów i bez `Task` w tym wywołaniu per-warstwa nie ma jak delegować do
`@test-implementer`, i (b) `units[]` tego samego taska ma już osobną, downstream jednostkę
`testing:testing`, której `dirs` jawnie obejmują `application/**/__tests__/`. Cały właściwy kod
produkcyjny przeszedł na pierwszej próbie z zerem naruszeń — jedyny sporny punkt to WŁAŚCICIEL
plików testowych, nie ich jakość czy istnienie.

`scopeBlock(layer, a)` (nowy drugi parametr — `a` to te same `args`, które i tak mają już
`buildImplPrompt`/`buildVerifierPrompt`) szuka w `a.layers` innych jednostek z `tests: true` i,
gdy takie istnieją, dopisuje do WYJĄTKU towarzyszącego zastrzeżenie: gdy katalog brakującego
testu pokrywa taka jednostka, to JEJ praca, nie luka tej warstwy. Warstwa, która SAMA ma
`tests: true`, nie dostaje tego zastrzeżenia o samej sobie. Egzekwuje `orchestrate.template.mjs`
(`scopeBlock`); eval: `scope-block-defers-companion-test-to-sibling-testing-unit` w
`tests/flow-evals/orchestrate-script/run.js`.

---

## `/analyze` — reguły ANL

<a id="anl-002"></a>

### ANL-002 — dlaczego `Edit` jest dozwolony (zmiana 2026-08-12)

Był zabroniony, a `Write` nie — zakaz nie chronił więc przed niczym (Writem można nadpisać
dowolny plik), za to blokował jedyną rzecz, której wymaga pozycja „rejestr threat-modeli"
z listy dozwolonych zapisów: dopisania wiersza do istniejącego rejestru. Realny skutek widoczny
w przebiegu z 2026-08-12: TM powstał, `Edit` na `index.md` odbił się o uprawnienie, a przebieg
zamknął się wpisem „dług administracyjny do wykonania ręcznie". Rejestr TM w `juz-ide-api-2`
deklarował wtedy 90 pozycji przy 106 plikach na dysku — dokładnie ten dryf, przed którym
ostrzega `patterns/cross-layer/registry-drift-guard-pattern.md`. Bramką jest lista dozwolonych
zapisów i zakaz implementacji, nie odebrane narzędzie.

> Sprzeczność usunięta w K94 (2026-09-07): plik komendy miał jednocześnie sekcję „dlaczego
> `Edit` jest dozwolony" i bullet „`Edit`/`MultiEdit` pozostają zabronione". Frontmatter
> (`tools: … Edit …`, `disallowedTools: MultiEdit, NotebookEdit`) rozstrzyga na korzyść
> pierwszej wersji, więc rejestr reguł zapisuje: `Edit` dozwolony wyłącznie do rejestrów
> z listy dozwolonych zapisów, `MultiEdit` zabroniony. Zachowanie komendy bez zmian.

<a id="anl-003"></a>

### ANL-003 — zakres `Grep`/`Glob` (zmiana 2026-08-12)

`Grep`/`Glob` były wcześniej zabronione, żeby wymusić delegowanie wyszukiwania do tanich
agentów. W praktyce dawało to odwrotny skutek: komenda nie umiała znaleźć pliku taska,
delegowała discovery, a subagent bez tych narzędzi zgadywał ścieżki plików — jeden taki
przebieg spalił 219k tokenów na serię „File does not exist".

Dlatego `Grep`/`Glob` służą do **celowanego** szukania (znajdź plik taska, sprawdź, czy symbol
istnieje). Szerokie przeczesywanie repo nadal deleguj do Explore — ale delegowanie ma być
decyzją o koszcie, nie skutkiem braku narzędzia.

<a id="anl-006"></a>

### ANL-006 — preflight stanu drzewa przed rozpisaniem jednostek pracy

Dla każdej planowanej jednostki potwierdź grepem na KONKRETNYM pliku, że wzorzec, który każesz
zmigrować, faktycznie tam jeszcze jest. Znalezione „już zrobione" odnotuj w artefakcie jako
`status: already-done` z dowodem (hash commita albo linia z `git status`) — i **nie twórz dla
niej jednostki**.

Dlaczego to jest w bramce, a nie w dobrych chęciach: w przebiegu `wf_23029d51-3a2`
(juz-ide-api-2, 2026-08-14) dwie z sześciu jednostek pracy odkryły dopiero po pełnym rozruchu
drogiego agenta, że zmiany są już w drzewie („Both migrations were found already implemented
as uncommitted", „the OQ6 premise is stale"). Każde takie odkrycie kosztuje pełny kontekst
implementera — kilka dolarów za powtórzenie `git status`, którego nikt nie zrobił.

**Uzupełnienie (2026-10-17, DEV-agent_note-preflight-analyze-tylko-biezaca-galaz).** ai-gateway
TS-AIG-072: preflight przeszedł na `develop` i `/analyze` napisał analizę od zera, choć praca była
już scommitowana na niezmergowanej gałęzi `feature/TS-AIG-072-lint-z-typami` (przebieg z 9.10,
raport w gitignorowanym `.claude/run-state/`). Dublowanie wyszło dopiero na starcie
`/orchestrate`: pełna analiza z czterema agentami i zatwierdzeniem (~14 USD) plus ręczne konflikty
merge. Przyczyna: reguła sprawdzała tylko bieżącą gałąź, a `/orchestrate` kończy się na
`STAGE_NOT_COMMIT`, więc merge do `develop` to osobny krok, którego nic nie wymusza.
Zmiana (tylko prompt): do preflightu dochodzą `git branch -a --no-merged develop`,
`git log --all --oneline --grep=<TASK-ID>` i `ls .claude/run-state/<TASK-ID>.*`; trafienie = STOP
z pytaniem, czy kontynuować istniejącą gałąź. Niezrobione: mechaniczny wariant w
`orchestrate-prepare.mjs` (exit 2) i wersja dla `/analyze` (nie ma skryptu) — to osobna zmiana,
dopóki nie wróci przy regule „tylko prompt".

<a id="anl-009"></a>

### ANL-009 — nazwa kolekcji RAG NIGDY nie jest konstruowana z nazwy katalogu

Bliźniacze checkouty tego samego repo współdzielą JEDNĄ kolekcję (juz-ide-api-1..4 →
`code_juz_ide_api`; zgadnięte `code_juz_ide_api_2` = pusty RAG, incydent 2026-08-14).
Deleguując do subagenta wstrzykuj **literalną** wartość do promptu, nie instrukcję „weź
z runtime.yml". Źródłem jest `project.yml → knowledge_collection`, zmaterializowane do
`runtime.yml → knowledge.collection`; osobny `knowledge.json` był drugim configiem obok
runtime i został zmigrowany.

<a id="anl-012"></a>

### ANL-012 — indeks decyzji budowany skryptem, nie agentem

`node <claude-patterns>/scripts/index-decisions.mjs <projekt>` → wynik ląduje
w `.claude/config/decisions-index.json` (regenerowany za każdym razem; ADR-y powstają między
setupami, więc cache byłby kłamstwem). Skrypt filtruje po statusie i `adr_exclude`
z `params."decision-registry"`, więc do panelu wchodzi kilka wpisów, a nie cały katalog
(juz-ide: 123 pliki → ~120 aktywnych → kilka trafnych).

**Uzupełnienie 2026-10-18 (DEV-anz-gate-input-missing).** Indeks powstaje z drzewa roboczego,
więc gałąź za bazą nie zobaczy decyzji, które są tylko na `origin/develop` (juz-ide-api-2,
TS-SEC-MAP-GROUP-PIN-001: BDR-081..084 na bazie, gałąź 5 commitów z tyłu; bramka zadziałała
na nieaktualnym indeksie, bez żadnego sygnału). Skrypt ostrzega teraz na stderr, gdy
`origin/develop` lub `origin/main` ma w `adr_dir`/`bdr_dir` dodane albo zmienione pliki,
których `HEAD` nie ma. Ostrzeżenie nie blokuje; sprawdza lokalne refy, bez `fetch`.

<a id="anl-013"></a>

### ANL-013 — `needs_scope_check: true` znaczy „częściowo", nie „nieaktualne"

Taki wpis **nadal obowiązuje**, a pole `scope` niesie zdanie mówiące, co dokładnie padło,
a co nie (np. ADR-0076: „uchylony jest wyłącznie fixed cap 5 km; 25 km² i guardrail 15 km
obowiązują dalej"). **Cytuj `scope` zamiast otwierać plik** — po to tam jest. Gdy `scope`
milczy o Twoim parametrze, sprawdzasz go wg `lookup_order`: kod i `BUSINESS_RULES.yaml` przed
nagłówkiem ADR, nigdy odwrotnie.

<a id="anl-014"></a><a id="anl-015"></a><a id="anl-016"></a>

### ANL-014 / ANL-015 / ANL-016 — czego indeks decyzji NIE rozstrzyga

- `source: frontmatter` = status pochodzi ze strukturalnych metadanych pliku (`status`,
  `superseded_by`, `supersedes`, `scope`); `source: proza` = odczytany z nagłówka i jest
  mniej pewny.
- `problems.duplicate_ids` — jeden numer, dwa pliki (w juz-ide 13 takich par). Cytując ADR
  podawaj ścieżkę pliku, nie sam numer.
- `problems.missing_status` — brak czytelnego statusu ≠ nieaktualny; te wpisy wchodzą jako
  aktywne i wymagają ostrożności.

<a id="anl-017"></a>

### ANL-017 — `decision-gate` dostaje `brief[]`, nie surowy indeks

Stage nie dostaje surowego pliku ani całej tablicy `entries[]` (98 KB przy 150 aktywnych
decyzjach w juz-ide — to właśnie ten budżet miał chronić). Do jego promptu idzie:

- `brief[]` — jedna linia na wpis (kind/id/status/tagi/streszczenie do 200 znaków), pole
  istnieje w indeksie dokładnie po to (`index-decisions.mjs`, komentarz przy `brief:`); to jest
  pierwszy przebieg — „czy COKOLWIEK tu dotyczy taska".
- `entries[]` **przefiltrowane do `needs_scope_check: true`** (zwykle kilkanaście z kilkuset)
  — to jedyne wpisy, gdzie `scope` faktycznie trzeba zacytować; resztę `entries` pomiń, `brief`
  już je pokrył.
- `problems` w całości (małe, strukturalne) i `open_questions`.

Stage odpowiada na jedno pytanie: czy task opiera się na parametrze czekającym na decyzję albo
uchylonym. Trafienie → **blokujące** `open_question` (`answer: null`) w artefakcie, cytujące
wpis i miejsce sporu. Stage jest tani (haiku, czyta JSON tej wielkości, nie cały indeks), nie
ma `when:` i nie wolno go pomijać.

<a id="anl-019"></a>

### ANL-019 — `corpus:` nie jest wklejany do promptu

13 dokumentów kanonu juz-ide to ~284 KB. Zamiast tego: wąski Explore/haiku przeszukuje `corpus`
pod kątem taska i zwraca CYTATY z namiarami (plik + sekcja), a cytaty wędrują do slotu.
`inject:` to osobna półka — krótkie fragmenty (np. apex §5) wklejane wprost, zawsze.

<a id="anl-020"></a>

### ANL-020 — dopasowanie `when:` idzie po podłańcuchu, w obie strony

**Zawsze wypisz, KTÓRE słowo trafiło**: `threat-model ← "auth"`. Dopasowanie idzie po
podłańcuchu, więc `auth` łapie `author` i `geographic-auth`, `list` łapie `specjalista`,
a `pin` łapie `mapping`. Gdy trafione słowo jest fragmentem innego wyrazu i sens slotu do taska
nie pasuje — **powiedz to i pomiń slot**, zamiast odpalać panel „bo regex".

Odwrotny błąd jest groźniejszy: `cross_context` z podkreśleniem NIE łapie „cross-context"
pisanego z dywizem. Brak trafienia nie jest dowodem, że tematu nie ma — gdy widzisz w tasku
ryzyko, którego żaden `when:` nie złapał, potraktuj to jak trafienie i zgłoś lukę w regexie
bloku.

**Uzupełnienie (2026-10-29).** Luka w regexie slotu threat-model bloku `nestjs` zgłoszona drugi raz w tym samym projekcie (juz-ide-api-1: blokowanie użytkowników i anty-stalking w TS-SEC-BLOCK-CACHE-001 i TS-SEC-USER-BLOCK-001, brak słów auth/token/pii; analiza uruchomiła stage ręcznie). Słownictwo funkcji bezpieczeństwa społecznego jest sprawą produktu, a `block` z blokiem kodu dałoby fałszywe trafienia w każdym projekcie NestJS, więc blok dostał parametr `threat_model_when_extra` (mechanizm `when_extra` z ANL-043), a juz-ide-api-1 wpisał `blokad|blokow|zablokowa|stalk|anty-stalk|molest|harass`. Przy pustym parametrze `runtime.yml` innych projektów się nie zmienia (klucz znika przy materializacji).

<a id="anl-042"></a>

### ANL-042 — kanon rozwijany w chwili analizy, nie setupu (2026-10-21)

**Objaw.** juz-ide-api-2: `block_params.governance.canon` miało `docs/decisions/*`, ale
`materialize-runtime.mjs` rozwijał glob do listy plików w `runtime.yml`. Każdy nowy BDR wypadał
z korpusu `strategy-fit` do następnego setupu — BDR-090 (decyzja o prywatności adresu) był poza
kanonem w analizie, która go dotyczyła. Przy okazji glob łapał pliki niebędące kanonem
(`README.md`, `template.md`, `pomysly.md`).

**Zmiana.** Surowe wzorce (z `!wykluczeniami`) trafiają do `runtime.yml → params_globs`, obok
migawki w `params`. `scripts/resolve-params.mjs` rozwija je na żywo (ten sam kod co materializacja:
`scripts/lib/path-globs.mjs`), a `/analyze` bierze z niego korpus w kroku 0.d. `verify-project-setup`
ostrzega o rozjeździe wzorzec ↔ lista, a pusty glob to BRAK. Wykluczenia były obsługiwane od
początku; nowością jest udokumentowany przykład w `blocks/governance.yml`.

<a id="anl-043"></a>

### ANL-043 — `when:` strategy-fit dopasowywany do projektu (2026-10-21)

**Objaw.** Regex `when:` strategy-fit jest sztywny (`feature|cennik|onboarding…`). Zadania o
prywatności, discovery czy reputacji go nie uruchamiały, choć to one łamią inwarianty. juz-ide
obeszło to lokalnym blokiem `canon-invariants` z drugim stage'em i własnym `when:` — duplikacja
całego slotu.

**Zmiana.** Parametry `strategy_fit_when_extra` (regex doklejany jako alternatywa) i
`strategy_fit_always_for` (`{pole_taska: [wartości]}`, wymusza slot po frontmatterze taska).
Klejenie robi `materialize-runtime.mjs` (`foldSlotOverrides`), nie YAML bloku: `...|${extra}` przy
pustym parametrze dałoby regex pasujący do wszystkiego. Niepoprawny regex = błąd materializacji;
pusty parametr usuwa klucze ze slotu. `always_for` omija też sito ANL-018 — jawna opcja projektu
(np. P0) ma pierwszeństwo przed oszczędzaniem tokenów opus-a.

<a id="anl-044"></a>

### ANL-044 — katalog nowych testów musi być w `include` runnera (2026-10-24)

**Claim:** metric=DEV-agent_note-analiza-kaza-a-l2-w-test-ale-test-integration-n direction=down threshold=0.5 engine=d29db4b

**Objaw (agent_note, juz-ide-api-2 TS-SEC-EVENT-GEOFILTER-ORACLE-001).** Analiza kazała napisać testy L2 w `test/`, ale `test/integration/` nie jest w `include` żadnego configu vitest. Warstwa `testing:guardians-l1-l3` zatrzymała się na BLOCKED_BY_PRIOR już w pierwszym przebiegu. Wniosek z opisu zgłoszenia, bez dziennika przebiegu.

**Zmiana.** Reguła tylko w prompcie: przed wskazaniem katalogu testów analiza czyta config runnera i sprawdza `include`. Brak pokrycia to decyzja (zmiana configu albo inny katalog), nie niespodzianka w warstwie `testing`. Mechaniczna bramka w `prepare` byłaby zależna od runnera (vitest/jest/workspace), więc na razie jej nie ma.

<a id="anl-045"></a>

### ANL-045 — rejestracja nowego elementu ma właściciela w planie (2026-10-24)

**Claim:** metric=DEV-orc-026-final-gate direction=down threshold=0.5 engine=d29db4b

**Objaw (DEV-orc-026-final-gate, juz-ide-api-4 TS-MAP-MARKER-PRIVACY-001).** Plan nie obejmował `discovery.module.ts`, `geographic-auth.module.ts`, mapperów błędów ani schematów create (event, group-event, local-share). Karta CH10 odroczyła rejestrację DI do warstwy z modułem w zakresie, której w planie nie było. Bramka końcowa dała NO_GO: aplikacja nie wstaje.

**Zmiana.** Reguła tylko w prompcie: analiza wpisuje pliki rejestrujące do `dirs` jednostki albo rozpisuje jednostkę wiringu. Karta CH10 zostaje bez zmian: zakaz edycji spoza zakresu (ORC-042) jest słuszny, brakowało właściciela po stronie planu. Mechaniczna bramka w `prepare` (np. nowy `*.handler.ts` bez żadnego `*.module.ts` w jednostkach) jest możliwa, ale wymaga znajomości stosu, więc na razie nie ma.

<a id="anl-046"></a>

### ANL-046 — rejestry kodów błędów, zdarzeń i komunikatów mają właściciela w planie (2026-10-28)

**Claim:** metric=DEV-orc-128-domain-consent-domain direction=down threshold=0.5 engine=f3e4b14 process=orchestrate

**Objaw (5 rekordów, 4 projekty).** Plan dodawał kod błędu albo zdarzenie, ale nie wskazywał plików, które je rejestrują: juz-ide-api-1 TS-SEC-SP-PIN-CONSENT-001 (`DEV-orc-128-domain-consent-domain`: `error-codes.ts` i `event-names.enum.ts` bez jednostki, `BLOCKED_BY_PRIOR` z czerwonego typecheck), juz-ide-api-1 TS-SEC-SP-LOCATION-001 (`DEV-orc-044-domain`: DE3 chce wpisu w mapperze, a ten leży w infrastrukturze), juz-ide-api-2 TS-EVENT-VENUE-001 (`DEV-orc-062-infrastructure-venue-wiring`: nowy członek `LocalHeroErrorCode`, `layers_scope` pusty), grant-flow TS-UI-010 (eventMap RP6/RP9 i wpis mappera DE3 dla `TaskUpdatedEvent`), marketing-hub TS-MH-028 (`DEV-orc-plan-web-dict`: kod `CAMPAIGN_*` wymaga wpisu w słowniku `apps/web`, web L1 czerwony w bramce końcowej).

**Przyczyna.** ANL-045 (24.10) wymienia moduły, providery, mappery błędów i schematy create, ale nie rejestry kodów i zdarzeń ani słownik komunikatów web. Karta DE3 słusznie wymaga wpisu w mapperze razem z klasą błędu, a ORC-042 słusznie zabrania implementerowi ruszać plik spoza zakresu. Brakowało właściciela po stronie planu.

**Zmiana.** Reguła tylko w prompcie, rozszerzenie ANL-045: analiza wpisuje rejestry (`error-codes.ts`, `event-names.enum.ts`, eventMap, mapper błędów, słownik komunikatów web) do `dirs` jednostki albo jednostki wiringu. Mechanicznej bramki w `prepare` nie ma z tego samego powodu co przy ANL-045: nazwy rejestrów zależą od stosu projektu. ORC-128 widzi tylko ścieżki wskazane w decyzjach.

**Bez zmiany.** `DEV-orc-128-infrastructure-consent-persistence` (providery bez modułu) to przypadek ANL-045, a przebieg powstał z analizy sprzed tej reguły.

**Uwaga o claimie.** Sygnatura to jeden z pięciu rekordów z objawu (juz-ide-api-1, jedyny z nich widoczny w rollupach). `engine=` to commit reguły, nie hash z rollupów: po pierwszych przebiegach pod nowszym silnikiem podmienić go na pierwszy hash z `telemetry-report.mjs --by engine`, który zawiera `f3e4b14`.

**Uzupełnienie (2026-10-29).** Lista rejestrów obejmuje też composition root (`compose.ts`) i schemat konfiguracji (`config.ts`), gdy element wymaga rejestracji albo nowego pola. Powód: ai-gateway TS-AIG-104, gdzie obu plików nie miała żadna jednostka, a poprawki z bramki końcowej nie miały gdzie trafić (leczy to skutek: ORC-144).

<a id="anl-047"></a>

### ANL-047 — decyzje w analizie mają klasę: mechaniczne bez pytania, gust razem, zmiana kierunku zawsze do człowieka (2026-10-28)

**Claim:** metric=gateNoGo direction=down threshold=0.1 engine=c5cb0a0 process=orchestrate

**Objaw (TASK-GSTACK-ADOPT-001 B5, wzór: autoplan z gstack).** Każda decyzja i pytanie w artefakcie analizy szły do człowieka tak samo, więc rzeczy z jedną sensowną odpowiedzią zabierały uwagę, a zmianę kierunku ustalonego przez użytkownika dało się wpisać do `decisions[].choice` obok drobiazgów.

**Zmiana.** Reguła tylko w prompcie. Pola `class` (MECHANICAL, TASTE, USER_CHALLENGE) są opcjonalne, więc stare artefakty działają bez zmian. MECHANICAL analiza rozstrzyga sama, z uzasadnieniem w `rationale`. TASTE człowiek dostaje razem, w jednej wiadomości. USER_CHALLENGE nigdy sama: `choice` zostaje przy kierunku użytkownika, propozycja zmiany żyje tylko w pytaniu. Wątpliwość rozstrzyga się w stronę człowieka. Mechanicznej bramki w `prepare` nie ma: wymagałaby osądu, czym jest „kierunek użytkownika".

**Uwaga o claimie.** Żadna metryka z `telemetry-report` nie mierzy „mniej pytań do człowieka"; `gateNoGo` jest najbliższym pośrednikiem (mniej złych decyzji w planie, mniej NO_GO bramki końcowej), więc `no_effect` jest realnym wynikiem.

<a id="anl-048"></a>

### ANL-048 — `one-way` zawsze do człowieka, rekomendacja ma znacznik, który da się sparsować (2026-10-28)

**Claim:** metric=gateNoGo direction=down threshold=0.1 engine=c5cb0a0 process=orchestrate

**Objaw (TASK-GSTACK-ADOPT-001 B5).** Decyzja trudna do cofnięcia (migracja danych, kontrakt, usunięcie) mogła zostać rozstrzygnięta jako „mechaniczna" i nie dotrzeć do człowieka. Rekomendacja siedziała w prozie `ask`, której nic nie czyta maszynowo.

**Zmiana.** Reguła tylko w prompcie: `door_type: one-way` idzie do człowieka niezależnie od klasy. Pytanie z wyborem ma `options: [...]` w jednej linii (lista blokowa myli hook `check-human-voice`) i dokładnie jedną opcję z ` (recommended)`; wzorzec `\(recommended\)\s*$`.

<a id="anl-024"></a>

### ANL-024 — do slotu idzie STRESZCZENIE poprzednich stage'ów, nigdy surowy output

Ustalenia + otwarte pytania, kilkanaście linii — NIGDY pełny surowy output (anty-pattern
kwadratowego wzrostu; incydent 2026-07-04, ta sama klasa co WL6).

<a id="anl-021"></a>

### ANL-021 — bez `model:` w slocie obowiązuje frontmatter agenta, nie „ocena → opus"

Stara wersja kazała wywołać agenta panelu na Opusie, gdy slot robił „ocenę", niezależnie od jego
frontmattera. W juz-ide-api (7 dni do 2026-11-09) Opus poszedł do `backend-technology-expert`
(284 wywołania, 2,14 mln tokenów wyjścia), `ecc:architect` (311, 0,32 mln) i do
`ddd-application-expert` (22 wywołania), którego frontmatter mówi `sonnet`. Ten ostatni przypadek
wskazuje na regułę, bo nic innego nie podawało mu Opusa; reguła jest „tylko prompt", więc
przypisanie jest wnioskiem z danych, nie z logu wywołań. Zmiana frontmattera na `sonnet` nie wystarczyłaby:
prompt dalej kazałby podać `opus`. Teraz bez `model:` w slocie wywołanie nie niesie modelu, więc działa
wybór z frontmattera; Opus wymuszają tylko slot z `model: opus` (`strategy-fit`) i synteza (ANL-026).

**Claim.** Brak: system claimów nie ma metryki kosztu (`firstPass`, `falseGo`, `gateNoGo`, `retryCost`, `died`). Miarą jest udział
kroków `analyze` na Opusie dla agentów z frontmatterem `sonnet` (rollup po `step.model`), do porównania po tygodniu od regeneracji `runtime.yml`.

<a id="anl-026"></a>

### ANL-026 — syntezę robi `tech-lead` z modelem opus

Jego frontmatter mówi `haiku`, co jest właściwe dla przeglądów stanu projektu, ale nie dla
ostatniego osądu w analizie: to tutaj wejście z Opusa i Sonneta zamienia się w `decisions[]`
i listę pytań, na których stanie implementacja. Fallback: gdy środowisko przerywa liście,
syntezę robi główny agent (ma pełen kontekst) — odnotuj w artefakcie.

<a id="anl-027"></a>

### ANL-027 — weryfikacja nazwanych symboli PRZED zapisem artefaktu

Każdą funkcję/klasę/ścieżkę wymienioną w checklistach/decisions zgrepuj (wąski Explore, jawny
limit tool-calli). Nie istnieje → jawnie oznacz „TO TRZEBA STWORZYĆ" (incydent
TS-SEC-ONBEHALF-001: aspiracyjna nazwa czytana jako fakt = implementer w pętli do klifu
maxTurns).

<a id="anl-029"></a><a id="anl-030"></a><a id="anl-031"></a>

### ANL-029 / ANL-030 / ANL-031 — dwa rejestry: co czyta człowiek, co czytają agenci

Artefakt ma dwóch odbiorców o rozbieżnych potrzebach. Agent chce namiaru bez szukania: nazwy
klasy, ścieżki, numeru ADR. Człowiek zatwierdzający analizę chce wiedzieć, o co go pytasz —
te same namiary są dla niego kosztem, nie pomocą. Jeden tekst nie obsłuży obu, więc pola są dwa:

| pole | odbiorca | reguła |
|---|---|---|
| `open_questions[].ask` | człowiek | pytanie, na które da się odpowiedzieć bez otwierania repo |
| `open_questions[].q` | agent, audyt | pełny kontekst techniczny |
| `decisions[].means` | człowiek | co ta decyzja zmienia dla produktu albo użytkownika |
| `decisions[].choice` / `rationale` | agent | wybór i jego techniczne uzasadnienie |

Test, czy `ask` jest napisane dobrze: **czy człowiek, który nie zna tego kodu, odpowie na nie
sam?** Jeśli musi najpierw zapytać, co znaczy nazwa w pytaniu, to nie jest jeszcze `ask` — to
skrócone `q`.

```yaml
# ŹLE — q przebrane za ask
ask: "Czy zamknąć B9/B10 w rejestrze wpisem BDR, skoro ADR-0094 i AuthorTierClassifierDomainService już to rozstrzygają?"

# DOBRZE — decyzja ta sama, próg wejścia żaden
ask: >-
  Stara decyzja z rejestru jest już rozwiązana w kodzie, ale formalnie wisi jako
  otwarta. Zamykamy ją teraz, czy zostawiamy do osobnego przeglądu?
```

Nie chowaj w `ask` konsekwencji wyboru. „Szybciej znaczy drożej", „to opóźni wydanie o tydzień",
„bez tego nie wyjdziemy poza jeden kraj" — to jest ta część, dla której człowiek w ogóle czyta
pytanie.

<a id="anl-033"></a>

### ANL-033 — sekcje artefaktu są warunkowe, nie stałe

Artefakt dostaje sekcję tylko od slotu, który faktycznie wszedł. Projekt bez bloku `governance`
(np. biblioteka) nie ma widzieć nagłówka „Zgodność ze strategią: n/d" w każdej analizie.
Gdy weszły sloty governance, dopisz do frontmattera:

```yaml
governance:
  strategy_fit: { verdict: wzmacnia-rdzeń | obok-rdzenia | sprzeczne, cytaty: ["apex §5: …"] }
  decision_gate: { blocking: false, sprawdzone: [BDR-004, ADR-0106] }
  data_classification: { poziom: wewnętrzne | publiczne, uzasadnienie: "…" }
```

<a id="orc-061"></a>
### ORC-061 — kontrakt `retrieve_code` w promptach subagentów (2026-09-07, TASK-RAG-004 R1 / K79)

Indexer zapisywał `source` jako ścieżkę absolutną z drzewa `juz-ide-api-1`; agent w api-2 dostawał
trafienie, które fizycznie istniało i czytało się czysto — tylko z innego brancha. Od K79 `source`
jest względne wobec korzenia repo, indeks powstaje z `origin/develop` (`indexedSha`), a odpowiedź
niesie `evidence` (12 linii) zamiast pełnego `text`. Prompt subagenta musi to mówić wprost, bo opis
narzędzia wypada z kontekstu długo przed pierwszym wywołaniem; dlatego kontrakt jest też polem
`_contract` w samej odpowiedzi.

<a id="anl-035"></a>
### ANL-035 — to samo dla panelu `/analyze` (2026-09-07)

Ta sama zmiana co ORC-061, dla wywołań RAG w kroku 0.b. Panel advisory nie pisze kodu, więc ryzyko
jest mniejsze, ale cytowanie `evidence` jako „stanu kodu" w artefakcie analizy wprowadza w błąd
człowieka zatwierdzającego analizę.

<a id="anl-036"></a>
### ANL-036 — warstwy, których task nie dotyka, deklaruje analiza, nie odkrywa silnik (2026-09-14)

juz-ide-api-2, task infrastrukturalny: implementer warstwy `domain` trzy razy oddał zero zmian —
słusznie, task nie dotykał modelu domenowego, co potwierdzała zatwierdzona decyzja w analizie.
Silnik widział tylko „bramka «kod istnieje» nie przeszła" i po `max_attempts` eskalował; ten sam
obraz daje zwykle warstwa `application`, gdy robota jest wyłącznie w infrastrukturze. Dwa poziomy
naprawy, bo to dwa różne momenty:

1. **Analiza wie wcześniej.** Jednostki pracy są rozpisane w `/analyze`, więc tam wiadomo, które
   `dirs` z `runtime.yml` nikt nie ruszy. Nowe pole `layers_skip: [{ id, reason }]` w artefakcie;
   `orchestrate-prepare.mjs` mapuje je na `skip` warstwy (obok `layers_done`, które jest checkpointem
   wznowienia — inna klasa: tam praca była, tu jej nie będzie) i odrzuca wpis bez `reason` albo
   z nieznanym `id`. Powód jest obowiązkowy, bo pominięcie bez uzasadnienia wygląda identycznie
   jak niewykonana praca — a o to właśnie chodzi, żeby dało się je odróżnić.
2. **Siatka w silniku.** Gdy analiza tego nie przewidziała, implementer może oddać
   `changed_files: []` + `no_changes_reason`. To nie wynik, tylko twierdzenie: weryfikator warstwy
   dostaje tryb `verify-noop` (spec + analiza + uzasadnienie, bez sondy) i albo potwierdza (GO bez
   plików, `note: no-op`), albo obala listą konkretnych braków, która wraca do implementera jako
   poprawka. Pusta lista bez powodu nadal jest niewykonaną pracą.

Ten sam przebieg ujawnił drugi błąd: decyzje D1–D7 docierały do promptów puste, bo artefakt
nazwał pole `decision`, a prompty czytają `choice`. Bramka prepare przepuszczała to bez słowa.
Teraz każda decyzja bez `choice` (albo z aliasem `decision`/`answer`/`option`) zatrzymuje start
z komunikatem, które pole przemianować — zatwierdzona decyzja, której nikt nie stosuje, jest gorsza
niż brak decyzji, bo człowiek myśli, że ją wyegzekwowano.

<a id="anl-037"></a>
### ANL-037 — warstwa dotknięta częściowo to zawężenie (`layers_scope`), nie pominięcie (2026-09-18)

juz-ide-api-2, TS-ERROR-MAPPER-001: zatwierdzona analiza wpisała warstwę `application` do
`layers_skip` z powodem „pominięta TYLKO dla 7 z 8 kontekstów — NIE dotyczy
neighborhood-economy/shares; implementer dostaje zawężony zakres". Autor artefaktu wyraził w
polu binarnym coś, czego pole nie umie przenieść. `orchestrate-prepare.mjs` dopasowuje skip po
samym `id`, więc `application` dostało `skip: true`, a szablon Workflow (`layerPlan`, `if (l.skip)
return { run: false }`) nie odpaliłby implementera wcale. W tym „jednym z ośmiu" kontekstów siedziała
naprawa żywego wycieku na produkcji (D6: poziom zaufania, próg dostępu nierezydenta i promień GPS
w treści 422, `create-local-share/handler.ts:1269`). Silnik zgubiłby ją po cichu, z zielonym
raportem — dokładnie to, co ANL-036 miało odróżniać od niewykonanej pracy. Ten sam błąd był w
wpisie dla `domain` („Wyjątek: `error-codes.ts` może dostać nowe wpisy"). Człowiek złapał to
czytając wyjście prepare przed startem, nie silnik.

Dwie rzeczy, bo to dwa różne braki:

1. **Brak formy na „częściowo".** Nowe pole `layers_scope: [{ id, dirs, reason }]`: warstwa
   WCHODZI, ale `dirs` (katalogi albo pojedyncze pliki, ścieżki od korzenia repo) zastępują
   `dirs` z `runtime.yml` wszędzie, gdzie zakres ma znaczenie — blok `ZAKRES WARSTWY` w prompcie
   implementera i weryfikatora (z powodem i zakazem dotykania reszty warstwy „nawet jeśli widzisz
   tam ten sam problem"), pathspec sondy (`:(glob)**/<dir>/**`, dla pliku bez `/**`) oraz
   `layerTouches` przy atrybucji zmienionych plików. Trzecia klasa obok `layers_done` (checkpoint)
   i `layers_skip` (praca nie istnieje). Prepare odrzuca wpis bez `dirs`, bez `reason`, z nieznanym
   `id` oraz warstwę wpisaną w obie listy naraz.
2. **Bramka na złe pole.** Powód w `layers_skip` zawierający „wyjątek"/„z wyjątkiem", „oprócz",
   „zawężon-", „częściow-", „N z M", „pominięta tylko", „tylko dla", „nie jest (już) całkowicie",
   `except`/`partial`/`only for` zatrzymuje start z komunikatem, do jakiego pola przenieść wpis.
   Lista jest celowo wąska: gołe „tylko" i „nie dotyczy" siedzą w legalnych powodach („zmiany
   tylko w infrastrukturze", „task nie dotyczy domeny") — zbyt szeroka reguła wypchnęłaby autorów
   w ogólnikowe powody, czyli w gorszy wzorzec (ta sama pułapka co WL1 w `workflow-lint`). Powód
   wymieniający ścieżkę w kodzie (`src/…`) daje tylko ostrzeżenie. Testowane dwukierunkowo: oba
   realne powody z artefaktu zatrzymują (trafienia „Wyjątek", „zawężon"), kanoniczny powód z
   szablonu przechodzi bez słowa.

Czego to NIE robi: nie rozstrzyga, gdzie kończy się „zawężenie", a zaczyna „osobna jednostka
pracy" (`units[]`, seam Ralphinho). Dziś `units: []` i jeden unit na task; gdy units wejdą, scope per
unit będzie naturalniejszy niż scope per warstwa — to wtedy do przemyślenia, nie teraz.

<a id="orc-076"></a>

### ORC-076 — bramka końcowa dostaje ten sam filtr self-admission co warstwy (2026-09-29)

`decideVerdict()` (pętla warstwy) od ORC-071 ufa słowu weryfikatora: pozycja `unverified_scope`,
która sama się przyznaje do bycia poza zakresem („poza zakresem", „out of scope", „owned by X
unit"), jest odrzucana z `ownUnverified` niezależnie od dopasowania ścieżki. Bramka końcowa
(`orchestrate.template.mjs`, sekcja „6. bramka końcowa") NIE WOŁA `decideVerdict()` w ogóle —
od 2026-09-26 (ORC-069) miała własny, osobny blok, który robił wyłącznie
`unverified_scope.filter(Boolean)`. Żadna z trzech poprawek zrobionych na `decideVerdict()` w
tym samym tygodniu (ORC-070 filtr cudzej warstwy, ORC-071 self-admission, ORC-074 `reverify`
zamiast `fix`) nie dotarła na final gate — biegał dalej w najbardziej naiwnej wersji reguły,
sprzed wszystkich trzech rund twardnienia, które okazały się konieczne na poziomie warstw.

Ujawnione 2026-09-28 (juz-ide-mobile-app DESIGN-SYSTEM-009, `DEV-orc-069-presentation.md`):
`flutter-security-verifier` dał czysty werdykt na wszystkich dotkniętych powierzchniach, ale
uczciwie przyznał, że nie przeczytał w całości 7 plików niezmienionych (sprawdzonych tylko
grepem) i celowo pominął 8 plików testowych (nie trafiają do binarki release). Final gate —
jednorazowy, bez retry — wymusił `NO_GO`; jedyna droga naprawy była ręczna interwencja
człowieka. Audyt historii tego repo (2026-09-29) potwierdził, że WSZYSTKIE zaobserwowane
odnowienia `DEV-orc-069` w `_inbox` (6 w 3 dni, 5 projektów: ai-os-bot, grant-flow, juz-ide-api,
feature-flags, marketing-hub) trafiają w final gate, zero w sam retry-loop warstw — spójne z
tym, że filtry 070/071/074 tam nie działają.

`SELF_ADMITS_OUT_OF_SCOPE` i nowa funkcja `filterSelfAdmittedOutOfScope()` przeniesione na
poziom modułu (jedno źródło zamiast dwóch rozjeżdżających się kopii tej samej reguły). Blok
final gate filtruje `unverified_scope` tym samym filtrem PRZED sprawdzeniem, czy `GO` jest
czysty. Filtr ORC-070 (dopasowanie ścieżkowe do dirs innej warstwy) świadomie NIE przeniesiony
na final gate — final gate ocenia CAŁOŚĆ zmiany (wszystkie warstwy naraz), więc pojęcie „cudza
warstwa" nie ma tam tego samego znaczenia; zaobserwowany przypadek był czystym self-admission,
nie cross-layer. Egzekwuje `orchestrate.template.mjs` (moduł-scope `SELF_ADMITS_OUT_OF_SCOPE`/
`filterSelfAdmittedOutOfScope`, blok bramki końcowej); eval:
`final-gate-unverified-scope-self-admission` w `tests/flow-evals/orchestrate-script/run.js`.
Zadanie: `docs/tasks/TASK-ORCH-FINALGATE-SELFADMIT-001.md`.

<a id="orc-077"></a>

### ORC-077 — etykieta sondy musi nieść numer próby, inaczej cache zamraża pierwszy wynik (2026-09-29)

Sondy `diff-probe`, `diff-gate` i `checks` w pętli warstwy dostawały etykietę zbudowaną
wyłącznie z `layer.id` (np. `layer.id + '-diff-gate'`), niezależną od numeru próby. Ich prompty
(`buildDiffProbePrompt(a.baseSha)`, `buildTreeProbePrompt(a.baseSha)`, `buildProbePrompt(a,
layer)`) też nie zależą od próby — zależą tylko od `layer`/`baseSha`, stałych w obrębie retry tej
samej warstwy. Para (etykieta, prompt) była więc IDENTYCZNA na każdej próbie, a cache silnika
Workflow (klucz: etykieta+prompt, mechanizm współdzielony z `resumeFromRunId`) zwracał wynik
PIERWSZEJ próby na zawsze — kolejne próby, nawet po realnej zmianie stanu repo (implementer
naprawił kod), dostawały ten sam zamrożony wynik sondy.

Ujawnione 2026-09-28 (grant-flow TS-SIM-001, run `wf_e7393e3a-315`, `DEV-orc-065.md`) —
zgłaszający zastosował ręczną łatkę (numer próby w etykiecie) i potwierdził ją przejściem przez
`workflow-lint`. Przeniesione tutaj do kanonicznego źródła. Etykiety `-diff-probe`, `-diff-gate`,
`-checks` dostają teraz sufiks `-' + attempt`. `-impl`/`-verify`/`-verify-noop` NIE wymagały tej
zmiany — ich prompty już zawierają treść zależną od próby (numer próby, `violations`, wynik
sondy), więc para (etykieta, prompt) i tak różniła się między próbami.

**Osobna, potwierdzona tylko częściowo obserwacja z tego samego dnia** (grant-flow TS-SIM-001,
run `wf_2196b7e0-b44`, `DEV-halt-warstwa-testing-testing-2-swiezy-run-z-rzedu-kon.md`): diff-gate
zgłosił „zero zmian" DWA ŚWIEŻE (nie-retry) przebiegi z rzędu mimo potwierdzonej mtime+git-status
realnej zmiany już-śledzonego pliku. To NIE jest ten sam mechanizm (różne `run_id`, więc różny
cache) — zgłaszający podejrzewa niedeterminizm samej sondy (Haiku, budżet 5 tur), bez wskazania
linii kodu. Pozostaje otwarte, do zbadania osobno, gdy się powtórzy z twardszą diagnozą. Egzekwuje
`orchestrate.template.mjs` (etykiety `-diff-probe-'+attempt`, `-diff-gate-'+attempt`,
`-checks-'+attempt`); weryfikacja: `canonical-script-passes-workflow-lint` w `tests/flow-evals/
orchestrate-script/run.js` (funkcjonalny eval cache'u silnika Workflow poza zakresem tego pliku —
zero LLM, zero uruchomienia Workflow). Zadanie: `docs/tasks/TASK-ORCH-PROBE-CACHE-STALE-001.md`.

<a id="orc-078"></a>

### ORC-078 — pathspec sondy testów dostaje wariant bez `lib/` dla stacków Flutter/Dart (2026-09-29)

Flutter/Dart rozdziela drzewo `lib/` i `test/` BEZ wspólnego segmentu (`lib/core/design/x.dart`
→ `test/core/design/x_test.dart`, NIE `test/lib/core/design/...`). `dirs` warstwy podane jako
pełna ścieżka od korzenia repo z segmentem `lib/` (naturalne dla `--overrides` w tym stacku)
budowały pathspec `:(glob)**/lib/core/design/**`, który nigdy nie trafia w drzewo testów —
`newTestBlocks` liczyło 0 niezależnie od realnej, poprawnej zawartości testów na dysku.

Ujawnione 2026-09-28 (juz-ide-mobile-app DESIGN-SYSTEM-009, `DEV-orc-035-presentation.md`):
fałszywy `ESCALATE_AND_HALT` mimo 5 plików testowych i ~21 bloków `test`/`testWidgets`
faktycznie napisanych i zielonych (potwierdzone ręcznym `flutter test`). `globScoped` w
`buildProbePrompt()` dostaje teraz, dla każdego `dir` zaczynającego się od `lib/`, DODATKOWY
wariant pathspecu bez tego segmentu — obok oryginalnego, nie zamiast (żeby nie zawęzić
dopasowania dla stacków, gdzie `test/` faktycznie lustrzanie odwzorowuje `lib/` z segmentem).
Egzekwuje `orchestrate.template.mjs` (`buildProbePrompt`, `globScoped`); eval:
`probe-prompt-flutter-lib-path-variant` w `tests/flow-evals/orchestrate-script/run.js`. Zadanie:
`docs/tasks/TASK-ORCH-PROBE-FLUTTER-LIBPATH-001.md`.

<a id="orc-079"></a>

### ORC-079 — plik analizy/task tego przebiegu wykluczony strukturalnie, nie po prozie (2026-09-29)

ORC-076 (wyżej) ufa słowu weryfikatora — filtruje `unverified_scope` po frazie self-admission
(„poza zakresem", „owned by X unit"). Kilka godzin po wdrożeniu, PIERWSZY realny przebieg z
tym filtrem na żywo (repo satelitarne symlinkuje `claude-patterns`, więc niecommitowana
poprawka działa natychmiast) pokazał lukę: ai-os-bot BOT-005a-tests, final gate NO_GO mimo
zielonych bramek deterministycznych — `unverified_scope` wymieniał m.in. „sam plik analizy"
tego przebiegu, ale bez ŻADNEJ frazy z `SELF_ADMITS_OUT_OF_SCOPE`, więc ORC-076 go nie
złapał. Zgłoszenie wprost: „ORC-072/ORC-076 nie pozwoliły ich zaadiudykować, bo bramka nie ma
jak uznać ich za poza zakresem" — ten sam kształt incydentu co ORC-072 (2026-09-27: 2 z 4
eskalacji na final-gate dotyczyły pozycji trywialnych — README, .gitignore, sam plik analizy).

Rozszerzanie regexu o kolejny wariant frazy (wzorem ORC-071) jest kruche — zależy od tego, JAK
konkretny weryfikator akurat to nazwie. Plik analizy i plik taska SAMEGO PRZEBIEGU są jednak
strukturalnie znane z `a.task.analysisFile`/`a.task.taskFile` (ten sam obiekt, którego
`buildImplPrompt`/`buildFinalGatePrompt` już używają) — nowa `filterOwnTaskArtifacts()` odrzuca
pozycję `unverified_scope`, której treść zawiera ścieżkę jednego z tych dwóch plików, PRZED
filtrem self-admission. Nie rozwiązuje to pozostałych dwóch pozycji z tego samego zgłoszenia
(„D4 po commicie", „pełny vitest") — to nie są ścieżki plików, tylko opis kroków procesu, a
blankietowe wykluczanie fraz „po commicie"/„pełny X" ryzykowałoby ukrycie realnej luki (D4 może
być realną, niedokończoną decyzją do zweryfikowania). Pozostawione świadomie jako otwarte —
kandydat na rozszerzenie kanału `a.task.decisions`/ORC-072 (człowiek jawnie adiudykuje D4 jako
rozstrzygnięte), nie na kolejny automatyczny filtr. Egzekwuje `orchestrate.template.mjs`
(`filterOwnTaskArtifacts`, blok bramki końcowej); eval:
`final-gate-filters-own-task-artifacts-by-path` w `tests/flow-evals/orchestrate-script/run.js`.

<a id="orc-080"></a>

### ORC-080 — filtr mechaniczny dla pozycji już adjudykowanych przez `decisions[]` (2026-09-29)

ORC-072 renderuje `a.task.decisions` w promptcie bramki końcowej i INSTRUUJE weryfikatora, że
pozycja jawnie zaadresowana decyzją człowieka nie jest luką. To instrukcja promptu, nie
mechanizm — ta sama kategoria problemu, którą ORC-071 już raz nazwał: „instrukcja promptu nie
jest wiążąca dla LLM". Potwierdzone 2026-09-29: ai-os-bot BOT-005a-tests, DRUGI przebieg tego
samego taska (`DEV-orc-069.md` reopen #6) — task miał `decisions: [D7]` jawnie adjudykujące
pozycję, a final gate i tak zgłosił TĘ SAMĄ pozycję jako `unverified_scope`, plus dorzucił
nową. Weryfikator dostał tekst decyzji w prompcie i mimo to jej „nie zastosował" (albo
zastosował niekonsekwentnie między próbami/przebiegami tego samego taska).

Zamiast kolejnego wzmocnienia tekstu instrukcji (ta droga już raz się wyczerpała przy ORC-071),
filtr mechaniczny: `filterAdjudicatedByDecision()` odrzuca pozycję `unverified_scope`, której
treść WYMIENIA `id` którejś z `a.task.decisions[]` (np. „D7"), niezależnie od tego, czy
weryfikator „zrozumiał" decyzję — sam fakt przywołania jej numeru wystarcza, bo to człowiek już
zdecydował, że ta pozycja jest rozstrzygnięta. Dopasowanie z granicą słowa (`\bD7\b`), żeby
„D71" nie trafiło w „D7". Stosowany PRZED `filterSelfAdmittedOutOfScope`/
`filterOwnTaskArtifacts` w tym samym łańcuchu filtrów final gate.

**Osobny, NIE zaadresowany dziś problem z tego samego reopenu** (marketing-hub TS-MH-009,
`DEV-orc-069-final-gate.md`): `unverified_scope` wymieniał „karty/README/render-with-refine" —
pozycje dokumentacyjne bez frazy self-admission, bez ścieżki własnego pliku analizy/task, i bez
odwołania do żadnej decyzji. Świadomie NIE zbudowano tu kolejnego filtra — bez konkretnych
ścieżek plików (jak przy ORC-079) każda heurystyka „to wygląda na dokumentację" byłaby
zgadywaniem, dokładnie tym, przed czym ostrzega `docs/CONTRIBUTING.md`. Do zebrania więcej
dowodów, jeśli się powtórzy z konkretnymi ścieżkami. Egzekwuje `orchestrate.template.mjs`
(`filterAdjudicatedByDecision`, blok bramki końcowej); eval:
`final-gate-filters-items-adjudicated-by-decision-id` w `tests/flow-evals/orchestrate-script/
run.js`.

<a id="anl-028"></a>

### ANL-028 — artefakt analizy ma stały kształt, odpowiedzi żyją tylko we frontmatterze (2026-09-09)

**Claim:** metric=firstPass direction=up threshold=0.1 engine=1a99827 process=orchestrate

Wiersz rejestru w `commands/analyze.md` nie miał dotąd wpisu w tym pliku. Artefakt `{TASK-ID}.analysis.md` powstaje według `templates/task-analysis-template.md`
(`task`, `status`, `threat_model`, `open_questions[]`, `decisions[]`, `patterns[]`, `rag:`, `stack_blocks:`), a odpowiedzi człowieka trafiają wyłącznie do frontmattera,
bo stamtąd czyta je `orchestrate-prepare`; odpowiedź zapisana w prozie jest dla silnika niewidoczna. Reguła wprowadzona w `d174046`.
Od 2026-10-28 szablon ma też opcjonalne pola klasyfikacji decyzji (ANL-047, ANL-048).

**Uwaga o claimie.** Reguła ma charakter porządkowy i nie ma własnej metryki; `firstPass` jest pośrednikiem (czytelny, kompletny artefakt zmniejsza liczbę przebiegów
startujących z błędnym planem). Reguła jest starsza niż pierwszy hash silnika widoczny w rollupach (od 2026-10-10), więc okno „przed/po” miesza wiele innych zmian; werdykt jest orientacyjny, a metryka bywa tylko pośrednikiem.

<a id="anl-040"></a>

### ANL-040 — pytania do człowieka pokazywane dosłownie, krótko, z rekomendacją (2026-10-07)

**Claim:** metric=gateNoGo direction=down threshold=0.1 engine=1a99827 process=orchestrate

Uzasadnienie jest w [ORC-095](#orc-095): człowiek musiał przy każdym przebiegu dopisywać „wytłumacz prostym językiem biznesowym w 1-2 zdaniach", bo pytania i
podsumowania były „elaboratami". ANL-040 (wprowadzona w `98a14f3`) rozciąga to na pytania z `open_questions[]`: `ask` pokazywane DOSŁOWNIE, po jednym pytaniu na linię,
do dwóch zdań, w formie „tak/nie" albo „A czy B", z rekomendacją i domyślną odpowiedzią; `USER_CHALLENGE` i `one-way` najpierw (ANL-047), potem wszystkie `TASTE` razem.

**Uwaga o claimie.** Cel reguły to mniej pomyłek i mniej dopytywania po stronie człowieka, czego żadna metryka z `telemetry-report` nie mierzy; `gateNoGo` jest najbliższym
pośrednikiem (trafniejsze odpowiedzi → mniej NO_GO bramki końcowej). Reguła jest starsza niż pierwszy hash silnika widoczny w rollupach (od 2026-10-10), więc okno „przed/po” miesza wiele innych zmian; werdykt jest orientacyjny, a metryka bywa tylko pośrednikiem.

**Zmiana 2026-11-07 ([ADR 0017](../adr/0017-auto-przyjecie-pytan-ze-zrodlem-i-krotki-raport.md), C).** ANL-040 przestała opisywać tylko pytania i stała się jedynym obowiązującym formatem wiadomości dla człowieka po analizie, także gdy kilka analiz biegnie naraz. **Objaw:** siedem równoległych analiz w juz-ide-api, każda raportowała po swojemu, po 30–50 linii meta-procesu („Co sprawdziłem", „Czego nie sprawdziłem", „Odstępstwa od procesu", „Warto wiedzieć", „Co ustalił panel", „Jeszcze ręcznie po przebiegu"), narracją przy każdym wywołaniu, wypisanym diffem artefaktu z syntezą i tabelą STRIDE/DREAD, trzecią linią „Opcje:" i znacznikami podstawy; człowiek dwa razy dopytał „co to zmienia w aplikacji?". **Zmiana:** w czacie tylko linia `<TASK-ID>: <jedno zdanie biznesowe>`, linia „Przyjęte automatycznie: N" (gdy N > 0), pytania jako `ask` i `rec` oraz jedna linia instrukcji; meta-proces trafia do `## Przebieg` artefaktu. Zakazane też pytania spoza ask/rec („Mam jeszcze zaktualizować…?", „Chcesz, żebym przygotował…?"): agent robi albo pomija. Pełna treść: `docs/analyze-resolve.md`, krok 3.b.

<a id="anl-038"></a>
### ANL-038 — jednostki, pliki towarzyszące i fałszywe trafienia wzorców mają swoje pola (2026-09-24)

**Claim:** metric=retryCost direction=down threshold=0.2 engine=1a99827 process=orchestrate

marketing-hub, TS-MH-005. Analiza wyraziła trzy rzeczy, których silnik nie umiał przenieść.
Podział infrastruktury na cztery obszary poszedł do `units`, którego nikt nie czytał (ORC-064).
Zawężenie do `role-permissions.map.ts` zostawiło `role-permissions.adapter.spec.ts` poza zakresem,
a `pnpm -r run test` zatrzymywał się na nim w każdej kolejnej warstwie; to samo z `env.schema.ts`
i nową wymaganą zmienną w setupie testów L2/L3. Fałszywe trafienia keywordów (TCC na „confirm",
wzorce web na „dashboard") analiza opisała w komentarzu, a karty i tak weszły do promptów.

Od teraz: `units[]` ma formę i bramkę. Test w tym samym katalogu i z tym samym rdzeniem nazwy co
plik z zakresu należy do zakresu automatycznie. Resztę plików towarzyszących (setup testów,
`.env.example`, compose) analiza dopisuje do `dirs` jednostki albo `layers_scope`, bo tego silnik
nie zgadnie. `patterns_exclude: [<ścieżka wzorca>]` usuwa wzorzec z doboru, a wpis, który niczego
nie wykluczył, daje ostrzeżenie (literówka).

**Uzupełnienie (2026-10-25).** Zgłoszenia aegis-flow TS-007 (reguła D2 unieważnia testy loadera i kontraktu audytu, niezmiennik liczników wymaga emittera i testu loadera) i juz-ide-api-2 (usunięcie `radiusKm` dotyka plików infrastruktury) to ta sama klasa co przeniesienie eksportu: usunięcie lub zawężenie pola, typu albo reguły wymaga w `dirs` konsumentów i testów. ORC-042 zadziałał poprawnie (zgłoszenie zamiast edycji), brakowało ich w planie.

**Uzupełnienie (2026-10-28).** Z listy plików towarzyszących zniknął `.env.example`: patrz [ORC-138](#orc-138).

**Uwaga o claimie.** Zmarnowane próby po spec poza zakresem i po niewykluczonym wzorcu to koszt powtórek, stąd `retryCost`. Reguła jest starsza niż pierwszy hash silnika widoczny w rollupach (od 2026-10-10), więc okno „przed/po” miesza wiele innych zmian; werdykt jest orientacyjny, a metryka bywa tylko pośrednikiem.

<a id="orc-081"></a>

### ORC-081 — prompt weryfikatora nazywa wynik sondy obiektem `checks` (2026-09-29)

`code-quality-verifier` (krok 7 kontekstowej dyscypliny) każe traktować jako fakt „obiekt
`checks` z wynikiem typecheck i testów" i nie uruchamiać ich ponownie. `buildVerifierPrompt`
podawał ten sam wynik pod nagłówkiem „FAKTY Z SONDY" z polami `typecheck:`/`testy:`, bez słowa
`checks`. Weryfikator nie rozpoznawał dopasowania i zgłaszał „brak obiektu checks w prompcie"
(grant-flow TS-SIM-002A, `application:app-cqrs`, run `wf_fb11e116-996`, `DEV-orc-069-application-app-cqrs`).
Zamiast wykorzystać wynik sondy, wydawał budżet tur na własne grepy, co kończyło się
GO z `unverified_scope` (ORC-069) i halt po 3 próbach.

Poprawka: blok faktów nazywa się wprost obiektem `checks` i używa pól `checks.typecheck`,
`checks.tests`, `checks.newTestBlocks`, czyli nazw z instrukcji agenta. Egzekwuje
`orchestrate.template.mjs` (`buildVerifierPrompt`). Nie dotyczy weryfikatorów, których definicja
nie mówi o `checks` (nie szkodzi im). Nie sprawdza, czy to jedyna przyczyna halt na app-cqrs:
drugie wystąpienie (`wf_d5c12ecc-e1d`) nie mówi nic o `checks`, więc zostaje do obserwacji.

<a id="orc-082"></a>

### ORC-082 — czerwony typecheck tylko w późniejszych warstwach jest odroczony (2026-09-30)

juz-ide-api-1, trzy zgłoszenia ORC-062 w dwóch taskach (TS-REP-DISCLOSURE-POLICY-001:
`domain:tier-projector` `wf_1c64744d-058`, `application` `wf_169047bf-a4d`;
TS-REP-PROJECTION-FRESHNESS-001: `domain` `wf_0dfc8c0b-427`). `domain` i `application` mają
`checks: ["typecheck"]` (dodane 2026-09-24, żeby ich własna czerwień wychodziła u nich, a nie
w infrastrukturze). Typecheck biegnie jednak na całym pakiecie: metoda dodana do portu
w domenie albo nowy argument konstruktora handlera czerwieni pliki `infrastructure/` i
`__tests__/`, czyli późniejszych warstw. Implementer słusznie zgłaszał „poza zakresem",
a ORC-062 zamieniał to w `BLOCKED_BY_PRIOR` i zatrzymywał przebieg na czerwieni, której ta
warstwa nie mogła naprawić. Każdy task zmieniający kontrakt międzywarstwowy trafiał na to z
definicji.

Odrzucone: zdjęcie `typecheck` z `domain`/`application` (sugestia ze zgłoszenia), bo wraca
problem z TS-MH-005, czyli własna czerwień domeny wychodząca dopiero w infrastrukturze.
Odrzucone: instrukcja w prompcie sondy „zignoruj cudzą czerwień", bo to ta sama kategoria, co
przy ORC-071/080 (instrukcja promptu nie jest wiążąca dla LLM, a decyzja o odroczeniu nie może
zależeć od jego oceny).

Mechanizm: `typecheckRedIsLaterLayers()` (CORE). Z `probe.tail` wyciąga ścieżki błędów TS
(`plik(l,k): error TSxxxx`). Czerwień jest odroczona (`probe.typecheck = 'deferred'`), gdy:
każdy błąd ma ścieżkę (liczba sparsowanych = liczba wystąpień `error TS`), żaden nie leży w
dirs tej warstwy ani wcześniejszych, każdy leży w dirs którejś późniejszej warstwy z
niepustymi dirs, a testy nie są czerwone. Błąd bez ścieżki (np. TS18003), nieparsowalny ogon i
ostatnia warstwa nie odraczają nic. Odroczoną czerwień domyka sonda następnej warstwy
(`infrastructure` ma typecheck) i bramka końcowa. Weryfikator dostaje w `checks` notkę, że
czerwień jest odroczona i nie jest naruszeniem tej warstwy.

Znane ograniczenie: sonda zwraca własny zakres w całości (grep po dirs), a przy braku trafień
ostatnie 40 linii logu. Przy >40 błędach w późniejszych warstwach ogon może nie zawierać
wszystkich, ale wtedy własne błędy i tak są już wyłapane grepem, a ewentualny błąd wcześniejszej
warstwy poza ogonem łapie bramka końcowa. Eval: `typecheck-red-only-in-later-layers-is-deferred`
w `tests/flow-evals/orchestrate-script/run.js`.

**Uzupełnienie (2026-10-01):** to samo zgłoszenie `domain` w TS-REP-PROJECTION-FRESHNESS-001
(`wf_0dfc8c0b-427`) pokazało, że parser nie dostawał surowych linii: sonda (haiku) zwróciła w
`tail` własne streszczenie („Missing method `findSubjectsForProjectionPage` in infrastructure
implementation…"), `typecheckErrorPaths` znalazł 0 błędów i wyjątek słusznie nie zadziałał
(nieparsowalny ogon). Grep po własnym `dirs` nic nie daje, gdy czerwień jest poza zakresem, więc
agent schodził na fallback „ostatnie 40 linii" i go parafrazował. Poprawka: osobne pole sondy
`tsErrors` z żądaniem dosłownego `grep -E 'error TS[0-9]+' <log> | head -60`; parser czyta
`tsErrors`, a `tail` tylko gdy go brak. Instrukcja promptu dalej nie jest wiążąca, ale bezpiecznik
zostaje: bez `tsErrors` i bez parsowalnego `tail` czerwień nie jest odraczana. Eval:
`probe-prompt-requests-verbatim-ts-errors` oraz rozszerzony przypadek ORC-082.

**Uzupełnienie (2026-11-02): diagnostyka rozjazdu.** juz-ide-api-3 TS-GEO-QUICK-JOB-POINT-001
(`domain:job-location-model`): sonda nie wykonała drugiego polecenia z grepem, `tsErrors` było puste, a
`tail` bez linii błędów, więc odroczenie nie zadziałało i warstwa dostała BLOCKED_BY_PRIOR. Człowiek
widział tylko zatrzymanie. `typecheckDeferralMismatch` opisuje powód (brak błędów, brak ścieżki albo
tylko część błędów ze ścieżką) i zapisuje go w logu oraz `report.warnings`, gdy za warstwą jest
jeszcze jakaś uruchamiana. Zachowanie odroczenia bez zmian: bez kompletu ścieżek czerwień nadal
blokuje. Naprawa u źródła (grep wykonywany w tym samym poleceniu co checki, bez drugiego kroku
modelu) czeka na kolejne wystąpienie z danymi. Eval `typecheck-deferral-mismatch-explains-why-red-is-not-deferred`.

<a id="orc-083"></a>

### ORC-083 — zgłaszamy odstępstwa maszyny, nie błędy kodu (2026-10-01)

juz-ide-api-1, TS-REP-PROJECTION-FRESHNESS-001, run `wf_b5a21301-91f`: bramka końcowa dała
NO_GO, bo kod miał realne błędy (UNION uuid/varchar w `findSubjectsForProjectionPage`, 2 testy
L2, czerwony spec schedulera, niewdrożone decyzje D9/D7/D8). Krok 5 (ORC-066) mówił „dla KAŻDEGO
`finalGate.verdict !== 'GO'` zgłoś", więc orchestrator zgłosił to do `_inbox` bez oceny, czy to
odstępstwo maszyny, a w `--reason` opisał treść błędów kodu (DEV-no_go-bramka-koncowa-no-go-union-
uuid-varchar). Sam to potem nazwał szumem. Zgłoszenie bez rozróżnienia zaśmieca inbox i obniża
sygnał prawdziwych odstępstw (ORC-069 i spółka).

Bramka jest mechaniczna, nie w prompcie: silnik tagi każde zatrzymanie polem `cause`.
`machine` = maszyna nie domknęła weryfikacji: brak wyniku weryfikatora/bramki, GO z
`unverified_scope` po wyczerpaniu prób albo wymuszone NO_GO bramki końcowej (ORC-069),
implementer bez wyniku, brak zmian w zakresie warstwy (bramka „kod istnieje"), pętla bez werdyktu.
`code` = kod ma błędy, weryfikator je wskazał: wyczerpane próby przy NO_GO, sonda na czerwono,
brak przyrostu testów, własne NO_GO bramki końcowej. `BLOCKED_BY_PRIOR` zostaje zgłaszany
(ORC-062 dotyczy kolejności warstw, czyli maszyny). Krok 5 zgłasza tylko `cause === 'machine'`
(brak pola = `machine`, żeby stary skrypt nie gubił zgłoszeń); `workflow_lint` i
`deviation_note` bez zmian, bo z definicji dotyczą maszyny. `cause` bramki końcowej nadpisujemy
po stronie silnika, nie ufamy polu z wyjścia LLM.

Nie rozstrzyga: sprzeczności werdyktu z uzasadnieniem (marketing-hub TS-MH-009: `NO_GO` przy
rationale „GO z warunkami") — mechanicznie nie do odróżnienia od realnego NO_GO, więc liczy się
jako `code`. Egzekwuje `orchestrate.template.mjs`; eval `decide-verdict-tags-cause-code-vs-machine`.

<a id="orc-084"></a>

### ORC-084 — luka warstwy nie zatrzymuje przebiegu (GO_WITH_GAPS) (2026-10-01)

Inbox 2026-10-01: 98 wystąpień, 43 wspomina `unverified_scope`, ORC-069 to największa pojedyncza
przyczyna (38 wystąpień/16 wpisów); tylko 11 z 43 zamknięto jawnie „ręcznie, zielone". Przykład:
TS-UI-003 (`web:web-bootstrap`, `wf_b5e7727d-cfe`) — weryfikator 3x GO, zero naruszeń, lista
nieprzeczytanych plików (AuthGate, RedirectToSignIn, specy, vitest.config.ts). `decideVerdict`
zamienił to w `ESCALATE_AND_HALT`: kolejne warstwy nie ruszyły, bramka końcowa się nie
uruchomiła, nic nie trafiło do stagingu, ~10 agentów/8 min na brak werdyktu o kodzie.

Zmiana (decyzja użytkownika 2026-10-01, dotyczy WARSTW; bramka końcowa zostaje surowa — ORC-069
na niej obowiązuje jak 2026-09-27/28):
- `decideVerdict` przy wyczerpaniu prób na GO+unverified_scope zwraca `gaps`.
- `layerGapsAcceptable()`: GO, zero `violations`, sonda ODPOWIEDZIAŁA i typecheck/testy nie są
  `fail` (pass|skipped|deferred) → warstwa kończy jako `GO_WITH_GAPS`, luki do `report.gaps`.
  Brak wyniku sondy = brak dowodu, że kod działa, więc halt jak dotąd. `haltsRun` nie zatrzymuje
  nowego statusu (lista dodatnia).
- Bramka końcowa dostaje „ZNANE LUKI WARSTW" w prompcie i próbuje je sprawdzić; pozycje
  `unverified_scope` pasujące do znanej luki (`filterKnownLayerGaps`) nie wymuszają NO_GO, trafiają
  do `finalGate.absorbed_gaps`.
- NO_GO bramki końcowej wymuszone WYŁĄCZNIE przez unverified_scope (zero własnych naruszeń) →
  `report.stageForReview`: pliki są staged z flagą „wymaga przeglądu" (krok 4). Staging niczego nie
  niszczy, a człowiek i tak robi review przed commitem.

Ryzyko: realny błąd w niesprawdzonym pliku wyjdzie dopiero w bramce końcowej albo na review.
Łagodzą to zielona sonda i zero naruszeń. Odwrócenie: usunąć wywołanie `layerGapsAcceptable` w
pętli warstwy. Haltem zostają: czerwona sonda, naruszenia po wyczerpaniu prób, brak wyniku
weryfikatora/sondy. Evale: `layer-gaps-acceptable-requires-green-probe-and-zero-violations`,
`final-gate-absorbs-known-layer-gaps`.

<a id="orc-085"></a>

### ORC-085 — ślepa sonda, budżet weryfikatora skalowany z liczbą plików, GO_WITH_GAPS wymaga dowodu (2026-10-01)

grant-flow TS-UI-003, warstwa `web:web-bootstrap` (diagnoza halt-diagnostician, 6 prób w 2
przebiegach): zatrzymanie nie wynikało z kodu, tylko z trzech przyczyn maszyny.

1. **Sonda nigdy nie działała.** `checks` warstwy `web` w bloku to nazwy skryptów ROOTA
   (`typecheck:web`, `lint:check:web`, `test:web`, `build:web`), a sonda biegnie w katalogu
   pakietu (`apps/web`), gdzie skrypty nazywają się `typecheck`, `lint:check`, `test`. Wszystkie
   checks wychodziły `skipped`, weryfikator dopisywał brak Phase-0 do niezweryfikowanego.
   Dotyczy każdego monorepo z sufiksowanymi nazwami (także upstream `blocks/monorepo-layers.yml`).
   Poprawka: `_chk` w sondzie — dokładna nazwa w pakiecie → nazwa bez OSTATNIEGO segmentu po „:" w pakiecie,
   tylko gdy ten segment równa się nazwie katalogu pakietu (`:web` dla `apps/web`) → dokładna nazwa w korzeniu repo.
   Osłona jest konieczna: pierwsza wersja odcinała wszystko po pierwszym „:" i `lint:check:web` schodziło do
   `lint` (z `--fix` w grant-flow), czyli sonda zmieniałaby pliki — wykryte testem na prawdziwym układzie grant-flow. Ślepa sonda (checks skonfigurowane, oba wyniki `skipped`)
   daje głośny log i `report.warnings`.
2. **Budżet weryfikatora.** Domyślne 15 wywołań na jednostkę ~37 plików: 5 z 6 prób GO z
   `unverified_scope`, a weryfikator kończył po 7-12 wywołaniach, bo prompt („czytaj tylko
   zmienione", „TWARDY LIMIT") czytał jako zachętę do pośpiechu. Teraz `scaledBudget()`: bez
   jawnego `budgets.<slot>` budżet = 15 + (pliki - 10), do 50, dla weryfikatora warstwy i bramki
   końcowej (jawny wpis wygrywa). Prompt dodaje: nie kończ przed wyczerpaniem budżetu, dopóki
   są nieprzeczytane pliki z listy; `unverified_scope` jest dla plików, na które budżetu zabrakło.
3. **Środowisko (poza silnikiem).** Brak `NPM_TOKEN` → `pnpm install` 404 na `@juz-ide/tokens`,
   próby 1-2 stracone. Silnik tego nie rozwiąże; do ustawienia przed startem przebiegu.

**Korekta ORC-084.** `layerGapsAcceptable` dopuszczał `skipped` jako „zieloną sondę", więc przy
ślepej sondzie (wszystko `skipped`) GO_WITH_GAPS przeszłoby bez żadnego dowodu, że kod działa —
dokładnie przypadek TS-UI-003. Teraz wymaga co najmniej jednego `pass` (typecheck albo testy).

Nie rozstrzyga: podziału zbyt dużej jednostki (decyzja analizy/`units[]`) — budżet skalowany do
50 pokrywa ~40 plików, powyżej warto dzielić. Eval: `probe-prompt-falls-back-from-suffixed-script-names`,
`scaled-budget-grows-with-files-and-explicit-wins`, rozszerzony `layer-gaps-acceptable-...`.

<a id="orc-086"></a>

### ORC-086 — zatrzymanie tylko dla poważnych problemów (2026-10-01)

Użytkownik: orchestratory przerywają w środku pracy i wklejają problemy z pytaniem „co dalej".
Przegląd wszystkich punktów zatrzymania (`ESCALATE_AND_HALT`/`BLOCKED_BY_PRIOR`/bramka końcowa):

Zostają haltem (poważne — kod lub brak dowodu): sonda czerwona po wyczerpaniu prób
(`code`), NO_GO weryfikatora z naruszeniami po wyczerpaniu prób (`code`), twierdzenie no-op
sprzeczne z zadaniem (`code`), brak przyrostu testów w warstwie testowej (`code`),
BLOCKED_BY_PRIOR (czerwień odziedziczona), GO_WITH_GAPS bez dowodu zielonej sondy (sonda ślepa
lub brak wyniku), brak zmian w zakresie warstwy po wszystkich próbach, NO_GO bramki końcowej z
własnymi naruszeniami.

Przestają zatrzymywać: GO z `unverified_scope` przy zielonej sondzie (ORC-084), oraz — nowość —
weryfikator dwukrotnie bez wyniku (padł/przekroczył budżet) przy zielonej sondzie i niepustym
zakresie warstwy: `GO_WITH_GAPS` z luką „cała warstwa niezweryfikowana" (`silentVerifierGapsAcceptable`,
wspólny helper `probeHasGreenEvidence` z ORC-084/085). Bez dowodu zielonej sondy nadal halt.

Zmiana drugiej połowy problemu — zachowania głównego agenta: do `commands/orchestrate.md`
dodana sekcja „Po zatrzymaniu": zatrzymanie `machine` → halt-diagnostician → mechaniczna
naprawa przez `--overrides` + jedno wznowienie, bez pytania; człowiek dopiero przy `code`,
zmianie kompozycji/analizy/sekretu albo gdy wznowienie już raz zawiodło; raport z jedną
rekomendacją zamiast listy wariantów. To nadal reguła „tylko prompt" (egzekwuje ją tylko uwaga
agenta), ale opiera się na polu `cause` ustawianym mechanicznie przez silnik (ORC-083).
Eval: `silent-verifier-gaps-require-green-probe-and-changed-files`.

<a id="orc-087"></a>

### ORC-087 — commity implementera, manifesty zależności, bramka końcowa bez wyniku (2026-10-01)

Cztery zgłoszenia z jednego dnia, trzy realne luki silnika:

1. **Commity mimo `STAGE_NOT_COMMIT`** (ai-os-bot BOT-023, 4 commity implementerów:
   d9e569e, d3d1d7f, 0c4fca8, 7b22ed0). Prompt implementera zakazywał tylko cofania
   (`NO_REVERT`), nigdzie commitowania. Poprawka: `ZAKAZ COMMITOWANIA` w tej samej stałej
   (obowiązuje implementera i prompt naprawczy) + sonda drzewa przed bramką końcową zwraca
   `commits` (`git rev-list --count <baza>..HEAD`); >0 nie zatrzymuje przebiegu (diff względem bazy
   działa), ale ląduje w `report.warnings` z poleceniem spłaszczenia (`git reset --soft <baza>`).
2. **Manifesty zależności poza zakresem warstwy** (ai-gateway TS-AIG-013: zatwierdzona zależność
   `prom-client` nie mogła zostać dodana, bo `package.json`/lockfile leżą poza `src/` → wcześniej
   BLOCKED_BY_PRIOR; grant-flow TS-UI-003 dotknął `.npmrc`/`package.json`/`pnpm-workspace.yaml` z tego
   samego powodu). `scopeBlock` (czytają go implementer, weryfikator i sonda) dostał wyjątek:
   `package.json`, lockfile, `pnpm-workspace.yaml`, `.npmrc` wolno zmienić, gdy zatwierdzona
   analiza/decyzja wymaga nowej zależności lub konfiguracji workspace. Celowo nie przez
   `layerTouches` — to rozszerzyłoby „kod istnieje" i listy plików każdej warstwy o manifesty.
3. **Bramka końcowa bez wyniku** (juz-ide-api-1 TS-REP-FACET-TIER-EXPOSURE-001: 33 plików, 2x cicho,
   także przy budżecie 60; grant-flow TS-UI-003 `agent empty result`). Jednorazowa bramka nie miała
   żadnej reakcji na ciszę. Teraz jedno ponowienie (etykieta `final-gate-retry`, ORC-077) z
   poleceniem: werdykt najpóźniej po ~70% budżetu, najpierw checks i pliki najwyższego ryzyka,
   reszta do `unverified_scope`. Dalsze milczenie = NO_GO `machine` + `report.stageForReview`
   (wszystkie warstwy były GO, pliki idą do przeglądu zamiast zostać puste w stagingu).
   Przyczyna ciszy po stronie agenta (brak treści błędu w journalu) pozostaje nieustalona —
   ponowienie to łagodzenie, nie diagnoza.

Nie zmieniono: `DEV-agent_note-deviation-note-…` (ai-os-bot: stała lista weryfikatora
nie sprawdza kart reguł CV/SI/SEP/…) — to konfiguracja slotu weryfikatora w projekcie
(`bot-verifiers`), nie silnik; `DEV-no_go-…` ai-gateway (unverified_scope przy zielonej sondzie) i
ai-os-bot (brak Postgresa dla testu integracyjnego) to uczciwe luki środowiskowe — przeszły przez
`stageForReview` (ORC-084), tak jak zaprojektowano. Evale: `impl-prompt-forbids-commits-and-scope-allows-dependency-manifests`,
`tree-probe-asks-for-commit-count-since-base`.

<a id="orc-088"></a>

### ORC-088 — `checks` jako komendy dosłowne; Flutter dostaje analyze/test (2026-10-02)

juz-ide-mobile-app (DESIGN-SYSTEM-009), `presentation`, wystąpienie 9 z `DEV-orc-069-presentation`:
bramka końcowa NO_GO wymuszona samym `unverified_scope`, a „realny błąd (overflow arkusza w trybie
Duży) wyszedł dopiero przy ręcznym `flutter test`". Przyczyna wszystkich wcześniejszych wystąpień
tego wpisu („weryfikator nie uruchamia kodu", testy `SemanticsFlag` niekompilujące się, 5
padających testów canvas_d): warstwy Flutter w `blocks/clean-arch.yml` nie miały żadnych
`checks`, a silnik umiał tylko `npm run <skrypt>` — Flutter nie ma `package.json`. Sonda zwracała
„skipped", weryfikatorzy dostawali brak dowodu, a ORC-084/085 słusznie nie pozwala przejść dalej
przy ślepej sondzie.

Poprawka: wpis `checks` ze spacją jest KOMENDĄ dosłowną uruchamianą z korzenia repo
(`flutter analyze`), bez spacji — nazwą skryptu package.json (`_chk`, ORC-085). Sonda mapuje wynik:
komenda z `analyze`/`typecheck`/`tsc`/`vet` → pole `typecheck`, z `test` → `tests`. Blok
`clean-arch`: `domain`/`application` → `flutter analyze`; `data`/`presentation` (tests: true) →
`flutter analyze` + `flutter test`; `final_gate.checks` → oba. `flutter analyze` łapie też testy,
które się nie kompilują. Koszt: pełny `flutter test` (~500 testów w juz-ide-mobile-app) na dwóch
warstwach i raz w bramce — świadomie, bo to jedyny sposób, by overflow w widget teście wyszedł
przed review. Projekty: `juz-ide-mobile-app`, `_uls-mobile-app` zmaterializowane; goldeny
`flutter-clean-arch` odświeżone. Eval: `probe-runs-literal-check-commands-without-npm`.

<a id="orc-089"></a>

### ORC-089 — plik analizy podany samą nazwą też jest artefaktem przebiegu (2026-10-02)

ai-gateway TS-AIG-043 (`wf_1dd26808-11c`): bramka końcowa NO_GO wyłącznie z `unverified_scope` —
jedyna pozycja to nieprzeczytany plik analizy, podany jako `TS-AIG-043.analysis.md`, bez ścieżki.
`filterOwnTaskArtifacts` (ORC-079) dopasowywał tylko pełną ścieżkę z `a.task.analysisFile`/
`taskFile`, więc go nie złapał — ta sama luka co przy ORC-070 (goła nazwa pliku zamiast ścieżki).
Poprawka: dopasowanie także po nazwie pliku (część po ostatnim `/`), bo nazwy plików tasku i
analizy zawierają id zadania i są jednoznaczne; nazwy krótsze niż 6 znaków nie są używane jako
filtr. Nie dotyczy pozycji innych niż te dwa artefakty. Eval:
`own-task-artifacts-filter-matches-bare-file-name`.

<a id="orc-090"></a>

### ORC-090 — odroczenie typechecku w monorepo, pliki brudne przed startem, powód ciszy agenta (2026-10-03)

Trzy luki silnika z jednego dnia zgłoszeń:

1. **ORC-082 nie działał w monorepo** (grant-flow TS-UI-004, `application`, `DEV-orc-082-application`
   i drugie wystąpienie `DEV-orc-062-application`). `tsc` w pakiecie podaje ścieżki względem
   pakietu (`src/app/api/x.ts`), a `dirs` warstw mają prefiks (`apps/api/src/app/api/`);
   `layerTouches` (indexOf) tego nie trafiał, więc czerwień „tylko w późniejszych warstwach"
   dalej zatrzymywała przebieg. Dodatkowo plik testu poza zawężeniem `layers_scope` nie należał
   do żadnej warstwy (zawężone `dirs`), choć leżał w katalogach warstwy testowej.
   Poprawka: `layerOwnsPath()` — dodatkowo dopasowuje dir z odciętymi 1-2 początkowymi
   segmentami (zostają ≥2 segmenty), a własność liczy po PEŁNYCH `dirs` (nie tylko zawężonych);
   `typecheckRedIsLaterLayers` sprawdza teraz wprost także warstwy WCZEŚNIEJSZE (wcześniej tylko
   „nie w tej, jest w późniejszej", co przy zachodzących dirs mogło odroczyć błąd wcześniejszej).
2. **stageForReview/staged brały pliki brudne przed startem** (ai-os-bot BOT-007: silnik zastage'ował
   `.claude/**`, KANBAN i cudzy BOT-024; człowiek zdejmował je z indeksu ręcznie). Dotyczyło też
   zwykłego `report.staged`. Poprawka: `stageableFiles()` odfiltrowuje `a.dirtyAtStart`, chyba że
   plik jest w raporcie którejś warstwy tego przebiegu (task go faktycznie zmienił).
3. **Cisza agenta bez śladu przyczyny** (`DEV-orc-056`: bramka końcowa milczała także po
   ponowieniu w grant-flow TS-UI-004; wcześniej juz-ide-api-1, grant-flow TS-UI-003). Journal nie
   niesie treści błędu. `ask()` zapisuje powód do `report.askErrors` (etykieta + komunikat do 400
   znaków). To diagnostyka, nie naprawa: przyczyna ciszy pozostaje nieustalona, wpis zostaje otwarty.

Nie zmieniono: zgłoszenie z DEV-orc-056, że weryfikatory dały GO mimo czerwonego `lint:check:web`,
niezaładowanego spec-a API i pustego FEATURE_ROUTES — brak mechanicznego tropu; po ORC-085 sonda
widzi `lint:check`, a lint w `checks` warstwy `web` jest jedynym, co by to złapało przed bramką.
Eval: `typecheck-deferral-handles-package-relative-paths-in-monorepo`,
`stageable-files-exclude-dirty-at-start-unless-layer-changed-them`.

<a id="orc-091"></a>

### ORC-091 — drobne ustalenia naprawia agent od razu (2026-10-03)

Użytkownik: przy każdym przebiegu musiał ręcznie wpisywać „napraw też ostrzeżenia, NO_GO i inne
drobne rzeczy, które da się łatwo naprawić" — w kółko to samo. Do tej pory ostrzeżenia
weryfikatora ginęły w uzasadnieniu (nie było dla nich pola), a NO_GO bramki końcowej z konkretnymi,
łatwymi naruszeniami kończył przebieg (bramka jednorazowa, bez pętli naprawczej, w przeciwieństwie
do warstw).

Zmiana (domyślnie włączona; `--overrides {"autoFixMinor": false}` wyłącza):
- **Pole `minor_findings`** w `VERDICT_SCHEMA` (weryfikatorzy warstw i bramka końcowa): ostrzeżenia i
  nity łatwe do mechanicznego naprawienia, format `plik:linia — problem — poprawka`; NIE zmieniają
  werdyktu, `violations` zostaje dla rzeczy blokujących (`MINOR_REMINDER` w obu promptach).
- **Pętla warstwy:** GO z drobnymi ustaleniami → jedno przejście naprawcze implementera
  (`formatMinorFix`), potem zwykła sonda i weryfikacja. Tylko gdy zostają 2 próby zapasu
  (`attempt + 2 <= maxAttempts`), żeby opcjonalne sprzątanie nie mogło zatrzymać warstwy, która była
  już GO; puste przejście nie jest traktowane jako „brak zmian warstwy". Nienaprawione drobiazgi →
  `report.minorFindings`.
- **Bramka końcowa:** runda naprawcza. Ustalenia `[BLOKUJĄCE]` (violations przy `cause=code`, do 8) i
  `[DROBNE]` trafiają do implementera warstwy-właściciela (po ścieżkach, `groupFindingsByLayer`; reszta
  do ostatniej warstwy produkcyjnej), po naprawie biegnie sonda warstwy. Przy blokujących — ponowna
  bramka (runda 2, `final-gate-r2`, z listą poprawionych pozycji); przy samych drobnych — naprawa +
  sonda, werdykt zostaje; czerwona sonda po naprawie drobiazgów → NO_GO `code` (zepsuliśmy to sami).
  Runda 2 nie ma kolejnej naprawy. `report.finalFix`, `report.finalGateRound1`.
- **Analiza:** pole `minor_fixes: [...]` w artefakcie analizy (drobne rzeczy znalezione przy analizie) →
  `a.task.minorFixes` → sekcja „DROBNE POPRAWKI Z ANALIZY" w pierwszym prompcie implementera warstwy
  (tylko w zakresie warstwy, mechanicznie).

Czego NIE robi: nie naprawia pozycji, które wymagają decyzji (implementer pomija je i opisuje w
`deviation_note`); `unverified_scope` nadal nie jest „drobnym ustaleniem" (luki weryfikacji to
ORC-084); nie rusza zatrzymań `code` po 3 próbach warstwy. Koszt: jedna dodatkowa iteracja
implementer+weryfikator na warstwę z drobiazgami, i do jednej dodatkowej bramki końcowej przy
blokujących naruszeniach. Eval: `minor-findings-collected-grouped-and-formatted`,
`verifier-and-final-gate-prompts-offer-minor-findings-and-impl-gets-analysis-minors`.

<a id="orc-092"></a>

### ORC-092 — limit tur z definicji agenta wygrywa z budżetem skryptu (2026-10-03)

iam TS-SSO-056 (`wf_1a61c8ae-2af`): bramka końcowa 2x bez werdyktu (brak StructuredOutput);
zgłaszający ustalił przyczynę: `security-e2e-verifier` ma w frontmatterze `maxTurns: 20`, a
`budgets.final-gate` z `--overrides` go nie podnosi — bramkę wykonano ręcznie. To jest szukana od
kilku tur przyczyna „cichej" bramki końcowej (DEV-orc-056: juz-ide-api-1, grant-flow TS-UI-003 i
TS-UI-004): bramka z 33-112 plikami potrzebuje więcej niż 20 tur, więc agent ginął na limicie
przed oddaniem werdyktu, niezależnie od `scaledBudget` (ORC-085) i ponowienia (ORC-087), które
liczyły na budżet skryptu. Ten sam sufit dotyczył weryfikatorów warstw (30 tur wobec budżetu do 50).

Poprawka (konfiguracja, nie silnik):
- `maxTurns: 60` (ponad sufit `scaledBudget` = 50) w 12 centralnych definicjach weryfikatorów i
  bramek: security-e2e-verifier (20), code-quality-verifier, library-quality-verifier,
  python-quality-verifier, flutter-quality/ui/security-verifier, sveltekit/nextjs/refine
  quality-verifier, architecture-verifier, safety-reviewer (30), każda z wpisem w `## Changelog`;
  oraz w 6 lokalnych kopiach: ai-gateway `aig-code-verifier`/`aig-security-gate`, ai-os-bot
  `bot-code-verifier`/`bot-safety-gate`, iam `code-quality-verifier`/`security-e2e-verifier`.
  Implementerzy (40) i doradczy recenzenci bez zmian.
- `orchestrate-prepare` ostrzega PRZED startem, gdy `maxTurns` agenta ze slotów verify/final-gate/
  implementer (plik `.claude/agents/<nazwa>.md` projektu) jest mniejszy niż budżet, który skrypt mu
  obiecuje (do 50 dla weryfikatorów, 40 dla implementera, albo jawny `budgets.*`) — `agentTurnCapWarnings`.
  Agenci z pluginów (`ecc:*`) są pomijani (brak lokalnego pliku).

Zmiany w lokalnych agentach ai-gateway, ai-os-bot i iam leżą w tych repozytoriach niezcommitowane.
Przyczyna wcześniejszych „cichych" bramek jest teraz ustalona; `report.askErrors` (ORC-090) zostaje
jako diagnostyka dla pozostałych przypadków ciszy.

<a id="orc-093"></a>

### ORC-093 — właściciel pliku po specyficzności dopasowania (2026-10-03)

grant-flow TS-TIME-READALL-001 (`wf_5ef0c74e-e85`): ORC-082 znów nie odroczył czerwonego typechecku
(`DEV-orc-082-application` reopen, wystąpienie 2) — `application` stanęła na BLOCKED_BY_PRIOR przy
błędach w `infrastructure`. Przyczyną była moja zmiana z ORC-090: sprawdzanie „czy któraś
WCZEŚNIEJSZA warstwa pasuje do ścieżki" wobec `domain` z `dirs: [apps/api/src/, domain/]`
(katch-all na cały `src` w `.claude/blocks/monorepo-layers-grant-flow.yml`) uznawało każdy plik
`apps/api/src/**` za domenowy, a goły dir `domain` dopasowywał się też do nazw plików
(`domain-event.ts`). ORC-090 poprawiał ścieżki względne pakietu, ale otworzył to drugie okno.

Poprawka: `layerMatchScore`/`ownerLayerOf` wyznaczają JEDNEGO właściciela pliku: nazwa
katalogu-segmentu (`infrastructure/`, `__tests__/`) pasująca do SEGMENTU ścieżki — bez nazwy
pliku — wygrywa z dopasowaniem prefiksu/wielosegmentowego (katch-all przegrywa); w obrębie rangi
wygrywa dłuższy dir; remis = brak właściciela (nie odraczamy). `typecheckRedIsLaterLayers` odracza
tylko, gdy KAŻDA ścieżka ma właściciela o indeksie większym niż bieżąca warstwa. `groupFindingsByLayer`
(ORC-091) używa tego samego właściciela. Do porównania brane są tylko warstwy, które faktycznie
biegną w przebiegu (`plan` z `run`) — odroczenie do pominiętej warstwy ukryłoby błąd do bramki
końcowej. Wbudowany katch-all w bloku grant-flow zostaje: jest tam zamierzony, silnik ma go
rozumieć. Eval: `typecheck-deferral-owner-by-specificity-with-catch-all-domain-dirs` (układ grant-flow).

<a id="orc-094"></a>

### ORC-094 — sonda: osobne logi i pole lint; zakaz commitów subagentów jako hook (2026-10-03)

Pięć zgłoszeń z jednego dnia, z czego trzy z realnymi lukami:

1. **Dwa checks, jeden log** (marketing-hub TS-MH-013, `DEV-orc-084-domain`). Warstwa `domain` ma
   `checks: ["typecheck:api", "lint:check:api"]`, a oba pisały do `/tmp/check-domain.log` — drugi
   nadpisywał pierwszy. `tsErrors` (grep po logu) czytało wynik lintu, nie `tsc`, więc ORC-082/093
   nie miało czego sparsować i warstwa stawała na halt `machine`; do tego wynik lintu trafiał do pola
   `typecheck`. Poprawka: osobny plik na check (`/tmp/check-<warstwa>-<n>.log`), grepy czytają
   `-*.log`; schemat sondy dostaje pole `lint`, mapowanie wyników jest ZAWSZE w prompcie (lint →
   `lint`, typecheck/tsc/analyze/vet/build → `typecheck`, test → `tests`); `lint: fail` liczy się jako
   czerwień sondy, nie jest dowodem zieleni (`probeHasGreenEvidence`) i blokuje odroczenie typechecku.
2. **40 commitów mimo „ZAKAZ COMMITOWANIA"** (ai-os-bot BOT-024, `DEV-orc-087`; w tym haiku-sondy).
   Prompt nie jest wiążący dla LLM. Nowy hook `hooks/block-subagent-commit.js` (PreToolUse/Bash,
   zarejestrowany w `hooks.json` i `settings.json` przez `sync-global-hooks --apply`) blokuje
   `git commit/push/rebase/tag/merge/cherry-pick/am/stash/reset/restore/checkout` WYŁĄCZNIE dla
   subagentów (`agent_id`) i tylko gdy w cwd (lub 3 katalogi wyżej) leży świeży (≤12 h) znacznik
   `.claude/run-state/orchestrating.json`. Sesja główna (człowiek, orchestrator) nie jest blokowana,
   więc zapomniany znacznik nikomu nie zatrzyma pracy. Dodatkowo, gdy sonda drzewa nie zwróci
   licznika commitów, raport dostaje ostrzeżenie (wcześniej cisza: `report.warnings` był pusty mimo 40
   commitów). Znacznik nadpisany w trakcie przebiegu (inny `session_id`) to osobny temat sesji, nie silnika.
3. **Brak ostrzeżenia w raporcie** — domknięte w pkt 2.

Bez zmian silnika: `DEV-orc-062-implementation-core` (ai-gateway TS-AIG-066: analiza pominęła
drugiego konsumenta `GatewayErrorKind`; implementer słusznie zgłosił poza zakresem, naprawione przez
`--overrides` + wznowienie — proces zadziałał, luka w analizie), `DEV-orc-062-testing-u11-...` (ai-os-bot
BOT-024: test bezpieczeństwa czytający `main.ts` czerwony po przeniesieniu filtra do dispatchera;
naprawa wymaga zmiany `*.security.test.ts` — decyzja człowieka, BLOCKED_BY_PRIOR słuszny; weryfikator
warstwy u4 dał GO mimo czerwonego testu — do obserwacji), `DEV-orc-069` (ai-gateway TS-AIG-066 —
`stageForReview` puste mimo NO_GO wymuszonego unverified_scope: w tym przebiegu dirty-at-start
filtrował wszystko; staging z drzewa zadziałał). Eval: `probe-writes-separate-log-per-check-and-maps-lint-field`,
`lint-fail-is-red-and-never-green-evidence`, 5 przypadków w `tests/flow-evals/hooks/fixtures/block-subagent-commit.json`.

<a id="orc-095"></a>

### ORC-095 — mniej przystanków, krótkie wiadomości (2026-10-03)

Użytkownik: orchestracja jest przerywana tylko po to, żeby napisał „ok"/„kontynuuj" (np. po warstwie
domain prośba o zgodę na kolejną), a podsumowania i pytania to „elaboraty" — ~15 linii, trudne do
czytania; przy KAŻDYM przebiegu musiał dopisywać „wytłumacz prostym językiem biznesowym w 1-2
zdaniach".

Przyczyny (wszystkie w instrukcjach/komunikacji, nie w pętli warstw — silnik jedzie warstwy bez
pytań): (1) brak wiążącej zasady „nie pytaj o zgodę między warstwami"; log po każdej warstwie
brzmiał jak polecenie („Dopisz jej id do layers_done…") i prowokował główny agent do przerywania
pracy; (2) sekcja „Raport" kazała dwie części, z czego „Przebieg" (sloty, próby, werdykty, lista
plików) szła do czatu; (3) `human_voice` obejmował tylko pole `ask`/`means` w artefakcie analizy i
tylko pod kątem żargonu, bez limitu długości; wiadomości orchestratora do człowieka nie miały
żadnego formatu.

Zmiana: sekcja „Komunikacja z człowiekiem" w `commands/orchestrate.md` (jedno ciągłe przejście;
wolno pytać tylko przy `PAUSE` analizy i po zatrzymaniu z ORC-086; wiadomość końcowa max 3 linie;
pytanie 1-2 zdania, tak/nie lub A/B z rekomendacją i domyślną odpowiedzią; „Przebieg" do pliku
`{TASK-ID}.report.md`). Silnik składa gotową linię `report.statusLine` (bez ścieżek, klas i numerów
reguł), a log po warstwie nie brzmi już jak polecenie. ANL-040 + hook `check-human-voice` ostrzega,
gdy `ask` ma > 2 zdania albo > 320 znaków. Nadal „tylko prompt" jest zachowanie czatu głównego
agenta (egzekwuje je tylko uwaga), ale oparte na mechanicznych polach `statusLine`/`cause`. Eval:
`status-line-is-short-business-and-has-no-paths`, fixture `check-human-voice` (za długie `ask`).

<a id="orc-096"></a>

### ORC-096 — przyrost testów: niedopasowany wzorzec nie może zerować liczenia (2026-10-03)

ai-os-bot BOT-024, jednostka `testing:u14-tooling` (`DEV-orc-035-testing-u14-tooling`): halt „zero
testów" mimo nowego, nieśledzonego `scripts/tooling.test.ts` (19 zielonych testów, `scripts/**` w
zakresie jednostki). Orchestrator zaproponował ręczne dopisanie jednostki do `layers_done` i zapytał
człowieka o zgodę — zamiast tego było to do naprawienia w silniku.

Przyczyna (odtworzona w tymczasowym repozytorium): sonda liczyła przyrost przez
`git add -N -- <wszystkie wzorce>; git diff HEAD -U0 -- … | grep -c …`. Dla wpisów-plików w `dirs`
(`package.json`, `vitest.config.ts`) generujemy też wzorce towarzyszące `*.spec.*`/`*.test.*`, które
zwykle nic nie dopasowują, a `git add` przerywa w CAŁOŚCI (`fatal: pathspec … did not match any
files`) już przy jednym takim wzorcu — nowy plik testu zostawał nieśledzony i przyrost wychodził 0.
Stary sposób: 0, nowy: 2 (test na dwóch jednorazowych repozytoriach).

Poprawka: `git ls-files -o --exclude-standard -z -- <wzorce> | xargs -0 -r git add -N --` — ls-files
zwraca tylko istniejące nieśledzone pliki, bez błędu na wzorcu bez trafień; `git diff HEAD … | grep -cE`
zostaje w jednej linii (WL6). Eval: `probe-counts-untracked-test-files-even-with-unmatched-pathspec`.
Wpisane też do sekcji „Po zatrzymaniu": fałszywy alarm deterministycznej bramki z dowodem (zielone
testy uruchomione ręcznie) to `--overrides` + wznowienie, nigdy ręczne `layers_done` i nigdy pytanie
o zgodę.

<a id="orc-097"></a>

### ORC-097 — bramka końcowa: model Sonnet i krótkie wyjście; koszty modeli bez cennika (2026-10-03)

Pomiar `workflow-steps.jsonl` (od 2026-10-01): bramka końcowa to najdroższy pojedynczy krok przebiegu —
39 z 46 bramek szło na `claude-opus-5-5` (dziedziczony model sesji), mediana 22 wywołań narzędzi, 137 tys.
tokenów zapisu do cache, 1,7 mln odczytu i **27 tys. tokenów wyjścia** na jeden werdykt (implementer: 3,9
tys.). Jednocześnie jej koszt w metrykach wychodził $0, bo cennik nie miał wpisów dla
`claude-sonnet-5-5`, `claude-opus-5-5` i sufiksu `[1m]` (734 z 3 576 kroków, czyli 20%, w tym wszystkie
najdroższe) — suma $906 była zaniżona, a stawki `claude-sonnet-5` nadal „intro" ($2/$10) mimo notatki
o zmianie od 2026-09-01.

Zmiana: (1) model bramki: domyślnie `auto` = Sonnet, model sesji TYLKO gdy analiza ma `threat_model`
(`task.securitySensitive` z `orchestrate-prepare`); `runtime.yml → final_gate.model: auto|inherit|sonnet|
opus|haiku` wymusza wybór (schemat bloku dopuszcza pole); (2) prompt bramki: `rationale` najwyżej 5
zdań, naruszenia po jednej linii `plik:linia — reguła — poprawka`, bez przepisywania kodu i streszczania
diffu; (3) `estimateCostUsd` szuka ceny: model → bez daty → bez `[1m]` → bez podwersji (`-5-5` → `-5`),
ostatnie to SZACUNEK po rodzinie; (4) stawki Sonneta 5 po okresie intro (3/15/3,75/0,3) w pliku
domyślnym i lokalnym `~/.claude/metrics/prices.json`. Stare rekordy nie są przeliczane (collector
idempotentny po runId+agentId); nowe będą miały koszt. Ryzyko: Sonnet na bramce końcowej może wychwycić
mniej niż Opus w subtelnych problemach bezpieczeństwa — dlatego taski z threat_model zostają na modelu
sesji; do obserwacji liczba `NO_GO` po fakcie ręcznej weryfikacji. Eval:
`final-gate-model-defaults-to-sonnet-and-inherits-for-security-tasks`, `final-gate-prompt-limits-output-length`,
`estimateCostUsd falls back to the model family`.

<a id="orc-098"></a>

### ORC-098 — bramka końcowa: GO z lukami zamiast NO_GO z samego unverified_scope (2026-10-04)

Przegląd `run-state` we wszystkich projektach: 8 pełnych raportów przebiegów, 7 z nich skończyło się
NO_GO bramki końcowej wymuszonym wyłącznie przez `unverified_scope` (ai-gateway AIG-064/067/069, iam
SSO-057, marketing-hub MH-012, mobile DS009 i DS009-2), przy zerze własnych naruszeń i zielonych checks.
Zgłoszenia w `_inbox` (ORC-069 — 21 wystąpień) mówią to samo. Dwie przyczyny: (1) bramka dostawała
tylko nazwy checks i miała je uruchomić sama — nie uruchamiała (AIG-064/069); (2) reszta luk to rzeczy
niesprawdzalne w repo (kopie u konsumentów, ścieżka produkcyjna, przeglądarka), których bramka z
natury nie domknie. ORC-069 słusznie nie pozwala traktować takiego GO jak czystego, ale NO_GO i halt to
za mocna reakcja: człowiek i tak dostaje staged pliki, a każdy przebieg kończył się pytaniem „zaakceptować?".

Zmiana: (1) przed bramką silnik odpala sondę checks (`buildProbePrompt` z pseudo-warstwą `final`), wynik
jedzie do bramki jako fakty z zakazem powtarzania (jak ORC-081 dla weryfikatora warstwy); (2) prompt mówi,
że niesprawdzalne w repo rzeczy idą do `unverified_scope`, nie do `violations`; (3) `finalGapsAcceptable`:
GO + niepusty `unverified_scope` po filtrach + zero naruszeń + zielona sonda (co najmniej jeden `pass`,
zero `fail`) → przebieg idzie dalej, luki do `report.gaps` (warstwa `final-gate`), `stageForReview`,
`statusLine` „niesprawdzone fragmenty / wymaga uważnego przeglądu". Brak wyniku sondy, ślepa sonda
(wszystko `skipped`) albo czerwona = NO_GO jak dotąd, plus ostrzeżenie w `report.warnings`. Czyste GO
(pusty `unverified_scope`) bez zmian. Nie zmienia ORC-069 na warstwach (GO_WITH_GAPS wg ORC-084).
Ryzyko: projekt bez `final_gate.checks` dalej dostaje NO_GO z samych luk (brak dowodu zieleni) — do
obserwacji; nie sprawdzone na żywym przebiegu, tylko eval. Eval:
`final-gate-gaps-acceptable-needs-green-engine-probe-and-zero-violations`,
`final-gate-prompt-passes-probe-facts-and-forbids-rerun`.

#### ORC-098b — dirs będące plikami w `layerMatchScore` (2026-10-04)

ORC-093 wprost pomijał wpisy `dirs` z rozszerzeniem (`/\.[a-z0-9]+$/`), więc zakres jednostki zawężony do
pliku (`layers_scope`: `src/wikiIndexer.ts`) nie miał właściciela, a odroczenie ORC-082 nie działało:
ai-os-bot BOT-025 (`u4-guarded-embeddings`) i ai-gateway AIG-068 (`usage-priced`), w płaskim serwisie
(`dirs: src/`) remis trzech warstw. Zmiana: (1) wpis-plik dopasowuje się dokładnie (także ścieżka
względna pakietu z `tsc`, gdy jeden z dwóch kończy się drugim po `/`) i ma najwyższą rangę — konkretny
plik wygrywa z każdym katalogiem; (2) `ownerLayersOf` zwraca wszystkie remisujące warstwy, a
`typecheckRedIsLaterLayers` odracza czerwień, gdy WSZYSTKIE są późniejsze od bieżącej (BOT-025: u5a i
u5b mają ten sam plik); remis z udziałem bieżącej warstwy nadal nie odracza. Nie obejmuje: czerwieni
między jednostkami TEJ SAMEJ warstwy (AIG-082 `config-env` ↔ `registry/testing`) — osobne zgłoszenie.
Eval: `owner-layer-file-dirs-win-over-directories`, `typecheck-red-deferred-when-tie-is-only-later-layers`.

<a id="orc-099"></a>

### ORC-099 — odroczenie czerwonych testów do późniejszych warstw (2026-10-04)

ai-gateway TS-AIG-082 (`implementation:config-env`): zmiana `Config` psuje `registry.ts`, a potem ~36 testów w
15 plikach należących do kolejnej jednostki; dwa halty z rzędu (typecheck, potem testy). ORC-082 odracza
tylko czerwony typecheck, testów nie. Zmiana: sonda zwraca `testFailFiles` (dosłowny wynik `grep FAIL`) i
`testFilesFailed` (liczba plików z podsumowania runnera); `testsRedIsLaterLayers` ustawia `tests: 'deferred'`,
gdy typecheck i lint nie są czerwone, lista ma dokładnie tyle plików, ile podaje podsumowanie, a KAŻDY
padający plik należy wyłącznie do warstw późniejszych od bieżącej (`ownerLayersOf`, ORC-098b). Brak
podsumowania, niepełna lista, plik własny albo bez właściciela = brak odroczenia (halt jak dotąd).
Weryfikator dostaje adnotację „testy odroczone". Ryzyko: poprawność zależy od tego, że agent-sonda
(Haiku) odda `grep FAIL` dosłownie; guard liczby plików chroni przed niepełną listą, nie przed
zmyśloną. Nie sprawdzone na żywym przebiegu. Eval:
`tests-red-deferred-only-when-all-failing-files-belong-to-later-layers`.

**Uzupełnienie (2026-10-31): diagnostyka rozjazdu.** juz-ide-api-3 TS-GEO-DISTANCE-BUCKETS-001 (`DEV-orc-099-testing-e2e-services`) zgłosiło, że odroczenie nie zadziałało, bo lista `testFailFiles` nie zgadzała się z podsumowaniem vitest. Na przykładowym wyjściu (dwie linie `FAIL` jednego pliku, `Test Files 1 failed`) `testFailExpectedCount` liczy zgodnie, więc nie znaleziono błędu w liczeniu; prawdziwy log przebiegu nie został zachowany. Zamiast zgadywać, silnik przy odmowie odroczenia loguje i wpisuje do `report.warnings` liczby (`testDeferralMismatch`): ile plików dała lista, które, ile podało podsumowanie. Następne wystąpienie przyniesie dane. Eval `test-deferral-mismatch-reports-numbers`.

<a id="orc-100"></a>

### ORC-100 — te same luki po powtórnej weryfikacji zamykają warstwę (2026-10-04)

`decideVerdict` oddaje GO z niepustym `unverified_scope` jako `reverify` (ORC-074): kolejna próba to świeży
budżet samego weryfikatora. Zgłoszenia ORC-069 na warstwach (~25 wystąpień: `presentation`, `web-bootstrap`,
`app-cqrs`) pokazują, że weryfikator zwykle zwraca TE SAME luki w każdej rundzie, więc kolejne rundy tylko
palą tokeny, aż próby się skończą (ORC-084 domyka wtedy warstwę jako GO_WITH_GAPS, ale dopiero na końcu).
Zmiana: `reverify` niesie `gaps`; `repeatedGapsAcceptable` — ten sam zbiór luk co w poprzedniej rundzie
(bez względu na kolejność), werdykt GO bez naruszeń i zielona sonda (`probeHasGreenEvidence`) →
GO_WITH_GAPS od razu. Inny, mniejszy albo większy zbiór luk = zwykły `reverify`. Nie zmienia ORC-069
(luki dalej jadą do raportu i bramki końcowej). Nie sprawdzone na żywym przebiegu. Eval:
`repeated-identical-gaps-settle-as-go-with-gaps-without-more-attempts`.

<a id="orc-101"></a>

### ORC-101 — drobne poprawki z analizy bez właściciela warstwy (2026-10-04)

ai-gateway TS-AIG-069: wszystkie warstwy GO, a przebieg kończył się pytaniem „dopisać to mam ja czy ty?"
— lista poprawek z analizy (model zagrożeń, karta niezmienników, `architecture.md`, `CLAUDE-LOCAL.md`,
KANBAN) nie została wykonana. Przyczyna: `buildImplPrompt` daje `minor_fixes` KAŻDEJ warstwie z poleceniem
„wykonaj te z zakresu TEJ warstwy, resztę pomiń", a pliki dokumentacji leżą poza `dirs` wszystkich warstw,
więc każda je pomija. Zmiana: `orphanMinorFixes` wskazuje pozycje (`plik — co — poprawka`), których
ścieżka nie należy do żadnej warstwy z `dirs`; przed bramką końcową jedno przejście ostatniego
implementera (nie-testowego) z jawnym wyjątkiem od zakresu, wynik w `report.docFixes`. Porażka kroku
(implementer bez wyniku) nie zatrzymuje przebiegu: pozycje trafiają do `minorFindings` i `warnings`.
Pozycja bez rozpoznawalnej ścieżki zostaje po staremu. Ryzyko: implementer od kodu edytuje dokumenty —
zakres ogranicza lista, ale nie ma twardego strażnika poza promptem; hook `check-subagent-pattern-reads`
może zażądać wzorca przy plikach objętych wzorcami. Nie sprawdzone na żywym przebiegu. Eval:
`orphan-minor-fixes-are-those-outside-every-layer-scope`.

<a id="orc-102"></a>

### ORC-102 — błąd składni YAML we frontmatterze analizy nie może być cichy (2026-10-08)

ai-gateway TS-AIG-084 (`DEV-orc-101-final-gate`): jednostka `docs` z `units[]` „nie weszła do żadnej warstwy”,
a przebieg miał tylko warstwy bazowe. Przyczyna nie leżała w mapowaniu jednostek (ORC-101 dotyczy
`minor_fixes`), tylko w tym, że frontmatter analizy nie parsował się jako YAML (`\`` w ciągu w cudzysłowach,
linia 72). `splitFrontmatter` łapał wyjątek i zwracał `fm = null`; bramka czytała `status` i `answer: null`
regexem, więc przechodziła, a CAŁA reszta (`units`, `decisions`, `layers_scope`, `layers_skip`,
`minor_fixes`, `patterns_exclude`) znikała bez ostrzeżenia. Skala: 101 z 926 analiz we flocie
(~45 unikalnych po odjęciu bliźniaczych projektów) ma frontmatter, który się nie parsuje; najczęściej
`: ` w niecytowanym tekście, zduplikowany klucz albo `\`` w cudzysłowie.
Zmiana: (1) `splitFrontmatter` zwraca `fmError`, a bramka `prepare` kończy exit 2 z treścią błędu i listą pól,
które zostałyby pominięte; (2) `check-human-voice.js` (PostToolUse na `*.analysis.md`) ostrzega przy zapisie,
żeby błąd wyszedł u autora analizy, nie dopiero przy starcie. Skutek uboczny: stare, już zrealizowane
analizy z błędnym YAML nie wystartują ponownie bez poprawki frontmatteru. Eval:
`broken-frontmatter-yaml-exit-2`, `human-voice-broken-frontmatter-yaml-warns`,
`human-voice-valid-frontmatter-yaml-silent`.

### ORC-103 — naprawa bez zmiany w drzewie, niestabilne testy, właściciel czerwieni (2026-10-10)

**Objaw (3 zgłoszenia).**
1. marketing-hub TS-MH-007: runda naprawcza po NO_GO bramki końcowej (ORC-091) zgłosiła naprawę 13 ustaleń, ale żaden plik nie zmienił mtime. Lista `changed_files` implementera jest jego twierdzeniem, silnik nie porównywał jej z drzewem, więc marnował ponowną bramkę.
2. grant-flow TS-PROJ-COMPANY-001: 3 niestabilne testy (czas, entropia) czerwone pod obciążeniem, zielone osobno (53/53); obejście ręczne `layers.testing.tests=false`.
3. ai-gateway TS-AIG-073: warstwa testing stanęła na czerwonym `architecture.test.ts`, którego przyczyna leżała w kodzie warstwy implementation. Komunikat BLOCKED_BY_PRIOR nie nazywał właściciela, a wznowienie pominęło implementation z `layers_done`.

**Co ustaliłem w dzienniku `wf_4facde5d-58b`.** Dostępny jest tylko przebieg końcowy (wznowienie): implementation pominięte z `layers_done`, testing GO po 2 próbach, bramka końcowa GO z lukami. Pierwszych przebiegów w dzienniku nie ma, więc nie odtworzyłem, dlaczego implementation dostało GO: jego `checks` to `typecheck`, `lint` bez `test`, więc czerwony test nie był tej warstwie widoczny. To zgodne z projektem (testy należą do warstwy testing), a nie błąd sondy.

**Zmiana.**
- `fixLeftTreeUnchanged` + `treeFingerprintCmd`: odcisk (hash treści plików zmienionych względem bazy, nieśledzonych i statusu) przed i po każdej naprawie. Identyczne odciski = ostrzeżenie w `report.warnings`, brak sondy i ponownej bramki; blokujące kończą się haltem z oryginalnymi naruszeniami, drobne trafiają do `minorFindings` (bez fałszywego NO_GO). Brak odpowiedzi sondy to „nie wiadomo", nie „bez zmian".
- `testsFlakyUnderLoad`: sonda po czerwonych testach uruchamia raz same padające pliki (`testsRerunPassed`). Przy zgodnej liście plików i zielonym ponownym biegu testy liczą się jako zielone, a `report.warnings` wymienia pliki.
- `earlierRedOwners` + `blockedByPrior`: komunikat nazywa wcześniejszą warstwę-właściciela i mówi, że wznowienie z nią w `layers_done` ją pominie.

**Czego NIE zrobiłem.** Silnik nie otwiera sam wcześniejszej warstwy po BLOCKED_BY_PRIOR. To zmiana kontraktu (ponowna implementacja warstwy, która miała GO) i wymaga decyzji, a nie mam danych pierwszego przebiegu. Zgłoszenie `DEV-orc-062-implementation-origin-guard` zostaje `proposed` z tą adnotacją.

**Ryzyko.** Łagodzenie niestabilnych testów może ukryć błąd zależny od kolejności (test przechodzi osobno, pada w zestawie przez wspólny stan). Dlatego zawsze jest ostrzeżenie z nazwami plików.

### ORC-104 — luka weryfikatora liczona po podciągu ścieżki, sonda bez kotwicy korzenia (2026-10-10)

**Objaw.** juz-ide-api-1 TS-AUTH-CAPABILITIES-INIT-001 (`wf_3a5a4cbb-177`): `infrastructure:obs-guardian` — GO weryfikatora z `unverified_scope` za każdym razem innym (próba 1: `authorization-integration.processor.spec.ts`, `integration-event-fan-out-routing-contract.spec.ts`; próba 3: `authorization-phone-verified-real-queue.integration.spec.ts`, `…processor.spec.ts`), ESCALATE_AND_HALT po 3 próbach. Luki nie były identyczne, więc ORC-100 nie mógł ich zaakceptować.

**Przyczyna.** Jednostka `obs-guardian` ma w `dirs` `…/infrastructure/queues/`, a jednostka `repro-test` (testing) `…/infrastructure/queues/__tests__/`. Filtr ORC-070 w `decideVerdict` uznawał pozycję za własną, jeśli `layerTouches` (podciąg ścieżki) pasował do tej warstwy — a pasował, bo katalog nadrzędny zawiera podkatalog. Specyfikacje należały do jednostki testing (dłuższy, specyficzniejszy dir), więc weryfikator infrastruktury nie miał ich jak „dokończyć" i co próbę pomijał inne.

**Zmiana.**
- `decideVerdict`: pozycję `unverified_scope` wygrywa w rankingu specyficzności (`ownerLayersOf`, jak ORC-093) inna warstwa, a ta nie remisuje → cudza robota, nie luka. Remis lub brak właściciela zachowuje stare zachowanie.
- `buildProbePrompt`: polecenie sondy zaczyna się od `cd "$(git rev-parse --show-toplevel)" || exit 1`; `_pkgdir`, `npm run` i `git ls-files` liczą ścieżki od korzenia, nie od cwd agenta (wcześniej grant-flow, teraz juz-ide-api-1: `cd` w podkatalog = npm w złym miejscu).
- Instrukcja `layers_done` (krok 4): zapis GO także po `ESCALATE_AND_HALT`/`BLOCKED_BY_PRIOR`.

**Niezweryfikowane.** Zarzut agenta, że „każde ponowne wygenerowanie skryptu zrzuca cache warstw", nie jest potwierdzony: w dzienniku jest jeden przebieg tego zadania i `application` (GO po 2 próbach) nie trafiło do `layers_done`. To zgodne z hipotezą, że GO sprzed zatrzymania nie było zapisywane (instrukcja była dwuznaczna), ale nie dowodzi cache'u Workflow. Silnik nie ma dostępu do `fs`, więc zapis `layers_done` zostaje po stronie orkiestratora (prompt).

### ORC-105 — sonda przyrostu testów wielojęzyczna, kotwica korzenia poza repo git (2026-10-17)

**Objaw (2 zgłoszenia).**
1. aegis-flow TS-005 (`wf_9cea179a-1e5`, `testing:red-tests`, DEV-orc-035-testing-red-tests): sonda przyrostu testów nie liczyła `def test_x` w Pythonie, więc `newTestBlocks=0` mimo realnych testów RED i fałszywy `ESCALATE_AND_HALT`.
2. ai-os-bot BOT-030 (`implementation:u1-hop`, DEV-orc-104-implementation-u1-hop): gdy cwd sesji nie jest repo git, `cd "$(git rev-parse --show-toplevel)" || exit 1` robiło `cd ""`, które kończy się sukcesem. Sonda biegła w cwd, typecheck i lint padały na braku `package.json`, a halt dostawał `cause=code` zamiast `machine`.

**Przyczyna.** Wzorzec bloku testu był jednym regexem zaszytym w `buildProbePrompt` (`it|test|testWidgets|describe|group`), a plik towarzyszący (`isCompanion` i pathspec dla zakresu-pliku) znał tylko `*.spec.*` i `*.test.*`. Ten sam rodzaj zaszycia co ORC-078 (Dart), ale poprawiany osobno dla każdego stacku.

**Zmiana.**
- Tabela `TEST_LANGS` w bloku CORE szablonu (skrypt Workflow nie ma `import`, więc osobny moduł odpada): wpisy `js` (it/test/describe z `.each/.only/.skip/.concurrent/.fixme/.todo`, pokrywa też Jest/Vitest/Playwright, backend i frontend), `dart` (`testWidgets`, `group`), `python` (`(async )def test…(`). Pola: `block` (ERE), `stem` (nazwa pliku testu → rdzeń testowanego pliku), `globs` (nazwy plików towarzyszących).
- `testBlockRegex()` składa sumę wzorców do jednego `grep -cE` (WL6: `git diff HEAD` i `| grep -cE` w jednej linii). `companionGlobs()` i `isCompanion` czytają tę samą tabelę, więc Python dostaje `test_<stem>.*` i `<stem>_test.*`. Nowy język = jeden wpis i przypadek w teście.
- Kotwica korzenia: `_root=$(git rev-parse --show-toplevel) || exit 1`, dopiero potem `cd "$_root" || exit 1`.

**Czego NIE zrobiłem.**
- Nie liczę `class Test*` (kontener, nie blok wykonywalny; metody łapie wcięcie).
- Nie dodałem wykrywania języka w locie ani nadpisania w `runtime.yml` (`test_block_patterns`): suma wzorców jest bezpieczna, a konfiguracja bez realnego zgłoszenia to spekulacja.
- Zarzut z DEV-orc-104-implementation-u1-hop, że `resumeFromRunId` po naprawie cwd zwraca wynik z cache (prompt sondy bez zmian, 6 ms) i niczego nie weryfikuje, jest NIEZWERYFIKOWANY. Wymaga osobnego odtworzenia na działającym przebiegu.

**Ryzyko.** Wzorzec Pythona `def\s+test\w*\(` liczy także pomocnicze funkcje o nazwie zaczynającej się od `test` (np. `def testing_helper(`), zgodnie z domyślnym `python_functions = test` w pytest, więc nadmiar jest możliwy, ale niegroźny: bramka sprawdza tylko, czy przyrost jest większy od zera.

### ORC-106 — padające pliki testów: prefiks projektu vitest i stare logi sondy (2026-10-17)

**Objaw (DEV-orc-103-testing, DEV-orc-098-final-gate).** grant-flow TS-UI-006 (`wf_f4a4221d-7a0`): `testsFlakyUnderLoad` nie zadziałał mimo `testsRerunPassed=true`, bo `testFailPaths()` zebrało 18 ścieżek przy `testFilesFailed=1` i nie rozpoznało prefiksu projektu vitest workspace (`|projekt|`); flaky test poza zakresem dał `BLOCKED_BY_PRIOR`. marketing-hub TS-MH-007: czerwona sonda, ręczne powtórki zielone.

**Przyczyna.**
1. Regex `FAIL\s+(\S+\.ext)` wymagał ścieżki zaraz po `FAIL`; w vitest workspace linia ma postać `FAIL  |api| src/a.spec.ts > …`, więc pliki nie były łapane (paths=0, brak odroczenia ORC-099 i rerunu ORC-103).
2. Logi `/tmp/check-<warstwa>-N.log` z poprzednich przebiegów zostawały w `/tmp`, a grepy sondy po `-*.log` zbierały je razem z bieżącymi, więc liczba ścieżek nie zgadzała się z podsumowaniem runnera i warunek zgodności zawsze odrzucał odroczenie.

**Zmiana.**
- `testFailPaths`: opcjonalny prefiks `|projekt|` przed ścieżką.
- Polecenie sondy zaczyna się od `rm -f /tmp/check-<warstwa>-*.log` (po kotwicy korzenia, przed pierwszym sprawdzeniem); warstwa bez `checks` nic nie czyści.

**Niezweryfikowane / niezrobione.**
- DEV-orc-099-testing-tests-clone: zarzut, że `PKGROOT='.'` wyłączył rerun ORC-103. Instrukcja rerunu nie zależy od `PKGROOT`, więc to raczej interpretacja agenta sondy; brak logu przebiegu, nie odtworzone.
- Protokół „padające pliki" zna tylko format `FAIL path` (vitest/jest). pytest pisze `FAILED path::test` i nie ma podsumowania „Test Files N failed", więc dla Pythona odroczenie i rerun nie zadziałają. Dopiero gdy pojawi się wielowarstwowy projekt Pythona z tym objawem.

**Ryzyko.** `rm -f` na wspólnym `/tmp` usuwa też logi współbieżnego przebiegu o tym samym `layer.id` w innym projekcie; ten wyścig istniał już wcześniej (oba przebiegi nadpisywały te same pliki), teraz tylko jest jawny.


<a id="orc-107"></a>

### ORC-107 — odroczenie ORC-082/099 dla Pythona: mypy, pyright, pytest (2026-10-18)

**Objaw (DEV-orc-082-engine-audit-decision).** aegis-flow TS-019 (`wf_5c1bef35-220`), warstwa `engine:audit-decision`: czerwony `mypy`, błąd w `engine/dag_runner.py`, który należy do późniejszej warstwy `runner-store`; ORC-082 nie odroczył, przebieg stanął na `BLOCKED_BY_PRIOR`.

**Przyczyna.** `typecheckErrorPaths` rozpoznawał tylko `error TS\d+`, więc dla mypy zwracał 0 ścieżek i 0 błędów (warunek `paths.length && paths.length === total` zawsze fałszywy). Polecenie `grep` sondy też szukało tylko `error TS`. `testFailPaths` znał `FAIL path` (vitest/jest), a pytest pisze `FAILED path::test` i nie podaje liczby plików, tylko „N failed" (testów).

**Zmiana.**
- `typecheckErrorPaths`: dodatkowo `path.py:LINE[:COL]: error:` (mypy) i `path.py:L:C - error:` (pyright). Do `total` wchodzi KAŻDA linia z `error:`, także bez ścieżki (`error: Cannot find implementation or library stub`), więc taki błąd nadal blokuje odroczenie. Linie `note:` i „Found N errors" się nie liczą.
- `testFailPaths` czyta też `FAILED path.py::test`; `testFailExpectedCount` porównuje listę z podsumowaniem: vitest/jest = unikalne pliki, pytest = liczba linii FAILED (instrukcja sondy mówi, że dla pytesta `testFilesFailed` to liczba testów z „N failed"). Używa tego `testsRedIsLaterLayers` i `testsFlakyUnderLoad` (ORC-103).
- Sonda: `grep -hE 'error TS[0-9]+|(^|[[:space:]])error:'` dla `tsErrors`, `(FAIL|FAILED)` dla `testFailFiles`; mapowanie wyników zna `mypy` i `pyright`.

**Niezrobione.** Linie `ERROR path` pytesta (błędy kolekcji) nie są liczone: dają rozjazd z „N failed, M errors" i brak odroczenia, czyli zachowanie bezpieczne. Format `ruff`/`flake8` to lint, nie typecheck.

**Ryzyko.** Narzędzie typecheck wypisujące `error:` w komunikatach o innym znaczeniu zwiększy `total` i zablokuje odroczenie; błąd w stronę ostrożności.

<a id="orc-108"></a>

### ORC-108 — remis segmentu: warstwa testowa wygrywa w `infrastructure/**/__tests__/` (2026-10-18)

**Objaw (DEV-orc-082-infrastructure-discovery-infra).** juz-ide-api-2 TS-SEC-MAP-GROUP-PIN-001 (`wf_db145b3f-cb3`): stare specyfikacje w `infrastructure/**/__tests__/` wg ORC-093 należały do infrastructure (nazwa dłuższa niż `__tests__`), a rola tej warstwy zabrania ruszać testy; czerwony typecheck nie był odraczany do `testing`, przebieg stanął na `BLOCKED_BY_PRIOR`.

**Zmiana.** `cmpScore`: przy remisie rangi segmentu (obie warstwy dopasowane nazwą katalogu) wygrywa warstwa z `tests: true`; dopiero potem długość. Plik w katalogu przeznaczonym na testy jest testem niezależnie od drzewa, w którym leży. Warstwy bez `tests: true` zachowują regułę ORC-093.

**Ryzyko.** Warstwa testowa z `dirs: [test/]` i `tests: true` przejmie też pliki `src/**/test/` należące wg układu projektu do kodu; w praktyce katalog o tej nazwie to testy.

<a id="orc-109"></a>

### ORC-109 — `--overrides checks.byLayer` odrzucane zamiast cicho ignorowane (2026-10-18)

**Objaw (DEV-orc-082-engine-audit-decision, druga część).** aegis-flow TS-019: nadpisanie `checks.byLayer["engine:audit-decision"]` nic nie zmieniło w sondzie, więc `resumeFromRunId` odtworzył z cache starą czerwoną sondę (0 agentów, 9 ms). Zadziałało dopiero `layers.<id>.checks`.

**Przyczyna.** `checks.byLayer` w wyjściu `orchestrate-prepare` to widok pomocniczy; szablon czyta `layers[].checks`. Klucz istniał, więc walidacja `--overrides` go przyjmowała. Cache Workflow działał poprawnie: prompt sondy się nie zmienił.

**Zmiana.** `applyOverrides` odrzuca `checks.byLayer` z exit 1 i komunikatem wskazującym `layers: { "<id>": { "checks": [...] } }`. `checks.finalGate` zostaje (bramka końcowa czyta je z wyjścia).

<a id="orc-110"></a>

### ORC-110 — sonda typecheck rozpoznaje `dart analyze` / `flutter analyze` (2026-10-19)

**Objaw (DEV-agent_note-deterministyczna-bramka-warstwy-presentation-basem).** juz-ide-mobile-app MAP-BASEMAP-STYLE-001 (`wf_7dc4170a-4e4`): `flutter analyze` na szerokim zakresie zgłaszał czerwień, a sonda szukała tylko `error TS` (i od ORC-107 `error:`), więc nie wskazała przyczyny ani ścieżek i odroczenie do późniejszej warstwy (ORC-082) nie mogło zadziałać.

**Zmiana.** `typecheckErrorPaths` liczy linie `error • komunikat • lib/a.dart:L:C • kod` (ostrzeżenia i `info` pomijane) i zbiera ścieżki `.dart`; instrukcja sondy dokłada je do wyniku `grep` w `tsErrors`. Reszta logiki odroczenia (ORC-082/090/093/108) bez zmian.

**Poza zakresem.** `flutter analyze` kończy się kodem ≠ 0 także przy samych ostrzeżeniach; zakres i flagi (`--no-fatal-warnings`, `--no-fatal-infos`, zawężenie do zmienionych katalogów) to konfiguracja `checks` projektu (obejście przez `--overrides layers.<id>.checks`).

**Ryzyko.** Narzędzie wypisujące na początku linii `error •` w innym znaczeniu zwiększy `total` i zablokuje odroczenie; błąd w stronę ostrożności.

<a id="orc-111"></a>

### ORC-111 — jednostka naprawcza nie podlega bramce przyrostu testów (2026-10-19)

**Objaw (DEV-orc-035-testing-tests-media-service).** juz-ide TS-SEC-D0-BETA-HARDENING-001, `testing:tests-media-service`: jednostka dopasowywała istniejące testy do zmienionego kontraktu, bez nowych bloków `it`/`test`/`describe`. Sonda przyrostu (ORC-035) zwróciła 0 i silnik kończył jednostkę ESCALATE. Obejście: `--overrides` z `tests:false`, które wyłącza też inne zachowania warstwy testowej.

**Przyczyna.** ORC-035 zastrzega, że bramka dotyczy jednostek, których zakresem jest DODANIE kontroli, ale analiza nie miała jak powiedzieć silnikowi, że jednostka jest naprawcza.

**Zmiana.** `units[].repair: true` (bramka `units` w `prepare` sprawdza typ boolean) trafia do pod-warstwy, a `deltaGateFails` zwraca `null` dla `layer.repair === true`. Reszta zachowania warstwy `tests: true` (zakres, plik towarzyszący, ORC-108) zostaje.

**Ryzyko.** Analiza, która oznaczy jako `repair` jednostkę dopisującą testy, wyłączy kontrolę przyrostu. Weryfikator warstwy nadal czyta diff, a bramka końcowa uruchamia pełne `checks`.

<a id="orc-112"></a>

### ORC-112 — zawężenie jednostki rozstrzyga remis własności pliku (2026-10-19)

**Objaw (DEV-orc-082-application-pr1-auth-app).** juz-ide-api-1 TS-SEC-D0-BETA-HARDENING-001, `application:pr1-auth-app`: czerwień typecheck z plików późniejszych jednostek blokowała wcześniejszą (BLOCKED_BY_PRIOR) mimo odroczenia ORC-082. Obejście: `--overrides` z zawężonymi `dirs` per jednostka.

**Przyczyna.** Pod-warstwa z `units[]` dziedziczy gruby `dirs` warstwy bazowej (`application/`, ranga segmentu) obok wąskiego `scope.dirs` (ścieżka, ranga prefiksu). W `cmpScore` segment wygrywa z prefiksem niezależnie od długości, więc plik jednostki B remisował na `application/` ze WSZYSTKIMI jednostkami warstwy, także z bieżącą A. Remis z udziałem bieżącej warstwy nie odracza (ORC-098b).

**Zmiana.** `ownerLayersOf`: przy remisie zostają wyłącznie warstwy, których `scope.dirs` obejmują plik (`layerMatchScore(..., onlyScope)`). Gdy żadna nie obejmuje, zachowanie jak dotąd. Remisy z ORC-108 (`tests: true` w obrębie rangi segmentu) i ORC-098b (dwie jednostki z tym samym plikiem w zakresie) nie zmieniają się: pierwsze rozstrzyga `cmpScore`, drugie dalej remisuje.

**Ryzyko.** Plik objęty zawężeniem jednostki wcześniejszej i jednocześnie leżący w katalogu późniejszej, bez zawężenia, trafia teraz do wcześniejszej. To zgodne z deklaracją analizy.

<a id="orc-113"></a>

### ORC-113 — `create_when` jest regexem, nie opisem (2026-10-20)

**Objaw (DEV-orc-020).** juz-ide-blog BLOG-GUIDES-001 (`wf_2c9d353e-1e6`): wszystkie warstwy `optional` z bloku `astro-content` dostały `createWhenHits=false` i zostały pominięte, a bramka końcowa oceniła puste drzewo (NO_GO). Obejście: `--overrides createWhenHits`.

**Przyczyna.** Od 2026-09-15 `prepare` kompiluje `create_when` jako `new RegExp(…, 'i')` po haystacku (wartości frontmattera + treść taska i analizy). README bloków, schemat i trzy bloki opisywały pole jako zdanie ("task zmienia kod strony: …"), które nie trafia w żaden tekst. Ten sam skutek miał `api-surface` w `library-layers`.

**Zmiana.** `astro-content` (`site`, `content`) i `library-layers` (`api-surface`) przepisane na regex; README bloków i schemat opisują kontrakt; `prepare` ostrzega, gdy `create_when` ma ≥3 słowa i nie ma `|` ani `\`.

**Poza zakresem.** `clean-arch` (`application`) warunkuje warstwę polem strukturalnym (`decisions[].application_layer == true`), którego regex po haystacku nie wyrazi; ostrzeżenie go teraz wskaże, treść warunku wymaga decyzji autora bloku.

**Ryzyko.** Regex jest szeroki z założenia: zadanie wspominające "stronę" uruchomi warstwę `site` bez zmiany kodu strony. Koszt to jeden przebieg implementera, który nie ma czego zmieniać; `layers_skip` w analizie to wyłącza.

<a id="orc-114"></a>

### ORC-114 — skrypt silnika emitowany poza repo (2026-10-20)

**Objaw (DEV-orc-065).** juz-ide-blog BLOG-GUIDES-001 (`wf_29c827ad-247`): `--emit-script .claude/run-state/{TASK-ID}.workflow.mjs` w repo z `eslint .` w korzeniu. Flat config nie ignoruje `.claude/`, więc wyemitowany skrypt (top-level `return`) był linitowany jak kod projektu: „Parsing error: return outside of function", czerwona sonda lint i bramka końcowa. Obejście: emisja do katalogu poza repo.

**Przyczyna.** Krok 2 komendy kazał emitować do `.claude/run-state/`. ESLint (flat config) pomija tylko `.git/` i `node_modules/`; `.gitignore` go nie obchodzi. Dopisanie `ignores` w każdym projekcie nie skaluje się i koliduje z hookiem `config-protection`.

**Zmiana.** Krok 2 wskazuje katalog scratchpad sesji (poza repo). Znacznik `orchestrating.json` i raport zostają w `.claude/run-state/`, bo czytają je hooki. Nic poza komendą nie odwołuje się do ścieżki skryptu.

**Ryzyko.** Katalog scratchpad jest per sesja, więc wznowienie w nowej sesji emituje skrypt od nowa (to samo wywołanie `prepare`).

<a id="orc-115"></a>

### ORC-115 — reverify nie mierzy przyrostu testów od nowa (2026-10-20)

**Objaw (DEV-orc-035-presentation).** juz-ide-mobile-app DS012-BROKEN-LINKS-ENDPOINTS-BUGFIX-001 (`wf_16b276bc-363`), `presentation`: po GO weryfikatora z `unverified_scope` pętla przechodziła w `reverify`, sonda (`presentation-checks-3`) zwracała `newTestBlocks: 0` (poprzednia próba: 9), bramka ORC-035 kończyła warstwę ESCALATE_AND_HALT `cause: code`. Obejście: `--overrides layers.presentation.tests=false`.

**Przyczyna.** `reverify` ustawia tryb `verify-existing`: implementer nie wywołuje się wcale, a kod pochodzi z próby, która tę bramkę już przeszła (do weryfikatora dochodzi się dopiero po niej). Ponowny pomiar na nietkniętym drzewie jest redundantny i mylący.

**Zmiana.** `deltaGateFails(layer, probe, files, mode)` zwraca `null` dla `mode === 'verify-existing'`. Pozostałe tryby bez zmian.

**Ryzyko.** `verify-existing` używane też po zamilknięciu implementera (zmienione pliki są w drzewie, ale nie przeszły bramki przyrostu). Tam przyrost nadal nie jest mierzony; to dotychczasowa luka, weryfikator czyta diff, a bramka końcowa uruchamia pełne `checks`.



<a id="orc-116"></a>

### ORC-116 — sonda bramki końcowej pomijająca zadeklarowaną kontrolę trafia do raportu (2026-10-20)

**Objaw (DEV-agent_note-sonda-bramki-koncowej-zwroci-a-typecheck-skipped).** ai-gateway TS-AIG-094 (`wf_671169fb-f18`), `final-gate`: sonda zwróciła `typecheck: skipped`, ręczny `pnpm typecheck` był czerwony (TS2578 w `src/usage/budget-guard.test.ts`), a bramka dała GO.

**Przyczyna.** ORC-085 ostrzega o „ślepej sondzie" tylko dla warstw (wszystko `skipped`). Bramka końcowa nie miała odpowiednika: `skipped` jednego pola, gdy `checks.finalGate` deklaruje taką kontrolę, nie zostawiał śladu.

**Zmiana.** `finalProbeSkippedFields(finalChecks, probe)` wskazuje pola `typecheck`/`tests`/`lint`, które sonda pominęła mimo zadeklarowanej kontroli o pasującej nazwie; silnik dopisuje ostrzeżenie do `report.warnings`. Werdykt bramki nie zmienia się.

**Poza zakresem.** Przyczyna samego `skipped` (np. `typecheck:scripts` lub niedopasowana nazwa skryptu w pakiecie) leży w `checks` projektu; ostrzeżenie ją tylko ujawnia. Gdyby miało blokować, wymagałoby decyzji, czy `skipped` ma znaczyć NO_GO.

<a id="orc-117"></a>

### ORC-117 — drobne ustalenia z rundy `GO` + `unverified_scope` nie przepadają przed `reverify` (2026-10-20)

**Claim:** metric=retryCost direction=down threshold=0.2 engine=57f8f64 process=orchestrate

**Objaw.** aegis-flow TS-017, warstwa `engine` (run `wf_6cd40ef0-6b9`, zgłoszenie `DEV-orc-074-engine`). W rundzie 2 weryfikator dał `GO` z `unverified_scope` i wpisał bug czytnika (TypeError dla nie-str event) do `minor_findings`. W rundzie 3 ten sam bug wrócił jako HIGH/NO_GO, a warstwa wyczerpała 3 próby na jednej linii poprawki.

**Przyczyna.** ORC-074 kieruje `GO` z `unverified_scope` w `reverify` (implementer pominięty). Przejście naprawcze drobnych ustaleń (ORC-091) żyło wyłącznie w gałęzi `decision.next === 'go'`, więc w gałęzi `reverify` `minor_findings` nikt nie czytał. Kod nie był poprawiany, a weryfikator przy kolejnej weryfikacji słusznie podnosił to samo ustalenie wyżej.

**Zmiana.** `minorPassBeforeReverify(verdict, autoFixMinor, minorPassDone, attempt, maxAttempts)` zwraca drobne ustalenia do naprawy przed `reverify` (pusta lista, gdy `autoFixMinor === false`, przejście już było albo to ostatnia próba; w odróżnieniu od ORC-091 nie trzeba zapasu 2 prób, bo przejście zastępuje próbę `reverify`, a jego weryfikacja domyka też `unverified_scope`). Gałąź `reverify` w pętli warstwy uruchamia wtedy jedno przejście naprawcze (`mode = 'implement'`, `cleanupNext`), a kolejna runda przechodzi zwykłą sondę i weryfikację, która domyka też `unverified_scope`. Limit jednego przejścia na warstwę (`minorPassDone`) zostaje wspólny z ORC-091.

**Poza zakresem.** Druga uwaga ze zgłoszenia, że weryfikator warstwy kodu liczy brak testów jako lukę zakresu (testy należą do jednostki `testing`), jest zamierzona przy podziale na jednostki (`unverified_scope` jest wtedy w raporcie jako luka, nie blokada).

<a id="orc-118"></a>

### ORC-118 — sonda z samymi komendami dosłownymi nie dziedziczy reguły o `package.json` (2026-10-21)

**Objaw.** aegis-flow TS-004 (run `wf_b7eccac7-82d`, zgłoszenia `DEV-orc-085-api`, `DEV-orc-085-engine`). Warstwa `api` ma `checks: ["make typecheck", "make lint"]`, a sonda zwróciła oba pola jako `skipped` (ostrzeżenie ORC-085 o ślepej sondzie). `make typecheck` i `make lint` działają lokalnie.

**Przyczyna (prawdopodobna, bez dziennika przebiegu).** Prompt sondy kończył się zawsze linią „Skryptu nie ma w package.json → zwróć skipped". Dla komend dosłownych (ORC-088, wpis ze spacją) ta linia nie ma sensu, a w projekcie Pythona bez `package.json` sonda mogła ją odczytać jako instrukcję pominięcia.

**Zmiana.** W `buildProbePrompt` stała `allLiteral`: gdy wszystkie `checks` warstwy to komendy dosłowne, linia o `package.json` nie jest dodawana. Przy dowolnej komendzie dosłownej prompt dostaje regułę: `skipped` tylko gdy samej komendy nie ma (`No rule to make target`, `command not found`, EXIT 127); istniejąca komenda z niezerowym EXIT to `fail`, nigdy `skipped`. Warstwy z samymi nazwami skryptów npm zostają bez zmian.

**Poza zakresem.** `tests skipped` w warstwie `engine` (druga notatka) jest zamierzone: warstwa nie ma `tests:true`, a testy należą do jednostki `testing`. Jeśli ślepa sonda wróci po tej zmianie, trzeba zajrzeć w dziennik przebiegu (sama linia mogła nie być przyczyną).

### ORC-119 — kanon dociera do bramki końcowej (2026-10-21)

**Objaw.** juz-ide-api-2: blok `governance` podpinał kanon wyłącznie do panelu `/analyze`.
`code-quality-verifier` i `security-e2e-verifier` (`final_gate`) nie dostawały ani `canon_inject`,
ani decyzji cytowanych w `strategy_ref` taska, więc implementacja mogła złamać inwariant
zatwierdzony w analizie i żadna bramka tego nie widziała.

**Zmiana.** `orchestrate-prepare` (`scripts/lib/canon-inject.mjs`) składa `canon`: pliki
`canon_inject` oraz dokumenty z `strategy_ref`/`canon_ref` (frontmatter taska i artefaktu
analizy), rozwiązane do ścieżek — id typu `BDR-090` po korpusie rozwijanym na żywo, potem po
`docs/`; granica id jest twarda (`BDR-09` ≠ `BDR-090`), `ADR-0104` pasuje też do `0104-*.md`. Wartość
z tekstem wolnym (`'BDR-076, BDR-077 (opis); decyzja …'`) jest tokenizowana: ścieżki `*.md` i
ścisłe id; id bez pliku to tylko ostrzeżenie (bywa numerem innego zadania). Kotwica `plik.md#2`
wkleja SEKCJĘ (nagłówek `## 2.` do następnego tej samej rangi), nie cały dokument — `KANON.md#2` to
2 KB zamiast 39 KB. Treść pod limitem (20 KB na wpis, 60 KB razem); powyżej tylko ścieżka i
ostrzeżenie. Wykryte przy próbie na danych api-2 (127 zadań z `strategy_ref`), nie na fixturach. `buildFinalGatePrompt`
dokłada sekcję „ZGODNOŚĆ Z KANONEM”: naruszenie inwariantu to VETO (`NO_GO`) z cytatem
`plik:linia kodu — punkt kanonu`; nierozwiązane odniesienia są pomijane (prawdziwe `strategy_ref` miesza kanon z odwołaniami do wzorców i reguł). Bez bloku
`governance` w kompozycji `canon.active` jest `false` i prompt jest bez zmian.

**Poza zakresem.** Weryfikator warstwy (`code-quality-verifier`) kanonu nie dostaje — inwarianty
produktowe oceniamy raz, na całości zmiany, żeby nie płacić za nie w każdej iteracji pętli.

<a id="orc-120"></a>

### ORC-120 — `build` w `checks.finalGate` liczy się jak `typecheck`, a sonda nie oddaje `skipped` za brak czasu (2026-10-22)

**Objaw (DEV-orc-116-final-gate).** juz-ide-blog BLOG-HOWTO-001, `final-gate` (`wf_fa3ceca1-1b7`): `checks.finalGate: ["build"]`, sonda zwróciła `skipped`, bramka dała `NO_GO` `machine` wyłącznie z `unverified_scope` (zero własnych naruszeń), a ręczny `npm run build` kończył się EXIT:0.

**Przyczyna (prawdopodobna, bez dziennika przebiegu).** Skrypt `build` w juz-ide-blog to `check-screens && astro check && astro build && pagefind && cp`, czyli minuty pracy, a domyślny timeout Basha to 2 minuty; ucięte polecenie sonda mogła zgłosić jako `skipped`. Pewna jest luka w ORC-116: `finalProbeSkippedFields` rozpoznawał tylko nazwy z `typecheck|tsc`, `test`, `lint`, a prompt sondy mapuje `build` na pole `typecheck`, więc `skipped` przy samym `build` nie zostawiał żadnego ostrzeżenia w raporcie.

**Zmiana.** (1) `finalProbeSkippedFields`: wzorzec dla `typecheck` obejmuje też `build`. (2) `buildProbePrompt`: polecenie wołać Bash z `timeout: 600000`; przekroczenie czasu albo brak wyniku to `fail` z opisem w `tail`, nie `skipped`. Werdykt bramki bez zmian.

**Poza zakresem.** Wcześniejsza bramka (`wf_cac36de4-1c6`) dała `typecheck: fail` przy `astro check` bez błędów; realna przyczyna to `astro build` (glob `public/*` czytał `public/_headers` jako JS) i leży w projekcie, nie w silniku. Jeśli `skipped` przy `build` wróci mimo timeoutu, trzeba sprawdzić dziennik przebiegu.

<a id="orc-121"></a>

### ORC-121 — bramka końcowa: `final_checks` z analizy, lint w sondzie po naprawie, uczciwy prompt rundy 2 (2026-10-22)

**Objaw (DEV-orc-098, 2 wystąpienia).** marketing-hub TS-MH-022. (1) `wf_a6682904-bd3`: sonda bramki końcowej uruchomiła typecheck, lint, test, format, `validate:br` i build, ale nie `test:l3` ani skryptów taska `test:gateway`/`test:harness`, których wymagała decyzja D3 po zmianie `vitest-e2e.config.ts`; weryfikator odpalał je z własnego budżetu. (2) `wf_a9e9656e-280`: `NO_GO` `machine` bez naruszeń własnych. Runda naprawcza (przeniesienie `authorization-fixtures` do `test/shared`) wniosła 28 błędów `import/order` i 5 plików bez prettiera, a poprawki 5 i 6 (KANBAN, TM §8) leżały poza `dirs` każdej jednostki i nie zostały wykonane, choć prompt rundy 2 podał je jako poprawione.

**Przyczyna.** (1) Lista checks bramki to `final_gate.checks` z bloków plus checks uruchomionych warstw; analiza nie miała jak dopisać obowiązku wynikającego z decyzji. (2a) Sonda po naprawie w `repairFinalFindings` sprawdzała tylko `typecheck` i `tests`, więc czerwony `lint` nie unieważniał naprawy. (2b) Implementer pomija pozycje spoza zakresu swojej warstwy i opisuje je w `deviation_note`, ale `roundExtra` zawsze twierdził „implementer poprawił": ustalenie pominięte po cichu znikało z oczu weryfikatora rundy 2.

**Zmiana.** (1) Frontmatter analizy: `final_checks: [..]`, dołączane (bez duplikatów) do `checks.finalGate`; bramka `prepare` wymaga listy niepustych napisów. (2a) Sonda po naprawie liczy `lint: fail` jak czerwień (`ok = false`, ostrzeżenie z polem lint). (2b) `finalRoundExtra(items, skipped)` składa prompt rundy 2; `deviation_note` implementerów trafiają do `report.finalFix.skipped` i do promptu jako „IMPLEMENTER POMINĄŁ część pozycji … NIE są poprawione".

**Poza zakresem.** Przeniesienie pliku z importerami poza zakresem to błąd zakresu w analizie, nie silnika: ANL-038 mówi teraz, że decyzja przenosząca/usuwająca eksport wymaga w `dirs` jednostki także importerów. Poprawki w KANBAN/TM (dokumenty taska) nie należą do żadnej warstwy kodu i nadal robi je człowiek.

<a id="orc-122"></a>

### ORC-122 — karta z tagami spoza przestrzeni uruchamianych warstw nie wchodzi do doboru (2026-10-22)

**Objaw (DEV-anz-pattern-mismatch-web).** marketing-hub TS-MH-026, task czysto web: dobór dał 7 kart API (repository, controller-schema, zod-schema-validation, named-policy, domain-errors, conventions, logger) z półki `always` i trafień keywordów (schema/endpoint/uprawnien); analiza odrzuciła je wszystkie w `patterns_exclude`. Blok `refine-spa` celowo nie ma własnej półki `always`, więc zadanie web dziedziczy półkę z `nestjs` i `ddd/core`.

**Zmiana.** `orchestrate-prepare` po rozwiązaniu warstw liczy przestrzenie nazw tagów uruchamianych warstw (`api:domain` → `api`, `web:ui` → `web`). Karta pochodząca z `always` lub triggera odpada, gdy jej tagi (linia `**Tags**:`) leżą wyłącznie w przestrzeniach spoza tego zbioru. Zostają: karta bez tagów, z jakimkolwiek `any:*`, wskazana wprost w `patterns[]` analizy oraz każda, gdy żadna uruchamiana warstwa nie ma tagów. Odpadnięcie daje ostrzeżenie `wzorce pominięte: …`. `patterns_exclude` działa jak dotąd, na wpisach ręcznych.

**Poza zakresem.** Wzorce warstwowe (`layer_contributions`) nie są filtrowane: wchodzą przez warstwę, która je wnosi.

<a id="orc-123"></a>

### ORC-123 — NO_GO wymuszone lukami podaje stan sondy, a udana naprawa ocenia luki od nowa (2026-10-22)

**Objaw (DEV-no_go-unverified-scope, otwarty ponownie, 2 nowe wystąpienia).** grant-flow TS-UI-009 (`wf_dbfdcd1a-768`) i marketing-hub TS-MH-026 (`wf_5fc73b06-5a8`): bramka końcowa dała GO, zero naruszeń, a przebieg i tak skończył jako `NO_GO` `cause: machine`, bo jedyne ustalenia to `unverified_scope` (przeglądarka, baseline'y wizualne, iam/Caddy, testy po stronie API, niepodpisany TM). To dokładnie przypadek, który ORC-098 miało obniżać do GO z lukami.

**Przyczyna (częściowo hipoteza).** ORC-098 obniża luki tylko przy zielonym dowodzie sondy silnika (`typecheck` albo `tests` = pass, nic nie fail). Raport nie zawierał wyniku sondy, więc nie da się ustalić, która gałąź zadziałała. W marketing-hub TS-MH-026 znamy przebieg: runda naprawcza poprawiła prettiera w 7 plikach (czyli `format:check`/`lint:check` z `checks.finalGate` były czerwone w chwili sondy), po czym werdykt został na sondzie sprzed naprawy. Dla grant-flow brak dziennika przebiegu, więc przyczyna sondy nie jest potwierdzona.

**Zmiana.** (1) `report.finalProbe` i komunikat naruszenia „GO z niezweryfikowanym zakresem" zawierają stan sondy (`finalProbeSummary`: `typecheck=…, tests=…, lint=… (zielona | brak zielonego dowodu)`), więc następny raport mówi, czemu luki nie zostały obniżone. (2) Gdy bramka dała GO bez naruszeń (`forcedGaps`), runda naprawcza przeszła, a nie było ustaleń blokujących, sonda bramki końcowej biegnie jeszcze raz (`final-checks-after-fix`, `report.finalProbeAfterFix`); przy zielonym dowodzie ta sama ocena co w ORC-098 daje GO z lukami. Czerwona albo ślepa ponowna sonda zostawia halt i ostrzeżenie.

**Poza zakresem.** Jeśli stan sondy w kolejnym raporcie pokaże `zielona`, a halt się powtórzy, przyczyna leży gdzie indziej (filtry `filterKnownLayerGaps`/`filterAdjudicatedByDecision` albo pusty wynik bramki) i rekord trzeba otworzyć z tym dowodem.

<a id="orc-124"></a>

### ORC-124 — pliki brudne przed startem są chronione w promptach (2026-10-23)

**Objaw (DEV-orc-041-implementation-core-gate).** ai-os-bot BOT-041, `wf_88100bcf-827`, warstwa `implementation:core-gate`: `src/core/llm/models.ts` miał niezatwierdzoną zmianę właściciela sprzed przebiegu (`dirtyAtStart`). Sonda diffu i weryfikator uznały go za zmianę implementera, weryfikator dał NO_GO z poleceniem `git checkout`, a implementer cofnął plik do HEAD. Pracę właściciela przywrócono ręcznie z głównej sesji.

**Przyczyna.** `dirtyAtStart` trafiał tylko do bramki końcowej i do stagingu (ORC-090). Prompty weryfikatora i implementera warstwy go nie znały, a sonda po cichej śmierci oraz bramka „kod istnieje" liczyły plik brudny jak pracę warstwy. Zakaz cofania z ORC-041 nie wystarczył: polecenie cofnięcia przyszło w liście naruszeń od weryfikatora.

**Zmiana.** `dirtyBlock(a, role)`: lista (do 40 plików) w prompcie weryfikatora z zakazem oceniania ich i zalecania `git checkout`/`restore`/`reset`, w prompcie implementera z zakazem edycji i cofania oraz z poleceniem pominięcia takiej pozycji w `deviation_note`. Sonda po cichej śmierci i bramka „kod istnieje" pomijają pliki brudne przed startem, chyba że implementer sam je zgłosił w `changed_files`.

**Poza zakresem.** Plik brudny przed startem, który implementer legalnie zmienił, a nie zgłosił, nie zostanie policzony w bramce „kod istnieje". Odcisk treści pliku sprzed startu rozstrzygałby to dokładnie, ale wymaga zapisu stanu przed przebiegiem.

<a id="orc-125"></a>

### ORC-125 — ścieżka względna i bezwzględna to jeden plik (2026-10-23)

**Objaw (DEV-orc-067).** ai-os-bot BOT-041: raport silnika twierdził „63 pliki", a `git diff --cached` po przebiegu pokazywał 0 (nowe pliki tylko jako `git add -N` z sond). Lista zawierała zdublowane ścieżki bezwzględne. Krok 4 (`git add`, potem `git status`, ORC-067) naprawił stan ręcznie, jak zaprojektowano.

**Zmiana.** `finalFileList` usuwa ścieżkę bezwzględną, jeśli jej względny odpowiednik jest na liście. Rozbieżność „raport kontra indeks" zostaje po stronie kroku 4, bo silnik sam niczego nie stage'uje.

<a id="orc-126"></a>

### ORC-126 — odroczona czerwień jest dowodem dla GO_WITH_GAPS (2026-10-23)

**Objaw (DEV-orc-084-domain-u1-domain).** marketing-hub TS-MH-027, `domain:u1-domain`, dwa przebiegi (budżet verify 15 i 40): GO bez naruszeń, ale z `unverified_scope` (2–3 specyfikacje), po trzech próbach halt. Typecheck czerwony wyłącznie przez TS2322 w `application/.../transition-to-scheduled/handler.ts` (późniejsza jednostka).

**Przyczyna (wniosek z kodu, bez dziennika przebiegu).** ORC-082 odracza taką czerwień (`typecheck: 'deferred'`), ale `probeHasGreenEvidence` uznawało za dowód wyłącznie `pass`. Warstwa domenowa z `checks: [typecheck:api, lint:check:api]` ma `tests: skipped`, więc po odroczeniu nie zostawał żaden `pass` i `layerGapsAcceptable` odrzucało GO_WITH_GAPS. Komentarz przy `layerGapsAcceptable` już mówił „pass|skipped|deferred".

**Zmiana.** `deferred` w `typecheck` lub `tests` liczy się jak dowód zielonej sondy (własne pliki warstwy przeszły kontrolę). Czerwone testy i ślepa sonda nadal go nie dają.

<a id="orc-127"></a>

### ORC-127 — plik wspólny jednostek nie jest luką jednostki (2026-10-23)

**Objaw (DEV-halt-unverified-scope, 2. wystąpienie).** juz-ide-api-1 TS-SEC-D0-FOLLOWUPS-001, `infrastructure:retry-const`: weryfikator dał GO z `unverified_scope = auth-error.mapper.ts` (1099 linii, wspólny z wcześniejszymi jednostkami, diff względem HEAD zawiera hunki innych warstw), 3 próby, `ESCALATE_AND_HALT` `machine`. Obejście: `--overrides` zawężające ocenę do hunków jednostki.

**Zmiana.** `scopeBlock` dla jednostek (`id` zawiera `:`) dodaje akapit: plik może zawierać zmiany innych jednostek, oceniaj i zmieniaj wyłącznie fragmenty wynikające z powodu jednostki, nie wpisuj pliku do `unverified_scope` z tego powodu.

<a id="orc-128"></a>

### ORC-128 — decyzje wskazujące pliki bez właściciela (2026-10-23)

**Objaw (agent_note, juz-ide-api-1).** TS-SEC-D0-FOLLOWUPS-001, `application:sessions-svc`: pliki wymagane przez decyzje (D13: `validate-session/handler.ts`, `security.config.ts`; D4: stała Retry-After w guardzie i mapperze) nie miały właściciela w analizie. Wyszło to dopiero z bramki końcowej i weryfikatorów, kosztem 2 dodatkowych przebiegów.

**Zmiana.** `orchestrate-prepare` wyciąga z `choice` i `rationale` decyzji ścieżki plików kodu (`.ts/.tsx/.js/.py/.dart/.sql/…`), które istnieją w repo (pomija `docs/` i `project-orchestration/`), i ostrzega o tych, których nie obejmuje `dirs` ani `layers_scope` żadnej uruchamianej warstwy lub jednostki. Tylko ostrzeżenie: decyzja może celowo wskazywać plik, którego task nie zmienia.

**Poza zakresem.** Ścieżki podane bez prefiksu pakietu (`validate-session/handler.ts`) nie istnieją względem korzenia repo i nie są wykrywane.

<a id="orc-129"></a>

### ORC-129 — task bez uruchamianych warstw (2026-10-23)

**Objaw (DEV-anz-layer-mismatch, 6. wystąpienie).** aegis-flow TS-001 jest zadaniem wyłącznie dokumentacyjnym: wszystkie 6 warstw trafiło do `layers_skip`, a silnik zostałby z samą bramką końcową.

**Zmiana.** `prepare` ostrzega, gdy żadna warstwa nie jest uruchamiana: task bez zmian w kodzie nie ma czego wykonać w `/orchestrate`. Bramka nie odmawia startu, bo analiza może świadomie zostawić samą bramkę końcową.

<a id="orc-130"></a>

### ORC-130 — brudne drzewo z pracą samego taska (2026-10-23)

**Objaw (agent_note, juz-ide-api-2).** TS-GEO-HOME-POINT-001, warstwa `testing`: cała niezatwierdzona praca taska (209 plików) trafiła do `dirtyAtStart`, więc po ORC-124 weryfikatorzy dostaliby polecenie „nie oceniaj", a `stageableFiles` pominąłby te pliki. Agent uznał, że `--overrides` nie ma klucza dla `dirtyAtStart`, i wyzerował listę w wyemitowanym skrypcie.

**Przyczyna.** Klucz istnieje (`dirtyAtStart` jest polem wyjścia `prepare`, więc `{"dirtyAtStart": []}` przechodzi), ale nic o tym nie mówiło. ORC-124 zakłada, że brudne pliki są cudze. Silnik nie odróżni tego od pracy taska zrobionej wcześniej w drzewie (wznowienie, ręczne warstwy).

**Zmiana.** `prepare` ostrzega przy ≥ 20 brudnych plikach albo przy brudnym drzewie ze wznowieniem (`layers_done`): mówi, że silnik uzna je za cudzą pracę, i podaje obejście `--overrides {"dirtyAtStart": []}`. Nagłówek skryptu dokumentuje ten klucz. Bez automatu, bo zgadywanie własności wróciłoby do błędu z ORC-090/124.

<a id="orc-131"></a>

### ORC-131 — pomiar przyrostu 0 po dodatnim i warstwy z layers_done w rundzie naprawczej (2026-10-24)

**Objaw (DEV-orc-035-testing i agent_note, juz-ide-api TS-SEC-SP-LOCATION-001, run `wf_04685e97-c0f`).** (a) Bramka przyrostu testów (ORC-035) dała fałszywy `ESCALATE_AND_HALT` po przejściu naprawczym, które tylko zmieniało nazwy i asercje (0 nowych bloków), choć ta sama warstwa dodała 111 bloków, a weryfikator dał GO. Obejście: `layers.testing.tests=false`. (b) Runda naprawcza po bramce końcowej poszła wyłącznie do warstwy `testing` (zakaz zmian kodu produkcyjnego): 5 z 6 ustaleń w plikach `application`, `discovery`, `config` i `infrastructure` wróciło bez zmian.

**Przyczyna.** (a) `deltaGateFails` ufa jednemu pomiarowi sondy. Zero po wcześniejszym dodatnim pomiarze tej warstwy to sprzeczność (praca zacommitowana między próbami albo błąd sondy), nie brak testów. Wniosek z kodu, bez dziennika przebiegu. (b) `repairFinalFindings` brało kandydatów z `plan` tylko z `run: true`. Warstwy zamknięte w poprzednim przebiegu (`layers_done`) nie były właścicielami żadnej ścieżki, więc `groupFindingsByLayer` wszystko kierowało do fallbacku.

**Zmiana.** `deltaGateFails(…, seenBlocks)`: bramka nie wyzwala się, gdy wcześniejsza próba tej warstwy w przebiegu zmierzyła przyrost > 0 (`blocksSeen` w pętli prób). Kandydaci rundy naprawczej to warstwy uruchamiane oraz warstwy z `layers_done`.

<a id="orc-132"></a>

### ORC-132 — baseline brudnych plików przy ponownym prepare (2026-10-24)

**Objaw (DEV-orc-084-domain-u1-domain, 2. wystąpienie, marketing-hub TS-MH-027).** `domain:u1-domain` zatrzymało się trzeci raz po wznowieniach z `--overrides`. Implementer odnotował, że pliki domenowe były brudne przed startem (ORC-042) po ponownym `prepare`, więc `dirtyAtStart` z wcześniejszych prób mógł zaburzyć zakres. To ta sama klasa co ORC-130, tyle że przy kilku plikach ostrzeżenie o liczbie się nie wyzwala.

**Zmiana.** `orchestrate-prepare` zapisuje przy pierwszym uruchomieniu `<projekt>/.claude/run-state/<TASK>.dirty-baseline.json` (`baseSha`, `dirty`, `at`). Kolejny `prepare` na tym samym `baseSha`, nie starszy niż 7 dni, liczy jako cudze (`dirtyAtStart`) tylko pliki brudne już w baseline i ostrzega, ile plików uznał za pracę poprzednich prób. Nowy HEAD (commit) albo usunięcie pliku zaczyna liczenie od nowa, ręczny `--overrides {"dirtyAtStart": [...]}` nadal wygrywa. Ścieżki `.claude/run-state/` nie są liczone jako brudne. Kompromis: edycja właściciela między dwiema próbami tego samego taska na tym samym HEAD zostanie uznana za pracę taska.

<a id="orc-133"></a>

### ORC-133 — „brak zmian” przy pracy warstwy już w drzewie (2026-10-24)

**Claim:** metric=DEV-orc-062-application-center-resolution direction=down threshold=0.5 engine=d29db4b process=orchestrate

**Objaw (DEV-orc-062-application-center-resolution, juz-ide-api-3 TS-GROUP-REACH-CENTER-001).** Po halcie praca warstwy `application:center-resolution` leżała już w drzewie, więc implementer zgłosił „brak zmian”. Gałąź no-op wywołała weryfikatora bez sondy (`probe=null`), a w 3. próbie skończyła ESCALATE cause=machine. ORC-084, ORC-100 i ORC-126 wymagają sondy, więc nie wykonały się ani razu.

**Zmiana.** Przed weryfikacją no-op silnik mierzy drzewo (`buildTreeProbePrompt`). `noopExistingWork` zostawia pliki w zakresie warstwy, które nie były brudne przed startem (ORC-124) i nie są pracą warstw zamkniętych w tym przebiegu. Gdy coś zostanie, warstwa wchodzi w `verify-existing` (jak po cichej śmierci implementera): bramka, sonda, weryfikator. Czerwona sonda nadal idzie ścieżką BLOCKED_BY_PRIOR. Koszt: jedna tania sonda drzewa na każde twierdzenie „brak zmian”.

<a id="orc-134"></a>

### ORC-134 — awaria sondy (brak pamięci) to nie czerwień kodu (2026-10-24)

**Claim:** metric=DEV-orc-062-domain direction=down threshold=0.5 engine=d29db4b process=orchestrate

**Objaw (DEV-orc-062-domain, 2. wystąpienie, juz-ide-api-4 TS-MAP-MARKER-PRIVACY-001).** `npm run typecheck` (`tsc --noEmit` na całym repo) kończył się EXIT 134 (heap ~4 GB) bez żadnego `error TS`. Silnik traktował to jak czerwoną sondę, implementer słusznie raportował brak zmian, a warstwa `domain` dostała BLOCKED_BY_PRIOR.

**Zmiana.** Prompt sondy każe zacząć `tail` od `EXIT:<kod>` przy kodzie 134/137 albo „heap out of memory”. `probeCrashed` rozpoznaje to po `tail` (i braku `tsErrors`/`testFailFiles`) i kończy warstwę od razu jako ESCALATE_AND_HALT cause=machine, z podpowiedzią o `NODE_OPTIONS=--max-old-space-size=…` w `checks` przez `--overrides`. Retry implementera nie ma czego naprawiać.

### ORC-135 — usuwanie plików przez implementera bez Bash (2026-10-24)

**Claim:** metric=DEV-orc-087-domain direction=down threshold=0.5 engine=cbe74d7 process=orchestrate

**Objaw (DEV-orc-087-domain, DEV-orc-062-application, 4 wystąpienia w 3 projektach).** `domain-application-implementer` ma `disallowedTools: Bash` (czystość domeny), więc nie mógł usunąć pliku. W juz-ide-api-1 (TS-SEC-BLOCK-CACHE-001) zostawiał tombstone `export {}`, a pusty spec dawał „No test suite found" i czerwone testy do czasu ręcznego `git rm`. W juz-ide-api-2 (TS-SEC-MAP-GROUP-PIN-001) twierdził „brak zmian", więc ORC-062 zatrzymywał przebieg przez BLOCKED_BY_PRIOR.

**Zmiana.** Wybrana hipoteza 2 z taska: wynik implementera ma pole `deleted_files`, a usuwa je krok mechaniczny silnika (agent z Bash, jak sonda drzewa): `git rm -q -f --ignore-unmatch` plus `rm -f` dla pliku nieśledzonego. `deletionPlan` przepuszcza wyłącznie ścieżki w zakresie warstwy; odrzuca bezwzględne, z `..`, ze spacją albo metaznakiem powłoki oraz brudne przed startem (ORC-124). Odrzucone i nieusunięte ścieżki trafiają do `report.warnings`. Usunięte pliki weryfikator i bramka końcowa dostają jako osobną listę, a `stageableFiles` pomija je w `git add` (usunięcie jest już w indeksie, a `git add` usuniętej ścieżki przerywa całą listę). Warstwa złożona z samych usunięć przechodzi bramkę „kod istnieje". Prompt implementera zakazuje tombstone.

**Odrzucone.** Hipoteza 1 (wąski `Bash(git rm:*)` w agencie) zależy od tego, czy `tools` wspiera wzorce poleceń, i zmienia agenta współdzielonego między projektami. Hipoteza 3 (wykrywanie tombstone w drzewie) zgaduje intencję.

### ORC-136 — karty reguł zgodne ze stosem projektu (2026-10-24)

**Claim:** metric=DEV-orc-044-implementation direction=down threshold=0.5 engine=11de3f4 process=orchestrate

**Objaw (TASK-ORCH-CARDS-STACK-MISMATCH-001, 13 rekordów, 6 projektów).** Blok `node` wstrzykiwał do każdego projektu Node/TS karty `conventions-pattern` (sufiksy DDD), `security-invariants-pattern` (`@Auth`, `@Public`) i `safe-error-propagation-pattern` (`BaseKyselyRepository`, mappery, guardian testy). Weryfikatory ai-os-bot, ai-gateway, iam i framework-polityczny zgłaszały je jako niestosowalne zamiast oceniać kod, a prompt rósł o karty bez wartości. Osobno: bramka końcowa dostawała karty warstwy z `layers_skip` (grant-flow TS-UI-007, marketing-hub TS-MH-019).

**Zmiana.** (1) `blocks/node.yml`: w `always` są teraz `security-invariants-pattern-plain` i `safe-error-propagation-pattern-plain` (pierwszy to uogólniony Fastify override, który iam napisał sobie sam, bo karty centralnej „nie da się odjąć"), `conventions-pattern` zniknął bez zamiennika. (2) `orchestrate-prepare` pomija `layerPatterns` warstwy z `layers_skip` i opcjonalnej bez trafienia `create_when`; `layers_done` zostaje, bo bramka końcowa ocenia całość zmiany. (3) Karta `logger-pattern_summary` dostała zakres: LOG1–3, LOG5–6, N1–N3 obowiązują przy tokenie `LOGGER_SERVICE`, projekt z nestjs-pino stosuje LOG4, N4, N5.

**Sprawdzone, bez zmiany.** Hipoteza 1: `patterns.remove` bloku lokalnego z `extends` zdejmuje kartę odziedziczoną już od 2026-10-10 (materialize-runtime), więc config projektów nie wymaga poprawki. Hipoteza 4: brak `_summary` karty projektowej ostrzega `orchestrate-prepare` z rozmiarem pełnego pliku.

### ORC-137 — tail sondy jako cytat, nie streszczenie (2026-10-25)

**Claim:** metric=DEV-orc-026 direction=down threshold=0.5 engine=0acca0b process=orchestrate

**Objaw (DEV-orc-026, marketing-hub TS-MH-010, run `wf_c1bc4f18-d4f`, warstwa `infrastructure:auth-switch`).** Eslint w formacie stylish wypisuje ścieżkę pliku w osobnej linii nad jego błędami. Sonda zwróciła w `tail` same linie błędów, a plik dopisała z własnego domysłu: błąd import/order trafił do `business-rule.decorator.ts`, choć należał do `permissions.guard.spec.ts`. Runda naprawcza nie mogła trafić w błąd, trzy próby przepadły i warstwa skończyła ESCALATE.

**Zmiana.** `buildProbePrompt` dostał `verbatimInstruction`: `tail` jest cytatem, linie kopiowane bez zmian, błędy lintu razem z linią nagłówkową pliku, bez zgadywania i bez ścieżek spoza logu. Instrukcja dotyczy też warstw bez `checks`, bo i one zwracają `tail`. Surowe pola `tsErrors` i `testFailFiles` (ORC-082, ORC-099) działały tak od początku; luka dotyczyła tylko lintu.

<a id="orc-138"></a>

### ORC-138 — `.env*` w zakresie jednostki to konflikt z regułą deny (2026-10-28)

**Claim:** metric=retryCost direction=down threshold=0.2 engine=f3e4b14 process=orchestrate

**Objaw (agent_note, ai-gateway TS-AIG-104, run `wf_451d6c4c-9a7`, `implementation:wiring`).** `.env.example` był w `dirs` jednostki wiring, a reguła deny na `.env*` blokuje agentom odczyt i zapis. Trzy próby kończyły NO_GO z tego samego powodu, a silnik zapisał `cause=code`, choć realnie był to konflikt zakresu z uprawnieniami.

**Przyczyna.** Dwie reguły silnika mówiły sprzeczne rzeczy. ANL-038 kazał dopisywać `.env.example` do `dirs` jako plik towarzyszący, a `audit-projects` (AUD-ENV-DENY) wymaga w każdym projekcie `Read(./.env)` i `Read(./.env.*)` w `permissions.deny`.

**Zmiana.** (1) ANL-038 nie wymienia już `.env.example` i mówi wprost, że plików `.env*` nie wpisuje się do zakresu, tylko zapisuje jako krok ręczny po przebiegu. (2) `warnBareMissingDirs` w `orchestrate-prepare.mjs` ostrzega o każdym wpisie `.env`, `.env.*` (także w podkatalogu) w `dirs` jednostki lub `layers_scope`. Tylko ostrzeżenie: projekt bez reguły deny mógłby ten plik edytować. Eval: `units-env-file-in-dirs-warns`.

**Poza zakresem.** `cause=code` przy NO_GO z odmowy uprawnień zostaje. Rozpoznanie odmowy po treści błędu agenta wymagałoby parsowania komunikatów narzędzi.

**Uwaga o claimie.** Odstępstwo z `agent_note` (ai-gateway TS-AIG-104) nie trafia do rollupów, więc claim na jego sygnaturze nic by nie pokazał; trzy próby NO_GO z tego samego powodu to koszt powtórek, stąd `retryCost`. `engine=` to commit reguły: po pierwszych przebiegach pod nowszym silnikiem podmienić go na pierwszy hash z rollupów, który zawiera `f3e4b14`.

<a id="orc-139"></a>

### ORC-139 — werdykt związany z hashem drzewa (2026-10-28)

**Claim:** metric=falseGo direction=down threshold=0.2 engine=a1e9480 process=orchestrate

**Objaw (TASK-GSTACK-ADOPT-001 A2; baza TASK-ORCH-FALSE-GO-001).** Ok. 12,6% przebiegów kończyło się fałszywym GO (51 z 406, dolna granica). Jedna z dróg: GO zapadało dla innego kodu niż ten, który szedł do stagingu. Weryfikator mógł edytować pliki, zmiana mogła wejść w trakcie oceny, albo ktoś edytował drzewo między końcem Workflow a `git add`. Silnik nie miał jak tego wykryć.

**Zmiana.** CORE dostał `treeHashCmd`, `treeHashExcludes`, `parseTreeHash` i `treeBinding` (stany fresh, stale, missing, unknown). Hash to `git write-tree` z tymczasowego indeksu po `git add -A -- .`; wykluczenia zdejmuje się z tego indeksu (`git ls-files … | git update-index --force-remove`), bo pathspec `:(exclude)` w `git add` kończy się błędem, gdy wykluczony katalog istnieje i jest w `.gitignore` (hash byłby zawsze pusty). Pomijane są artefakty silnika: run-state, dziennik pracy, telemetria, skrzynka odstępstw, plik analizy i taska. Pętla warstwy liczy hash przed i po weryfikatorze. GO z rozjazdem to ponowna weryfikacja bez implementera, a po wyczerpaniu prób ESCALATE_AND_HALT `machine`. Bramka końcowa robi jedną powtórkę pod nową etykietą (ORC-077), potem NO_GO `machine`. `report.treeHash.{verified,sealed}` trafia do kroku 4, który wywołuje `scripts/orchestrate-tree-hash.mjs --check` przed `git add`. Po odrzuconym GO prompt weryfikatora dostaje dopisek z numerem próby, bo cache kluczuje etykietą i promptem (ORC-077), a etykieta musi zostać zgodna z `final-gate-blame`. `report.treeHash` niesie `enabled`, `bound` i `unbound`, a `statusLine` ostrzega o werdyktach bez hasha. Brak hasha (sonda bez wyniku, artefakt sprzed ORC-139) to ostrzeżenie. Wyłączenie: `--overrides {"treeBinding": false}`.

**Odrzucone.** Pełna ponowna bramka po rundzie naprawczej ORC-091/123: znosi jej oszczędność, więc zmiana jest oznaczona `postGateChanges` i ostrzeżeniem. Hash przez `sha1sum` plików (jak odcisk ORC-103): pomija tryby plików i nie daje porównywalnego obiektu drzewa. Fail-closed przy braku wyniku sondy: halt z powodu zawodności Haiku, nie kodu. Hash przed sondą `checks`: testy i lint zapisują pliki, więc dawałby fałszywe stale w każdej próbie.

**Uzupełnienie (2026-10-29).** Wykluczenia hasha drzewa obejmują `.claude/agent-memory`. Weryfikator `security-e2e-verifier` zapisał pamięć w trakcie bramki końcowej (w juz-ide-api-2 i api-4 katalog jest śledzony w gicie), hash się zmienił, GO zostało unieważnione i bramka biegła drugi raz (juz-ide-api-2 TS-GROUPS-REACTION-COUNTS-001, `DEV-agent_note-pamiec-agenta-security-e2e-verifier-lezy-w-drzewie`). Pamięć agenta nie jest kodem, więc jej zmiana nie powinna unieważniać werdyktu. Eval `tree-hash-binding` ma ten katalog na liście `ENGINE_DIRS`.

### ORC-140 — reguły ciała pliku jako wbudowana kontrola sondy, ratchet względem SHA startu (2026-10-28)

**Claim:** metric=falseGo direction=down threshold=0.2 engine=fd0a122 process=orchestrate

**Objaw (juz-ide-api-1, TS-SEC-D0-BETA-HARDENING-001, 218 plików).** Audyt po przebiegu znalazł w ChangePasswordHandler 12 `throw`, z czego 4 dopisano w tym przebiegu, oraz `@InjectQueue` w dwóch handlerach komend. Ze 110 uruchomień weryfikatora 106 dało GO, mediana 3 wywołań narzędzi przy limicie 15.

**Przyczyna.** Karta command-handler mówi „w `executeBusinessLogic`", a wszystkie `throw` stały w prywatnej metodzie. Żadna karta nie zakazywała kolejki w handlerze komendy. Jedynym strażnikiem był weryfikator-LLM: sondy `checks:` uruchamiały typecheck i testy, a `tools/conformance` sprawdzał tylko `extends` i dekoratory i nie był wpięty w `/orchestrate`.

**Zmiana.** `tools/conformance` dostaje `bodyRules` (`CH-NO-THROW`, `CH-NO-BULLMQ`) i tryb `--changed --ratchet` (baseline z commita, klucz plik + reguła + metoda + hash linii, porównanie wielozbiorem). Wpis `conformance` w `checks:` jest gołym id; komendę składa CORE (`conformanceCommand`): `--baseline-ref` to `baseSha` z prepare, `--only` to `effectiveDirs` warstwy lub jednostki, `--skip` to `dirtyAtStart` (do 60 plików), a każda ścieżka przechodzi filtr `[\w./@+-]` jak wykluczenia hasha drzewa. Prepare podaje wyłącznie `conformance.tool`. Sonda `checks` dostaje własne pole `conformance` z dosłownym `conformanceReport` (ORC-094: nie mieszać z `lint`). `probeIsRed` zastępuje sześć kopii warunku `=== 'fail'`; pole dopisano też w `probeCrashed`, `finalProbeSkippedFields`, `finalProbeSummary` i czterech funkcjach odroczeń/flaky. Czerwone = powrót do implementera z dosłownym raportem, nigdy odroczone (ORC-082/099/103). W bramce końcowej fakt deterministyczny wygrywa z werdyktem LLM (NO_GO `cause=code`, runda naprawcza ORC-091). `skipped` z kontroli (exit 3: brak baseline albo narzędzia) trafia do `report.warnings`. Krok 4 `/orchestrate` uruchamia przed `git add` tę samą kontrolę bez modelu, obok sprawdzenia hasha drzewa (ORC-139).

**Odrzucone.** Dołożenie kontroli do sondy hasha drzewa: sonda hasha woła Haiku 2× na próbę warstwy, 2× na rundę bramki końcowej i raz przy pieczęci, ma schemat z jednym polem, a `parseTreeHash` przepuszcza wyłącznie hex; wynik ratchetu zależy od drzewa, nie od momentu. Rozwijanie komendy w prepare: overrides podmieniają tablice `checks` po fakcie, a zakres jednostki i pliki cudze zna dopiero ten moment. Same ostrzeżenie przy braku narzędzia: cichy sukces; zamiast tego głośne exit 3.

**Sprawdzone na danych.** Na stanie api-1 sprzed audytu narzędzie zwraca 4 nowe `throw` w ChangePasswordHandler przy 8 w baseline oraz BullMQ w dwóch handlerach.

**Ograniczenia.** Statyczna analiza jednego pliku: nie wykryje błędu semantycznego u konsumentów ani `throw` ukrytego w wywołanej usłudze. Odpowiedź sondy (Haiku) jest twierdzeniem modelu, dlatego krok 4 powtarza kontrolę programem. Projekty z własną listą `layers` (marketing-hub, grant-flow) dopisują `conformance` do `checks:` same, po pomiarze długu. Zakres `--only`, który nie dopasował żadnego zmienionego pliku, kończy się exit 0 z ostrzeżeniem w JSON (`scope.emptyScope`) i na stderr: warstwa często legalnie nie zmienia handlerów, więc nie jest to błąd; literówkę w `dirs` wyłapuje ostrzeżenie prepare o nieistniejącym katalogu. Ciche zawężenia (brak SHA startu, odrzucone ścieżki, ponad 60 plików brudnych przed startem) trafiają do `report.warnings`. Włączenie w projektach wymaga `materialize-runtime`.

### ORC-141 — drobiazg nie zmienia zachowania, a komentarz nie jest dowodem zgodności (2026-10-28)

**Claim:** metric=falseGo direction=down threshold=0.2 engine=15e2802 process=orchestrate

**Objaw (juz-ide-api-1, TS-SEC-D0-BETA-HARDENING-001).** Weryfikator zaakceptował `throw` w ChangePasswordHandler, powołując się na komentarz z HEAD, że `SecureOperationLockService` oczekuje callbacków rzucających wyjątki; komentarz był fałszywy. Gdy weryfikator wpisał do `minor_findings` zdanie „Zrób throw…", następny implementer wykonał je jako mechaniczną poprawkę (ORC-091), bez weryfikacji.

**Przyczyna.** Definicją „drobnego" było „do kilku linii, bez zmiany zachowania", co ocenia ten sam model, który się pomylił. Prompt weryfikatora nie mówił, że uzasadnienie w komentarzu trzeba sprawdzić w kodzie.

**Zmiana.** `MINOR_REMINDER` wylicza, co jest drobne (komentarze, treść logów, formatowanie, importy i zmienne, nazwy lokalne), i wprost wyklucza `throw`/`catch`, kontrakt zwrotny, kolejność operacji, bazę i kolejkę, walidację i uprawnienia. Model oznacza wątpliwą pozycję znacznikiem `[zachowanie]`; `reclassifyMinor` przenosi taką pozycję oraz pozycję pasującą do wąskiej siatki `BEHAVIOR_NET` (throw, Result.fail, rollback, InjectQueue, bullmq, status HTTP, kod odpowiedzi, „rzuć") do `violations` i zmienia GO w NO_GO (tylko przy włączonym `autoFixMinor`). `CARD_PRECEDENCE` w promptach weryfikatora i bramki: twierdzenie z komentarza lub analizy to hipoteza do sprawdzenia, sprzeczna z kartą jest naruszeniem, a wyjątek liczy się tylko, gdy istniał przed przebiegiem albo wynika z decyzji człowieka.

**Odrzucone.** Szeroki regex po tekście uwagi (z `await`, `try`, `commit`, `queue`, „kolejność"): trafiałby w „zbędny await" i „zmień kolejność importów" i zamieniał GO w NO_GO przy zwykłych nitach we wszystkich stackach. Schemat obiektowy z polem `behavior_change` przy każdej uwadze: nie wiadomo, czy `schema` silnika Workflow obsługuje elementy niebędące napisami, więc znacznik w treści wpisu daje ten sam sygnał bez zmiany schematu.

**Ograniczenia.** Siatka jest heurystyką po tekście i woli przepuścić niejasny wpis niż blokować nity; szczelność zależy od znacznika wpisywanego przez model. Nie zastępuje głębszej weryfikacji (budżet 15 wywołań to osobna decyzja). Siatki nie zmierzono na zapisanych raportach, bo rollupy nie niosą treści `minor_findings`; do zmierzenia po pierwszych przebiegach.

### ORC-142 — pakiet kilku zadań w jednym przebiegu zatrzymuje start (2026-10-28)

**Claim:** metric=retryCost direction=down threshold=0.2 engine=15e2802 process=orchestrate

**Objaw (juz-ide-api-1, TS-SEC-D0-BETA-HARDENING-001).** Pakiet pięciu „niezależnych PR-ów" (24 SP) puszczony jako jeden przebieg: 218 plików (typowo 58–99), około 47 jednostek, 12 uruchomień Workflow, 3 kompaktacje kontekstu i 4 rundy pytania „dodać jednostkę?". Wąskie `layers_scope` ukryło konsumentów zmienianego kodu.

**Zmiana.** `orchestrate-prepare` liczy trzy sygnały: co najmniej 3 różne „PRn" w tekście zadania i analizy, więcej niż 20 jednostek, więcej niż 4 konteksty w `units[].dirs`. Dwa naraz kończą się exit 2 z komunikatem o podziale; wyjściem jest `bundle_ack: "<powód>"` w artefakcie analizy. Jeden sygnał albo same „PRn" dają ostrzeżenie.

**Sprawdzone na danych.** Progi przeliczono na 440 istniejących artefaktach analizy 16 projektów (api-1 jako reprezentant bliźniaków): dwa sygnały naraz wystąpiły raz (przypadek wyjściowy: 5 PR, 47 jednostek, 6 kontekstów), jeden sygnał osiem razy; mediana jednostek 0, p90 równe 6, maksimum 47. Sygnał „PRn" jest najszumniejszy (7 z 8 pojedynczych trafień), stąd zakaz zatrzymywania samym nim.

**Ograniczenia.** Pomiar nie widział tekstu zadań, więc sygnał „PRn" jest zaniżony, i jest skalibrowany na przypadku, który ma wychwycić. Sygnał kontekstów zna tylko układ `contexts/<nazwa>/`. Reguła działa w `prepare`, więc obejmuje od razu wszystkie projekty używające `/orchestrate`, także bez bloku DDD.

### ANL-049 — przesłanki decyzji o kodzie sprawdza się w kodzie (2026-10-28)

**Claim:** metric=falseGo direction=down threshold=0.2 engine=9bc385e process=analyze

**Objaw (juz-ide-api-1, TS-SEC-D0-BETA-HARDENING-001, decyzja D2).** SMS przez `queue.add` w handlerze komendy z uzasadnieniem „handler nie pisze do bazy"; `register-with-phone` zapisuje użytkownika. Człowiek zatwierdził analizę w około 18 minut, część odpowiedzi brzmiała „nie wiem", a prompt implementera mówił „decyzje zatwierdzone, stosuj, nie re-decyduj".

**Zmiana.** Przed zapisem `decisions[]` każda przesłanka o kodzie z `rationale` jest sprawdzana celowanym odczytem i zapisywana jako `premises: [{ claim, evidence, holds }]`. `holds: false` ustawia `premise_failed: true` na decyzji i wymaga sparowanego pytania w `open_questions` (`decision: <id>`). `orchestrate-prepare` zatrzymuje start (exit 2), dopóki to pytanie nie ma odpowiedzi zatwierdzającej.

**Odrzucone.** Drugie pole zgody (`exception_approved: true`) obok pytania: dwa kanały mogą się rozjechać (pytanie bez odpowiedzi i flaga, albo odwrotnie). Zgoda jest jedna: odpowiedź na pytanie.

**Ograniczenia.** Pola `premises`, `premise_failed`, `card_conflict` są opcjonalne, więc starsze artefakty przechodzą bez zmian. Sprawdzenie przesłanek jest po stronie promptu: skrypt wymusza tylko parę pytanie–odpowiedź dla decyzji już oznaczonej. Kto po odpowiedzi „zmieniamy podejście" aktualizuje `choice`, rozstrzyga człowiek albo ponowna analiza; do tego czasu bramka nie puszcza oznaczonej decyzji.

### ANL-050 — decyzja sprzeczna z kartą nie jest rozstrzygnięta (2026-10-28)

**Claim:** metric=falseGo direction=down threshold=0.2 engine=9bc385e process=analyze

**Objaw.** Ten sam przebieg: zatwierdzona decyzja łamiąca kartę (kolejka w handlerze komendy) dostawała od silnika status „stosuj, nie re-decyduj" i implementer zbudował na niej kod.

**Zmiana.** `choice` każdej decyzji jest porównywany z regułami MUST/MUST NOT kart wybranych wzorców. Sprzeczność ustawia `card_conflict: [<ID>]` i wymaga sparowanego pytania z `options` w jednej linii: „Zatwierdzam wyjątek od <ID>: <powód>" oraz „Zmieniamy podejście: <jak>". `orchestrate-prepare` przepuszcza oznaczoną decyzję tylko, gdy odpowiedź jest tekstem jednej z `options` i zaczyna się od „Zatwierdzam"; inaczej exit 2 z poleceniem poprawienia `choice` i zdjęcia flagi. Karta, która nie rozstrzyga (`gap`), to twardy stop, nie notatka.

**Ograniczenia.** Konwencja prefiksu „Zatwierdzam wyjątek/decyzję" jest tekstowa; trzyma ją prompt (`options` piszą /analyze), a skrypt tylko ją sprawdza (odpowiedź = dokładnie jedna z options, z ID reguł z `card_conflict`). Skrypt nie porównuje `choice` z kartami: agent analizy, który nie ustawi `card_conflict`, omija regułę, a `answer` leży w pliku, który ten agent pisze; skrypt łapie tylko niespójność wewnątrz artefaktu (`premises[].holds: false` bez pary, zniekształcone flagi). Zdjęcie flagi po odpowiedzi „zmieniamy podejście" bez zmiany `choice` nie jest wykrywane. Pola klasyfikacji (`class`, `door_type`) pozostają „tylko prompt" (ANL-047/048); skrypt czyta `decision`, `options` i `answer` wyłącznie dla decyzji oznaczonych.

### ANL-051 — wynik częściowy bramki blokującej nie jest wynikiem (2026-10-28)

**Claim:** metric=gateNoGo direction=down threshold=0.2 engine=9bc385e process=analyze

**Objaw.** Stage `decision-gate` (haiku, budżet 12 wywołań, `on_limit: emit-partial`) wyczerpał budżet, a synteza poszła dalej na tym, co dostała, uzupełniona przez głównego agenta. To wniosek z transkryptu sesji analizy; nie sprawdzano, które decyzje bramka pominęła.

**Zmiana.** Wynik częściowy ze stage'a `blocking: true`: jedno ponowienie na brakującą resztę, a gdy nadal niepełny, pozycja w `open_questions` z `answer: null` („Bramka X nie sprawdziła: …"), co blokuje `prepare` do potwierdzenia przez człowieka. Budżet `decision-gate` zostaje bez zmian. (Od 2026-11-08 zmienione, niżej.) Bez zmian w skrypcie: blokuje istniejąca bramka `answer: null`.

**Zmiana 2026-11-08 ([ADR 0017](../adr/0017-auto-przyjecie-pytan-ze-zrodlem-i-krotki-raport.md), poprawka).** Luka przeglądu nie jest już pytaniem: test ADR 0017 na trzech analizach pokazał pytanie „kontrola nie przeczytała trzech plików, czy powtórzyć?" oddane człowiekowi. Skill doczytuje sam (jedno celowane doczytanie), a gdy się nie da, wpisuje lukę do `## Przebieg`; `verify-answer-sources` odrzuca pytanie bez `decision:`/`rec` i pytanie o proces analizy (exit 2). Pozycja „Bramka X nie sprawdziła" w `open_questions` z powyższej zmiany nie obowiązuje. Ta sama poprawka dopisuje do ANL-034 zakaz edycji kodu, `package.json`, lockfile, plików zadań i luk po zatwierdzeniu analizy (implementacja to `/orchestrate`) i do ANL-040 linię instrukcji liczoną przez skrypt (`instruction`).

**Zmiana 2026-11-08 ([ADR 0017](../adr/0017-auto-przyjecie-pytan-ze-zrodlem-i-krotki-raport.md), poprawka 2).** **Objaw:** bramka decyzji wracała niepełna („na limicie budżetu", „nie przeczytała 3 plików", „wynik częściowy") w analizach juz-ide-api-3, -4 i -8, w -8 także po ponowieniu; skill doczytywał jednym ponowieniem, ale to powtarzało się przy każdej analizie i kosztowało tokeny. **Przyczyna:** parametr istnieje (`budgets.decision-gate` w bloku `decision-registry`, domyślnie `max_tool_calls: 12`), a juz-ide ma 72 wpisy `needs_scope_check`, których cytowanie `scope` wymaga odczytów; 12 wywołań haiku nie starcza na to nawet raz. **Zmiana:** (a) domyślny budżet `decision-gate` = 30 (blok `decision-registry`; `runtime.yml` projektu jest kopią z materializacji, więc projekt dostaje go po `materialize-runtime.mjs`, do tego czasu zostaje 12), (b) ANL-017: wpisy `needs_scope_check` zawężone do pasujących do tagów taska (`index-decisions.mjs --tags`, wpisy bez tagów zostają), a gdy zostaje >15, bramka idzie w DWÓCH sekwencyjnych wywołaniach z pełnym budżetem każde zamiast jednego z limitem. Reszta ANL-051 (jedno ponowienie, luka do `## Przebieg`) bez zmian. **Ryzyko:** zawężenie po tagach pomija wpis, którego tagi nie pasują do taska, choć dotyczy parametru; dlatego wpisy bez tagów zostają, a zawężenie to wypis ze skryptu, nie ocena modelu. Skuteczność wymaga kilku analiz po rematerializacji.

<a id="anl-052"></a>

### ANL-052 — brak pliku zadania jest jawny, nie cichy (2026-10-29)

**Claim:** metric=DEV-anz-gate-input-missing direction=down threshold=0.2 engine=f821af9 process=analyze

**Objaw (grant-flow, TS-PROJ-WRITEOWN-002).** `/analyze` wystartował bez `project-orchestration/tasks/TS-PROJ-WRITEOWN-002*.md`. KANBAN i dwie zatwierdzone analizy wspominały zadanie jako „TO TRZEBA STWORZYĆ"; zakres odtworzono z analiz UI-009 i UI-010, a bramka wejścia nie ostrzegła (`DEV-anz-gate-input-missing`, wariant: brak taska).

**Przyczyna.** `orchestrate-prepare` ostrzega o braku pliku zadania, ale dopiero przy implementacji. Analiza, która ma tylko komendę, nie ma kroku, który kazałby to powiedzieć. Zakres z cudzych analiz jest rozsądnym wyjściem, ale nie powinien wyglądać jak zakres z zadania.

**Zmiana.** Reguła tylko w prompcie: pierwsza linia raportu „Brak pliku zadania", w artefakcie sekcja „Źródła zakresu", w kroku 3 linia dla człowieka o pliku do utworzenia. Analiza go nie tworzy: lista zapisów jest zamknięta (ANL-001).

**Odrzucone.** STOP przy braku pliku: zadanie bywa zakładane właśnie przez analizę (przypadek grant-flow), więc twarda bramka zablokowałaby zamierzony przepływ. Dopisanie `tasks/` do listy zapisów: to rozszerza uprawnienia komendy z powodu jednego projektu.

<a id="anl-053"></a>

### ANL-053 — zmiana sygnatury przecina warstwy, `dirs` jednostki to uwzględnia (2026-10-29)

**Claim:** metric=DEV-anz-layer-mismatch-application direction=down threshold=0.2 engine=f821af9 process=analyze

**Objaw (2 projekty).** juz-ide-api-4 TS-GEO-ADDRESS-LOOKUP-001 (`DEV-anz-layer-mismatch-application`): zmiana sygnatury portu w `application/interfaces` wymusza jednoczesną zmianę repozytorium (infrastructure) i wołających (application); przy typechecku per warstwa i kolejności domain→application→infrastructure nie da się zachować zielonego typechecku między warstwami bez przesunięcia pliku infrastrukturalnego do jednostki warstwy application. grant-flow TS-PROJ-WRITEOWN-002 (`DEV-anz-layer-mismatch-infrastructure`, ponownie otwarty): kontroler w `infrastructure`, a zmiana sygnatury komend wymaga typechecku w `application`.

**Przyczyna.** ANL-038 mówi o plikach importujących zmieniany plik, ale nie o tym, że zmiana kontraktu czerwieni typecheck wcześniejszej warstwy, dopóki implementacja i wołający z późniejszej warstwy nie zostaną zmienieni razem z nią. ORC-082 odracza cudzą czerwień, ale nie może jej naprawić.

**Zmiana.** Reguła tylko w prompcie: `dirs` jednostki zmieniającej sygnaturę obejmują też implementację i wołających z późniejszych warstw, znalezionych grepem po symbolu. To ruch, który autorzy obu zgłoszeń wykonali ręcznie.

**Ograniczenia.** Plik infrastrukturalny w jednostce warstwy application dostaje karty tej warstwy, nie infrastruktury; weryfikację kart infrastruktury robi bramka końcowa. Bez bramki w `prepare`: po stronie skryptu nie wiadomo, które pliki wołają zmienianą sygnaturę.

**Uzupełnienie (2026-10-30): usuwanie pola.** juz-ide-api-3 TS-GEO-DISTANCE-BUCKETS-001 (`DEV-orc-062-testing-guardians`): zadanie usuwało martwe pole `distanceMeters` (D10), ale jednostka `groups` objęła tylko kontroler i schemat. Pole zostało w DTO (`group.dto.ts:112`, application) i w modelu odczytu (`i-neighborhood-group.repository.ts:132`, domain), więc guardian `no-metric-distance` w warstwie `testing` był czerwony i ORC-062 słusznie zatrzymał przebieg (BLOCKED_BY_PRIOR). Autor dopisał jednostki `groups-port` i `groups-dto` i uruchomił je po fakcie. To ta sama klasa co sygnatura: pole jest kontraktem, a pliki, które je niosą, leżą w kilku warstwach. Reguła obejmuje teraz usunięcie i przemianowanie pola DTO, modelu odczytu lub schematu: grep po nazwie, każdy trafiony plik ma właściciela, `domain` i `application` idą przed `infrastructure`. Dwa wcześniejsze rekordy, `orc-062-testing-test-cc` (api-2) i `orc-099-testing-l1-new` (api-4), odrzuciłem jako stan drzewa. Mogły mieć tę samą przyczynę, ale po naprawie nie dało się tego potwierdzić.

<a id="orc-144"></a>

### ORC-144 — plik z ustalenia bramki końcowej bez właściciela dostaje wyjątek od zakresu (2026-10-29)

**Claim:** metric=DEV-agent_note-poprawki-po-bramce-koncowej-trafi-y-do-warstw-bez direction=down threshold=0.2 engine=f821af9 process=orchestrate

**Objaw (ai-gateway, TS-AIG-104, `final-gate`).** Poprawki po bramce końcowej trafiły do warstw bez praw zapisu do `compose.ts` i `config.ts`; wymagało to ręcznego rozszerzenia jednostek w analizie i trzech przebiegów (`DEV-agent_note-poprawki-po-bramce-koncowej-trafi-y-do-warstw-bez`).

**Przyczyna.** `groupFindingsByLayer` przypisuje ustalenie do warstwy po ścieżce; plik, którego nie obejmuje żadna warstwa, szedł do warstwy zapasowej. Ta słusznie pomijała go jako poza zakresem (ORC-042), więc runda naprawcza nic nie zmieniała (ORC-103 to wykrywa, ale nie naprawia). ORC-101 daje taki wyjątek drobnym poprawkom z analizy, ustaleniom bramki końcowej nie dawał.

**Zmiana.** `repairFinalFindings` dopisuje do polecenia dla warstwy jawny wyjątek od zakresu dla plików z jej ustaleń, których nie obejmuje żadna warstwa przebiegu: tylko ścieżki z rozszerzeniem pliku (nie `Math.floor`), bez `..`, bez ścieżek bezwzględnych i bez `.env*`. Wyjątek dotyczy wskazanych plików i wskazanych ustaleń. Eval `final-fix-orphan-files-get-scope-exception` (122/122).

**Odrzucone.** Wyjątek dla każdego pliku z ustalenia: ominąłby zakres warstw, które mają właściciela. Rozszerzanie `dirs` po stronie `prepare`: ustalenia bramki powstają po starcie.

**Ograniczenia.** To leczy skutek; przyczyną jest plan bez właściciela composition root i schematu konfiguracji, więc ANL-046 obejmuje je teraz wprost. Wyjątek nie rusza `.env*` (ORC-138). Numer ORC-143 zajmuje hook `check-test-implementer-scope` z planu bramek.

<a id="orc-145"></a>

### ORC-145 — plik testowy w remisie dirs idzie do warstwy testowej (2026-10-31)

**Objaw (juz-ide-api-3, TS-GEO-DISTANCE-BUCKETS-001, `final-gate`).** Runda naprawcza po bramce końcowej skierowała poprawki testów Tablicy do warstwy `infrastructure:profile-api`, która nie ma praw do testów, zamiast do warstwy `testing` (`DEV-agent_note-baza-listy-plikow-bramki-koncowej-head-4a7d63d96`, druga część).

**Przyczyna.** Jednostki `feed` (infrastructure) i `l2-oracle` (testing) mają ten sam wpis `src/app/api/activity-feed/` w `dirs`. ORC-108 rozstrzyga remis tylko dla rangi segmentu (`__tests__/` jako nazwa katalogu); tu dopasowanie jest prefiksowe, więc `ownerLayerOf` zwracało null, a `groupFindingsByLayer` kierowało ustalenie do warstwy zapasowej.

**Zmiana.** `ownerLayersOf` rozstrzyga remis na korzyść warstw `tests: true`, gdy ścieżka jest testem (`__tests__/` albo `*.spec.*`/`*.test.*`). Plik kodu w remisie zostaje bez właściciela, remis bez warstwy `tests: true` też. Eval `owner-test-layer-wins-prefix-tie-for-test-files`.

**Ograniczenia.** Dotyczy też odroczenia ORC-082/099: plik testowy w remisie liczy się teraz jako należący do warstwy testowej, co jest zamierzone (test leży po kodzie). Nie sprawdzone na żywym przebiegu.

<a id="orc-146"></a>

### ORC-146 — „brak zmian" z lukami weryfikatora kończy się GO_WITH_GAPS (2026-10-31)

**Objaw (juz-ide-api-3, `testing:groups-disclosure-tests`).** Warstwa bez zmian w kodzie (guardian 28/28 zielony): GO z `unverified_scope` po trzech próbach dawało `ESCALATE_AND_HALT cause=machine`, obejście ręczne `--overrides skip`.

**Przyczyna.** Ścieżka `verify-noop` wołała `decideVerdict`, ale obsługiwała tylko `go` i `escalate`. `reverify` kończyło się „twierdzenie odrzucone" i kolejnym przebiegiem implementera, a ostatnia próba halt-em, bo ORC-084 (`layerGapsAcceptable`) i ORC-100 (`repeatedGapsAcceptable`) żyją wyłącznie w głównej ścieżce.

**Zmiana.** `noopGapsAcceptable`: GO bez naruszeń z lukami kończy warstwę jako `GO_WITH_GAPS` (ostatnia próba albo ten sam zbiór luk drugi raz). Sondy nie wymagamy, bo warstwa nic nie zmieniła; zatrzymuje czerwień z wcześniejszych warstw (`probeRed`) i każde naruszenie. Luki jadą w raporcie do bramki końcowej. Eval `noop-gaps-accepted-on-last-attempt-or-repeat-but-not-with-violations-or-red`.

**Odrzucone.** Pierwsze `reverify` bez powtórki: jedna runda to za mało, żeby uznać, że weryfikator nic więcej nie domknie (jak w ORC-100).

<a id="orc-147"></a>

### ORC-147 — commit taska w historii: ostrzeżenie, że baza bramki to HEAD (2026-10-31)

**Objaw (juz-ide-api-3).** Wznowienie po commicie człowieka w trakcie taska: baza bramki końcowej = HEAD = pierwszy commit taska, więc jego pliki nie weszły do listy bramki, a czerwone testy Tablicy z tego commitu wyszły dopiero z raportu.

**Przyczyna.** `baseSha` to HEAD w chwili `prepare`. Od niej liczą się licznik commitów agentów (`tree.commits`), baseline konformancji i lista brudnych plików (ORC-132), więc przesunięcie jej na „początek taska" fałszywie oznaczyłoby commity człowieka jako commity implementerów.

**Zmiana.** `prepare` ostrzega, gdy w ostatnich 7 dniach są commity z ID taska w opisie, i podaje polecenie `git diff --name-only <najstarszy>^ HEAD`. Tylko ostrzeżenie. Eval `task-commit-in-history-warns-that-final-gate-base-is-head`.

**Odrzucone.** Automatyczne przesunięcie bazy: patrz wyżej. Heurystyka po opisie commitu może trafić w commit niezwiązany (np. aktualizację KANBAN), dlatego nie zmienia zachowania.

<a id="orc-148"></a>

### ORC-148 — `units[].repair` dociera do warstwy (2026-10-31)

**Objaw (DEV-orc-111-testing-generated-types, juz-ide-api-2 TS-SEC-SP-LOCATION-CONTRACT-001).** Jednostka `testing:generated-types` regenerowała typy, bez nowych bloków testowych. Analiza miała `repair: true`, `prepare` przepuścił pole przez bramkę `units`, a mimo to bramka przyrostu testów (ORC-035) dała fałszywy ESCALATE. `prepare.json` nie miał `layers[].repair`, a `--overrides layers.<id>.repair` kończyło się „nieznany klucz".

**Przyczyna.** ORC-111 dodał pole w bramce analizy i w `deltaGateFails`, ale `expandUnits` budował pod-warstwę ze `...layer` plus wybranych pól jednostki (`role`, `checks`, `scope`) i `repair` pominął. Eval ORC-111 wywoływał `deltaGateFails` z ręcznie ustawionym `repair: true`, więc nie sprawdzał drogi od analizy do szablonu. Zdanie „trafia do pod-warstwy" w sekcji ORC-111 opisywało zamiar, a nie zachowanie.

**Zmiana.** Każda warstwa w wyjściu `prepare` ma `repair` (`false` w bazowych, `u.repair === true` w pod-warstwach z jednostek). Pole istnieje, więc szablon je widzi, a nadpisanie `--overrides layers.<id>.repair` przechodzi walidację kluczy. Eval `units-repair-flag-reaches-the-layer` sprawdza całą drogę: analiza → `prepare.json` → nadpisanie.

**Ryzyko.** Takie samo jak w ORC-111: analiza, która oznaczy `repair` jednostkę dopisującą testy, wyłączy kontrolę przyrostu. Weryfikator warstwy czyta diff, a bramka końcowa uruchamia pełne `checks`.

### ORC-149 — testy tylko jako `pnpm test:{e2e|integration} <pliki>` (2026-10-31)

**Objaw.** W trakcie `/orchestrate` testy szły jako `npm run test`, `npx vitest`, `pnpm test -- <plik>` i gołe `pnpm test:e2e`. Każda z tych form uruchamia cały zestaw pakietu: tysiące testów, testcontainers, wspólny flock repo, w juz-ide-api około godziny. Poprzedni incydent (TS-GEO-DISTANCE-BUCKETS-001, 2017 plików) skończył się regułą w prozie `test-implementer.md`, a sonda silnika dalej robiła `npm run test`.

**Przyczyna.** Dwie osobne luki. Sonda (`buildProbePrompt`) zamieniała każdy check `test*` na `npm run <check>`, więc nie miała jak zawęzić zakresu. Skrypt `test` w juz-ide-api wyklucza testy integration i e2e, więc sonda nigdy nie uruchamiała tego, co napisał `test-implementer`. Druga luka: reguła „tylko z plikami" istniała tylko jako proza, a proza nie wiąże modelu (por. ORC-094).

**Zmiana.** Jedna reguła w `hooks/lib/test-guard.js`, trzy miejsca użycia. (1) Hook `block-unscoped-tests` (PreToolUse/Bash, rejestr globalny) odrzuca każde uruchomienie testów Node poza `pnpm test:e2e|test:integration <jawne pliki>` (aliasy `test:l2`/`test:l3` z marketing-hub i grant-flow): także `npx`, `vitest`/`jest` wprost, `npm`/`yarn`, `--`, katalogi, globy, `xargs`, `bash -c` i `$(...)`. Działa w sesji głównej i u subagentów, bez przełącznika wyłączającego. (2) `tools/scoped-tests/run.mjs` bierze pliki testowe zmiany od SHA startu, dzieli je po sufiksie na integration i e2e i woła skrypt pakietu z listą plików; nic do uruchomienia daje exit 3 (skipped), nigdy pełny zestaw. (3) Szablon rozwija każdy goły check `test*` do tej komendy (`scopedTestsCommand`), a ponowienie padających plików (ORC-103) idzie przez `--files`. Projekt może w `.claude/test-guard.json` dopisać skrypty (`allow`) albo włączyć testy jednostkowe jako `pnpm test <pliki>` (`allowUnit`); w obu przypadkach lista plików pozostaje obowiązkowa.

**Ryzyko.** Domyślnie testy jednostkowe nie są uruchamiane przez agentów ani sondę: raport mówi wprost „POMINIĘTO N plików jednostkowych", a `tests` dostaje `skipped`. Projekt z samymi testami jednostkowymi (biblioteki `ts-library`) musi ustawić `allowUnit: true`. Checki `test:contracts` i `test:consumer` z bloków bibliotecznych zlewają się z jednym zakresem plików zmiany i nie uruchamiają się osobno.

**Uzupełnienie 2026-11-02.** Pierwszy prawdziwy przebieg `tools/scoped-tests` (juz-ide-api-1, `pnpm test:integration <1 plik>`, 15/15, exit 0) i skan wszystkich projektów pokazały trzy poprawki. (1) `classifyTestFile` nie znał sufiksu `*.int.test.ts` (framework-polityczny, uruchamiany przez `pnpm test:l2`), więc narzędzie pomijałoby takie pliki jako jednostkowe; regex obejmuje teraz `integration` i `int`. (2) `allowUnit` włączono tylko w projektach z wyłącznie testami jednostkowymi i skryptem pnpm: platform i framework-polityczny. Nie włączono w auth i nest-kit (w gicie nie mają ani jednego pliku testowego), skill-sety (npm i `node --test`) ani design-system (skrypty `test:*` ze stałymi plikami, bez argumentu pliku). (3) W platform `pnpm test <plik>` z rootu to `turbo test && smoke-dist`, czyli cała suita; guard tego nie odróżnia, więc notka w `.claude/test-guard.json` każe startować z katalogu pakietu, tak jak robi to narzędzie. Poprawiono też skille `tdd-workflow` i `verification-loop` (zamiast `npm run test:coverage` forma dozwolona; pokrycie liczy człowiek) oraz allow-listy w `templates/settings/{nestjs-ddd,nextjs-app,typescript-library,sveltekit}.json`. (4) Sesja vytches-ddd zgłosiła lukę: `pnpm nx test`, `npx nx test`, `pnpm exec nx test`, `pnpm turbo test`, `nx run <pkg>:test` i `--target=test` przechodziły, bo reguła „orkiestrator" działała tylko na gołym `nx`/`turbo`/`lerna`/`rush`. Teraz sprawdza się ją także za menedżerem i `npx`, a cel testowy rozpoznaje `test`, `proj:test`, `--target(s)=…` i `-t a,b` (eval `test-guard` 61/61).

<a id="orc-150"></a>

### ORC-150 — hash drzewa nie liczy cudzych plików poza warstwami; sonda podaje powód pustego hasha (2026-11-02)

**Objaw 1 (DEV-orc-139-infrastructure-followups-docs, juz-ide-api-1 TS-SEC-USER-BLOCK-002).** Hash drzewa zmienił się w trakcie weryfikacji `infrastructure:followups-docs` przez edycję `docs/founder/granty/*` w równoległej sesji. Pliki były brudne przed startem, więc silnik uznawał je za cudzą pracę (ORC-090/124), a mimo to unieważniały GO: halt `cause=machine`, obejście `--overrides treeHashExclude` i jedno wznowienie.

**Przyczyna.** Hash (ORC-139) obejmuje całe drzewo robocze poza artefaktami silnika. Pliki z `dirtyAtStart` nie są oceniane ani stage'owane, ale w haszu zostawały, więc werdykt zależał od czegoś, czego weryfikator nie czytał.

**Zmiana.** `treeHashExcludes` dokłada pliki z `a.dirtyAtStart`, których nie obejmuje żadna warstwa (`ownerLayersOf` puste; do 300 ścieżek, ścieżki ze znakami spoza `[\w./@+-]` odpadają jak dotąd). Plik brudny przed startem, który leży w zakresie warstwy, zostaje w haszu, bo implementer może go ruszyć i weryfikator go ocenia. `report.treeHash.excludes` niesie tę samą listę, więc `orchestrate-tree-hash --check` przed `git add` liczy hash identycznie. Evale `tree-hash-binding` 3d (wykluczenie i stabilność hasha przy edycji takiego pliku) i 3e.

**Objaw 2 (DEV-orc-139, ai-os-bot BOT-045).** Sonda hasha zwróciła pusty `tree_hash` w każdym wywołaniu (17 błędów, 0 związanych werdyktów, 9 niezwiązanych), więc wiązanie z kodem nie działało w całym przebiegu. Polecenie sondy uruchomione ręcznie na tym repo, także z wykluczeniami silnika, zwraca poprawny hash, więc przyczyny nie udało się odtworzyć (`orchestrate-tree-hash --check` po przebiegu też działało). Hipotezy bez dowodu: odmowa narzędzia dla podagenta (hook), sandbox.

**Zmiana.** Sonda zwraca też `error` (pierwsze 200 znaków komunikatu albo powód, dla którego nie uruchomiła polecenia); `treeHash` dopisuje go do wpisu w `askErrors`. Następne wystąpienie niesie przyczynę i otworzy rekord z danymi.

<a id="orc-151"></a>

### ORC-151 — sonda mapuje linter i runner testów z nazwy, nie oddaje `skipped` za wykonaną komendę (2026-11-03)

**Objaw (DEV-orc-014-modules-parser, pcu TASK-062).** Dla warstw `modules:parser`, `modules:service`, `interfaces:api` i `interfaces:cli` sonda zgłosiła wszystkie checks jako `skipped`, choć ta sama komenda (`git ls-files … | grep '\.py$' | xargs -r .venv/bin/ruff check`) w bramce końcowej kończyła się EXIT:0. Warstwa została bez zielonego dowodu.

**Przyczyna.** Prompt sondy mapuje wynik komendy na pole po jej nazwie: `lint` → `lint`; `typecheck`, `tsc`, `mypy`, `pyright`, `analyze`, `vet`, `build` → `typecheck`; `test` → `tests`. `ruff check` nie zawiera żadnego z tych słów, więc sonda nie miała pola, do którego go wpisać, i oddawała `skipped`. Nie odtworzyłem przebiegu sondy; wniosek wynika z lektury mapowania (w kodzie nie było żadnej wzmianki o `ruff`) i z tego, że bramka końcowa z tą samą komendą działa.

**Zmiana.** Mapowanie wyników (`literalMapping` w `buildProbePrompt`) wymienia z nazwy linter (`ruff`, `eslint`, `flake8`, `pylint`, `golangci-lint`, `clippy`, `biome`, `ktlint`, `detekt`) → `lint` i runner testów (`pytest`, `vitest`, `jest`, `go test`, `cargo test`) → `tests`. Komenda, której sonda nie rozpoznaje, a która się wykonała, dostaje pole według tego, co robi; `skipped` zostaje dla pól, których żaden check nie obejmuje. Eval `probe-maps-named-linters-and-runners-to-their-fields`. Reguła jest tekstem promptu, więc działanie na żywym przebiegu potwierdzi dopiero kolejny przebieg pcu.

**Ryzyko.** Plik brudny przed startem poza warstwami, edytowany w trakcie przez implementera wbrew zakresowi (ORC-042), nie unieważni GO. Takiego pliku i tak nie ocenia weryfikator ani nie stage'uje silnik.

<a id="anl-054"></a>

### ANL-054 — źródło odpowiedzi i precedens z dokumentów projektu, z cytatem sprawdzanym skryptem (2026-11-07)

**Objaw (juz-ide-api, rozmowa z właścicielem).** Po `/analyze` człowiek dostawał listę otwartych pytań bez podstawy. Część z nich miała odpowiedź w BDR albo KANON, której agent nie szukał, a część wymagała prawdziwej decyzji. Człowiek nie miał jak odróżnić jednych od drugich bez czytania dokumentów.

**Zmiana.** Krok 1.b (tylko gdy blok `decision-registry` wnosi `analyze.resolve`) szuka w dokumentach wg `lookup_order`, indeksu decyzji i `governance.canon` dwóch rzeczy: źródła, które odpowiada wprost (`canon`), i precedensu, czyli analogicznej decyzji (`precedent`). Wynik to `basis` i `evidence: [{kind, source: "plik:linia", quote}]`. `scripts/verify-answer-sources.mjs` sprawdza bez tokenów, że plik istnieje, leży w źródłach projektu, a cytat stoi w tej linii. Jedno wywołanie Explore/haiku obsługuje wszystkie pytania naraz (ANL-019).

**Odrzucone.** Weryfikacja cytatu przez drugiego agenta: kosztuje tokeny, a skrypt robi to dokładniej. Cytat obejmujący kilka linii: wystarczy jedna linia z decyzją, a wiele linii otwiera drogę do „cytatów" sklejonych z kawałków.

**Ograniczenia.** Skrypt dowodzi, że cytat istnieje, nie że wynika z niego rekomendacja. To ocenia człowiek, który widzi cytowany BDR w `rec`. Przesłanki o kodzie nadal sprawdza ANL-049.

<a id="anl-055"></a>

### ANL-055 — pytanie do człowieka: jedna linia pytania, jedna linia rekomendacji z podstawą (2026-11-07)

**Objaw.** ANL-029 i hook `check-human-voice` zabraniały numerów ADR/BDR w `ask`, więc rekomendacja „zgodne z BDR-141" nie mieściła się w żadnym polu, które człowiek czyta.

**Zmiana.** Nowe pole `rec` obok `ask`. `ask` to jedno proste pytanie bez żargonu, `rec` to „Rekomendacja: … (zgodne z BDR-xx / KANON §y)" albo „… (nowy wzorzec, oparty o …)", razem najwyżej 2 zdania. Numer BDR/ADR wolno tylko w `rec`; pliki, klasy i żargon nie wolno nigdzie. „Nowy wzorzec" jest wymagany, gdy nie ma zweryfikowanego precedensu, żeby człowiek patrzył wtedy uważniej. Hook `check-human-voice` eksportuje `TELLS` i `checkRecommendation`, a skrypt używa tych samych funkcji, więc hook i skrypt nie mają dwóch definicji „krótkiego pytania".

**Odrzucone.** Numer BDR w `ask`: psuje test „czy człowiek nieznający kodu odpowie sam" (ANL-030). Osobne pole `basis_text`: trzecia linia dla człowieka łamie limit dwóch zdań.

<a id="anl-056"></a>

### ANL-056 — decyzję podejmuje człowiek, zawsze (2026-11-07)

**Zmiana względem wcześniejszej propozycji z tej samej rozmowy.** Propozycja zakładała ścieżkę, w której pytanie z jednoznacznym kanonem dostaje odpowiedź bez człowieka (`answered_by: auto`, nowa reguła ANL i poluzowanie bramki `orchestrate-prepare`). Właściciel ją odrzucił: odpowiedź zawsze pochodzi od człowieka. Dlatego nie ma pola `answered_by`, nie ma żadnej zmiany w `orchestrate-prepare`, a ANL-034 (`approved` plus `answer: null` to exit 2) zostaje bez zmian.

**Co reguła rozstrzyga.** Rekomendacja jest propozycją. `USER_CHALLENGE`, `one-way` (brak `door_type` znaczy one-way) i `new-pattern` mogą ją mieć, ale nigdy nie idą pod „ok wszystkie". Flagi `premise_failed` i `card_conflict` zostawiają dotychczasowy zamek w `prepare`. Produkt, prawo i `one-way` bez zweryfikowanego źródła nie dostają zgadniętej wartości: w `rec` jest kierunek, nie liczba, a w formacie `file` powstaje plik pytania. Limit `max_questions` i budżet `resolve` kończą się jak ANL-051: reszta pytań idzie do człowieka bez rekomendacji, bez uzupełniania z pamięci.

**Pytanie z jednoznacznym kanonem nie znika z listy.** Idzie do człowieka z rekomendacją i zweryfikowanym cytatem; koszt po stronie człowieka to jedno „ok wszystkie". `MECHANICAL` (ANL-047) działa jak dotąd: reguła, wzorzec, karta albo kod, nie dokument decyzji. Czy pytanie z kanonem ma zniknąć jako decyzja `MECHANICAL`, zostaje do rozstrzygnięcia przez właściciela (ADR 0016, otwarte pytanie 1).

**Nazwy.** Klucz konfiguracji nazywa się `analyze.resolve`, nie `auto_resolve`: nic w nim nie odpowiada za człowieka.

**Zmiana 2026-11-07 ([ADR 0017](../adr/0017-auto-przyjecie-pytan-ze-zrodlem-i-krotki-raport.md), ANL-060).** Wąski wyjątek od „decyduje człowiek": pytanie `canon`/`precedent` ze zweryfikowanym cytatem, dwudrzwiowe i techniczne dostaje `answered_by: auto`. Zdanie „`answered_by: auto` nie istnieje" i „bez zmiany w `orchestrate-prepare`" przestały być prawdą: `prepare` sprawdza teraz, że `answered_by: auto` stoi na pytaniu spełniającym warunki. `one-way`, `USER_CHALLENGE`, produkt/prawo i `basis: none` nadal nigdy automatycznie; `new-pattern` nigdy automatycznie, ale idzie hurtem („ok"), gdy jest dwudrzwiowy i techniczny (ANL-057). Nazwa klucza `analyze.resolve` zostaje; flaga to `analyze.resolve.auto_accept`.

<a id="anl-057"></a>

### ANL-057 — partia najwyżej pięciu pytań i odpowiedź zbiorcza, rozbierana skryptem (2026-11-07)

**Zmiana.** Podsumowanie na końcu analizy pokazuje najwyżej `batch_size` pytań (domyślnie 5) w kolejności: `USER_CHALLENGE` i `one-way`, potem reszta, w grupie wg `blocks_sp` (ile punktów zadań blokuje pytanie; tak liczy widok „Do founder" w juz-ide-api). Człowiek odpowiada „ok wszystkie", „ok poza 3 i 5", „2: nie" albo „ok 4". `verify-answer-sources.mjs --reply` rozbiera odpowiedź na konkretne `answer:` i listę pytań, które zostają. „Ok wszystkie" obejmuje tylko pytania `bulkEligible` (zweryfikowane źródło, `door_type: two-way`, bez `USER_CHALLENGE`, bez flag decyzji); „ok 4" to jawna zgoda i działa także dla `one-way` i nowego wzorca, bo człowiek je wskazał.

**Wznowienie.** Ta sama sesja (odpowiedź na podsumowanie) albo `/analyze <TASK-ID> --resume`: bez panelu, tylko dla artefaktu ze `status: awaiting-human`. Odpowiedzi żyją we frontmatterze, więc ANL-034 i `prepare` nie zmieniają się. `status: approved` ustawia agent tylko na wprost polecenie człowieka („zatwierdzam"); bez niego człowiek ustawia status sam, jak dotąd.

**Odrzucone.** Interpretacja odpowiedzi przez agenta: „ok poza 3 i 5" wypełnione źle to odpowiedzi, których człowiek nie dał. Osobna komenda do odpowiedzi: wprost wykluczona przez właściciela.

**Zmiana 2026-11-07 ([ADR 0017](../adr/0017-auto-przyjecie-pytan-ze-zrodlem-i-krotki-raport.md), B i C).** **Objaw:** w trzech sesjach, które odpowiedziały w całości, człowiek przyjął 100% rekomendacji (6/6, 3/3, 2/2), głównie `new-pattern`, a parser nie pozwalał ich zatwierdzić zbiorczo; osobne „zatwierdzam" ustawiało status bez zapisania odpowiedzi, więc jeden agent potrzebował czterech wiadomości; dziewięć pytań przy `batch_size: 5` to dwie rundy. **Zmiana:** (a) `bulkEligible` obejmuje też `new-pattern`, o ile pytanie jest dwudrzwiowe, nie jest `USER_CHALLENGE`, nie ma flag decyzji i ma `domain: tech`; (b) parser rozpoznaje „ok", „ok wszystkie", „przyjmuję rekomendacje", „biorę rekomendacje", „tak, zatwierdzam rekomendacje" (diakrytyki i interpunkcja bez znaczenia); (c) „zatwierdzam" = przyjęcie `bulkEligible` plus `status: approved` w jednym kroku, a przy pytaniu `one-way`/`USER_CHALLENGE` bez odpowiedzi `hold` z numerami i `approve.granted: false`; „ok" bez „poza" zatwierdza tak samo, gdy nic nie zostaje otwarte; (d) `batch_size` domyślnie 10. **Ryzyko:** „ok" jako zatwierdzenie to krótsza droga do `approved`; łagodzą je `blockedBy` (pytania `one-way`/`USER_CHALLENGE` i niepokazane zawsze blokują) i to, że raport pokazuje człowiekowi tylko pytania wymagające decyzji.

<a id="anl-058"></a>

### ANL-058 — utrwalenie decyzji po odpowiedzi, tylko w ścieżkach z configu (2026-11-07)

**Zmiana kontraktu „/analyze nigdy nie implementuje".** Lista zapisów (ANL-001) dostaje punkt 4, ale wąski: dopiero po odpowiedzi człowieka, tylko w ścieżkach z `params.decision-registry` (`resolution_sink`, `questions_dir` lub `open_questions`, `question_task_link`) i tylko tak, jak dopuszcza `resolve-finalize.mjs check-write`: nowe dokumenty decyzji w katalogach ujścia (uchylenie to nowy wpis, istniejącej decyzji nie edytuje się), edycja wyłącznie jawnie nazwanych plików kanonu (`canon_edit`, bez globów), plik pytania, opcjonalnie jedno pole zadania. Wzorzec dla juz-ide-api: decyzja biznesowa to BDR z polem `rozstrzyga: [id-pytania]` plus edycja `docs/KANON.md`, techniczna to ADR, plik pytania znika w tej samej zmianie (BDR-141). `close-questions` kasuje plik pytania dopiero, gdy dokument decyzji z `rozstrzyga` istnieje; bez niego plik zostaje i skrypt kończy się exit 2. Bez commita i bez `git add`.

**Adapter formatu.** `questions_format: file | index | none`. `none` (domyślnie) zachowuje dzisiejszy flow: pytania zostają w artefakcie i nic nie jest utrwalane poza nim. Projekt bez bloku `decision-registry` w ogóle nie widzi tego kroku.

**Odrzucone.** Zapis całego `docs/` albo katalogów z hardcodem: reguła musi czytać config, bo iam, ai-gateway i mobile-app mają inne układy niż juz-ide-api. Zapis do zadania domyślnie: ANL-052 świadomie odmówił `tasks/` w liście zapisów, więc `awaits_question` to opt-in (`question_task_link`).

**Ograniczenia.** `check-write` jest sprawdzany przez prompt, nie przez hook `PreToolUse`: model, który go pominie, nie zostanie zatrzymany. Hook zapisu to kandydat na kolejny krok (ADR 0016, Etap 2). Treść dokumentu decyzji (szablon, numer) pochodzi z projektu; skrypt nie zna szablonu BDR.

<a id="anl-059"></a>

### ANL-059 — koszt kroku i odsetek odrzuconych rekomendacji (2026-11-07)

**Zmiana.** Krok 1.b ma w telemetrii własny `step` o roli `resolve` (istniejące pola: `--tool-calls`, `--cost-usd`), a Explore z `[slot:resolve]`. Odsetek rekomendacji odrzuconych przez człowieka liczy `verify-answer-sources.mjs --stats` i trafia do frontmattera artefaktu jako `resolve_stats` (`rec_total`, `rec_accepted`, `rec_rejected`, `rec_rejected_ratio`, `by_basis`). Wysoki odsetek znaczy złe rekomendacje albo za słabe źródła; `by_basis` pokazuje, czy winny jest `precedent` czy `new-pattern`.

**Dlaczego nie w zdarzeniu v1.** Schemat telemetrii v1 jest zamknięty (`additionalProperties: false`), a nowe pole wymaga zmiany schematu i wpisu w ADR 0012/0015. To osobna decyzja. Do tego czasu miara żyje w artefaktach analizy i da się ją zebrać skryptem.

**Claim.** Brak: miara jest nowa i nie ma jeszcze metryki w `telemetry-report`. Pierwszą linię bazową da się policzyć po kilkunastu analizach z `resolve_stats`.

<a id="anl-060"></a>

### ANL-060 — pytanie ze zweryfikowanym źródłem, dwudrzwiowe i techniczne przyjmuje się samo, z możliwością cofnięcia (2026-11-07)

**Objaw (juz-ide-api, siedem równoległych analiz).** Z 26 sklasyfikowanych pytań 11 skill mógł rozstrzygnąć sam (dwudrzwiowe, z precedensem albo kanonem, bez skutku bezpieczeństwa), 2 były graniczne, 13 naprawdę wymagało człowieka. Człowiek przyjmował rekomendacje hurtem, a mimo to zostało około 32 pojedynczych decyzji i około 25 potwierdzeń do dania. ANL-056 z ADR 0016 („decyduje człowiek, `answered_by: auto` nie istnieje") kazała mu je wszystkie przeczytać.

**Zmiana.** Pytanie z `basis: canon`/`precedent` i zweryfikowanym cytatem (exit 0), `door_type: two-way`, `class` inną niż `USER_CHALLENGE`, `domain: tech`, bez flag decyzji (`premise_failed`/`card_conflict`) i bez słów-kluczy retencja/RODO/prawo/bezpieczeństwo w `ask`/`rec`/`q` dostaje `answer` = opcja `(recommended)` i `answered_by: auto` (flaga `analyze.resolve.auto_accept`, parametr bloku `resolve_auto_accept`, domyślnie `true`, `false` = stare zachowanie). Człowiek widzi jedną linię „Przyjęte automatycznie: N (cofnij: 1–N, lista w artefakcie)" i cofa „cofnij 2": `answer: null`, `auto_reverted: true`, pytanie wraca do listy i nigdy więcej nie jest przyjmowane samo. Utrwalenie decyzji (ANL-058) dopiero po jego odpowiedzi. ANL-034 bez zmian.

**Egzekucja.** `verify-answer-sources.mjs`: `autoEligible`/`autoReasons` per pytanie, `auto.pending` (do zapisania) i `auto.accepted` (numeracja „cofnij"); `answered_by: auto` poza warunkami albo z `answer` ≠ `(recommended)` to exit 2. `orchestrate-prepare.mjs`: ta sama kontrola przy starcie `/orchestrate` (exit 2); cytatu nie weryfikuje drugi raz, bo utrwalenie decyzji w KANON przesuwa numery linii. `--stats`: `auto_total`, `auto_reverted`, `auto_reverted_ratio`; odpowiedzi auto nie wchodzą do `rec_*`.

**Ryzyko.** Rubber-stamp i autoakceptacja. Łagodzenie: tylko zweryfikowany cytat (skrypt), `two-way`, `tech`, słowa-klucze, „cofnij", `resolve_stats` (wysoki `auto_reverted_ratio` = zaostrzyć warunki), `prepare` jako drugi zamek. Lista słów-kluczy jest zachowawcza, nie kompletna: pole `domain` nadal ustala autor analizy.

**Odrzucone.** Auto dla `new-pattern` (brak źródła, człowiek ma na to patrzeć), dla produktu i prawa (źródło potwierdza kierunek, nie zgodę właściciela), ponowna weryfikacja cytatu w `prepare` (linie się przesuwają), osobna komenda cofania.

**Claim.** Brak: miara (`auto_reverted_ratio`) jest nowa i żyje w `resolve_stats` artefaktów; pierwszą linię bazową da się policzyć po kilkunastu analizach.

<a id="anl-061"></a>

### ANL-061 — frontmatter artefaktu sprawdza skrypt na końcu `/analyze`, niezależnie od `analyze.resolve` (2026-11-08)

**Objaw (juz-ide-api-3).** Analiza miała we frontmatterze `rag: skipped (indeks RAG nie był potrzebny: zakres to 3 znane pliki…)`. Nieocytowany `: ` w wartości to błąd YAML („Nested mappings are not allowed in compact mappings"), a `orchestrate-prepare` (exit 2) zauważył go dopiero na `/orchestrate`, czyli po całym cyklu analiza → zatwierdzenie. ANL-010 i ANL-028 były tylko promptem; `verify-answer-sources` parsuje frontmatter, ale startuje tylko przy `analyze.resolve`, a test `broken-frontmatter-yaml-exit-2` pokrywał błąd z odwrotnym apostrofem. Drugi wariant jest cichy: ` #` w zwykłej wartości zaczyna komentarz YAML i ucina `rag:` (`skipped (powód #1: …)` → `skipped (powód`), bez żadnego błędu.

**Zmiana.** (1) `scripts/verify-answer-sources.mjs <artefakt> --check-frontmatter` (kod w `scripts/lib/frontmatter-check.mjs`): sam parsuje frontmatter, nie czyta `runtime.yml` i nie zależy od `analyze.resolve`. Exit 2 z numerem linii w pliku, cytatem linii i poprawką; sprawdza też ` #` w zwykłej wartości `rag:`/`stack_blocks:` oraz obecność `task`, `status`, `rag` (ANL-010). Bez flagi skrypt działa jak dotąd, więc stare artefakty bez `rag:` przechodzą wszystkie dotychczasowe ścieżki. (2) `/analyze` wywołuje go zawsze po zapisie artefaktu (krok 2.a), przed pokazaniem czegokolwiek człowiekowi. (3) Szablon `templates/task-analysis-template.md` ma pola `rag:` i `stack_blocks:` z komentarzem o cudzysłowie; ANL-010 dostał formę `rag: "skipped (powód)"`.

**Co się NIE zmieniło.** `orchestrate-prepare.mjs` i `parseFrontmatter` bez zmian (prepare nadal odrzuca błędny YAML, teraz tylko jako drugi zamek). Pole `rag`/`stack_blocks` nie jest wymagane przez prepare.

**Ryzyko.** Wymóg `rag:` w nowym kroku może zatrzymać analizę, którą prepare by przepuścił; model poprawia jedną linię i powtarza krok. Wykrywanie ` #` obejmuje tylko `rag` i `stack_blocks` (miejsca, gdzie model pisze zdania); inne pola nie są sprawdzane pod tym kątem.

**Claim.** Brak: miara to `orchestrate-prepare` exit 2 z powodu frontmattera po zatwierdzonej analizie (dziś w telemetrii bez osobnej metryki); pierwsza linia bazowa po kilkunastu analizach.

<a id="anl-062"></a>

### ANL-062 — pliki chronione hookiem `config-protection` nie wchodzą do zakresu agenta (2026-11-08)

**Objaw (juz-ide-api-3, wcześniej grant-flow TS-UI-010).** Hook ECC `pre:config-protection` odrzucił Edit na `.eslintrc.json` w trakcie `/orchestrate`; poprawka mechaniczna została niewykonana, a plik leżał w `dirs` jednostki. Praktyka repo (wpis `DEV-agent_note-hook-pre-config-protection-…`, status `dismissed`): hooka agent nie obchodzi, zmianę robi człowiek po przebiegu.

**Lista z hooka** (ECC 2.0.0, `scripts/hooks/config-protection.js`, `PROTECTED_FILES`): `.eslintrc`, `.eslintrc.{js,cjs,json,yml,yaml}`, `eslint.config.{js,mjs,cjs,ts,mts,cts}`, `.prettierrc`, `.prettierrc.{js,cjs,json,yml,yaml}`, `prettier.config.{js,cjs,mjs}`, `biome.json`, `biome.jsonc`, `.ruff.toml`, `ruff.toml`, `.shellcheckrc`, `.stylelintrc`, `.stylelintrc.{json,yml}`, `.markdownlint.{json,yaml}`, `.markdownlintrc`. `tsconfig*` hook NIE chroni (`pyproject.toml` też nie), więc go nie wpisano. Blokada dotyczy modyfikacji istniejącego pliku; utworzenie nowego hook przepuszcza.

**Zmiana.** `/analyze` nie wpisuje takiego pliku do `dirs`, `layers_scope` ani `minor_fixes`; zmianę zapisuje w sekcji `## Kroki ręczne po przebiegu` artefaktu (jak `.env*`, ANL-038/ORC-138). `orchestrate-prepare.mjs` (`warnBareMissingDirs`, `CONFIG_PROTECTED`) ostrzega o takim wpisie w `dirs` jednostki lub `layers_scope`. Tylko ostrzeżenie, bo projekt bez tego hooka mógłby plik edytować. Eval `units-config-protected-file-in-dirs-warns`. Strona `/orchestrate`: ORC-154.

**Claim.** Brak: wzorzec `DEV-agent_note` z kategorią `config` nie ma jeszcze osobnej sygnatury; zliczać po kilkunastu przebiegach.

<a id="anl-063"></a>

### ANL-063 — `/analyze` dopisuje do pliku zadania sekcję `## 🔒 Security Pre-Analysis` (2026-11-08)

**Objaw (juz-ide-api-8).** Analiza zauważyła, że hook `check-security-considerations` blokuje `status: in-progress` bez sekcji `## 🔒 Security Pre-Analysis` w pliku zadania (dla zadań istotnych dla bezpieczeństwa), a lista zapisów `/analyze` jej nie obejmowała, więc sekcję zostawiano człowiekowi albo przepadała.

**Sprawdzenie.** Hook akceptuje `## 🔒 Security Pre-Analysis` (nowa) albo `## Security Considerations` (stara) i uznaje sekcję za wypełnioną, gdy ma odniesienie do `TM-<ID>.md` albo wypełnioną tabelę/pola; placeholdery (TODO, TBD, N/A…) bez tych znaczników to `placeholder`. Komenda `/threat-model` ma tę sekcję w swojej liście zapisów (krok 7b skilla `threat-model`); `/analyze` odpala ten sam stage, ale lista ANL-001 jej nie miała.

**Zmiana.** Nowy punkt 5 listy zapisów `/analyze`: wyłącznie sekcja `## 🔒 Security Pre-Analysis` w pliku zadania, gdy stage `threat-model` zapisał TM, a sekcji brak albo jest pusta/placeholderem. Treść z modelu zagrożeń wg skilla (link do TM, podsumowanie, PII, podstawa prawna, DPIA); frontmatter i `status` zadania nietknięte; brak pliku zadania nadal ANL-052 (analiza go nie tworzy). Zamek: prompt; drugim jest sam hook.

**Ryzyko.** Pierwszy zapis `/analyze` w pliku zadania poza polem z ANL-058 (`awaits_question`). Zawężony do jednej sekcji i do przypadku z TM.

**Claim.** Brak: miara to liczba analiz kończących się komunikatem o brakującej sekcji; bez osobnej metryki.

<a id="orc-152"></a>

### ORC-152 — bramka końcowa: termin werdyktu w pierwszym przebiegu, zakres tylko z listy zmian (2026-11-08)

**Objaw (juz-ide-api-1, juz-ide-api-7).** Bramka końcowa kończyła na „stopped at its 60-turn limit (partial result)" przy małym diffie (~12 plików). Budżet skryptu dla 12 plików to 15 + 2 = 17 wywołań (`scaledBudget`), a agent zużył 60 tur, więc nie trzymał się limitu z promptu. Ponowienie ORC-087 miało „werdykt po ~70% budżetu", pierwszy przebieg tylko „TWARDY LIMIT".

**Przyczyny (z lektury, bez transkryptu, więc część to hipoteza).** (1) Pierwszy przebieg nie miał terminu werdyktu. (2) Definicja `security-e2e-verifier` w „domyślnym przepływie" znała tylko sekcję `## Security Considerations`; zadania projektu mają `## 🔒 Security Pre-Analysis`, więc „brak sekcji" mógł odpalić skill `threat-model` (generowanie TM w bramce to dziesiątki wywołań). Tę ścieżkę potwierdza treść definicji, nie transkrypt. (3) Fazy 1–8 i listy OWASP/B2G zachęcają do przeglądu całego repo (auth, CORS, helmet, specyfikacje E2E), choć bramka dostaje listę zmian.

**Zmiana.** `buildFinalGatePrompt`: „Werdykt NAJPÓŹNIEJ po 70% limitu, potem tylko wynik; niesprawdzone pliki do `unverified_scope`", „czytaj WYŁĄCZNIE pliki z listy zmian i ich testy; bez Glob/Grep po całym repo, bez generowania threat-modelu i bez wołania skilli". Definicja agenta zna obie nazwy sekcji; w `/orchestrate` brak sekcji to wpis w `unverified_scope`, nie skill; discovery tylko z listy zmian i `dirs`; usunięty przykład kosztów 2-phase (dotyczył tylko wywołań z `Task`). Eval `final-gate-first-pass-verdict-by-70-percent-and-scoped-reads`. Chunkowanie diffów >~40 plików: opis w `docs/orchestrate-manual-mode.md` (zalecenie, bez logiki w silniku; `DEV-agent_note-final-gate-o-62-plikach…`).

**Czego nie zrobiono.** Nie zmieniono `maxTurns` (60, ORC-092) ani `scaledBudget`. Nie sprawdzono transkryptów bramek; skuteczność potwierdzi kolejny przebieg z diffem ~12 plików.

**Claim.** Brak: najbliższa miara to `gateNoGo` z przyczyną `machine` (limit tur) w `telemetry-report`; werdykt orientacyjny.

<a id="orc-153"></a>

### ORC-153 — tryb ręczny `/orchestrate`, gdy Workflow jest niedostępny (2026-11-08)

**Objaw (kilka instancji juz-ide-api).** Krok 3 kończy się dialogiem „Run a dynamic workflow?" (skrypt ~300 KB, jedyna opcja „No"); zatwierdzenie jest niedostępne bez trybu workflow włączonego przez człowieka. Komenda tego nie opisywała, więc operator odrzucał dialog i kazał agentowi robić pętlę ręcznie przez `Agent`. Taka pętla traci sondy, ORC-098 (sonda bramki końcowej), ORC-139 (`report.treeHash.sealed`) i budżety ORC-091/092, a agent improwizuje werdykty (wynik częściowy bywał traktowany jak GO).

**Zmiana.** Dokument `docs/orchestrate-manual-mode.md` (kiedy, jak, obowiązkowo, co tracisz) i jedna linia w komendzie po kroku 3. Obowiązkowo: sekwencja warstwa po warstwie, bramka końcowa z werdyktem po 70% limitu, wynik częściowy albo brak werdyktu = `NO_GO` `cause: machine`, nigdy `GO`, `final_gate.checks` uruchamiane samodzielnie, hash drzewa i kontrola konformancji przed `git add`, zakaz commitów, `report-deviation` raz na przebieg, lista utraconych gwarancji na początku raportu. Zero zmian w silniku i skryptach.

**Ryzyko.** Tryb ręczny to zbiór instrukcji dla modelu, bez egzekucji skryptem (poza `orchestrate-tree-hash` i `conformance`); stąd lista utraconych gwarancji i zasada „częściowy = NO_GO".

**Claim.** Brak: tryb nie ma telemetrii; miarą jest liczba zgłoszeń `ORC-153` w skrzynce.

<a id="orc-154"></a>

### ORC-154 — zablokowana edycja przez hook to wpis „otwarte", nie obejście (2026-11-08)

**Objaw (juz-ide-api-3).** Hook `config-protection` zablokował edycję `.eslintrc.json` w trakcie przebiegu; do tej pory zależało od agenta, czy zgłosi to, czy spróbuje obejść (Bash, `ignores`, wyłączenie reguły).

**Zmiana.** `NO_REVERT` (wspólny dla promptów implementera, weryfikatora i bramki) dostał zdanie: zablokowana edycja przez hook → NIE obchodź (bez Bash/sed/Write, `ignores`, wyłączania reguł), pomiń zmianę i opisz w `deviation_note` jako `[config]`. Koordynator (krok 5) wpisuje to do raportu jako otwarte („Kroki ręczne po przebiegu") i woła `report-deviation --trigger agent_note --category config`. Strona analizy: ANL-062 (plik nie wchodzi do zakresu, `prepare` ostrzega). Evale: `final-gate-first-pass-verdict-by-70-percent-and-scoped-reads` (zdanie w prompcie), `units-config-protected-file-in-dirs-warns`.

**Claim.** Brak: metryką byłby wzorzec `DEV-agent_note` z kategorią `config`; bez osobnej sygnatury.

<a id="orc-155"></a>

### ORC-155 — blokada środowiska w testach L2/L3 to jeden komunikat, nie pętla; testy tylko z listą plików (2026-11-08)

**Objaw (osiem instancji juz-ide-api).** Testy L2/L3 padały wszędzie na `failed to bind host port ...: address already in use` (testcontainers/Ryuk). Przyczyna po stronie maszyny: proces VS Code Server wyciekł ~28 tys. połączeń do portu 9229 i zjadł zakres portów efemerycznych 32768-60999. `/orchestrate` nie odróżniał tego od awarii kodu: zwracał „GO z luką L2” bez przyczyny albo ponawiał do 9 razy.

**Zmiana (tylko prompt).** `test-implementer` rozpoznaje błąd uruchomienia kontenerów przed pierwszym testem jako `ENV_BLOCKED`: najwyżej jedna powtórka, potem jeden komunikat z linią błędu i wskazówką diagnostyczną, wynik jako luka (`unverified_scope`). `docs/orchestrate-manual-mode.md` (sekcja „Testy”) utrwala decyzję właściciela: każdy orchestrator uruchamia testy we własnym zakresie, wyłącznie z jawną listą plików zmiany (bez `--`, katalogów i globów), pełne zestawy odpala tylko człowiek.

**Czego nie zrobiono.** Silnik (`orchestrate.template.mjs`) nie rozpoznaje jeszcze wzorca w wyniku sondy ani w raporcie agenta: zadanie `TASK-ORC-ENV-BLOCK-001`. Zamek jest więc miękki (prompt).

**Claim.** Brak: miara to liczba przebiegów z `ENV_BLOCKED` w raporcie i brak przebiegów z więcej niż jedną powtórką.

<a id="orc-156"></a>

### ORC-156 — ustalenia werdyktu jako identyfikatory reguł, wynik sondy w zdarzeniu i tryb cienia dla checków (2026-11-10)

**Objaw.** Zdarzenie `step.end` weryfikatora i bramki nie niosło, które reguły uznano za złamane (`signature` puste we wszystkich 89 NO-GO bramki), a wynik sondy był w zdarzeniu `ok` bez względu na to, czy `typecheck` albo `lint` były czerwone. Nie dało się policzyć, czy kolejne runy odbijają się od tego samego ustalenia, ani porównać kontroli deterministycznej z werdyktem LLM (prośba juz-ide-api, TS-TOOLING-003).

**Zmiana.** (1) `VERDICT_SCHEMA` ma opcjonalne `findings: [{ruleId, line?}]` i `rules_checked`; prompt weryfikatora warstwy i bramki końcowej prosi o nie (`FINDINGS_FIELD`), a `decideVerdict` ich nie czyta. Schemat jest celowo luźny (`items` i `rules_checked` bez typu): zły kształt wpisu (`["A1"]`, `"7"`) nie może kosztować werdyktu, bo brak poprawnego `StructuredOutput` kończy krok jako `silent-death`, a bramka kosztuje ok. $5; normalizuje je telemetria. (2) Kolektor przepisuje je do rekordu kroku, konwerter do `step.ruleHits` i `step.rulesChecked` (tylko role `verifier` i `gate`); `ruleId` normalizuje `telemetry-rules.mjs`, wolny tekst zamienia się na `new`. (3) Wynik sondy trafia do `step.checks` (rola `probe`). (4) Wpis `shadow:<skrypt>` w `checks:` uruchamia skrypt jak zwykły check, ale wynik idzie do `shadowLint` i telemetrii; `probeIsRed` go nie liczy, więc czerwony check cienia nie cofa warstwy. Prefiks zostaje widoczny w wyjściu komendy (`SHADOW EXIT:<kod>`), bo nazwa skryptu (`lint:ddd`) zawiera „lint" i sonda zmapowałaby ją na blokujące pole `lint`. Odcisk ustaleń liczy `ruleSignature` w czasie odczytu (bez `new`), nie jest zapisywany w zdarzeniu.

**Czego nie zrobiono.** Ścieżka pliku w zdarzeniu (etap 2, wymaga aneksu do ADR 0012 i potwierdzenia juz-ide-api) oraz `ruleId` z wyjścia lintu: oba w `TASK-OBS-019`. Tryb cienia raportuje wyłącznie kod wyjścia, bo format wyjścia lintu projektu nie jest znany.

**Claim.** Brak: to zapis danych, nie zmiana zachowania. Miarą wdrożenia jest udział kroków werdyktu z `ruleHits` (`rules.<agent>.reports` do `n` roli w rollupie).

### ORC-157 — wyłącznik pętli NO-GO: ten sam odcisk ustaleń w dwóch ostatnich runach (2026-11-10)

**Objaw.** Runy odbijały się od tego samego ustalenia bramki: `TS-REP-NEIGHBOR-SIGNALS-001` miał 7 kolejnych runów NO-GO po dwie odrzucone bramki, a runy zakończone `no_go` kosztowały $1276. Nic nie zatrzymywało ósmego startu bez zmiany wejścia, bo nie było czym stwierdzić, że ustalenie jest to samo (do ORC-156 `signature` było puste).

**Zmiana.** `orchestrate-prepare.mjs` po bramce analizy sprawdza lokalne zdarzenia `orchestrate` tego `taskRef` (`scripts/lib/orchestrate-loop-guard.mjs`, porównanie bez rozróżniania wielkości liter, czytane od najnowszego pliku miesięcznego). O runie rozstrzyga ostatnia bramka końcowa (`final:final:gate#N`, starsze `final-gate-r2`; bramki `final-fix-*` nie rozstrzygają). Kryterium: dwa ostatnie runy, oba z NO-GO bramki i tym samym `ruleSignature` (ORC-156). Odcisk `null` (same `new`, brak `ruleHits`) nigdy nie zatrzymuje. Domyślnie tylko ostrzeżenie w `warnings[]` (z listą wspólnych `ruleId`) i zdarzenie `deviation` z `trigger: repeat_no_go`, `cause: verifier`, `signature: repeat-no-go.<odcisk>`; zdarzenie ma deterministyczne `id` z taska i pary runów, więc powtórny prepare go nie dubluje. Blokada (exit 5) tylko z `--block-repeat`, wyjście `--allow-repeat`. `scripts/loop-guard-replay.mjs` odtwarza decyzję na historii i liczy zatrzymania słuszne i fałszywe.

**Czego nie zrobiono.** Blokada nie jest włączona nigdzie: wymaga 0 fałszywych zatrzymań na próbie ≥ 20, a żadne zdarzenie sprzed ORC-156 nie ma `ruleHits` (196 NO-GO bramki końcowej, 0 z odciskiem). Kryterium „drzewo bez zmian" odpada (ORC-139 nie cache'uje bramki, hash drzewa nie jest w zdarzeniach). Zdarzenie niesie odcisk, nie listę `ruleId` (schemat `deviation` jej nie ma; `ruleId` odzyskuje się złączeniem po odcisku z `ruleHits` bramki). Dopasowanie po `taskRef` obejmuje wszystkie instancje maszyny, bo ich zdarzenia leżą w jednym katalogu; `project` obu runów jest w `loop-guard-replay --json`.

**Claim.** Brak w trybie ostrzegawczym (nic nie blokuje, zmienia się tylko `warnings[]` i jedno zdarzenie). Miarą jest `loop-guard-replay.mjs`: liczba „zablokowałbym" i odsetek przypadków, w których następny run dał inny wynik. Włączenie `--block-repeat` jako domyślnego to osobna reguła (ORC-159+) po spełnieniu progu.

### ORC-158 — cztery wzorce z pamięci bramki jako reguły ciała pliku w `tools/conformance` (2026-11-10)

**Objaw.** Bramka końcowa (Opus, ok. $5 za wywołanie) łapała ręcznie wzorce, które da się wykryć analizą jednego pliku, a implementerzy ich nie znają (nie mają katalogu pamięci bramki): `onFailed()` bez `@OnWorkerEvent('failed')` (martwy hook alertu), `safeRun(() => commandBus.execute())` (połknięty `Result.fail`, job BullMQ kończy się sukcesem), klucz kanoniczny w `eventData` audytu (wartość znika), import względny spoza `src/` (build ląduje w `dist/src/`, a `tsc --noEmit` i testy są zielone).

**Zmiana.** `tools/conformance/body-detectors.mjs` (cztery detektory AST: `method-decorator`, `wrapped-call-without-throw`, `object-key-in-call-arg`, `import-outside-root`) wpięte w `analyzeBody`; cztery reguły w `rules.json`: `BQ-ONFAILED-DECORATOR` (klasa z `extends`; klasa bazowa celowo bez dekoratora nie jest flagowana), `BQ-SAFERUN-COMMANDBUS` (tylko `event-handlers/*integration*.handler.ts`; callback z `throw` jest czysty), `AUDIT-EVENTDATA-CANONICAL` (lista kluczy odwzorowuje `BaseAuditHandler` rodziny juz-ide-api, projekt z inną bazą nadpisuje `keys`), `BUILD-NO-IMPORT-OUTSIDE-SRC` (korzeń to pierwszy segment `src/`, także w monorepo). Każda ma marker wyjątku z powodem i działa w ratchecie jak `CH-NO-THROW`: stary dług nie blokuje, nowe naruszenie tak. 36 przypadków w evalu `conformance` (dodatnio, ujemnie, wyjątek, dług w baseline), cztery mutacje detektorów zaczerwieniają właściwe przypadki.

**Pomiar na kodzie.** `--dir src` w juz-ide-api-1 (tylko odczyt): 0 trafień dla trzech pierwszych reguł, **13 dla `AUDIT-EVENTDATA-CANONICAL`**. Sprawdzone dwa (`USER_SUSPENDED` w reputation, `USER_DELETED` w auth): prawdziwe, `eventData.reason` bez `suspensionReason`/`removalReason`/`deactivationReason` w `data`, więc kanoniczne `reason` (`undefined`) nadpisuje powód i znika z wpisu audytu. To dług, który ratchet zostawia w baseline; wymaga decyzji w juz-ide-api, nie tu. Reguła może dać fałszywe trafienie, gdy handler poda ten sam powód także w polu typowanym (wtedy kolizja jest nieszkodliwa); nieobsługiwany jest literał zbudowany w helperze (`eventData: this.build()`).

**Czego nie zrobiono.** Dwie z sześciu reguł klasy A (duplikat `describe` handlera w dwóch plikach specyfikacji; ślady usuniętej trasy w `authorization-matrix.yaml` i `test/load`) wymagają porównania wielu plików, a silnik reguł ciała analizuje jeden. Wchodzą jako osobny, międzyplikowy check, nie jako detektory tego modułu.

**Claim.** Cztery wzorce przestają trafiać do bramki jako ustalenia. Miarą jest udział `ruleId` `onfailed-requires-onworkerevent`, `basecommandhandler-silentfail-with-saferun`, `audit-eventdata-canonical-collision` i `out-of-src-import-shifts-build-root` w `ruleHits` bramki końcowej (ORC-156): po wdrożeniu w nowych przebiegach oczekiwane 0, a każde trafienie to luka reguły albo wyjątek bez markera.

### ORC-159 — ścieżka pliku w ustaleniach werdyktu, tylko w lokalnych zdarzeniach (2026-11-11)

**Objaw.** `ruleHits` niosło `ruleId` i `line`, ale nie plik, więc nie dało się zestawić ustaleń weryfikatora z lintem na poziomie miejsca (`plik:linia`). Właściciel juz-ide-api potwierdził, że klasyfikacja trafień jako prawdziwe lub fałszywe tego wymaga (TS-TOOLING-006); samo `ruleId` per warstwa wystarcza tylko do liczenia pokrycia reguł.

**Zmiana.** `FINDINGS_FIELD` (prompt weryfikatora warstwy i bramki końcowej) prosi o `{ruleId, line, file}`, gdzie `file` to ścieżka względem korzenia repo bez `..`. `normalizeRuleHits` przepuszcza `file` przez `normalizeRuleFile` (względna, z `/`, bez `..`, bez `\` i znaków sterujących, do 200 znaków; niepasująca jest pomijana, ustalenie zostaje). Schemat zdarzenia v1 ma opcjonalne `step.ruleHits[].file`; aneks do ADR 0012 opisuje wyjątek od §3. Rollup i eksport nie niosą `file` (liczą tylko `ruleId`), co pilnują testy. `decideVerdict` i `ruleSignature` nie czytają `file`.

**Czego nie zrobiono.** Parser wyjścia lintu w sondzie (zakres B w TASK-OBS-019): odpada, bo juz-ide-api ma własny dziennik cienia `lint-ddd-shadow.jsonl` z `file`, `ruleId`, `line`, pisany przez hook `file-check`. Mapowanie `ruleId` lintu na `ruleId` weryfikatora (karty reguł, wpisy pamięci bramki) nie istnieje; buduje je właściciel juz-ide-api w TS-TOOLING-006 (zamrożone do końca okna wstrzymania, BDR-134). Nie potwierdzono, że hook `file-check` odpala się po zapisach implementerów `/orchestrate`.

**Claim.** Brak: to zapis danych, nie zmiana zachowania (prompt prosi o jedno pole więcej, `decideVerdict` go nie czyta). Miarą jest udział `ruleHits` z `file` w NO-GO bramki i weryfikatora w lokalnych zdarzeniach po nowych przebiegach.

### ORC-160 — runda 2 bramki końcowej na delcie, opcja domyślnie wyłączona (2026-11-11)

**Objaw.** Druga bramka w przebiegu (po naprawie ustaleń z pierwszej) kosztowała średnio $4,31 wobec $5,37 pierwszej (45 sztuk, $194), choć sprawdza głównie poprawki. Prompt rundy 2 kazał „zweryfikować poprawki **i całość**", więc bramka czytała całą zmianę od nowa.

**Zmiana.** Opcja `gateDelta` (`orchestrate-prepare.mjs`, domyślnie `false`, włączana `--overrides {"gateDelta":true}`). Gdy włączona i naprawa zmieniła pliki, `finalRoundExtra` dostaje deltę: lista plików zmienionych przez naprawę (`report.finalFix.changedFiles`, zbierana z `changed_files` implementerów), reguły z `findings` rundy 1 (`findingRuleIds`) i poprzednie ustalenia. Prompt każe sprawdzić (1) czy każda pozycja jest naprawdę poprawiona, (2) w całości pliki z naprawy, (3) konsumentów i importerów zmienionych kontraktów, a pozostałych plików nie czytać ponownie i **nie wpisywać ich do `unverified_scope`** (inaczej GO z niepustym `unverified_scope` wymusiłoby NO_GO, ORC-123). Ślad trybu: `report.finalGateDelta = {files, ruleIds}`. Bez opcji albo z pustą listą plików tekst rundy 2 jest bajt w bajt taki jak dotąd (test), a pierwsza bramka nie zmienia się wcale.

**Czego nie zrobiono.** Diff w prompcie (to E3: workflow nie ma dostępu do plików, diff musiałaby dostarczyć sonda, a wtedy rośnie prompt). Delta to lista plików z naprawy, nie ich diff. Etykieta kroku (`final-gate-r2`) bez zmian, bo kolektor klasyfikuje kroki regexami; tryb nie jest więc widoczny w zdarzeniach telemetrii, tylko w raporcie przebiegu. Nie mierzono jeszcze oszczędności ani zgodności werdyktów: wymaga eksperymentu na prawdziwych przebiegach.

**Claim.** Opcja wyłączona: brak zmiany zachowania. Po włączeniu w eksperymencie: koszt rundy 2 poniżej $2,5 (dziś $4,31) przy zgodności werdyktu z pełną rundą ≥ 95%; każde ustalenie, które pełna runda znalazłaby poza deltą, wypisane i ocenione ręcznie przed włączeniem domyślnym (osobna reguła, ORC-162+).

### ORC-161 — tryb diffu bramki końcowej: opcja do eksperymentu na jednej instancji i jawny wyjątek WL6 (2026-11-11)

**Objaw.** Bramka końcowa czyta pliki z listy zmian po kolei: mediana 43 wywołań narzędzi przy limicie 60, $5,29 za krok, 21% kosztu przebiegów. Hipoteza E3: diff podany z góry skróci to czytanie.

**Zmiana.** Opcja `gateDiff` (`orchestrate-prepare.mjs`, domyślnie `false`, `--overrides {"gateDiff":true}`). Po włączeniu (i przy niepustej liście zmian) prompt bramki dostaje blok `gateDiffBlock`: zacząć od JEDNEGO wywołania `git diff -U25 <baza przebiegu>` (powyżej ok. 60 000 znaków dociągnąć resztę po katalogach), nowe pliki nieśledzone czytać w całości (w diffie ich nie ma), `Read` tylko na kontekst poza diffem, zakres oceny bez zmian. Diff pobiera **sama bramka własnym wywołaniem**: workflow nie ma dostępu do plików, a sonda przepisująca tekst parafrazuje (ORC-137). Ślad trybu: `report.finalGateDiff`. Bez opcji prompt jest bajt w bajt taki jak dotąd (test: blok jest jedyną różnicą).
Lint WL6 ostrzega przed `git diff` bez `--stat/--name-only/--numstat` (incydent 2026-07-04: 3191-liniowy diff wklejony do promptu implementera zjadł budżet tury, 2× pusty wynik). Nie obchodziłam tego przeredagowaniem polecenia: dodałam **jawny wyjątek** `// WL6-EXEMPT: <powód>` (komentarz nad miejscem użycia, do trzech linii; marker bez powodu nie jest wyjątkiem), czytany z oryginału, bo `stripComments` wymazuje komentarze przed regułami. Testy dwukierunkowe w `workflow-lint` (z powodem przechodzi; bez powodu, za daleko i bez markera ostrzega).

**Czego nie zrobiono.** Żadnego pomiaru: eksperyment wymaga prawdziwych przebiegów na jednej instancji. Koordynacja z `TASK-ORC-FINAL-GATE-CHUNKS-001` (diff powyżej ok. 40 plików) ogranicza się na razie do instrukcji o dociąganiu po katalogach. Etykieta kroku bez zmian (tryb widoczny tylko w raporcie przebiegu).

**Ryzyko do zmierzenia, nie do założenia.** Diff w kontekście jest przeliczany w każdej kolejnej turze (cache read), a większość zmian implementacji to pliki NOWE, których diff nie pokazuje, więc oszczędność jest hipotezą, nie faktem. Gdy NO-GO pierwszej bramki spada, to utrata jakości, nie oszczędność (kryterium z zadania).

**Claim.** Opcja wyłączona: brak zmiany zachowania. W eksperymencie: mediana wywołań narzędzi poniżej 43 i koszt kroku poniżej $5,29 przy niezmienionym odsetku NO-GO pierwszej bramki (baza 47%, n=130) i odsetku `unverified_scope`; wdrożenie domyślne tylko przy braku pogorszenia obu (osobna reguła, ORC-162+).

### ORC-162 — skrypt Workflow musi się zmieścić w oknie zatwierdzenia: minifikacja i karty w plikach (2026-11-11)

**Objaw.** Cztery instancje juz-ide-api (skrypty 285–370 tys. znaków) trafiały w dialogu „Run a dynamic workflow?" na „script of N characters cannot be shown in full — approval is unavailable", z jedyną opcją „No". Każda schodziła do trybu ręcznego (ORC-153), czyli bez sond, bramki z telemetrią i budżetów. Nie była to decyzja o koszcie, tylko rozmiar skryptu.

**Przyczyna.** Limit okna to 200 000 znaków skryptu (stała `maxUnits: 200000` w kodzie dialogu, Claude Code 2.1.322; nieudokumentowany, odczytany z binarki; sprawdzenie `script.length > 200000`). Skrypt = szablon (191 639 znaków, z czego 40% to komentarze i wcięcia) + wbudowane `args`. W największym przebiegu args miały 178 KB: karty reguł 96 KB, treść kanonu 40 KB, decyzje taska 18 KB, warstwy 12 KB. Sam szablon zajmował 96% limitu, więc margines na args wynosił 8 KB.

**Zmiana.** `orchestrate-prepare.mjs --emit-script` prowadzi drabinę i bierze pierwszy stopień, który się mieści (≤ 199 000 znaków): (1) minifikacja `scripts/lib/script-minify.mjs` (printer TypeScript bez komentarzy, wcięcia zdjęte poza literałami tekstowymi, kontrola równoważności AST; szablon 191 639 → 108 651); (2) karty reguł do plików `<skrypt>.context/cards-<warstwa>.md` i `cards-__all.md` (`scripts/lib/script-offload.mjs`), a `renderCards` w trybie pliku każe agentowi jednym Readem wczytać komplet jako PIERWSZY RUCH; (3) treść `canon.refs` do czytania z pliku (ścieżka już jest w prompcie). Gdy żaden stopień nie wystarcza: exit 6 i lista największych pól, bez skryptu, którego nikt nie zatwierdzi. Małe przebiegi zostają z kartami wbudowanymi (ORC-044 bez zmian). Największy sprawdzony przebieg (TS-OBS-LOG-LINE-001 w api-3): 369 567 → 191 824 znaków, wyniesione karty; prompt implementera 20 tys. znaków.

**Ryzyko do zmierzenia.** ORC-044 wklejał karty, żeby zamknąć ścieżkę eksploracji. W trybie pliku agent robi jeden dodatkowy Read, a treść w kontekście jest ta sama. Do sprawdzenia na pierwszym prawdziwym przebiegu: czy implementer rzeczywiście czyta plik kart jako pierwszy krok (kolejność wywołań w transkrypcie) i czy odsetek `gap:` w raportach się nie zmienia.

**Claim.** Skrypt każdego przebiegu mieści się w oknie albo prepare kończy się exit 6 z przyczyną. Przy kartach wbudowanych (małe przebiegi) prompty są bajt w bajt takie jak przed zmianą (eval `orchestrate-flow`: minifikowany skrypt = te same prompty i raport co szablon).

### ORC-163 — karty reguł per warstwa po tagach zamiast wszystkie dla wszystkich (2026-11-11)

**Objaw.** TS-OBS-LOG-LINE-001 (api-3): 20 kart, 91 tys. znaków (~25 tys. tokenów), i każdy implementer, weryfikator i naprawa dostawał komplet. Karty siedzą w kontekście przez wszystkie tury agenta, więc płaci się za nie cache-read tyle razy, ile tur. Implementer testów dostawał karty repozytoriów, implementer infrastruktury karty handlerów, a przy pominiętej domenie wszyscy dostawali karty agregatów.

**Przyczyna.** `cardsFor` oddawał warstwie karty `layer:<id>` plus WSZYSTKO, co weszło globalnie, a karty z triggerów słów kluczowych są globalne. Tagi kart (`**Tags**: "api:app"`) i warstw (`tags:` w runtime.yml) już opisywały adresata, ale nic ich nie czytało przy rozdziale kart.

**Zmiana.** `scripts/lib/card-scope.mjs`: karta `always`/trigger dostaje `forLayers` (id warstw bazowych). Tag karty pasuje do tagu warstwy, gdy są równe albo jeden jest przedrostkiem drugiego po `:`. Pasuje do uruchamianych warstw → tylko do nich. Pasuje wyłącznie do warstw pominiętych → `[]` (nikt oprócz bramki). Bez dopasowania, z tagiem `any:*`, bez tagów, z analizy albo z warstwy → wszystkie, bez zmian. Warstwa bez `tags` dostaje wszystko. `cardsFor` w szablonie filtruje po `forLayers`; bramka końcowa używa `a.patterns` i dostaje komplet. Na danych z api-3: karty na warstwę 91 → 49 tys. (application), 40 tys. (infrastructure), 15 tys. (testing) znaków.

**Czego nie ruszono.** Triggerów słów kluczowych (`handler`, `command`, `schema` łapią niemal każdy task) ani treści kart. Zawężenie czyni fałszywe trafienia tańszymi, ale ich nie usuwa. Treść kanonu w bramce i decyzje taska bez zmian.

**Ryzyko do zmierzenia.** Weryfikator warstwy sprawdza teraz tylko karty swojej warstwy; reguła przekrojowa z tagiem bez dopasowania nadal idzie do wszystkich, ale karta z błędnym tagiem może zniknąć z warstwy, która jej potrzebuje. Miara: odsetek `gap:` w raportach implementerów i NO-GO bramki z ruleId karty, której warstwa nie dostała (bramka widzi komplet, więc taki przypadek wyjdzie dopiero tam).

**Claim.** Tokeny kart w promptach implementera i weryfikatora spadają o ok. 45–80% zależnie od warstwy przy niezmienionej bramce końcowej. Test: `orchestrate-flow` (`card-scope-…`, `cards-for-layer-…`).

### ORC-164 — weryfikator warstwy dostaje karty bez zawężenia po tagach (2026-11-11)

**Objaw.** ORC-163 zawęził karty po tagach także dla weryfikatora warstwy. Powtórka na archiwum werdyktów (`scripts/card-citation-replay.mjs`, 823 werdykty warstw, 25 NO_GO z cytowaną regułą karty): w **9 z 25 (36%)** co najmniej jedno blokujące naruszenie dotyczyło karty, której zawężenie nie dałoby tej warstwie (12 z 80 blokujących cytowań, 15%). Pary: infrastruktura ← `acl-registry`, `domain-errors`, `testing-pyramid`; aplikacja ← `geo-spatial-query`.

**Zmiana.** `cardsForVerifier` w szablonie (komplet kart planu, bez `forLayers`) dla promptu weryfikatora; implementer i naprawa zostają z `cardsFor` (zawężone). W trybie pliku `script-offload` pisze osobne pliki `cards-verify-<warstwa>.md`. Bramka bez zmian (komplet).

**Dlaczego nie P7.** Polityka „tagi + katalogi cross-layer/architecture/testing" schodzi do 4 utraconych z 80 przy kartach 63/60/39 tys. znaków (zamiast 91), ale zostawia 3 z 25 werdyktów z luką, a oszczędność dotyczy tylko weryfikatora (14% kosztu, z czego karty są częścią). Utrata wyłapana dopiero w bramce kosztuje ok. 6× więcej niż w weryfikatorze warstwy (mediana $2,39 wobec $0,40). Dla implementera zawężenie zostaje: brak karty wyłapie weryfikator w pętli; NO_GO weryfikatora warstw to 3,9% (32 z 823), więc oczekiwany dodatkowy cykl naprawy to ok. 1% werdyktów × ok. $0,7, wobec ok. $0,06 oszczędności na kroku implementera.

**Ryzyko do zmierzenia.** Próbka mała (25 werdyktów, głównie juz-ide-api-1; 32 z 80 cytowań z niejednoznacznym ID). Pomiar po prawdziwych przebiegach: odsetek pętli naprawczych po NO_GO weryfikatora z regułą karty spoza zakresu implementera.

**Claim.** Weryfikator warstwy nie traci blokujących cytowań na archiwum (0/80). Test: `orchestrate-flow` (`implementer-cards-are-scoped-but-verifier-and-gate-get-everything`).

### ORC-165 — okno zatwierdzenia odrzuca skrypt z linią dłuższą niż 4096 znaków, nie tylko dłuższy niż 200 000 (2026-11-11)

**Objaw.** Po ORC-162 instancje nadal dostawały „script of 179,638 characters cannot be shown in full — approval is unavailable" (api-3, TS-OBS-ERRORS-001), choć skrypt był poniżej 200 000 znaków. ORC-162 zakładał, że jedynym warunkiem jest długość.

**Przyczyna.** Okno ma drugi test (kod dialogu, Claude Code 2.1.322; ten sam w 2.1.319 i 2.1.321): skrypt jest sanityzowany, a sanityzator obcina KAŻDĄ linię dłuższą niż 4096 znaków znacznikiem `… [+N graphemes]`. Gdy sanityzowany tekst zawiera taki znacznik (`/\u2026 \[\+\d+ graphemes\]/`), skrypt uchodzi za już obcięty i zatwierdzenie jest niedostępne, z tym samym komunikatem co przy przekroczeniu długości. W skrypcie z api-3 była jedna taka linia: `const a = {…}` z args w 69 838 znakach. Zrobiłem ją sam w ORC-162: kompaktowy JSON, a printer TypeScript zostawia obiekt z jednej linii w jednej linii. Sprzed ORC-162 args szły w JSON-ie z wcięciem, ale każda karta reguł i decyzja jako jeden string dawała linie po kilka–kilkanaście tysięcy znaków, więc ten warunek łamały też wcześniejsze skrypty.

**Zmiana.** (1) `scripts/lib/script-literal.mjs`: args wbudowywane jako literał JS bez linii dłuższych niż ~2,5 tys. znaków (długi string = łańcuch kawałków po 1200 punktów kodowych w osobnych liniach). (2) `emitScript` minifikuje sam szablon z placeholderem, a args wstawia po minifikacji; po emisji sprawdza najdłuższą linię (limit 4000) i przy przekroczeniu kończy exit 6, nie zapisując skryptu. (3) `workflow-lint` WL19 (ERROR): linia > 4000 znaków. Sprawdza też skrypty pisane ręcznie, bo hook lintuje każde wywołanie Workflow.

**Dowód.** Test `emit-script-inline-card-has-no-line-over-4000-and-script-still-runs`: karta ~40 tys. znaków wbudowana, najdłuższa linia ≤ 4000, skrypt wykonany z atrapą agenta niesie kartę w prompcie dosłownie (round-trip literału). Przeliczenie na danych z api-3: 193 tys. znaków, najdłuższa linia 1255, lint bez błędów.

**Czego nie wiem.** Nie otworzyłem prawdziwego okna: wniosek o drugim teście pochodzi z czytania kodu dialogu w binarce (`Og`/`ZU`: `nYe.test(yc(skrypt))`, `Zr` obcina linie > `OGt = 4096`). Potwierdzenie to pierwszy przebieg po tej zmianie.

**Claim.** Skrypt wyemitowany przez `orchestrate-prepare --emit-script` mieści się w limicie długości i w limicie długości linii albo prepare kończy się exit 6 z przyczyną.

### ORC-166 — eksperymenty silnika włączane per projekt z pliku w claude-patterns (2026-11-12)

**Objaw.** Pierwsze 5 prawdziwych dynamicznych przebiegów po ORC-165 (api-1, api-3, api-4, api-8; łącznie $77) pokazało, że bramka końcowa to 45% kosztu (wcześniej 29%), a 4 z 5 przebiegów miały drugą bramkę `final-gate-r2` po naprawach ($3–6 każda, razem ok. 22% kosztu). To miejsce, które adresuje opcja `gateDelta` (ORC-160), ale opcja istniała tylko jako `--overrides` po stronie instancji.

**Przyczyna.** Włączenie eksperymentu na jednej instancji wymagałoby wpisania parametru w jej sesję albo repo, czego reguły współpracy między projektami nie dopuszczają bez zgody, a każdy przebieg tej instancji musi iść w tym samym trybie, żeby pomiar był powtarzalny.

**Zmiana.** `scripts/lib/experiments.mjs` czyta `config/orchestrate-experiments.json` (`{"<katalog projektu>": {"gateDelta": true}}`; dozwolone tylko `gateDelta` i `gateDiff`, tylko boolean). `orchestrate-prepare` stosuje wpis przed `--overrides`, więc jawne nadpisanie wygrywa; ślad w wyjściu (`experiments`) i ostrzeżenie. Literówka w pliku nie blokuje przebiegu (ostrzeżenie, pozycja pominięta). Wpis początkowy: `juz-ide-api-8` → `gateDelta: true`; 2026-11-14 rozszerzony na `juz-ide-api-1..8`. Wyłączenie: usunięcie wpisu.

**Dowód.** 4 przypadki w `tests/flow-evals/orchestrate-prepare` (włączenie dla pasującego projektu, wpis cudzego projektu bez skutku, `--overrides` wygrywa, błędne wpisy ostrzegają i nie blokują); ręcznie: `prepare` dla api-8 daje `gateDelta: true`, dla api-3 `false`.

**Czego nie wiem.** Czy `gateDelta` obniży koszt rundy 2 do celu < $2,5 i czy werdykt jest zgodny z pełną bramką (≥ 95% na próbie ok. 20 rund 2, protokół w TASK-ORC-GATE-COST-001). Tryb jest w raporcie przebiegu (`finalGateDelta`), nie w zdarzeniach telemetrii.

**Claim.** Wpis w `config/orchestrate-experiments.json` dla nazwy katalogu projektu włącza wskazaną opcję w wyjściu `orchestrate-prepare` tego projektu i żadnego innego, a jawne `--overrides` ją nadpisuje.

### ORC-168 — runda 2 bramki końcowej w trybie delty może iść na Sonnecie (2026-11-14)

**Objaw.** Pomiar 29 przebiegów (11–14.11, $290,65): bramka końcowa to 19% kosztu w rundzie 1 i 10% w kolejnych, a połowa kosztu bramki ($42,30 z $86,10) idzie na Opus. Runda 2 sprawdza po naprawie tylko wskazane punkty (`gateDelta`, ORC-160), ale dziedziczyła model rundy 1.

**Przyczyna.** Model bramki wybiera `modelFor('final', a)`: `auto` daje Sonneta, a dla tasków z `threat_model` (`securitySensitive`) zwraca `{}`, więc obowiązuje frontmatter `security-e2e-verifier` (`model: opus`, `effort: max`). Żaden z 31 `runtime.yml` nie ustawia `final_gate.model`; Opus w bramce to wyłącznie taski wrażliwe na bezpieczeństwo. Wywołanie rundy 2 było kopią opcji rundy 1 z inną etykietą, bez osobnego wyboru modelu.

**Zmiana.** Opcja `gateR2Model` (`auto` domyślnie | `sonnet`), w `config/orchestrate-experiments.json` (lista `ALLOWED` + `ENUM_VALUES` w `scripts/lib/experiments.mjs`) albo `--overrides`; domyślna wartość w `orchestrate-prepare.mjs`. W szablonie jedna linia przy `gateOpts`: runda 2 dostaje `model: 'sonnet'` tylko gdy `a.gateR2Model === 'sonnet'` i `report.finalGateDelta` (ustawiane w rundzie 1, gdy delta była aktywna i naprawa zmieniła pliki). Pierwsza bramka, runda 2 bez delty i ponowienia (`final-gate-retry`, `final-gate-restale`) zostają na dotychczasowym modelu. Wartość spoza `auto|sonnet` w pliku daje ostrzeżenie i jest pomijana; w `--overrides` szablon i tak reaguje wyłącznie na dokładnie `'sonnet'`. Włączona 2026-11-14 tylko dla `juz-ide-api-8` (wpis w configu; wyłączenie = usunięcie `gateR2Model`).

**Dowód.** `orchestrate-flow` (15, było 10): runda 1 bez zmian (prompt i model), runda 2 w delcie na Sonnecie przy `opus` i przy `inherit`, bez delty bez zmian, `auto`/`opus`/`haiku`/`SONNET`/`true` bez efektu. `orchestrate-prepare` (95, było 92): domyślnie `auto`, `--overrides`, plik eksperymentów (dobra wartość, wpis cudzego projektu, zła wartość). Mutacje (pominięty warunek delty, dowolna niepusta wartość, model w rundzie 1, pominięty `r2Model`, brak walidacji enum, brak `ALLOWED`, brak wartości domyślnej) każdą zaczerwieniają. Pozostałe evale bez zmian: `orchestrate-script` 137, `workflow-lint` 26, `prompt-structure` 120, `tree-hash-binding` 21.

**Czego nie wiem.** Czy werdykt Sonneta w rundzie 2 zgadza się z pełną bramką (próg ≥ 95% na ok. 20 rundach 2, protokół w TASK-ORC-GATE-COST-001). Oszczędność dotyczy wyłącznie tasków z `threat_model`, czyli tam, gdzie `security-e2e-verifier` ma VETO, a GO rundy 2 kończy przebieg bez późniejszej kontroli Opusem. Czy `agent()` bez `model:` bierze model sesji (komentarz w szablonie) czy frontmatter agenta (ANL-021): kod tego nie rozstrzyga, potwierdzi telemetria pierwszego przebiegu. Tryb i model rundy 2 nie są widoczne w zdarzeniach telemetrii (etykieta `final-gate-r2` bez zmian); `report.finalGateDelta` niesie tylko tryb.

**Claim.** Przy `gateR2Model: 'sonnet'` i aktywnej delcie bramka rundy 2 jest wywoływana z `model: 'sonnet'`, a bez tych dwóch warunków żadne wywołanie bramki nie zmienia modelu.

### ORC-169 — siatka ORC-141 nie eskaluje uwag o fixturach i testach (2026-11-15)

**Objaw.** juz-ide-api-3, `TS-TOOLING-DOMAIN-MODEL-CLEANUP-001` (14–15.11, 9 przebiegów, $86,78 z $154,98 całej próby): trzy halty warstwy. Dwa z nich (`608120bb` `domain:d-ctor-auth`, `ada41798` `infrastructure:i-ctor`) mają w telemetrii ostatni werdykt weryfikatora GO, 0 trafień reguł i 0 naruszeń, a przebieg i tak stanął. Trzeci (`b9d980fc` `infrastructure:i-id`, 4 naruszenia reguły `new`) jest prawdziwy. Notatka agenta `DEV-orc-141-infrastructure-i-ctor` opisuje mechanizm.

**Przyczyna.** `reclassifyMinor` (ORC-141) przenosi `minor_findings` pasujące do `BEHAVIOR_NET` do `violations` i zamienia GO w NO_GO. Siatka patrzy tylko na tekst uwagi (`throw`, `rzuć`, `status 409`), więc `throw` w fixturze (`__fixtures__`, `*.mother.ts`, `__tests__`) wygląda jak zmiana zachowania produkcyjnego.

**Zmiana.** `isBehaviorChange` w `orchestrate.template.mjs`: gdy uwaga wskazuje co najmniej jedną ścieżkę (plik z rozszerzeniem ts/js/json/yml/sql) i WSZYSTKIE są testowe (katalogi `__tests__`, `__fixtures__`, `__mocks__`, `fixture(s)`, `test(s)`, `e2e` albo `*.spec|test|mother|fixture|stub.ts`), siatka jej nie eskaluje. Uwaga bez ścieżki, z choć jedną ścieżką produkcyjną albo z jawnym `[zachowanie]` od modelu eskaluje jak dotąd. Reszta ORC-141 bez zmian (`autoFixMinor`, prompty, `[zachowanie]`).

**Dowód.** `orchestrate-script` 139 (było 137): pięć uwag o ścieżkach testowych zostaje drobiazgiem; produkcyjna, mieszana, bez ścieżki, `src/contests/` (nie `tests/`), `attest.ts` (nie `*.test.ts`) i znacznik na fixturze nadal dają NO_GO. Mutacje: bez wyjątku dla testów, `every`→`some`, brak kotwicy katalogu, znacznik sprawdzany po ścieżkach i brak kropki przed `spec|test` czerwienią testy; usunięcie `$` na końcu wzorca to mutant równoważny (`PATH_TOKEN` kończy token na rozszerzeniu).

**Czego nie wiem.** Teksty uwag z `608120bb` i `ada41798` nie zostały w artefaktach (raport przebiegu jest nadpisany, transkrypty zawierają tylko kod szablonu), więc nie wiem, czy obie zatrzymały fixtury. Notatka opisuje `i-ctor` jako „prozę weryfikatora" bez ścieżek, a ten kształt ta poprawka nie obejmuje: siatka nadal trafi w słowo `rzuca` w zdaniu typu „nie rzuca wyjątku". Nie mierzyłem też, ile kosztował sam powtórzony zakres po haltach; $23,40 to koszt dwóch całych przebiegów, górna granica. Przy okazji telemetria rozstrzyga pytanie z ORC-168: bramka bez `model:` bierze model z frontmattera agenta (7 z 7 kroków `final-gate*` w zadaniach z `threat_model` szło na Opusie, 6 z 6 bez `threat_model` na Sonnecie).

**Claim.** Uwaga `minor_findings`, której wszystkie wskazane ścieżki są testowe, nie zamienia GO w NO_GO samym dopasowaniem `BEHAVIOR_NET`; każda inna uwaga (bez ścieżki, z produkcyjną, z `[zachowanie]`) zachowuje się jak przed zmianą.

### ORC-170 — spec w `__tests__/` obok pliku z zakresu należy do zakresu warstwy (2026-11-15)

**Objaw.** juz-ide-api-2, `TS-TOOLING-AUTH-DOMAIN-PURITY-001` (run `wf_680d811c`, halt `application:oauth-state-port`): trzy kolejne próby warstwy z NO_GO tego samego weryfikatora (3 + 3 + 1 trafień), ok. 1 mln tokenów ($5,63 przebiegu). Notatka agenta `DEV-orc-135-application-oauth-state-port`: stare specy przenoszonych klas importowały usunięte pliki, a silnik odrzucał ich usunięcie jako poza zakresem. Ten sam mechanizm dotknął `application:secure-token-port` i `domain:hash-port`. Obejściem był ręczny `overrides.json` z wypisanymi plikami specu.

**Przyczyna.** Analiza wpisała do `dirs` jednostki PLIK źródła (`src/contexts/auth/domain/services/oauth-state.service.ts`), ale nie specy z sąsiedniego `__tests__/`. Zakres-plik obejmuje tylko „towarzyszy" (`isCompanion`, ORC-082): testy w TYM SAMYM katalogu o tym samym rdzeniu nazwy. W układzie juz-ide specy leżą w `services/__tests__/`, więc `deletionPlan` (ORC-135) odrzucał ich usunięcie jako „poza zakresem warstwy".

**Zmiana.** `isCompanion` uznaje też test (`*.spec.*`, `*.test.*`) o tym samym rdzeniu nazwy w podkatalogu `__tests__/` katalogu pliku z zakresu. Nie obejmuje: innego katalogu, głębszego podkatalogu, `__mocks__/`, pliku niebędącego testem ani specu o innym rdzeniu nazwy.

**Dowód.** `orchestrate-script` 139 (było 137): `isCompanion` na 3 pozytywnych i 6 negatywnych ścieżkach; `deletionPlan` dla jednostki z zakresem-plikiem przyjmuje źródło i jego spec w `__tests__/`, a spec innej klasy i spec o innym rdzeniu odrzuca jako poza zakresem. Mutacje (wyłączony podkatalog, `__tests__` w dowolnym katalogu, podkatalog `__mocks__`) czerwienią testy.

**Czego nie wiem.** Poprawka pokrywa jeden z trzech specy z przypadku api-2: `oauth-state.service.spec.ts` (ten sam rdzeń), ale nie `oauth-state-performance.spec.ts` ani `oauth-state-log-privacy.spec.ts`. Takie specy trzeba nadal wpisać do zakresu (analiza albo `--overrides scope.dirs`), więc ten sam halt może wrócić. Rozszerzenie o prefiks rdzenia (`oauth-state-*`) odrzuciłem: `user.ts` złapałby `user-profile.spec.ts`. Właściwa poprawka dla reszty leży w analizie albo w kroku `prepare`, który po zakresie-pliku dopisze istniejące specy tej klasy; to osobna zmiana. Nie mierzyłem, ile z $17,60 dwóch zatrzymanych przebiegów api-2 poszło na ten mechanizm.

**Claim.** Dla zakresu podanego plikiem źródła spec o tym samym rdzeniu nazwy w `__tests__/` obok tego pliku należy do zakresu warstwy (`layerTouches`), a każdy inny spec spoza zakresu nadal jest odrzucany.

### ORC-171 — pomiar bramki przyrostu z czerwonej próby nie przepada (2026-11-16)

**Objaw.** juz-ide-api-3, `TS-ARCH-RP12-SHARED-JOBS-001`, run `wf_3e71a98f`, warstwa `testing:tests-moderation-notifications`: próba 1 (`checks-1`: typecheck pass, testy fail), próby 2 i 3 (testy pass), ESCALATE_AND_HALT po trzeciej. Notatka agenta `DEV-orc-131-testing-tests-moderation-notifications`: sonda próby 1 zmierzyła 18 nowych bloków, a bramka przyrostu (ORC-035) dała ESCALATE (przyrost 0) w kolejnej próbie, mimo że ORC-131(a) miał to wykluczyć.

**Przyczyna.** `blocksSeen` (ORC-131) aktualizowano linią po `deltaGateFails`, a przed nią pętla warstwy robiła `continue` przy `probeIsRed(probe)`. Pomiar z próby z czerwonymi testami nigdy nie trafiał do licznika, więc zielona próba naprawcza (zmiana asercji, 0 NOWYCH bloków) widziała `blocksSeen = 0` i padała na bramce. ORC-131(a) działał tylko dla ciągu zielone-potem-zero.

**Zmiana.** Funkcja `blocksSeenAfter(seen, probe)` (maksimum z dotychczasowego licznika i dodatniego `newTestBlocks`), wołana w pętli warstwy tuż PRZED `if (probeIsRed(probe))`; stara linia po `deltaGateFails` usunięta. Wynik `deltaGateFails` dla próby, która sama zmierzyła przyrost > 0, jest ten sam co wcześniej.

**Dowód.** `orchestrate-script` 143 po scaleniu ORC-169, ORC-170 i ORC-171 (było 137): funkcja (pierwszy pomiar, zero nie kasuje, maksimum, brak sondy, scenariusz czerwone-potem-zielone z 18 blokami) oraz kolejność w źródle (aktualizacja przed sprawdzeniem czerwieni, jedno wystąpienie, brak starej linii). Mutacje: aktualizacja po czerwieni, `max` zastąpione ostatnim pomiarem, zero kasujące pomiar czerwienią testy.

**Czego nie wiem.** Dlaczego próby 2 i 3 zmierzyły przyrost 0 po próbie, która zmierzyła 18 (nie mam treści sondy tych prób); poprawka chroni tylko wtedy, gdy wcześniejszy pomiar był dodatni. Inne fałszywe alarmy tej bramki zostają: skrypt z asercjami na poziomie pliku bez bloków `it`/`test` (api-3 `tests-lint`, +108 linii asercji, `DEV-orc-035-testing-tests-lint`) i przerabianie istniejących specy bez `repair: true` (api-4 `specs-contexts`, wymagało ręcznego `repair=true`). Ich ewentualne rozwiązanie to liczenie linii asercji obok bloków, osobna decyzja.

**Claim.** Pomiar `newTestBlocks > 0` z dowolnej próby warstwy, także z czerwoną sondą, trafia do `blocksSeen` i zwalnia późniejsze próby tej warstwy z bramki przyrostu.

### ORC-174 — reguły sprawdzalne kodem przechodzą z weryfikatora warstwy do lintu projektu (2026-11-20)

**Potrzeba.** Dane juz-ide-api od 2026-11-11 (agregaty, bez danych z metryk): weryfikator warstwy to 270 kroków, ok. 28,4 mln tokenów (około 74% tokenów obu weryfikatorów), 92% kończy się GO; bramka końcowa 45 kroków, ok. 9,9 mln. Weryfikator sprawdza każdą regułę z kart, także te, które projekt umie już sprawdzić linterem. Do tego 12 z 19 NO_GO z `ruleIds` miało ID wieloznaczne (`N1`–`N6`, `A5` występują w 19–48 kartach), więc nie dało się zmierzyć pokrycia ani wskazać, którą regułę oddać kodowi.

**Zmiana.** E1: wbudowane id `lint-ratchet` w `checks:` (`isLintRatchetCheck`, `lintRatchetCommand`, `tools/lint-ratchet/run.mjs`): zakres liczy kod, skrypt projektu dostaje wyłącznie pliki zmiany warstwy (`--only`, `--skip` dla `dirtyAtStart`, `--base <SHA startu>`), pusta lista = `skipped` (kod 3), nigdy pełny lint; pole sondy `projectLint`, dosłowny raport do implementera, nadpisanie werdyktu bramki końcowej przy czerwonym. E2a: blok `lint-delegation` → `runtime.yml` `verification:` → `prepare` (`delegationConfig`, reguła musi mieć kartę w przebiegu i ID w jej treści) → `delegationFor` w szablonie (tryby `on|holdout|fallback|off`, hash FNV-1a z zadania, SHA startu i warstwy, holdout z parametru, domyślnie 0,2, górny limit 0,5) → `delegationBlock` w prompcie weryfikatora warstwy. Tylko tryb `on` zmienia prompt. E3: `FINDINGS_FIELD` prosi o `<karta>#<ID>`, `normalizeRuleId` zamienia na `karta:id`, stary format nadal czytany. Telemetria: `report.delegation` → kolektor (`delegationByLabel`, wpisy łączone po etykiecie w kolejności wywołań) → konwerter → schemat → rollup → eksport.

**Decyzje właściciela (2026-11-19).** Najpierw weryfikator warstwy, bramka końcowa po pomiarze (E2b: co najmniej 30 bramek po E2a i przeciek nie wyższy niż w grupie kontrolnej); ustawienia w `block_params`, nie w osobnej sekcji `project.yml`; holdout 20%; weryfikator może zgłosić naruszenie reguły z listy (`[lint_miss]`) i to blokuje jak dotąd; ratchet liczy też reguły na poziomie `warn`, wzrost trafień na `warn` też blokuje.

**Dowód.** `lint-ratchet` 12 (prawdziwe repo git, kontrakt kodów wyjścia), `orchestrate-script` 154 (m.in. prompt bez delegacji bajt w bajt, rozkład holdoutu na 1000 warstw, fallback przy `skipped`), `orchestrate-prepare` 99, `materialize-runtime` 13 (`runtime.yml` projektu bez bloku identyczny z wersją sprzed zmiany poza hashami), `telemetry-*` i `workflow-metrics` (tryb per krok, `lintMisses`, `qualified`).

**Czego nie wiem.** Ile kroków weryfikatora faktycznie skróci lista: zależy od tego, które reguły projekt odda kodowi, a decyzja o regułach leży po stronie juz-ide-api. Czy `lintMisses` w grupie kontrolnej jest miarą przecieku, wyjdzie dopiero z danych. Kolektor łączy wpisy delegacji z krokami po etykiecie i kolejności; przy wznowieniu przebiegu ze zmienioną liczbą prób etykieta może się rozjechać (wtedy pola delegacji są puste, nie błędne).

**Claim.** Weryfikator warstwy dostaje listę „nie powtarzaj" wyłącznie w kroku, w którym `projectLint` ma wartość `pass` albo `fail`, a projekt bez wpisu `delegated_rules` ma prompt i `runtime.yml` bez zmian.

### ORC-175 — okrojone karty w trybie `on` i delegowanie w bramce końcowej (2026-11-27)

**Potrzeba.** ORC-174 dopisywał weryfikatorowi listę „nie powtarzaj", ale karty zostawały w prompcie w całości, więc krok prawie nie tanieje. Bramka końcowa (dane juz-ide-api od 14.11: 92 kroki, ok. 230 tys. tokenów, ok. 505 s, 22,8% NO_GO) to ok. 59% kosztu weryfikacji i delegowania nie miała. Z 47 NO_GO weryfikatorów tylko 2 dotyczyły wyłącznie reguł mechanicznych: lint nie zastąpi agenta, może mu skrócić prompt.

**Zmiana.** F1: w trybie `on` karty w prompcie weryfikatora warstwy i bramki są okrojone funkcją `leanCardText` (blok CORE szablonu): bullet `- **ID** — …` razem z wciętym ciągiem dalszym zostaje jedną linią do ok. 80 znaków z oznaczeniem `[lint]`, wiersz tabeli z samymi ID delegowanymi znika (tabela bez wierszy także), karta bez reguły do oceny wypada. Tryby `holdout`, `fallback` i `off` dają prompt bez zmian bajt w bajt. E2b: `gateDelegationFor` (lista z `checks.finalGate`, wynik z `finalProbe.projectLint`, ziarno hasha `[zadanie, SHA startu, "final-gate"]`, więc ten sam tryb w obu rundach i przy ponowieniach), wpis w `report.delegation` przed każdym z trzech wywołań bramki, `buildFinalGatePrompt(…, delegation)`. D5: w trybie pliku obok pełnego pliku kart powstaje `…:lean` (`verify:<baza>:lean`, `__all:lean`), a `delegation.leanDrop` z prepare niesie listę kart w całości delegowanych. D7: kolektor łączy wpisy z krokami `final-gate*`, konwerter i schemat dopuszczają pola delegacji w roli `gate`; rollup grupuje po roli, więc dane bramki są w `roles.gate.delegation`.

**Decyzje właściciela (2026-11-27).** Q1: skrót ok. 80 znaków z zachowanym ID, nie całkowite wycięcie. Q2: holdout 30%, jeden parametr bloku dla warstwy i bramki (ustawia projekt w `block_params`; domyślna wartość bloku zostaje 0,2). Q3: próg przecieku najwyżej 1 `lint_miss` na 30 bramek w trybie `on`. To zmienia decyzję z ORC-174 („bramka po ≥30 krokach E2a"): holdout w bramce daje grupę kontrolną w tym samym oknie, więc nie czekamy na pomiar warstw. Ziarno `final-gate` zamiast `final` z analizy, żeby nie kolidowało z warstwą o id `final`.

**Dowód.** `orchestrate-script` 166 (m.in. filtr na wszystkich kartach: 1009 bulletów, każde ID wycinane, reguły spoza listy bajt w bajt; tryby `holdout`/`fallback`/`off` identyczne z pełnym promptem; bramka: tryby, rozkład holdoutu 30% na 1000 zadań, trzy wywołania z trybem; plik `:lean` i jego brak), `telemetry-events` 25, `orchestrate-prepare` 99, `workflow-lint` 26. Skrypt po minifikacji 123 tys. znaków (było 118 tys., limit okna 200 tys.).

**Czego nie wiem.** Czy krótszy prompt da oszczędność: kontekst jest cache'owany (91% rachunku), a mierzy to porównanie `on` i `holdout` w rollupie (`roles.verifier|gate.delegation`). Czy przeciek mieści się w progu: po skróceniu weryfikator rzadko zgłosi `[lint_miss]`, więc widać go dopiero w holdoucie. Pokrycie reguł lintem w juz-ide-api nie jest potwierdzone dla każdej reguły z listy (api-5 ma 13 reguł wybranych po selektorach).

**Claim.** Bramka końcowa i weryfikator warstwy dostają okrojone karty wyłącznie w trybie `on` (sonda lintu `pass` albo `fail`, poza grupą kontrolną), a projekt bez `delegated_rules` ma prompty bez zmian.

### ORC-176 — `deviation_note` jako obiekt z polami, sygnatura zgłoszenia z pól, notatki obu ról (2026-11-28)

**Potrzeba.** Skrzynka `docs/tasks/_inbox/` miała 526 rekordów, 479 z nich jednorazowych (91,1%), i żaden `resolved` z poprawki. Sygnatura `agent_note` to `trigger-<pierwsze 50 znaków powodu>`, więc dwie notatki o tej samej regule, napisane innymi słowami, dawały dwa pliki. Do tego `deviationNote` warstwy było jedną zmienną: notatka weryfikatora nadpisywała notatkę implementera z tego samego kroku, więc do skrzynki trafiała jedna z dwóch.

**Zmiana.** (1) `deviation_note` w `IMPL_SCHEMA` i `VERDICT_SCHEMA` to obiekt `{category (enum = CAUSES telemetrii), card, ruleId, file, text}`; wymagane jest tylko `text`, bo błędny kształt nie może kosztować werdyktu (brak poprawnego StructuredOutput = zgon kroku, a bramka to ok. 5 USD). Brakującą kategorię nadal uzupełnia krok 5 komendy. (2) `normalizeDeviationNote` przyjmuje też dawny tekst (z prefiksem `[kategoria]`), więc stary schemat w cache niczego nie gubi. (3) `addDeviationNote` zbiera notatki warstwy z rolą autora (`from`) do `settled.deviation_notes`, bez duplikatów i do 8 sztuk; pole `deviation_note` warstwy znika. (4) `report-deviation.mjs` dostaje `--card`, `--rule-id`, `--file`; sygnatura (`scripts/lib/inbox-signature.mjs`): `ruleId` z kartą, potem reguła silnika, potem plik z kategorią, na końcu dawny slug powodu. Rekordy bez pól zachowują dawne nazwy. (5) Krok 5 komendy `/orchestrate` czyta `deviation_notes` i przekazuje pola 1:1.

**Dowód.** `inbox-signature` 8 przypadków (pierwszeństwo sygnatur, zgodność z dawnymi nazwami, długie ścieżki ze skrótem, dwie notatki o tej samej regule = jeden rekord z `occurrences: 2`, enum kategorii równy `CAUSES`, normalizacja, brak nadpisywania). `orchestrate-flow`: notatka implementera i weryfikatora z jednej warstwy przechodzą przez raport i `report-deviation` do dwóch rekordów.

**Czego nie wiem.** Czy agenci będą wypełniać `card` i `ruleId`: pole jest opcjonalne i bez niego notatka dalej jest jednorazowa. Udział jednorazowych mierzymy na nowych zgłoszeniach po wdrożeniu; stare rekordy ma scalić migracja, ale proza bez pól daje jej niewiele.

**Claim.** Notatka implementera i notatka weryfikatora z tej samej warstwy trafiają do skrzynki obie, a dwa zgłoszenia o tej samej regule karty (`category+card+ruleId`) są jednym rekordem niezależnie od sformułowania.

### ORC-177 — karty u implementera raz, poprawka z kartami z ustaleń, schemat bez martwych pól (2026-11-28)

**Potrzeba.** Przegląd kodu silnika (2026-11-28) podał cztery podejrzenia o marnowanie kontekstu implementera i gubienie danych. Każde dostało test, który ma paść przed poprawką; trzy się potwierdziły, jedno nie.

**Co potwierdzono.** (1) Karty u implementera dwa razy: w transkrypcie przebiegu juz-ide-api (`wf_a808b957`, `infrastructure-implementer`, naprawa po bramce) prompt niósł karty (cały prompt 10 172 znaki), a hook `inject-implementer-rule-cards` dołożył `additionalContext` 25 215 bajtów z tym samym zestawem bez zawężenia po tagach i bez okrojenia reguł delegowanych do lintu. Hook odpala się też dla agentów Workflow, więc to nie jest teoria. (2) Poprawka dostawała komplet kart warstwy: na 24 prawdziwych kartach z `patterns/` prompt próby 2 miał 115 408 znaków, pierwsza próba 116 112. (3) `gap` i `notes` z `IMPL_SCHEMA`: nikt ich nie czyta; jedyny ślad to prośba o `gap:` w stopce kart, a luka ginęła w logu przebiegu.

**Czego nie potwierdzono.** Nadpisywania notatki implementera przez weryfikatora na develop nie ma: `addDeviationNote` (TASK-FEEDBACK-LOOP-001, ORC-176) zbiera notatki obu ról. Test z jedną próbą już był zielony, dopisany test z dwiema próbami (NO_GO, poprawka, GO) też przechodzi na szablonie sprzed zmian. Kod zostaje bez zmian.

**Zmiana.** (1) Hook milczy, gdy w korzeniu projektu leży świeży (do 8 h) `.claude/run-state/orchestrating.json` tej samej sesji, czyli w trakcie `/orchestrate` (zapisuje go krok 1, usuwa każda ścieżka wyjścia, ORC-002/058). Prompt zostaje jedynym źródłem kart implementera silnika. Znacznik cudzej sesji, starszy niż 8 h albo nieczytelny nie wycisza hooka, więc ręczny implementer dalej dostaje karty. Brak `session_id` w payloadzie też wycisza (błąd w bezpieczną stronę dla kosztu, nie dla reguł; id sesji subagenta równa się id rodzica, sprawdzone w transkrypcie). (2) `cardsForFix`: przy próbie ≥ 2 implementer dostaje karty, których reguły cytują ustalenia (ID reguły z granicami słowa, bez rozróżniania wielkości liter, albo nazwa karty). Zostają: pełny wzorzec w miejsce brakującej karty, karta bez numerów reguł i tryb pliku z kartami (plik jest jedną sztuką). Prompt mówi, ile kart pominięto. Dotyczy też naprawy po bramce i poprawek z analizy. (3) `notes` i `gap` usunięte z `IMPL_SCHEMA`; stopka kart odsyła lukę w karcie do `deviation_note` (kategoria `pattern_card`, `card`), czyli do skrzynki, która już działa.

**Dowód.** Przed zmianą czerwone: `orchestrate-script` 5 przypadków, `orchestrate-flow` 2, `manual-spawn-rules` 3. Po zmianie zielone: `orchestrate-script` 174, `orchestrate-flow` 21, `manual-spawn-rules` 20 (z przypadkami kontrolnymi: marker cudzej sesji, sprzed 9 h, bez `ts`, nie-JSON nie wyciszają hooka; pierwsza próba niesie komplet kart).

**Czego nie wiem.** Realnego `m.firstTurnTokens` przed i po: wymaga żywego przebiegu po synchronizacji silnika. Czy zawężenie po ID nie obniży odsetka poprawek zielonych za pierwszym razem: ryzyko niewielkie (weryfikator w pętli i tak oceni całość), ale pomiar dopiero na przebiegach po wdrożeniu. Czy `session_id` w payloadzie `SubagentStart` zawsze jest obecny: bez niego hook milczy podczas przebiegu, co jest zamierzone.

**Claim.** Pierwsza tura implementera silnika nie niesie drugiego kompletu kart z hooka, a prompt poprawki jest mniejszy o karty, których reguł ustalenia nie cytują.

### ORC-178 — `securitySensitive`: opis braku `threat_model` nie uruchamia bramki na Opusie (2026-11-28)

**Potrzeba.** Bramka końcowa idzie na modelu sesji (Opus) tylko dla zadań z `securitySensitive` (ORC-097), a to pole wynikało z regexu `^(null|none|n/a|brak|-)$` dopasowanego do całego napisu. Pomiar w TASK-ORC-GATE-MODEL-001 pokazał, że 100 z 180 zadań po ORC-097 miało bramkę na Opusie, a 19 z nich nie miało etapu `threat-model` w planie `/analyze`. Podejrzenie: analiza zapisuje `threat_model: "n/a — nie dotyczy"` zamiast `null`.

**Co potwierdzono.** Dziura jest w kodzie: `nie dotyczy`, `not applicable`, `n/a — nie dotyczy`, `brak — …`, `[]` i `{}` dawały `securitySensitive = true` (parser `yaml` z repo, 8 przypadków eval czerwonych przed poprawką).

**Skala na produkcji.** Odczytałem linię `threat_model:` we wszystkich 19 analizach zadań Opus bez etapu w planie (7 z juz-ide-api-develop i -1..-8, 12 z ai-gateway 4, ai-os-bot 5, iam 1, juz-ide-api-test 2). Wynik: 18 z 19 ma realny link (`docs/security/threat-models/TM-….md`), 1 z 19 formę pustą: `juz-ide-api-test`, `TS-TEST-LOAD-014`, `'brak (slot threat-model pominięty: when nie trafił; zadanie zmienia tylko harness testów)'`. Stary regex dawał tam `true`, nowa funkcja daje `false`. Pozostałe 18 są wrażliwe zasadnie (TM istniał wcześniej albo został dopisany ręcznie), więc Opus w bramce był dla nich właściwy. Dziura była więc realna, ale mała.

**Zmiana.** `hasThreatModel()` w `scripts/orchestrate-prepare.mjs` zastępuje regex. Wartość oznacza brak, gdy jest pusta (`null`, `false`, `""`, `~`), jest listą bez realnego wpisu, pustym obiektem albo po `trim` i bez względu na wielkość liter zaczyna się od `null`, `none`, `n/a`, `brak`, `nie dotyczy`, `not applicable` lub `-`, po którym następuje koniec napisu albo separator (spacja, `:`, `;`, `,`, `.`, `–`, `—`, `-`). Ścieżka, URL i lista linków zostają `true`; separator chroni ścieżki takie jak `braking-system/TM-1.md`. `modelFor` w szablonie bez zmian.

**Dowód.** `orchestrate-prepare`: przed poprawką 121/129 (czerwone: `[]`, `{}`, `nie dotyczy`, `not applicable`, `n/a — nie dotyczy`, `brak — …`, `nie dotyczy: …`, `  Not Applicable  `), po poprawce 129/129. Przypadki: 17 form pustych, 5 realnych wartości (ścieżka, URL, lista linków, dwa prefiksy słów), pole nieobecne. Na 19 produkcyjnych wartościach zmiana przestawia 1 (`TS-TEST-LOAD-014`: `true` na `false`), a 18 realnych linków zostaje `true`.

**Czego nie wiem.** Zadań Opus z etapem `threat-model` w planie (62) i bez analizy w telemetrii (19) nie czytałem; te pierwsze mają TM z definicji. Czy ai-gateway, ai-os-bot i iam mają override `final_gate.model`, którego tu nie sprawdzano.

**Claim.** Zadanie, którego analiza ma w `threat_model` marker braku z opisem (`n/a — nie dotyczy`, `brak — …`, `[]`, `{}`), dostaje bramkę końcową na Sonnecie, a nie na modelu sesji; zadania z realnym linkiem do TM nadal idą na modelu sesji.

### ORC-179 — weryfikator warstwy na próbce przy sondzie w pełni zielonej, opcja `verifySample` domyślnie wyłączona (2026-11-28)

**Potrzeba.** Weryfikator warstwy w 1. próbie daje GO w 95,1% kroków (445 w listopadzie) i kosztuje 9,9% kosztu kroków (201 z 2038 USD), a bramka końcowa i tak odrzuca część przebiegów. Zadanie `TASK-ORC-VERIFY-SAMPLING-001` pytało, czy przy zielonych kontrolach deterministycznych weryfikator musi sprawdzać każdą warstwę. Zmiana zachowania wymaga pomiaru przed i po, a ten wymaga pełnych przebiegów (część 2 `TASK-EVAL-003`, zablokowana), więc opcja wchodzi wyłączona.

**Zmiana.** `verifySample` (liczba z przedziału otwartego (0, 1), przez `--overrides`; domyślnie `null` w wyjściu `prepare`) = udział warstw, które weryfikujemy. Funkcje bloku CORE: `verifySampleRate`, `probeFullyGreen`, `verifySampleDecision`. W pętli warstwy decyzja zapada po sprawdzeniu slotu weryfikatora i tuż przed jego wywołaniem; warstwa pominięta zamyka się jako `GO` z `verifySkipped: 'sample'` bez `treeHash`. Kwalifikuje wyłącznie pierwsza próba po zwykłej implementacji (tryb `implement`, bez cichych śmierci), niepusty zakres i sonda w pełni zielona (`pass`, brak pola albo `skipped` dla kontroli niezadeklarowanej przez warstwę; `fail`, `deferred`, ślepa sonda i brak `pass` w typecheck i testach wykluczają). Losowanie: `delegationHash([zadanie, SHA startu, 'verify-sample:' + id warstwy])` ≥ p oznacza pominięcie; sól odłącza je od podziału holdoutu delegacji. Wartość spoza (0, 1) wyłącza opcję, a `prepare` ostrzega. Telemetria: `run.start.run.flags.verifySample` i `run.start.run.verifySkipped` (kolektor czyta `result.verifySample.skipped`), raport `report.verifySample = { rate, skipped, sampledIn }` tylko przy włączonej opcji. Walidator schematu telemetrii obsługuje teraz `exclusiveMinimum` i `exclusiveMaximum`.

**Dowód.** `orchestrate-script` 180 (rozkład 1000 identyfikatorów, deterministyczność, brak wpływu `runId`, niezależność od holdoutu, 16 przypadków niekwalifikujących), `orchestrate-flow` 27 (pominięcie, próba, czerwona sonda, NO_GO po próbie, powtarzalność, opcja wyłączona = identyczne wywołania i raport dla ośmiu wartości), `orchestrate-prepare` 108, `telemetry-events` 32, `workflow-metrics` (kolektor), `telemetry-report` 25 (skrypt K5). Sześć mutacji szablonu zaczerwieniło właściwe przypadki.

**Czego nie wiem.** Czy opcja obniża koszt i czy NO_GO bramki rośnie o nie więcej niż 1 na zestawie: brak pomiaru. Górna granica oszczędności z telemetrii to ok. 3,3% kosztu przebiegu przy p = 0,5 (9,9% × co najwyżej 67,5% warstw z sondą w pełni zieloną × 0,5), więc cel jest skromny. Czy `GO` bez `treeHash` warstwy nie osłabia wiązania werdyktów z drzewem w bramce końcowej: bramka ma własny hash drzewa (`finalGate.treeHash`), ale nie sprawdzałem przebiegu z włączoną opcją na prawdziwych danych. FNV-1a (wspólny z holdoutem) grupuje wyniki dla identyfikatorów różniących się tylko ostatnim znakiem, więc faktyczny udział próby na prawdziwych warstwach może odbiegać od p; `report.verifySample.skipped` i `sampledIn` pozwalają go policzyć po przebiegu.

**Claim.** Weryfikator warstwy pomija wyłącznie warstwę w 1. próbie po zwykłej implementacji, z sondą w pełni zieloną i tylko przy włączonym `verifySample`; wybór jest deterministyczny z zadania, SHA startu i id warstwy, a bez opcji prompty, wywołania, raport i zdarzenia są takie same jak przed zmianą.

### ORC-180 — `dep:validate` ma własne pole sondy `depValidate` (2026-11-29)

**Potrzeba.** Blok `dep-cruiser` (TASK-ORC-DEPCRUISE-BLOCK-001) dopisuje `dep:validate` do `checks:` warstw `*:domain`, `*:app` i bramki końcowej. Silnik nie znał tej nazwy: prompt sondy kierował skrypty do pól tylko dla `lint`, `typecheck`, `test`, `conformance`, `lint-ratchet` i `shadow:`, więc pole wybierał model sondy. Zadanie `TASK-ORC-DEPVALIDATE-PROBE-001` miało sprawdzić, co się wtedy dzieje, zamiast to zakładać.

**Odtworzenie (szablon `33730a8`, atrapa modelu sondy, `checks: [typecheck, dep:validate]`).** Sonda uruchamia skrypt generycznie: `_chk dep:validate > /tmp/check-<warstwa>-N.log 2>&1; echo "EXIT:$?"` (ORC-014, ORC-015). Trzy odpowiedzi, które model mógł dać. (A) Czerwone wpisane do `lint`: warstwa wraca do implementera (2 wywołania), ale jako czerwony lint, z `tail` z wszystkich logów warstwy. (B) `skipped` albo brak pola: warstwa kończy GO, 0 ostrzeżeń, czerwone wyjście znika. (C) Czerwone w `lint` w sondzie bramki i GO od modelu: werdykt końcowy GO, `finalGateOverrides` puste, bo maszynowe nadpisanie miały tylko `conformance` i `projectLint`. Ścieżka `skipped` z ORC-017 istniała jako zdanie w prompcie, bez pola i bez ostrzeżenia w kodzie. ORC-116 nie widziało `dep:validate`, bo żaden regex nazw go nie obejmował. Telemetria zapisywała wynik jako `lint` albo wcale.

**Zmiana.** Wzorzec `projectLint`, bez nowego mechanizmu. `CHECKS_SCHEMA` dostaje `depValidate` (`pass|fail|skipped`) i `depValidateReport`, oba opcjonalne. `isDepValidateCheck` rozpoznaje dokładną nazwę `dep:validate` (`shadow:dep:validate` zostaje w `shadowLint`). Prompt sondy, tylko przy tej kontroli, wskazuje pole po nazwie skryptu (EXIT:0 = pass, niezerowy = fail, `Missing script` = skipped), zakazuje wpisu do `lint`, `typecheck`, `tests` i `conformance` i każe zwrócić w `depValidateReport` linie `error` z logu kontroli, a gdy ich nie ma, `tail -40` (ORC-073: linie istotne przed ogonem, bo skrypt potrafi wypisać tysiące `warn`). `probeIsRed` i pięć predykatów odroczeń (ORC-082, 099, 103) liczą `depValidate: fail` jak czerwień, więc warstwa wraca do implementera, a `depValidateFixText` dokleja raport do poprawki. `skipped` i brak pola dają ostrzeżenie warstwy (ORC-017) i ślepotę sondy bramki (ORC-116), a `probeFullyGreen` (ORC-179) nie uznaje takiej sondy za zieloną. W bramce końcowej czerwone `depValidate` zamienia GO na NO_GO z `cause=code` i wpisem `depValidate@<runda>` w `finalGateOverrides`, jak `projectLint`. Fakty `checks.depValidate` jadą do weryfikatora i bramki. Telemetria: `depValidate` na białej liście `PROBE_CHECK_FIELDS`, w schemacie `step.checks` i w aneksie ADR 0012. Każda z tych linii pojawia się tylko wtedy, gdy warstwa deklaruje `dep:validate` albo sonda zwróciła pole.

**Dowód.** `orchestrate-script` 185 (5 nowych: rozpoznanie po nazwie, brak śladu bez kontroli, czerwień w odroczeniach i schemacie, raport i fakty, okablowanie pętli i bramki), `orchestrate-flow` 33 (6 nowych: czerwona warstwa wraca do implementera z dosłownym raportem, czerwień w każdej próbie kończy `ESCALATE_AND_HALT` z `cause=code`, `skipped` i brak pola, nadpisanie GO w bramce z rundą naprawczą, brak śladu bez kontroli, osiem mutacji szablonu w pamięci), `telemetry-events` 33. Mutacje na prawdziwym pliku (usunięcie pola ze schematu, instrukcji z promptu, składnika `probeIsRed`, doklejenia raportu, nadpisania bramki; osobno biała lista i schemat telemetrii) czerwienią oba zestawy. Zero zmian dla projektów bez kontroli: 576 przebiegów szablonu z `33730a8` i nowego (zestawy `checks` warstwy i bramki, tryby sondy, opcje `verifySample` i `gateDelta`) dało identyczne wywołania (etykieta, prompt, model, klucze schematu) i identyczny raport. Kontrola negatywna z `dep:validate` w `checks`: 72 z 72 przebiegów się różni.

**Czego nie wiem.** Czy model sondy (Haiku) trzyma się mapowania na żywym przebiegu: testy używają atrapy, a mapowanie jest zdaniem w prompcie, jak przy `conformance`. Czy wyjście dependency-cruiser ma linie zaczynające się od `error`: format założyłem z reportera `err`, a `tests/firstpass/results/depcruise-eval.json` trzyma tylko liczby, więc przy innym formacie raport spada na `tail -40`, czyli na dawny problem zalewu `warn`. Drugi skutek zalewu zostaje: `tail` sondy (ORC-073) szuka linii własnego zakresu we wszystkich logach warstwy, także w logu `dep:validate`, więc dopóki skrypt w api wypisuje 23 264 ostrzeżeń, ten `tail` może je zebrać przy czerwieni innej kontroli. Tego nie zmieniłem, zostaje wymaganiem poprawki skryptu po stronie projektu (blok nadal nieaktywny). Czy brak skryptu daje u modelu `skipped`, a nie `fail`: opieram się na `Missing script` w logu, bez pomiaru.

**Claim.** Czerwone `dep:validate` z sondy warstwy cofa warstwę do implementera z dosłownymi liniami błędów z logu, a w sondzie bramki końcowej zamienia GO na NO_GO z `cause=code`; `skipped` i brak pola są w ostrzeżeniach raportu; projekt bez `dep:validate` w `checks` dostaje te same prompty, wywołania i raport co przed zmianą.

### ORC-181 — tryb weryfikatora warstwy „tylko kompletność zadania”, opcja `verifier_scope` domyślnie wyłączona (2026-11-29)

**Potrzeba.** Decyzja właściciela z 2026-11-29: w pilocie nowego flow (juz-ide-api-5) warstwy sprawdza głównie kod (typecheck, testy, conformance, lint-ratchet z ast-grep, `dep:validate`), a weryfikator warstwy ma sprawdzać wyłącznie kompletność zadania, nie jakość kodu. Bramka końcowa zostaje bez zmian. Dane K5 (`TASK-ORC-VERIFY-SAMPLING-001`): po GO weryfikatora bramka odrzuciła 121 razy w 1. rundzie, a z 51 par krok i reguła 9 było sprawdzalnych kodem, 3 widoczne w jednej warstwie, 4 dopiero między warstwami, 7 bez przypisania i 28 bez znanej reguły. Reguły, które weryfikator łapie dziś w warstwie, wypłyną w tym trybie dopiero w bramce, więc opcja wchodzi wyłączona i z kryterium wycofania.

**Zmiana.** `project.verifier_scope: full | completeness` w `project.yml` (tor jak `knowledge_collection`), przenoszony przez `materialize-runtime` do klucza najwyższego poziomu `runtime.yml`, czytany przez `orchestrate-prepare` do `args.verifierScope` i do `runMeta.flags`. Wybór miejsca: bez nowego bloku i bez lokalnego bloku z `extends`, bo to decyzja projektu, nie wkład stacku (`final_gate.model` i `block_params` wymagałyby bloku albo dwóch miejsc w `project.yml`); `--overrides` działa dodatkowo na jeden przebieg. Bez klucza `runtime.yml` i `inputs_hash` są takie same jak przed zmianą, ustawiony klucz zmienia `inputs_hash`. Zła wartość to twardy błąd w materializacji (exit 1) i w `prepare` dla `runtime.yml` oraz `--overrides` (exit 3). Funkcje bloku CORE: `verifierScopeOf`, `completenessBlock`, `COMPLETENESS_RULE_IDS`. W trybie `completeness` `buildVerifierPrompt` zwraca wcześnie, przed doborem kart: zostają zakres warstwy, fakty z sondy, lista zmienionych i usuniętych plików, pliki brudne i limit wywołań; wypadają karty reguł, blok delegacji, `CARD_PRECEDENCE` i `MINOR_REMINDER`. Dochodzi sekcja z pierwszeństwem nad checklistą z definicji agenta, zakazem oceny kodu, wyjaśnieniem braku kart, specem, analizą, decyzjami i drobnymi poprawkami oraz sześcioma punktami (jednostki, kryteria akceptacji, decyzje, drobne poprawki, zakres, obecność testów). Drobne poprawki idą do `minor_findings` (ORC-091), reszta do `violations` i `findings` z `ruleId` `completeness-unit|criteria|decision|scope|tests`. `delegationFor` zwraca `off` w tym trybie (karty i lista reguł nie trafiają do weryfikatora warstwy); `gateDelegationFor`, `buildFinalGatePrompt`, `cardsForFix`, `verify-noop`, `verifySample` i `dep:validate` bez zmian. Telemetria: `run.start.run.flags.verifierScope` (tylko `completeness`), `report.verifierScope` (tylko w trybie), schemat, `sanitizeRunMeta`, aneks ADR 0012.

**Dowód.** `orchestrate-script` 194 (9 nowych), `orchestrate-flow` 38 (5 nowych, osiem mutacji szablonu w pamięci), `orchestrate-prepare` 137 (6 nowych, w tym łańcuch `project.yml` → `materialize-runtime` → `prepare` w obie strony), `materialize-runtime` 35 (14 nowych), `telemetry-events` 34 (1 nowy). Zero zmian bez opcji: 576 wariantów (8 zestawów `checks` warstwy × 4 bramki × 6 trybów sondy × 3 opcje) szablonu z `615ed64` i nowego, po 3 wartości wyłączające (brak, `full`, `garbage`), czyli 1728 porównań wywołań (etykieta, prompt, model, klucze schematu) i raportu, 0 różnic; kontrola negatywna z `completeness`: 576 z 576 się różni. Trzynaście mutacji na prawdziwych plikach (wycięcie gałęzi trybu, instrukcji „nie oceniasz kodu”, pierwszeństwa nad definicją agenta, wyłączenia delegacji, śladu w raporcie, flagi w `buildRunFlags`, `sanitizeRunMeta` i schemacie, walidacji i odczytu w `prepare`, walidacji, wpisu i hasha w materializatorze) zaczerwieniło wskazane zestawy.

**Czego nie wiem.** Czy agent o szerokiej definicji trzyma się promptu: `code-quality-verifier` każe sprawdzać każdą regułę po ID, zatrzymać się przy pustej liście wzorców i dawać VETO za piramidę testów, a `ecc:*-reviewer` z natury recenzuje kod; testy używają atrapy i sprawdzają treść promptu, nie zachowanie modelu. Czy tryb obniża koszt i jak zmienia NO_GO bramki: brak pomiaru, plan i kryterium wycofania w `TASK-ORC-VERIFIER-COMPLETENESS-001`. Poprawka po NO_GO kompletności dostaje mniej kart (`cardsForFix` zostawia tylko karty cytowane przez ustalenie, a `completeness-*` nie cytuje żadnej), więc implementer pisze brakującą jednostkę bez kart z numerami reguł; zlecenie kazało `cardsForFix` zostawić, propozycja zmiany czeka na zgodę właściciela. Wpływ na limit okna zatwierdzenia skryptu (szablon +7,9 KB surowo) nie był mierzony na prawdziwym projekcie.

**Claim.** Weryfikator warstwy dostaje prompt bez kart reguł i bez listy reguł, z zakazem oceny kodu i punktami kompletności, wyłącznie gdy `args.verifierScope` to dokładnie `completeness` (z `project.verifier_scope`); bramka końcowa, poprawki implementera, `verify-noop`, `verifySample` i `dep:validate` działają jak przed zmianą, a bez opcji prompty, wywołania, raport i zdarzenia są takie same.

### ORC-182 — budżet implementera rośnie z rozmiarem warstwy, prompt ma próg ostrzegawczy, sonda niesie pliki z błędami typecheck (2026-11-29)

**Potrzeba.** Dane z telemetrii listopada: 23 z 1115 kroków implementera skończyło jako `died` (cichy zgon bez `StructuredOutput`), razem 68 USD. W api-5 (TS-API-REACH-KANON-ALIGN-001) dwa takie kroki padły na dokładnie 40 wywołaniach, razem 6,5 USD. Udane implementery: p50 11 wywołań, p90 41, max 280. Limit `DEFAULTS.implTurns = 40` leży więc na p90, a prompt mówił „~40 tur", czyli agent mierzył w sam limit. Weryfikator i bramka rosną z liczbą plików od ORC-085, implementer nie. Osobno: typecheck w sondach warstw padał w 67% (api-5, 11-28) i 50% (api-2, 11-29) sond wobec 0-14% wcześniej, a telemetria nie niosła ani treści, ani listy plików.

**Zmiana A.** `implBudget(a, layer, priorFiles)`: jawny `budgets.implement` wygrywa (także ponad sufit), inaczej `min(80, 40 + 2 × max(0, n − 10))`, gdzie `n` to większa z dwóch liczb: pliki wymienione z nazwy w `effectiveDirs(layer)` (wpisy z rozszerzeniem w `layers_scope` i `units[].dirs`) oraz pliki zmienione w poprzedniej próbie warstwy. Katalog liczy się jako 0, bo szablon nie ma filesystemu, a liczenie całych katalogów zawyżałoby budżet warstwy, która dotyka kilku plików. `DEFAULTS.implTurns` zostaje 40: p50 = 11 pokazuje, że większość kroków go nie potrzebuje, a podniesienie dla wszystkich wymagałoby pomiaru. Dwa wywołania na plik to założenie (odczyt i zapis), sufit 80 to dwukrotność domyślnej i p90; krok na 280 wywołań ma być podzielony na `units[]`. Ta sama liczba idzie do `maxTurns` kroku i do promptu (`buildImplPrompt(…, turnsLimit)`); trzy miejsca wywołania: pętla warstwy, `doc-fixes`, `final-fix`. Prompt: twardy limit N wywołań narzędzi, skutek przekroczenia (krok bez wyniku, praca przepada), próg `floor(0,8 N)` jako liczba i polecenie, by przy progu nie zaczynać nowych plików, oddać wynik ze stanem częściowym i wpisać do `changed_files` tylko to, co zapisane.

**Zmiana B.** `normalizeProbeChecks` dokłada `typecheckErrors` i `typecheckFiles` (unikalne, do 20, bez treści błędów) tylko przy `typecheck: fail`, wyliczone z `tsErrors` sondy, a gdy puste z `tail`. Prompt sondy i `CHECKS_SCHEMA` bez zmian: `tsErrors` to już dosłowne linie błędów, które silnik parsuje (ORC-082), więc osobne pole od modelu sondy dublowałoby je liczbą i listą do policzenia i przepisania przez Haiku, bez możliwości sprawdzenia na żywo. Parser w `telemetry-rules.mjs` to kopia `typecheckErrorPaths` z szablonu, zgodność pilnuje test. Schemat `step.checks` i aneks ADR 0012 (drugi wyjątek od §3, na zasadach `ruleHits[].file`: tylko lokalne surowe zdarzenia).

**Zmiana C (bez zmiany kodu).** `ts` zdarzenia `step.end` to `startedAt` kroku w `scripts/workflow-metrics-collect.mjs:149`, nie w szablonie. Poprawka nie jest jednoliniowa: `telemetry-legacy.mjs` sortuje kroki po `ts` i wiąże po nim próby i werdykty, a plik jest zmieniany w innym worktree. Opisane w zadaniu.

**Dowód.** `orchestrate-script` 197 (3 nowe: tabela budżetu i stała 40, liczenie plików z nazwy i priorytet liczby zmierzonej, treść promptu), `orchestrate-flow` 42 (4 nowe: skalowanie i ten sam limit w prompcie, druga próba po 25 plikach, `final-fix`, siedem mutacji szablonu w pamięci), `telemetry-events` 36 (2 nowe, w tym zgodność parsera z silnikiem na 6 próbkach), `telemetry-rollups` 24 (1 nowy: ścieżki nie dochodzą do rollupu). Rozmiar szablonu 242 580 → 245 803 B (limit 524 288).

**Czego nie wiem.** Czy zmiana A dotyka tych 23 kroków: telemetria nie niesie rozmiaru zakresu, a warstwy zakreślone katalogami dostają w pierwszej próbie nadal 40. Czy opłaca się kosztowo: krok, który i tak padnie, kosztuje na 80 wywołaniach ok. dwa razy tyle, więc zmiana się zwraca, gdy ponad połowa kroków padających na 40 kończy się poniżej 80; nie zmierzono. Czy próg 80% (32 z 40) nie skraca pracy udanych implementerów (p90 = 41, więc ponad 10% przekracza 32 wywołania). Czy agent trzyma się progu: testy sprawdzają tekst promptu na atrapie. `typecheckErrors` jest ograniczone przez `head -60`.

**Claim.** Krok implementera dostaje limit `min(80, 40 + 2 × (n − 10))` wywołań, gdy zakres wymienia z nazwy lub poprzednia próba zmieniła `n` > 10 plików, a bez takiego zakresu i bez jawnego `budgets.implement` dokładnie 40; ten sam limit i próg ostrzegawczy 80% są w prompcie; czerwony typecheck sondy niesie w `step.checks` do 20 plików i liczbę błędów, a zielony i `skipped` nie dostają nowych pól.

### ORC-183 — `agy` jako recenzent fazy, opcja domyślnie wyłączona (2026-12-29)

Decyzja właściciela (TASK-MULTI-AGENT-002): infrastruktura pod wielu agentów, pilot w juz-ide-api-test. `agy` doradza, werdykt
wydaje Claude. Recenzja analizy w próbie: ok. 6 min, 500 tys. tokenów, 6 zarzutów, część trafnych. Skrypt pracuje w tle,
a agent sondy dopytuje co najwyżej po 100 s, bo Workflow ubija agentów bez postępu, a próg nie jest udokumentowany.
Wynik recenzji jest pamiętany po treści diffu, więc ponowna weryfikacja tego samego kodu nie płaci drugi raz. Bramka
końcowa nie ma recenzji: warstwy to fazy, a całość zmiany ocenia weryfikator. Potwierdzony zarzut pominięty na liście
naruszeń silnik dopisuje sam i zamienia GO na NO_GO.

### ANL-064 — recenzja `agy` przed bramką akceptacji (2026-12-29)

Ten sam krok w `/analyze` (artefakt i plik taska), tylko przy `agy_review` albo `--agy-review`. Wyłączona opcja to zero
wywołań i zero śladu; to reguła promptu, więc kodem da się sprawdzić tylko skrypt i wyjście `prepare`.

