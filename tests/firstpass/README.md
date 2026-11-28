# tests/firstpass — materiały do TASK-ORC-FIRSTPASS-001

Wszystko poniżej powstało na lokalnym klonie `/opt/projects/_replay/firstpass-api` (SHA korpusu EVAL-003). `juz-ide-api-develop` i instancje nie były ruszane.

| Plik | Co to |
|---|---|
| `ast-grep/` | 3 reguły strukturalne (logger N5, controller N1, CH2+QH2) i `sgconfig.yml` |
| `juz-ide-api-astgrep.patch` | gotowy patch dla juz-ide-api: zależność `@ast-grep/cli`, skrypt `lint:astgrep`, adapter `tools/lint-ddd/astgrep.mjs`, wpięcie w `lint:ddd:ratchet`, test adaptera |
| `results/*.json` | wyniki pomiarów (ast-grep, dep:validate, Semgrep) |
| `stryker/stryker.mentions.config.json` | konfiguracja Strykera do uruchomienia przez właściciela (nie uruchomiona, patrz niżej) |

## Zastosowanie patcha w juz-ide-api (robi właściciel)

```bash
cd <juz-ide-api, czysta gałąź od develop>
git apply --check /opt/projects/_claude-patterns-firstpass/tests/firstpass/juz-ide-api-astgrep.patch
git apply /opt/projects/_claude-patterns-firstpass/tests/firstpass/juz-ide-api-astgrep.patch
pnpm install --frozen-lockfile        # lockfile jest w patchu
node tools/lint-ddd/tests/astgrep-adapter.test.mjs
pnpm lint:astgrep                     # cały src: ok. 35 trafień dziś (33 console w 5 plikach narzędziowych, 2 userId w admin-revoke)
pnpm lint:ddd:ratchet --base HEAD     # ratchet liczy teraz także reguły astgrep/*
```

Ratchet liczy trafienia per plik, więc dług sprzed zmiany (35 trafień) nie blokuje; blokuje tylko wzrost w zmienionym pliku.
Wyjątek dla ast-grep zapisuje się natywnie: `// ast-grep-ignore: <id-reguły>` (marker `LINT-EXCEPTION` działa tylko dla ESLint).

Delegowanie do lintu (osobny krok, po zatwierdzeniu): dopisać do `delegated_rules` w `project.yml` → `block_params.lint-delegation`
`logger-pattern_summary#N5`, `controller-schema-pattern_summary#N1`, `command-handler-pattern_summary#CH2`, `query-handler-pattern_summary#QH2`,
a po zmianie uruchomić `materialize-runtime`, `audit-projects`, `verify-project-setup`.

## Stryker — dlaczego nie uruchomiony

Stryker uruchamia testy przez runner `vitest`. W tej sesji bramka `block-unscoped-tests` (ORC-149) blokuje bezpośredni `vitest`
i dopuszcza tylko `pnpm test:e2e|integration <pliki>`. Zadanie kazało zatrzymać się przy blokadzie, więc bramki nie obchodzono
(ani przez `allowUnit` w `.claude/test-guard.json` klona, ani przez wywołanie Strykera inną ścieżką). Aby zmierzyć:

```bash
cd /opt/projects/_replay/firstpass-api     # klon, nie instancja
pnpm add -Dw @stryker-mutator/core @stryker-mutator/vitest-runner
# zezwolić na testy jednostkowe w KLONIE (decyzja właściciela): .claude/test-guard.json → allowUnit
cp /opt/projects/_claude-patterns-firstpass/tests/firstpass/stryker/stryker.mentions.config.json stryker.config.json
( time npx stryker run ) 2>&1 | tee /tmp/stryker-mentions.log
```

Do decyzji potrzebne: czas przebiegu, wynik mutacji (zabite, przeżyłe, bez pokrycia) i liczba przeżywających mutantów w kodzie z dobrymi testami.
