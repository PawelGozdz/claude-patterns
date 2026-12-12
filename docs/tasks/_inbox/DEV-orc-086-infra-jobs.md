---
id: DEV-orc-086-infra-jobs
status: proposed
trigger: halt
category: other
sources:
  - orchestrate
rule_ref: ORC-086
first_seen: 2026-12-11
last_seen: 2026-12-11
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-orc-086-infra-jobs

## Occurrences

- 2026-12-11 juz-ide-api-3 (TS-GEO-VIEWER-REACH-KERNEL-001) run `wf_f701f43d-ef0` warstwa `infra-jobs` — Silnik: budgetHitOf nie filtruje impl.unfinished przez filterSelfAdmittedOutOfScope (jak unverified_scope); implementer jednostki infra-jobs wpisał do unfinished pozycje cudzych jednostek z adnotacją 'poza zakresem', pętla 3x wróciła do implementera bez weryfikatora i dała ESCALATE cause=budget mimo skończonej pracy. Obejście: łatka w wyemitowanym skrypcie + resume.
