# Recenzji `agy` nie było — pytanie o Claude (TASK-MULTI-AGENT-007)

Dotyczy każdej recenzji ze `status: skipped` i `reason` innym niż `no-diff` (`limit`, `auth`, `no-binary`,
`timeout`, `error`, `bad-json`, `empty`). Nie zastępuj dostawcy po cichu i nie pomijaj recenzji po cichu.

**Kiedy pytać.** `/analyze`: od razu, przed dalszym krokiem. `/orchestrate`: po powrocie Workflow, przed raportem
końcowym (skrypt w tle nie może pytać), jedno pytanie łącznie dla wszystkich warstw z `report.agyReview`.

**Pytanie** (`AskUserQuestion`), z podaniem powodu, modelu i warstw:

1. „Recenzja przez Claude" (zalecane)
2. „Ponów `agy`"
3. „Bez recenzji"

**Recenzja przez Claude.** Jeden świeży agent (nie ten, który implementował ani weryfikował) dostaje ten sam
materiał: diff warstwy albo artefakt analizy oraz plik taska. Zakaz edycji. Zwraca zarzuty z plikiem, linią
i wagą. Każdy potwierdź w kodzie albo odrzuć, tak jak zarzuty `agy`. W `/orchestrate` potwierdzone zarzuty
wypisz i zapytaj, czy poprawiać.

**Ślad.** W artefakcie albo `.claude/run-state/{TASK-ID}.report.md`: powód pominięcia i wybór człowieka.
Gdy recenzował Claude, telemetrię zapisz z `--provider claude` i jego modelem.
