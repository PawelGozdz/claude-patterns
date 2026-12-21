---
id: DEV-scope-src-shared-database-types-generated-ts
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/shared/database/types/generated.ts
first_seen: 2026-12-13
last_seen: 2026-12-13
occurrences: 2
projects:
  - juz-ide-api-6
---

# DEV-scope-src-shared-database-types-generated-ts

## Occurrences

- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `infrastructure:infra-tags-wiring` — generated.ts nie zawiera tabel rating_tag_* z migracji 375, więc strażnik anonymization-pii-inventory nie widzi nowych kolumn osobowych. Regeneracja i wpisy TABLE_OWNER/APPROVED_PERSONAL_COLUMNS leżą poza zakresem jednostki.
- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `infrastructure:infra-tags-wiring` — Strażnik anonymization-pii-inventory czyta `generated.ts`, który nie ma tabel `rating_tag_*`, więc nie widzi `rating_tag_submissions.rated_user_id`. Po regeneracji typów trzeba dopisać tabelę do TABLE_OWNER ('reputation') i kolumnę do APPROVED_PERSONAL_COLUMNS; dziś nie można, bo kolumna spoza skanu daje czerwony test.
