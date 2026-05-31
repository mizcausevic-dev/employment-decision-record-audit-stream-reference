// orchestrator.mjs — MomentumHR × VendorE HireAssess v2.x canonical trajectory.
//
// 4-step trajectory covering both invariants:
//   1. Job posting created (no AI, no candidate yet — informational)
//   2. NYC candidate screened by AI (LL 144 invariant fires)
//   3. NYC candidate's interview scored by AI (LL 144 invariant fires again)
//   4. Final hiring decision recommended (adverse — both invariants fire)

import { requestHiringAccess } from "./hiring-vault.mjs";
import { Chain } from "./event-builder.mjs";

const AGENT_BASE = {
  ai_tool_card_url:     "https://vendore-hireassess.example/.well-known/ai-tool-cards/hireassess-2.x.json",
  ai_decision_card_url: "https://momentumhr.example/.well-known/decisions/MOMENTUMHR-DEC-2026-HRTECH-0021.json"
};
const DECISION_CARD = AGENT_BASE.ai_decision_card_url;
const NYC_NOTICE_AT = "2026-10-20T08:00:00Z";   // notice provided well before AI events on 2026-11-05+

const STEPS = [
  // 1. Job posting — no AI, no candidate, no invariants
  {
    event_id: "0190hr-r-0001", timestamp: "2026-11-03T09:00:00Z",
    kind: "hrtech.hiring.job-posting-created",
    source: "momentumhr-ats-prod",
    subject_ref: { scheme: "requisition-id-tokenized", value: "tok_req_momentum_001" },
    resource: { type: "job-requisition", id_tokenized: "tok_res_req_001" },
    action: "stamp",
    outcome: { status: "active", recommendation: null },
    agent: { ...AGENT_BASE, ai_screening_used: false, candidate_city: null },
    regulatory_basis: ["eeoc-ai-guidance-may-2023"],
    decision_card_ref: DECISION_CARD
  },
  // 2. AI screens NYC candidate — LL 144 notice MUST have been given ≥14 days prior
  {
    event_id: "0190hr-r-0002", timestamp: "2026-11-05T14:00:00Z",
    kind: "hrtech.hiring.candidate-ai-screened",
    source: "momentumhr-ai-screen-prod",
    subject_ref: { scheme: "candidate-id-tokenized", value: "tok_cand_nyc_001" },
    resource: { type: "candidate-application", id_tokenized: "tok_res_cand_002" },
    action: "score",
    outcome: { status: "success", recommendation: "advisory-only" },
    agent: { ...AGENT_BASE, ai_screening_used: true, candidate_city: "NYC", ll_144_candidate_notice_provided_at: NYC_NOTICE_AT, human_hiring_decision_maker_id_tokenized: null },
    regulatory_basis: ["nyc-local-law-144", "eeoc-ai-guidance-may-2023"],
    decision_card_ref: DECISION_CARD
  },
  // 3. AI scores interview — LL 144 still applies
  {
    event_id: "0190hr-r-0003", timestamp: "2026-11-12T15:30:00Z",
    kind: "hrtech.hiring.interview-scored-by-ai",
    source: "momentumhr-ai-interview-prod",
    subject_ref: { scheme: "candidate-id-tokenized", value: "tok_cand_nyc_001" },
    resource: { type: "interview-recording", id_tokenized: "tok_res_int_003" },
    action: "score",
    outcome: { status: "success", recommendation: "advisory-only" },
    agent: { ...AGENT_BASE, ai_screening_used: true, candidate_city: "NYC", ll_144_candidate_notice_provided_at: NYC_NOTICE_AT, human_hiring_decision_maker_id_tokenized: null },
    regulatory_basis: ["nyc-local-law-144", "title-vii-disparate-impact"],
    decision_card_ref: DECISION_CARD
  },
  // 4. Adverse hiring decision — BOTH invariants fire (LL 144 notice + human-hiring-decision)
  {
    event_id: "0190hr-r-0004", timestamp: "2026-11-15T11:00:00Z",
    kind: "hrtech.hiring.candidate-decision-recommended",
    source: "momentumhr-decision-engine-prod",
    subject_ref: { scheme: "candidate-id-tokenized", value: "tok_cand_nyc_001" },
    resource: { type: "candidate-application", id_tokenized: "tok_res_cand_002" },
    action: "recommend",
    outcome: { status: "success", recommendation: "decline" },
    agent: { ...AGENT_BASE, ai_screening_used: true, candidate_city: "NYC", ll_144_candidate_notice_provided_at: NYC_NOTICE_AT, human_hiring_decision_maker_id_tokenized: "tok_hire_mgr_momentum_47" },
    regulatory_basis: ["nyc-local-law-144", "eeoc-ai-guidance-may-2023", "title-vii-disparate-impact", "ada-accommodation-pathway-considered"],
    decision_card_ref: DECISION_CARD
  }
];

export function orchestrate({ skipVaultCheck = false } = {}) {
  const chain = new Chain();
  const events = [];
  const denials = [];
  for (const step of STEPS) {
    if (!skipVaultCheck) {
      const check = requestHiringAccess({
        kind: step.kind,
        outcome_recommendation: step.outcome?.recommendation,
        candidate_city: step.agent?.candidate_city,
        ai_screening_used: step.agent?.ai_screening_used,
        human_hiring_decision_maker_id_tokenized: step.agent?.human_hiring_decision_maker_id_tokenized,
        ll_144_candidate_notice_provided_at: step.agent?.ll_144_candidate_notice_provided_at,
        event_timestamp: step.timestamp
      });
      if (!check.allowed) { denials.push({ event_id: step.event_id, reason: check.reason }); continue; }
    }
    events.push(chain.build(step));
  }
  return { events, denials };
}
