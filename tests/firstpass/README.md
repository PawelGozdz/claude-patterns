# tests/firstpass — materiały do TASK-ORC-FIRSTPASS-001

Wszystko poniżej powstało na lokalnym klonie `/opt/projects/_replay/firstpass-api` (SHA korpusu EVAL-003). `juz-ide-api-develop` i instancje nie były ruszane.

| Plik | Co to |
|---|---|
| `ast-grep/` | 3 reguły strukturalne (logger N5, controller N1, CH2+QH2) i `sgconfig.yml` |
| `juz-ide-api-astgrep.patch` | gotowy patch dla juz-ide-api: zależność `@ast-grep/cli`, skrypt `lint:astgrep`, adapter `tools/lint-ddd/astgrep.mjs`, wpięcie w `lint:ddd:ratchet`, test adaptera |
| `results/*.json` | wyniki pomiarów (ast-grep, dep:validate, Semgrep, Stryker) |
| `stryker/stryker.mentions.config.json` | konfiguracja Strykera i zawężona konfiguracja testów klona (pomiar wykonany) |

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

## Stryker — wynik i jak powtórzyć

Zmierzone na kontekście `mentions` (20 plików, 11 specyfikacji, 624 mutanty); wynik w `results/stryker-eval.json`.
Zasady pomiaru: `juz-ide-api-develop` nietknięte, `allowUnit` w klonie ustawił sam projekt, uruchamiany jest Stryker (runner testów
nie jest wołany wprost), reportery tylko lokalne (`clear-text`, `json`), bez dashboardu i kluczy API.

```bash
cd /opt/projects/_replay/firstpass-api     # klon, nie instancja
pnpm add -Dw @stryker-mutator/core @stryker-mutator/vitest-runner
cp /opt/projects/_claude-patterns-firstpass/tests/firstpass/stryker/stryker.mentions.config.json .
cp /opt/projects/_claude-patterns-firstpass/tests/firstpass/stryker/vitest.mentions.config.ts .
( time pnpm exec stryker run stryker.mentions.config.json ) 2>&1 | tee /tmp/stryker-mentions.log
```

Pułapki: plik konfiguracji jest argumentem pozycyjnym (`-c` to `--concurrency`); pod pnpm trzeba jawnie podać `plugins`;
konfiguracja testów projektu bez zawężenia `include` odpala cały zestaw jednostkowy, a początkowy przebieg pada na niezwiązanym teście.

Instalacja Semgrepa została usunięta decyzją właściciela (venv i `~/.semgrep`); wynik zostaje w `results/semgrep-eval.json`, a odtworzenie pomiaru (`scripts/firstpass/eval-semgrep.mjs`) wymaga ponownej instalacji: `pip install semgrep==1.187.0` w venv i uruchomienia z `--metrics=off` (skrypt już to robi).
