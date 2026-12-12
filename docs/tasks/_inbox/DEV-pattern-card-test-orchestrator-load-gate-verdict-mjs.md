---
id: DEV-pattern-card-test-orchestrator-load-gate-verdict-mjs
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: testing-pyramid-pattern_summary
affected_file: test/_orchestrator/load-gate-verdict.mjs
first_seen: 2026-12-07
last_seen: 2026-12-07
occurrences: 2
projects:
  - juz-ide-api-test
---

# DEV-pattern-card-test-orchestrator-load-gate-verdict-mjs

## Occurrences

- 2026-12-07 juz-ide-api-test (TS-TEST-LOAD-026) run `wf_1632f69e-78a` warstwa `testing:gate-rules` — Karty dla warstwy testing (handlery CQRS, ACL, PostGIS, błędy domenowe) dotyczą stosu NestJS-DDD i nie rozstrzygają niczego dla czystych skryptów Node (.mjs) z test/_orchestrator.
- 2026-12-07 juz-ide-api-test (TS-TEST-LOAD-026) run `wf_1632f69e-78a` warstwa `testing:gate-rules` — Karty przekazane dla tej warstwy (handlery CQRS, ACL, geo, błędy domenowe, named policy) są ze stosu aplikacji NestJS i nie dotyczą narzędzi testowych .mjs w test/_orchestrator; zakres warstwy podaje też katalog __tests__/, a zawężenie wskazuje pliki spoza niego.
