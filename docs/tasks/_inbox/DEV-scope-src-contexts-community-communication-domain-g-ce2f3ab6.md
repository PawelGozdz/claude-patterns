---
id: DEV-scope-src-contexts-community-communication-domain-g-ce2f3ab6
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/domain/groups/aggregates/group-post/group-post.aggregate.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-scope-src-contexts-community-communication-domain-g-ce2f3ab6

## Occurrences

- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `domain:gpost-domain` — Poza D14 zostaje obejście, którego nie zmieniałem: submitForModeration() ustawia szkicowi ze statusem hidden (lub rejected) z powrotem pending, także bez zmiany treści, i automat może go potem zatwierdzić. Do decyzji, czy ponowne zgłoszenie ukrytego szkicu ma być odmawiane.
