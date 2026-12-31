---
id: DEV-plan-openapi-json
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: openapi.json
first_seen: 2026-12-13
last_seen: 2026-12-30
occurrences: 3
projects:
  - juz-ide-api-2
  - juz-ide-api-8
---

# DEV-plan-openapi-json

## Occurrences

- 2026-12-30 juz-ide-api-2 (TS-GP-EDIT-AFTER-HIDE-001) run `wf_08290668-94b` warstwa `infrastructure:infrastructure` — openapi.json jest w layers_scope warstwy infrastructure i na liście niedokończonych z poprzedniej próby, ale zasada właściciela w tej samej instrukcji zabrania go generować i edytować; plik zostaje do ręcznej regeneracji przez człowieka.
- 2026-12-16 juz-ide-api-8 (TS-SEC-PENTEST-1214-EXPOSURE-001) run `wf_b43bd989-b4a` warstwa `infrastructure:health` — Jednostka miała w zakresie openapi.json, który jest w .gitignore.
- 2026-12-13 juz-ide-api-2 (TS-MOD-QUEUE-BLIND-DECISIONS-001) run `wf_206186fc-6d2` warstwa `infrastructure:api-and-consumer` — Jednostka wymienia openapi.json w dirs, a plik jest w .gitignore (artefakt generowany), więc warstwa nie może go dostarczyć w diffie.
