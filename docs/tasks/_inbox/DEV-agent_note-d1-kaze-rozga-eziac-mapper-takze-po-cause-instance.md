---
id: DEV-agent_note-d1-kaze-rozga-eziac-mapper-takze-po-cause-instance
status: expired
expired_at: 2026-12-28
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
first_seen: 2026-11-21
last_seen: 2026-11-21
occurrences: 1
projects:
  - juz-ide-api-3
---

# DEV-agent_note-d1-kaze-rozga-eziac-mapper-takze-po-cause-instance

## Occurrences

- 2026-11-21 juz-ide-api-3 (TS-TOOLING-LINT-ZERO-GEO-AUTH-001) run `wf_9cc8b9e6-424` warstwa `final-gate` — D1 każe rozgałęziać mapper także po cause instanceof VersionError, ale D15(c)/BDR-201 pkt 2 zabrania zmiany statusu, a BaseKyselyRepository.save() opakowuje błąd statycznym tekstem; gałąź zmieniłaby 503 na 409. Decyzje D1 i D15 w analizie były ze sobą sprzeczne.
