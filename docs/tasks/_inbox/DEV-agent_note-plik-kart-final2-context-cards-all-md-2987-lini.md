---
id: DEV-agent_note-plik-kart-final2-context-cards-all-md-2987-lini
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: infra
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-23
last_seen: 2026-11-23
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-agent_note-plik-kart-final2-context-cards-all-md-2987-lini

## Occurrences

- 2026-11-23 juz-ide-api-2 (TS-TOOLING-LINT-ZERO-REST-001) run `wf_2c7f2abc-f83` warstwa `final-gate` — Plik kart final2.context/cards-__all.md (2987 linii, ~65k tokenow) czyta sie Readem tylko do 674 linii (cap 25k tokenow), wiec instrukcja Read w calosci bez offset/limit jest niewykonalna jednym wywolaniem bez allow_large; ORC-044 wynoszenie kart do pliku przy skrypcie >200k znakow.
