---
id: DEV-orc-026-infrastructure-notif-infra
status: proposed
trigger: halt
category: other
sources:
  - orchestrate
rule_ref: ORC-026
first_seen: 2026-12-05
last_seen: 2026-12-05
occurrences: 1
projects:
  - juz-ide-api-4
---

# DEV-orc-026-infrastructure-notif-infra

## Occurrences

- 2026-12-05 juz-ide-api-4 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_650d972f-6fe` warstwa `infrastructure:notif-infra` — Silnik traktuje niepuste impl.unfinished jako wyczerpany budżet (cause=budget) bez sprawdzenia, czy pozycje leżą w scope.dirs warstwy; implementer słusznie odmawiał pozycji spoza zakresu (test e2e, gaps, BR), więc 3 próby kończyły ESCALATE_AND_HALT bez uruchomienia weryfikatora. Obejście: --overrides rozszerzające scope i rola z regułą zgłaszania spoza zakresu do deviation_note, jedno wznowienie.
