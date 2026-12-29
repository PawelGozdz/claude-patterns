---
id: DEV-orc-083-domain-dom-errors-vo
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: ORC-083
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-orc-083-domain-dom-errors-vo

## Occurrences

- 2026-11-21 juz-ide-api-3 (TS-TOOLING-LINT-ZERO-SHARED-001) run `wf_1940da93-d35` warstwa `domain:dom-errors-vo` — D_GEO_AREA_DRAWING_NOT_ALLOWED: nowy członek enuma wymusił wpis w ERROR_HTTP_STATUS; wpisano 500 (jak dla nieznanego kodu), mappery kontekstów dalej zwracają 403. Odpowiedź API bez zmian, decyzja właściciela czy wpis ma być 403.
