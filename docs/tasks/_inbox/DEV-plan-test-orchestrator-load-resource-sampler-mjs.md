---
id: DEV-plan-test-orchestrator-load-resource-sampler-mjs
status: proposed
trigger: agent_note
category: plan
sources:
  - orchestrate
rule_ref: null
affected_file: test/_orchestrator/load-resource-sampler.mjs
first_seen: 2026-12-07
last_seen: 2026-12-07
occurrences: 1
projects:
  - juz-ide-api-test
---

# DEV-plan-test-orchestrator-load-resource-sampler-mjs

## Occurrences

- 2026-12-07 juz-ide-api-test (TS-TEST-LOAD-026) run `wf_1632f69e-78a` warstwa `testing:host-pressure` — D2 mówi o PSI 'z cgroup kontenera' i nie rozstrzyga, czy chodzi o kontenery docker stosu, czy o kontener LXC (/sys/fs/cgroup/*.pressure). Przyjąłem kontenery aplikacji i bazy; ciśnienie samego LXC nie jest zapisywane, więc przed pierwszą nocą warto to potwierdzić.
