# `/analyze` krok 2.b — recenzja `agy` (ANL-064)

Czytasz to tylko przy włączonej opcji (`commands/analyze.md`, krok 2.b).

Po zapisie artefaktu i kroku 2.a, przed STOP:

> `<claude-patterns>` w tym pliku to repozytorium, w którym leży ten plik, dla wszystkich poleceń poniżej.

```
node <claude-patterns>/scripts/agy-review.mjs --project {ABSOLUTNY korzeń projektu} --phase analysis \
  --file project-orchestration/analysis/{TASK-ID}.analysis.md --context <plik taska>
```

Bash z `timeout: 120000`. Dopóki `status` = `running`, powtórz TO SAMO polecenie (recenzja trwa do ok. 9 minut).

- `status: reviewed`: KAŻDY zarzut potwierdź celowanym Read/Grep w kodzie albo odrzuć. Potwierdzony popraw w artefakcie
  (`decisions`, `open_questions`, ryzyka) wg zwykłych reguł ANL; decyzji człowieka nie podejmuje za niego ani `agy`, ani Ty.
  Dopisz sekcję `## Recenzja agy`: model, tokeny, przy każdym zarzucie „potwierdzony/odrzucony — dlaczego".
- `status: skipped`: wykonaj `<claude-patterns>/docs/agy-review-fallback.md` (zapytaj, czy recenzować przez Claude);
  w `## Recenzja agy` zapisz powód (`reason`) i wybór.

Gdy `runtime.yml` ma `delegation.review.tier`, dodaj `--tier <wartość>` (bez niego: `auto`, skrypt dobiera sam).
Po rozstrzygnięciu zarzutów zapisz telemetrię (runId otwartego przebiegu `analyze`; wartości z JSON-a recenzenta):

```
node <claude-patterns>/scripts/telemetry-emit.mjs step --process analyze --project {korzeń} --run-id {runId} \
  --step-id agy-review --role external-review --outcome ok --provider agy --model {model} --tier {tier} \
  --review-status {status} --findings {n} --confirmed {n} --rejected {n} --duration-seconds {n} --tokens-total {n}
```

`agy` doradza: nie zmienia `analyze.exit` ani statusu artefaktu. Po poprawkach powtórz 2.a (bez drugiej recenzji).
