// verifier.mjs — Validates the produced stream against the 2 HR Tech invariants.

import { canonicalize, sha256, ZERO_HASH } from "./event-builder.mjs";

const ADVERSE_HIRING_KINDS = new Set([
  "hrtech.hiring.candidate-decision-recommended",
  "hrtech.hiring.candidate-rescinded-recommended",
  "hrtech.performance.termination-recommended",
  "hrtech.promotion.do-not-promote-recommended"
]);

const ADVERSE_RECOMMENDATIONS = new Set([
  "decline", "rescind", "do-not-promote", "performance-below", "terminate-recommended"
]);

const NYC_LL_144_MIN_NOTICE_MS = 14 * 24 * 60 * 60 * 1000;

export function verify(events) {
  const errors = [];

  // Chain integrity
  let expectedPrev = ZERO_HASH;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.prev_hash !== expectedPrev) errors.push(`chain: event[${i}] (${e.event_id}) prev_hash mismatch`);
    const { hash: _h, ...body } = e;
    if (e.hash !== sha256(canonicalize(body))) errors.push(`chain: event[${i}] (${e.event_id}) hash mismatch`);
    expectedPrev = e.hash;
  }

  // Invariant #1: human-hiring-decision on adverse recommendations
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (ADVERSE_HIRING_KINDS.has(e.kind) && ADVERSE_RECOMMENDATIONS.has(e.outcome?.recommendation)) {
      if (!e.agent?.human_hiring_decision_maker_id_tokenized) {
        errors.push(`invariant#1: event[${i}] (${e.event_id}) adverse-action-capable kind "${e.kind}" with recommendation "${e.outcome.recommendation}" requires agent.human_hiring_decision_maker_id_tokenized (EEOC AI Guidance May 2023 + Title VII)`);
      }
    }
  }

  // Invariant #2: NYC LL 144 candidate-notice on every NYC + AI-screened event
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.agent?.candidate_city === "NYC" && e.agent?.ai_screening_used) {
      const noticeAt = e.agent?.ll_144_candidate_notice_provided_at;
      if (!noticeAt) {
        errors.push(`invariant#2: event[${i}] (${e.event_id}) NYC candidate + AI screening requires agent.ll_144_candidate_notice_provided_at (NYC Local Law 144)`);
      } else {
        const eventMs = new Date(e.timestamp).getTime();
        const noticeMs = new Date(noticeAt).getTime();
        if (eventMs - noticeMs < NYC_LL_144_MIN_NOTICE_MS) {
          errors.push(`invariant#2: event[${i}] (${e.event_id}) NYC LL 144 notice provided only ${Math.round((eventMs - noticeMs) / (24*3600*1000))} days before AI use (minimum: 10 business days ≈ 14 calendar days)`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
