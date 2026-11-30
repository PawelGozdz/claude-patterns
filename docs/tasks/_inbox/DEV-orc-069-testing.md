---
id: DEV-orc-069-testing
status: proposed
resolution: >
  Pokryte ORC-098 (2026-10-04): przy skonfigurowanych final_gate.checks, zerze
  naruszeń i zielonej sondzie silnika GO z unverified_scope kończy przebieg jako
  GO z lukami zamiast NO_GO.
trigger: no_go
rule_ref: ORC-069
first_seen: 2026-10-01
last_seen: 2026-11-29
occurrences: 2
projects:
  - ai-os-bot
  - juz-ide-api-5
sources:
  - orchestrate
category: verifier
reopened_at: 2026-11-29
reopened_from_status: promoted
---

# DEV-orc-069-testing

## Occurrences

- 2026-11-29 juz-ide-api-5 (TS-API-REACH-KANON-ALIGN-001) warstwa `testing` — testing: ESCALATE_AND_HALT cause=code po 3 próbach. Weryfikator application zamknął GO bez sprawdzenia kryterium akceptacji target_area liczony przy aktywacji (verifier_scope: completeness); brak w handlerze activate przeliczania obszaru, wykryty dopiero przez brak testu L2 w warstwie testing. Dodatkowo odroczenie testów niemożliwe: testFailFiles=0 przy 1 teście czerwonym w podsumowaniu runnera.
- 2026-10-01 ai-os-bot (BOT-W4-012) run `wf_81697f4b-7d7` warstwa `testing` — Bramka końcowa NO_GO (cause=machine): GO z niepustym unverified_scope — nie uruchomiono test:integration (brak żywego Postgresa/TEST_POSTGRES_URL), weryfikator przeczytał tylko linie 1-130 ragRetriever.integration.test.ts i ragRetriever.test.ts tylko grepem. Jednorazowa bramka bez retry.
