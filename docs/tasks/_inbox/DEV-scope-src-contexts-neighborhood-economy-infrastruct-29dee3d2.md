---
id: DEV-scope-src-contexts-neighborhood-economy-infrastruct-29dee3d2
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/neighborhood-economy/infrastructure/acl/neighborhood-economy-moderation-api.impl.ts
first_seen: 2026-12-16
last_seen: 2026-12-23
occurrences: 2
projects:
  - juz-ide-api-1
  - juz-ide-api-2
---

# DEV-scope-src-contexts-neighborhood-economy-infrastruct-29dee3d2

## Occurrences

- 2026-12-23 juz-ide-api-2 (TS-QJ-EDIT-BOUNDARIES-001) run `wf_e5c6371b-a2f` — Podgląd zlecenia w kolejce moderatora to sam tytuł, a widok treści do moderacji przyjmuje tylko service i local_share; AI ocenia już tytuł z opisem. Stan sprzed zmiany, poza D1-D14.
- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `application:queue-app` — Poza listą poprawek: `queueFailed` w adapterze neighborhood-economy (kolejka jednego typu) nadal loguje surowy obiekt `error: cause`, choć dopisana reguła w trust-reputation.md mówi o samym kodzie i klasie błędu. Nie zmieniłem tego, a istniejące testy asertują obecny kształt logu.
