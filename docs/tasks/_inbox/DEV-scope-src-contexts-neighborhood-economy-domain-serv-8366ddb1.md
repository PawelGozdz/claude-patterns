---
id: DEV-scope-src-contexts-neighborhood-economy-domain-serv-8366ddb1
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/domain/service-provider/BUSINESS_RULES.yaml
first_seen: 2026-12-23
last_seen: 2026-12-23
occurrences: 2
projects:
  - juz-ide-api-7
  - juz-ide-api-5
---

# DEV-scope-src-contexts-neighborhood-economy-domain-serv-8366ddb1

## Occurrences

- 2026-12-23 juz-ide-api-5 (TS-SO-SEARCH-RADIUS-VALUES-001) run `wf_f81afc91-8af` warstwa `domain:cache-port` — BUSINESS_RULES usługodawcy wspominał unieważnianie usuwanego cache, a żadna jednostka analizy nie miała tego pliku w zakresie
- 2026-12-23 juz-ide-api-7 (TS-SP-PRICING-OUTAGE-WRITES-5XX-001) run `wf_b09d6fb0-e6c` warstwa `testing` — Implementer testów pominął drobną poprawkę z analizy (status 422 -> 403 w regułach biznesowych), bo jawna lista plików warstwy testowej obejmuje tylko spec.ts
