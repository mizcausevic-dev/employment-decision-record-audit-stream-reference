// hiring-vault.mjs — Mock hiring-decisioning vault with two orthogonal gates:
//
//   1. human-hiring-decision-required — adverse-action-capable hiring kinds
//      with adverse recommendations require human_hiring_decision_maker_id_tokenized
//   2. NYC Local Law 144 candidate-notice — every event where the candidate's
//      city is "NYC" AND an AI screening occurred requires ll_144_candidate_notice
//      to have been provided ≥10 business days before the AI use (we model the
//      timestamp comparison; production verifies against a notice ledger)
//
// These two are TRULY orthogonal. LL 144 requires the candidate-notice regardless
// of whether a human reviews the result (NYC enforces this independently of
// whether the AI is dispositive). And human-hiring-decision is required even
// for non-NYC candidates if the recommendation is adverse.

const ADVERSE_HIRING_KINDS = new Set([
  "hrtech.hiring.candidate-decision-recommended",
  "hrtech.hiring.candidate-rescinded-recommended",
  "hrtech.performance.termination-recommended",
  "hrtech.promotion.do-not-promote-recommended"
]);

const ADVERSE_RECOMMENDATIONS = new Set([
  "decline", "rescind", "do-not-promote", "performance-below", "terminate-recommended"
]);

// NYC LL 144 requires notice ≥10 business days before AI use. We model as 14 calendar days
// (rough approximation; production should consult a business-days calendar).
const NYC_LL_144_MIN_NOTICE_MS = 14 * 24 * 60 * 60 * 1000;

export function requestHiringAccess({
  kind,
  outcome_recommendation,
  candidate_city,
  ai_screening_used,
  human_hiring_decision_maker_id_tokenized,
  ll_144_candidate_notice_provided_at,
  event_timestamp
}) {
  // Invariant #1: human-hiring-decision on adverse-action-capable + adverse recommendation
  if (ADVERSE_HIRING_KINDS.has(kind) && ADVERSE_RECOMMENDATIONS.has(outcome_recommendation)) {
    if (!human_hiring_decision_maker_id_tokenized) {
      return { allowed: false, reason: `Adverse-action-capable kind "${kind}" with recommendation "${outcome_recommendation}" requires human_hiring_decision_maker_id_tokenized (EEOC AI Guidance May 2023 + Title VII + ADA reasonable-accommodation review)` };
    }
  }

  // Invariant #2: NYC LL 144 candidate-notice on every NYC + AI-screened event
  if (candidate_city === "NYC" && ai_screening_used) {
    if (!ll_144_candidate_notice_provided_at) {
      return { allowed: false, reason: `NYC candidate + AI screening requires ll_144_candidate_notice_provided_at (NYC Local Law 144 mandates ≥10 business days advance notice)` };
    }
    const noticeMs = new Date(ll_144_candidate_notice_provided_at).getTime();
    const eventMs = new Date(event_timestamp).getTime();
    if (eventMs - noticeMs < NYC_LL_144_MIN_NOTICE_MS) {
      return { allowed: false, reason: `NYC LL 144 notice provided only ${Math.round((eventMs - noticeMs) / (24*3600*1000))} days before AI use (minimum: 10 business days, modeled here as 14 calendar days)` };
    }
  }

  return { allowed: true, reason: null };
}

export { ADVERSE_HIRING_KINDS, ADVERSE_RECOMMENDATIONS, NYC_LL_144_MIN_NOTICE_MS };
