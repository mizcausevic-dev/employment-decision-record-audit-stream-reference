# Changelog

## 1.0.0-prod — 2026-05-31

- Hardened to v1.0-prod per squad doctrine; member of the HR Tech vertical 6-pack.
- Spec-component repo (no Pages deploy required); AGPL-3.0-or-later, synthetic example data only.
- Pulse universe entry not applicable (no custom subdomain).



## [0.1] — 2026-05-31

### Added

- Initial AGPL-3.0 reference implementation.
- **`hiring-vault.mjs`** — In-memory mock hiring-decisioning vault with two truly-orthogonal gates:
  - human-hiring-decision-required on adverse-action-capable kinds + adverse recommendations
  - NYC LL 144 candidate-notice required on every NYC + AI-screened event, with 14-calendar-day backward window enforcement (≈10 business days)
- **`event-builder.mjs`** — Canonical-JSON SHA-256 hash-chained `Chain` class.
- **`orchestrator.mjs`** — 4-step MomentumHR × VendorE HireAssess v2.x trajectory: job posting → NYC candidate AI screen → NYC interview AI score → adverse decline recommendation. LL 144 notice timestamp set 16 days before first AI event (safely past 14-day minimum).
- **`verifier.mjs`** — Independent post-hoc verifier: chain integrity + 2 invariants:
  - **#1 human-hiring-decision** — adverse-action-capable kind + adverse recommendation requires `agent.human_hiring_decision_maker_id_tokenized` (EEOC AI Guidance May 2023 + Title VII)
  - **#2 NYC LL 144 candidate-notice** — NYC candidate + `ai_screening_used: true` requires `agent.ll_144_candidate_notice_provided_at` AND notice must be ≥14 calendar days before event timestamp
- **`cli.mjs`** — `npm start` orchestrates + writes stream + runs verifier.
- 11 unit tests — most thorough coverage of any Suite reference impl — covering: orchestrator output, verifier on canonical stream, 4 vault scenarios (NYC-no-notice / NYC-late-notice / non-NYC-no-notice-permitted / adverse-no-officer), 1 clean-advisory permit, tampered-hash detection, 3 verifier-trip cases (missing notice, missing officer, late notice within window).

### Notable

- **Only Suite reference impl with a BACKWARD-looking wall-clock invariant.** DefenseTech's DFARS 72-hour and EnergyTech's CIP-008 1-hour are forward-looking ("filed within X of occurred"). LL 144's 10-business-day-notice is backward-looking ("notice given ≥N days BEFORE event"). The verifier handles both directions.
- **Only Suite reference impl with truly orthogonal invariants.** GovTech has 3 invariants but they all apply to every event (universal). HR Tech has 2 that fire on DIFFERENT conditions — adverse-action-capability vs NYC+AI. Neither implies the other; an event can trip 0, 1, or both.

### Not yet

- Bias-audit-publication artifact generation (LL 144 requires annual public publication; this reference impl proves the audit trail exists, not the published artifact).
- Sub-state jurisdiction extensibility beyond NYC (would need similar treatment for IL 820 ILCS 42, MD HB 1202, CO SB 24-205).
- Business-day calendar (current 14-calendar-day approximation is rough — production should consult an actual business-days library with NYC holiday awareness).
- Real ATS integration (Greenhouse, Workday, UKG, Lever adapters).
- ed25519 event signing.