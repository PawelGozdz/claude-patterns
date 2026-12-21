---
id: DEV-scope-src-contexts-community-communication-applicat-25c7eb84
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: src/contexts/community-communication/application/groups/commands/apply-group-post-moderation-decision/handler.ts
first_seen: 2026-12-16
last_seen: 2026-12-16
occurrences: 1
projects:
  - juz-ide-api-1
---

# DEV-scope-src-contexts-community-communication-applicat-25c7eb84

## Occurrences

- 2026-12-16 juz-ide-api-1 (TS-API-MOBILE-CONTRACT-AUDIT-001) run `wf_ab5e9c6c-b15` warstwa `application:group-content-app` — Handler decyzji wyznacza isEdit z samej obecności pendingEdit, więc przy opublikowanym poście z odrzuconą edycją w buforze hide/reject trafia w bufor i macierz D14 go odmawia, choć BDR-413 pkt 2 pozwala człowiekowi ukryć lub odrzucić opublikowany post. Ustalone z lektury kodu; nie zmieniałem, bo wybór celu decyzji to reguła domenowa (tak samo wyznacza go konsument automatu wg komentarza w handlerze).
