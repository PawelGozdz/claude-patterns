# Triage part6 (165 rekordów)

Stan sprawdzony w `/opt/projects/_claude-patterns-inbox-cleanup` (z niezacommitowanymi zmianami). Skróty: `T` = scripts/workflow/orchestrate.template.mjs, `P` = scripts/orchestrate-prepare.mjs. "Otwarte" oznacza: czytałem kod i nie znalazłem poprawki; nie odtwarzałem przebiegów.

## Werdykty
open-engine: 76, fixed: 41, open-project: 22, noise: 19, unverified: 7

## Otwarte klastry silnika (wg priorytetu)

### 1. probe-cwd — sonda i hash drzewa zależą od cwd agenta (6 rek., M→S)
- Problem: gdy powłoka sesji stoi w scratchpadzie, sondy i hash drzewa nie działają (fałszywe fail, werdykty bez hasha, czasem cause=code).
- Przykłady: DEV-orc-139, DEV-orc-104, DEV-orc-104-implementation-u1-hop.
- Dowód: T ~761 `_root=$(git rev-parse --show-toplevel)` i T ~484 `treeHashCmd` biorą korzeń z cwd; P:1119 zna `args.project`, ale szablon nie używa go jako kotwicy (grep `a.project` bez trafień).
- Poprawka (S): prepare przekazuje bezwzględny korzeń repo, sonda i hash robią `cd` do niego. Może też tłumaczyć DEV-orc-149-testing-w2-tests (allowUnit szukany od cwd; niezweryfikowane).

### 2. flutter-checks — gołe `flutter analyze` zawsze czerwone (9 rek., S)
- Problem: EXIT:1 od zastanych info/warning i nieaktualnego codegen daje BLOCKED_BY_PRIOR; nazwy padających testów Darta nie są wyłapywane.
- Przykłady: DEV-orc-088-domain-venue-contract, DEV-orc-062-domain-job-query, DEV-orc-062-presentation-testy-tras.
- Dowód: blocks/clean-arch.yml:62-73 ma `flutter analyze` bez flag (staged zmiana dodała tylko katalogi). Wzorzec `testFailPaths` w T ~2087 to `FAIL|FAILED`, bez formatu Darta.
- Poprawka (S): `flutter analyze --no-fatal-infos --no-fatal-warnings` w bloku (potem materialize); osobno parser `[E]` dla testów.

### 3. probe-llm-fidelity — wynik sondy przepisuje model (8 rek., L)
- Problem: Haiku parafrazuje błędy, myli pola, zwraca `skipped`, a czasem wykonuje cudze polecenie zamiast sondy.
- Przykłady: DEV-orc-098, DEV-orc-123-final-gate, DEV-orc-116-final-gate.
- Dowód: T `buildProbePrompt` (~761-960) to instrukcje tekstowe; ORC-116/137 dodały ostrzeżenia i zasady cytowania, najnowsze zgłoszenie 2026-12-25.
- Poprawka (L): skrypt `run-checks.mjs` uruchamia checks i drukuje JSON (pola, tsErrors, testFailFiles); sonda tylko go przekazuje. Ten sam skrypt załatwia też klaster 4.

### 4. tree-hash-transcribe (3 rek., S)
- Problem: długie polecenie hasha przepisane przez sondę z błędem składni, więc brak hasha.
- Przykłady: DEV-orc-150, DEV-orc-139-testing-session-audit-tests.
- Dowód: T ~476-486 wkleja do polecenia listę wykluczeń (do 300 plików brudnych); `scripts/orchestrate-tree-hash.mjs` istnieje, ale sonda w Workflow go nie używa.
- Poprawka (S): sonda woła skrypt z plikiem wykluczeń.

### 5. explore-task-unavailable + implementer-no-bash (6 + 9 rek., S/M)
- Problem: prompt każe delegować do Explore, którego w przebiegu nie ma (raz zjadło cały limit 40 wywołań); implementerzy bez Bash nie zrobią lintu, codegen ani instalacji zależności.
- Przykłady: DEV-agent_note-prompt-kaze-lokalizowac-przez-subagenta-explore-a, DEV-infra-pnpm-lock-yaml, DEV-infra-lib-shared-rating-tags-domain-entities-rating-14fd9acf.
- Dowód: T:212 `SEARCH_BUDGET` doklejany w T:397; `domain-application-implementer.md:79,181` i `flutter-implementer.md:112` każą używać Task; `disallowedTools: Bash` w obu.
- Poprawka: (S) usunąć nakaz Explore albo uwarunkować go dostępnością narzędzia; (M) krok mechaniczny silnika dla install/codegen/lint po warstwie i `cause=machine` przy braku zależności.

### 6. behavior-net-false-positive (4 rek., S)
- Problem: `reclassifyMinor` zamienia GO w NO_GO za słowa `rollback`, `Result.fail`, `queue.add` w uwagach o komentarzach i logach.
- Przykłady: DEV-orc-141-application, DEV-agent_note-reclassifyminor-orc-141-obraca-go-w-no-go-gdy-d.
- Dowód: T:1468 `BEHAVIOR_NET` nadal je zawiera; ORC-169 zwalnia tylko ścieżki testowe.
- Poprawka (S): pominąć uwagi o komentarzu/treści logu bez znacznika `[zachowanie]`, albo zostawić sam znacznik.

