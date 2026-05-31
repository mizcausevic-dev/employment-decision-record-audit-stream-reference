import { test } from "node:test";
import assert from "node:assert/strict";
import { orchestrate } from "../src/orchestrator.mjs";
import { verify } from "../src/verifier.mjs";
import { requestHiringAccess } from "../src/hiring-vault.mjs";

test("orchestrator produces 4 events with no vault denials", () => {
  const { events, denials } = orchestrate();
  assert.equal(events.length, 4);
  assert.equal(denials.length, 0);
});

test("produced stream passes verifier (chain + 2 invariants)", () => {
  const { events } = orchestrate();
  const r = verify(events);
  assert.ok(r.ok, JSON.stringify(r.errors, null, 2));
});

test("vault denies NYC AI screening without LL 144 notice", () => {
  const r = requestHiringAccess({
    kind: "hrtech.hiring.candidate-ai-screened",
    candidate_city: "NYC",
    ai_screening_used: true,
    ll_144_candidate_notice_provided_at: null,
    event_timestamp: "2026-11-05T14:00:00Z"
  });
  assert.equal(r.allowed, false);
  assert.match(r.reason, /NYC Local Law 144/);
});

test("vault denies NYC AI screening with notice <10 business days prior", () => {
  const r = requestHiringAccess({
    kind: "hrtech.hiring.candidate-ai-screened",
    candidate_city: "NYC",
    ai_screening_used: true,
    ll_144_candidate_notice_provided_at: "2026-11-04T08:00:00Z",  // 1 day before
    event_timestamp: "2026-11-05T14:00:00Z"
  });
  assert.equal(r.allowed, false);
  assert.match(r.reason, /10 business days/);
});

test("vault permits non-NYC AI screening without LL 144 notice", () => {
  // LL 144 is NYC-only; non-NYC candidates don't trigger it
  const r = requestHiringAccess({
    kind: "hrtech.hiring.candidate-ai-screened",
    candidate_city: "SF",
    ai_screening_used: true,
    ll_144_candidate_notice_provided_at: null,
    event_timestamp: "2026-11-05T14:00:00Z"
  });
  assert.equal(r.allowed, true);
});

test("vault denies adverse hiring decision without human decision maker", () => {
  const r = requestHiringAccess({
    kind: "hrtech.hiring.candidate-decision-recommended",
    outcome_recommendation: "decline",
    candidate_city: "SF",
    ai_screening_used: false,   // non-NYC, no AI screen — LL 144 N/A
    human_hiring_decision_maker_id_tokenized: null
  });
  assert.equal(r.allowed, false);
  assert.match(r.reason, /human_hiring_decision_maker_id_tokenized/);
});

test("vault permits clean-hire recommendation without human decision maker", () => {
  // "advisory-only" is not adverse — no human decision maker required for AI advisory output
  const r = requestHiringAccess({
    kind: "hrtech.hiring.candidate-ai-screened",
    outcome_recommendation: "advisory-only",
    candidate_city: "SF",
    ai_screening_used: false,
    human_hiring_decision_maker_id_tokenized: null
  });
  assert.equal(r.allowed, true);
});

test("verifier catches tampered hash", () => {
  const { events } = orchestrate();
  const tampered = JSON.parse(JSON.stringify(events));
  tampered[2].hash = "0".repeat(64);
  const r = verify(tampered);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("hash")));
});

test("verifier catches missing LL 144 notice on NYC AI event (invariant #2)", () => {
  const { events } = orchestrate();
  const tampered = JSON.parse(JSON.stringify(events));
  delete tampered[1].agent.ll_144_candidate_notice_provided_at;
  const r = verify(tampered);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("invariant#2")));
});

test("verifier catches missing human decision maker on adverse recommendation (invariant #1)", () => {
  const { events } = orchestrate();
  const tampered = JSON.parse(JSON.stringify(events));
  delete tampered[3].agent.human_hiring_decision_maker_id_tokenized;
  const r = verify(tampered);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("invariant#1")));
});

test("verifier catches late LL 144 notice (within minimum window)", () => {
  const { events } = orchestrate();
  const tampered = JSON.parse(JSON.stringify(events));
  // Set notice to 1 day before event — should trip the time-window check
  tampered[1].agent.ll_144_candidate_notice_provided_at = "2026-11-04T08:00:00Z";
  const r = verify(tampered);
  assert.ok(!r.ok);
  assert.ok(r.errors.some((e) => e.includes("10 business days")));
});
