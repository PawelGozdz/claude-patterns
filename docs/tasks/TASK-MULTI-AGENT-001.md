---
id: TASK-MULTI-AGENT-001
title: 'Pilot: agy czyta instrukcje i wybrane skille w juz-ide-api-test'
type: feature
status: backlog
priority: P2
story_points: 3
created_date: 2026-12-29
updated_date: 2026-12-29
assignee: '@unassigned'
labels: [multi-agent, agy]
depends_on: []
source: 'decyzja właściciela 2026-12-29: infrastruktura pod wielu agentów, pilot w juz-ide-api-test'
---

# TASK-MULTI-AGENT-001

## 🎯 Goal

`agy` uruchomione w `/opt/projects/juz-ide-api-test` zna zasady projektu i ma kilka wybranych skilli, a praca
Claude Code w tym katalogu działa jak dotąd.

## Zmiany

- `AGENTS.md` z częścią wspólną `CLAUDE.md` (limit roboczy 24 KB), na czas pilota jako kopia poza gitem.
- `.agents/skills.json` wskazujący katalog skilli w claude-patterns z `include_only` (5–10 skilli, nie 204).
- Pliki pilota poza gitem (`.git/info/exclude`): juz-ide-api-1..8, develop i test to to samo repo.

## Uwaga

- `CLAUDE.md` jest śledzony w gicie, więc pilot go nie zmienia. Podział na `AGENTS.md` i `CLAUDE.md` z `@AGENTS.md`
  robi po pilocie generator (`generate-claude-md.sh`), nie ręka; do tego czasu treść się dubluje.

## Kryteria

- [ ] `agy -p --mode plan` poprawnie odpowiada na 3 pytania o zasady projektu i wymienia dostępne skille.
- [ ] `git status` w projekcie nie pokazuje plików pilota, a kontekst sesji Claude Code się nie zmienia.
- [ ] Sprawdzone: czy `--mode plan --sandbox` pozwala cokolwiek zapisać (próba w kopii).
- [ ] Sprawdzone: wynik `agy -p` po wylogowaniu i przy limicie (kod wyjścia, pole `status`).
- [ ] Sprawdzone: które z wybranych skilli zawodzą przez odwołania do narzędzi Claude.

## Wyniki prób 2026-12-29 (katalog próbny, `agy` 1.6.5 przez bramę, `--no-server`)

- Zasady z `AGENTS.md`: 3/3 odpowiedzi poprawne.
- Skille projektu: **nie załadowały się** ani przez `.agents/skills.json`, ani przez dowiązanie w `.agents/skills/`.
  Widać wbudowane i z `~/.agents/skills/`. Hipoteza (niepotwierdzona): wymagany zaufany katalog
  (`~/.gemini/trustedFolders.json`).
- Zapis w `--mode plan --sandbox`: nic nie powstało, ale zatrzymał to brak zgody na polecenia w trybie `-p`.
  Ochrona przez `plan`/`sandbox` **niepotwierdzona**.
- Niezalogowany: kod 1, `status: ERROR`, po ok. 60 s. Limitu nie da się wywołać na żądanie.
- Nowy `agy` to shim `~/.local/gw-shims/agy` (brama AI); uruchamiać w świeżym panelu.

## Skille: przyczyna ustalona 2026-12-29 (poprawia hipotezę o zaufanym katalogu)

W repo z commitem, w niezaufanym katalogu, `agy -p`: zwykła kopia skilla w `.agents/skills/<nazwa>/` **ładuje się**;
dowiązanie do katalogu skilla i `.agents/skills.json` (ścieżka poza projektem) **nie**. Dowiązanie całego
`.agents/skills` niesprawdzone. Kierunek: generator kopiuje wybrane skille i wykrywa rozjazd (`--check`).

## Porównanie `claude` i `agy` 2026-12-29 (generator `scripts/sync-agy-config.mjs`)

- Na 6 pytań o zasady oba odpowiedziały zgodnie.
- Skille: `agy` ma 19 z 23 skilli projektu; brakujące 4 mają `disable-model-invocation: true` (ukryte przed modelem celowo).
- Reguł w kopii ok. 100 KB: `agy` dostaje część jako same odnośniki (limit 20 tys. tokenów).
- **Claude Code 2.1.358 nie ładuje reguły z `paths:` leżącej w dowiązanym katalogu** `.claude/rules/*`
  (zwykły katalog: ładuje). Commit `7b24427` wyłączył tak 11 reguł DDD; przywrócone w drzewie roboczym.
- Hooki, komendy, `/analyze` i `/orchestrate` w `agy` nieobjęte.