### 7. final-gate-gaps i final-fix-noop (2 + 1 rek., ale x7 i x6 wystąpień; M)
- Problem: NO_GO z samego `unverified_scope`, bo sonda czerwona od cudzego pliku; brak zmiany w jednej grupie naprawczej pomija ponowną bramkę dla wszystkich.
- Przykłady: DEV-orc-098-final-gate, DEV-no_go-unverified-scope, DEV-no_go-po-rundzie-naprawczej-bramki-koncowej-helper-prze.
- Dowód: T `finalGapsAcceptable` (~1700) wymaga zielonej sondy na całości; T ~3515-3521 ustawia `ok=false` przy noop, T ~3737 ponawia bramkę tylko przy `repaired`.
- Poprawka: porównywać czerwień z plikami zadania (baseline); ponawiać bramkę, gdy jakakolwiek grupa zmieniła drzewo.

### 8. red-baseline-preflight i env-block (3 + 2 rek., M)
- Problem: nieaktualne node_modules, błędy bez właściciela (database.types.ts) i testcontainers zatrzymują warstwę dopiero po spaleniu tokenów.
- Przykłady: DEV-orc-062-domain-domain, DEV-orc-082-domain-domain-ports-errors, DEV-agent_note-env-blocked-testcontainers-ryuk-failed-to-bind-h.
- Dowód: w P brak kontroli lockfile/baseline (grep `node_modules|frozen-lockfile` daje tylko import YAML); TASK-ORC-ENV-BLOCK-001 ma `status: todo`.
- Poprawka (M): prepare porównuje lockfile z node_modules i uruchamia typecheck bazowy.

### 9. Małe, tanie poprawki (S każda)
- threat-model-when (5 rek., w tym powtórki): regex w blocks/node.yml:50 i flutter.yml:37 to `auth|pii|cross_context|public_api`; nestjs.yml:38 bez RODO/erasure, moderacji, widoczności, tożsamości. Przykłady: DEV-anz-slot-when-gap, DEV-anz-stage-skipped.
- dirty-vs-orc144 (2): `orphanFindingFiles` (T ~2252) nie odfiltrowuje `dirtyAtStart`, wyjątek koliduje z ORC-042. DEV-config-orc-144.
- halt-cause-shared-log (1 rek., x3): `blockedByPrior` (T ~2408) nie ustawia `cause`, więc `statusLine` mówi "awaria narzędzi"; logi `/tmp/check-<warstwa>-N.log` są wspólne dla worktree i `rm -f` kasuje cudze (T ~768). DEV-orc-083. Priorytet wysoki jak na rozmiar.
- missing-agent-preflight (3, x15 w DEV-anz-agent-missing): P:517 `if (!existsSync(file)) continue;` milczy o brakującym agencie.
- answered-by-delegate (2): P:747-749 przyjmuje tylko `auto|human`. DEV-anz-answer-source.
- playwright-scoped-tests (2): `classifyTestFile` traktuje `test/e2e/*.spec.ts` jako unit i odpala vitest. DEV-orc-149-web-web-visual.
- optional-no-create-when (1): P:1021 i T `layerPlan` pomijają warstwę `optional` bez `create_when` bez ostrzeżenia.

### 10. Pozostałe
- workflow-unavailable (2 rek., x51): TASK-ORC-WORKFLOW-FALLBACK-001 `status: todo` (M). Najwięcej wystąpień w tej paczce, ale to odmowa dialogu, nie błąd kodu.
- scoped-tests-coverage (3, M): `tools/scoped-tests/run.mjs` uruchamia tylko zmienione pliki testowe, więc niezmieniony guardian nie pada (DEV-other-src-shared-infrastructure-messaging-outbox-te-1dacd256).
- test-scope-ownership (1 otwarty, M): infrastructure-implementer edytował `__tests__` mimo zakazu; silnik tego nie egzekwuje (sprawdziłem tylko, że hook zakresu dotyczy test-implementera z nazwy, treści nie czytałem).
- delta-gate-assert-scripts (1, S): skrypt z asercjami bez bloków `it/test` daje przyrost 0 (T `deltaGateFails`).

## Naprawione (dowody)
- Bramka końcowa: `maxTurns: 60` w weryfikatorach (wpis 2026-10-03 w definicjach), ORC-098.
- Mapowanie sondy: ORC-151, ORC-137, ORC-106, ORC-107.
- create_when i emit-script: ORC-113, ORC-114; blocks/astro-content.yml:33,40 ma regexy.
- Bramka przyrostu testów: ORC-096, ORC-105, ORC-131, ORC-171.
- Brudne pliki: ORC-124, ORC-130, ORC-150. Odroczenie typechecku: ORC-082, ORC-107.
- Commity agentów: hook block-subagent-commit.js (hooks/hooks.json:30).
- Karty >25k: podział w scripts/lib/script-offload.mjs (staged w tej gałęzi, niezacommitowane).
- Inne: ORC-117, ORC-135, ORC-145, ORC-146, ORC-067/125, ANL-006 (commands/analyze.md:186), ORC-134 (OOM tsc), DS5/DS6 w karcie domain-service. Dla części pozycji z tej grupy dowodem jest wpis w historii reguł i zgodność dat, bez odtworzenia.

## Projekty satelitarne (open-project)
- Dryf floty (6 rek., x100+ wystąpień): runtime.yml i szablony. Uruchomić `node scripts/audit-projects.mjs --fix-templates --fix-runtime` po scaleniu.
- Konfiguracja checks w projektach (7): brak lint/format:check, lint-ratchet bez `verification.lint_ratchet`, nieprzebudowane dist.
- Repo i środowisko (reszta): openapi:generate, load:generate, configi vitest, PATH z node.

## Noise / unverified
- noise: jednorazowe decyzje w zadaniach, Grep niedostępny, recenzja agy, odmowy uprawnień, efemeryczny worktree.
- unverified: kompletność weryfikatora warstwy (ORC-181 opt-in), test-guard allowUnit, dwie kolizje zakresu spec/implementer.
