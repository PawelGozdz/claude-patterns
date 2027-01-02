# Triage skrzynki `docs/tasks/_inbox/`, 2027-01-02

Przeczytane wszystkie rekordy `proposed`, `promoted` i `expired` (1005) przez 6 agentów. Werdykty pochodzą z czytania kodu, bez odtwarzania przebiegów, i nie były ponownie weryfikowane poza punktami oznaczonymi „sprawdzone”. Szczegóły: `part1.md`…`part6.md`, przypisanie rekordów: `verdicts.tsv`.

Uwaga: raporty `part*.md` powstały przed cofnięciem poprawki TP5. Gdzie piszą, że TP5 jest naprawione na gałęzi, to nieaktualne.

## Werdykty (liczone z `verdicts.tsv` przed korektą TP5)

| Werdykt | Rekordy |
|---|---|
| open-engine | ok. 580 |
| fixed | ok. 149 (w tym poprawka podziału kart z tej gałęzi) |
| open-project | 98 |
| noise | 92 |
| unverified | 86 |

## Proponowana kolejność

Małe (S):
1. Karty TS/DDD trafiają do projektów Flutter (`blocks/flutter.yml`).
2. Budżet implementera: `maxTurns: 40` we frontmatterze (sprawdzone) unieważnia skalowanie ORC-182.
3. Ostrzeżenie ORC-128 w `orchestrate-prepare.mjs` nie działa przy zawężonym zakresie (brakujące pliki w `units[]`).
4. Sondy i hash drzewa biorą katalog z cwd agenta zamiast ze ścieżki projektu.
5. Karta VO7 każe pisać `getEqualityComponents()`, którego biblioteka nie używa.
6. Fałszywe alarmy hooków: heredoc z „jest” (`block-unscoped-tests`), `git merge-base` i `tag -l` (`block-subagent-commit`).
7. `final_checks` typu `test:orchestrator` po cichu zamieniane na scoped-tests, raport pokazuje pass.
8. Pliki taska i TM zapisane przez `/analyze` liczone jako cudze.

Średnie i duże (M/L):
- Jednostki analizy bez plików, których wymaga zmiana (speci, wołający, wiring). Reguły ANL są tylko w prompcie.
- Karty DDD dla jednostek CI, skryptów i dokumentów (`card-scope.mjs` patrzy tylko na tagi).
- Luki i sprzeczności w treści kart.

## Wymaga decyzji właściciela

- **TP5 kontra hook.** `check-test-implementer-scope.js` celowo blokuje `BUSINESS_RULES` agentowi od testów (TASK-ENGINE-GUARDRAILS-001), a karta TP5 każe go aktualizować. Albo hook dopuszcza ten plik (pilnuje weryfikator), albo znaczniki przechodzą do jednostki domain i zmienia się karta.
- Osobna warstwa dla CI, skryptów i dokumentów.
- Około 30 błędów produktu zauważonych poza zakresem (`part5.md`) do backlogu juz-ide-api.
