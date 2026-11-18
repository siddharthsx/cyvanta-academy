# Cyvanta SOC Arena — engineering release

## What changed in this release

This release adds a separate, testable attack-graph engine and integrates it into the existing SOC Arena without replacing the academy shell or its commerce/authentication flows.

- **Composable incidents:** every newly generated case combines two or three distinct authored blueprints into a linked multi-stage investigation. The case includes stage dependencies, a shared incident/correlation ID, stable event IDs, stage-specific assets and identities, and a unified event timeline.
- **One event model:** SIEM, EDR, Windows and Network projections are built from the same event collection. The telemetry projection now retains event-level host, user, source IP, event ID, incident ID, correlation ID and stage ID rather than flattening every record onto one host.
- **Difficulty:** Beginner has no injected background events; Intermediate adds four benign records; Advanced adds ten. Background events are not included in the answer rubric.
- **Replay:** generation is deterministic for a supplied seed. The same seed, blueprint catalogue and difficulty reproduce the same graph and event IDs.
- **Integrity checks:** graph validation checks stage dependencies, event-to-incident linkage, supported telemetry sources, stable IDs, asset/identity context and rubric-to-stage references.
- **Learner history:** a new Supabase migration creates user-scoped attempt storage with RLS. The client syncs attempts for signed-in users and hydrates previous attempts. Local browser storage remains a fallback.
- **Preservation:** existing academy pages, payment functions, certificates, referrals, lesson content and brand assets are retained from the prior release baseline.

## Files added or changed

- `index.html` — loads the new engine and updates telemetry projection to preserve per-event context.
- `soc-arena-engine.js` — deterministic compositional graph generator and validator.
- `soc-arena-integration.js` — hooks graph generation and learner-attempt persistence into the existing interface.
- `supabase/migrations/202611180001_soc_arena_attempts.sql` — user-scoped attempt table and RLS policies.
- `tests/soc-arena-graph.test.cjs` — deterministic replay, composition, cross-console, difficulty and corruption tests.

## Verification performed

Run:

```bash
node --check soc-arena-engine.js
node --check soc-arena-integration.js
node tests/soc-arena-acceptance.test.cjs
node tests/soc-arena-graph.test.cjs
```

The graph test verifies all 23 authored blueprints, multi-stage generation, deterministic replay, unique event IDs, four-source coverage, stage/rubric consistency, L1/L2/L3 background-noise counts and rejection of a deliberately corrupted incident link. The existing catalogue acceptance test also passes.

All five inline scripts in `index.html` passed `node --check` during this build.

## Production gate — not yet certified

This is a stronger engineering build, **not a claim of production certification**. The following still require implementation or environment-level validation before public production rollout:

1. The incident answer key and generation inputs are still delivered to the browser. A technically capable learner can inspect client code or network state. The current score must therefore be treated as a training score, not a tamper-resistant credential or certification result.
2. The new attempt table stores a field named `client_score`; its SQL comment explicitly marks it untrusted. It must not be used for certificate eligibility, payments, access grants or other high-stakes decisions. Server-side graph generation and grading against a private answer key are still required.
3. Apply the new migration to the connected Supabase project, then test authenticated insert/read/update, cross-user denial and logout/login history recovery against the real project.
4. Run full browser QA (desktop/mobile, all console tabs, alert switching, replay, report export, auth states and network failures). A headless Chromium attempt in this environment timed out before producing a DOM, so no browser-rendering pass is claimed.
5. Run deployed-site regression tests for Supabase auth, entitlements, Razorpay order/payment/webhook/refund flows, certificates and referrals. No live payment or production database test was run here.
6. Add server-enforced lab entitlement and trial expiry checks to every protected server operation. A client-side overlay is not an access-control boundary for browser-only simulation logic.

## Rollout recommendation

Treat this ZIP as a QA/staging candidate. Back up the deployed site and database, apply the migration to a staging Supabase project first, validate RLS with two separate test accounts, then run browser and payment regression tests before promoting it.
