---
id: DEV-pattern-card-security-invariants-pattern-summary-si2
status: proposed
trigger: agent_note
category: pattern_card
sources:
  - orchestrate
rule_ref: null
card: security-invariants-pattern_summary
rule_id: SI2
first_seen: 2026-11-29
last_seen: 2027-01-01
occurrences: 3
projects:
  - juz-ide-api-4
  - juz-ide-api-6
  - juz-ide-api-1
affected_file: src/app/api/reputation/rating-tags.controller.ts
---

# DEV-pattern-card-security-invariants-pattern-summary-si2

## Occurrences

- 2027-01-01 juz-ide-api-1 (TS-API-REQUEST-PIPELINE-KERNEL-001) run `wf_4ddbe0ae-7a4` warstwa `infrastructure:auth-kernel` — SI2 nie rozstrzyga ochrony przez globalny APP_GUARD
- 2026-12-13 juz-ide-api-6 (TS-REP-TAGS-002) run `wf_36728684-d70` warstwa `final-gate` — SI2 wymaga dekoratora @Auth()/@Public() na każdej metodzie kontrolera, a szkielet karty controller-schema i kontrolery w repo mają @UseGuards(AuthenticatedGuard) na klasie i @RequirePermissions na metodzie. Karta nie rozstrzyga, czy guard na klasie spełnia SI2; przyjąłem, że tak.
- 2026-11-29 juz-ide-api-4 (TS-TOOLING-CONTROLLER-SECURITY-RULES-001) run `wf_4dc3827e-5ca` warstwa `final-gate` — SI2 wymaga @Auth()/@Public(), ktorych repo nie ma jako mechanizmu; mapowanie na controller-route-needs-permission-or-exemption odpowiada duchowi karty, nie jej literze
