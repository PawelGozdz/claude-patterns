---
id: DEV-scope-docs-security-gaps-2026-11-30-komentarze-tm-t-5a507de1
status: expired
expired_at: 2027-01-02
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: docs/security/gaps/2026-11-30-komentarze-tm-tv-001-obiecuja-blokade-portfela-ktorej-kod-nie-ma.md
first_seen: 2026-11-30
last_seen: 2026-11-30
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-scope-docs-security-gaps-2026-11-30-komentarze-tm-t-5a507de1

## Occurrences

- 2026-11-30 juz-ide-api-2 (TS-ARCH-OUTBOX-IDEMPOTENCY-GRANT-FIX-001) run `wf_6cb6b3be-8f9` warstwa `final-gate` — Poprawka komentarzy TM-TV-001 w expire-wallet-tokens handler, token-wallet.aggregate i expire-tokens.scheduler leży poza zakresem każdej warstwy; brama końcowa nie mogła przekazać jej warstwie, luka pozostaje otwarta.
