---
id: DEV-scope-test-lab-bundle-build-bundle-mjs
status: proposed
trigger: agent_note
category: scope
sources:
  - orchestrate
rule_ref: null
affected_file: test/lab-bundle/build-bundle.mjs
first_seen: 2026-12-12
last_seen: 2026-12-12
occurrences: 1
projects:
  - juz-ide-api-2
---

# DEV-scope-test-lab-bundle-build-bundle-mjs

## Occurrences

- 2026-12-12 juz-ide-api-2 (TS-TEST-SEC-LAB-BUNDLE-001) run `wf_f6a00143-6da` warstwa `testing:tools-tests` — build-bundle.mjs i verify-bundle.mjs wywołują main() bezwarunkowo przy imporcie, więc ich funkcji nie da się przetestować; poprawka należy do jednostki bundle i nie została wykonana.
