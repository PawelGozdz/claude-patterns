---
id: DEV-orc-142-infrastructure-probes-config
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: ORC-142
first_seen: 2026-11-28
last_seen: 2026-11-28
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-orc-142-infrastructure-probes-config

## Occurrences

- 2026-11-28 juz-ide-api-2 (TS-INFRA-PROBE-RATE-LIMIT-001) run `wf_c6e79085-6d8` warstwa `infrastructure:probes-config` — Implementer dopisał @RateLimit na health/ping i health/detailed (BDR-222 pkt 2) mimo że HEAD ich nie miał; zmiana zachowania poza sondami platformy, wymaga potwierdzenia właściciela.
