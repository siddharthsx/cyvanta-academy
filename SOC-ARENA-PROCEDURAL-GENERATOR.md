# Cyvanta SOC Arena — Procedural Investigation Generator

## Added in this build

- Added a deterministic-by-record, randomized procedural scenario generator based on the existing validated scenario templates.
- Students can select Beginner (L1), Intermediate (L2), Advanced (L3), or Mixed difficulty and generate a fresh investigation.
- Each generated investigation receives a unique `CYV-GEN-*` identifier and seed, and retains the source template identifier for traceability.
- Procedural variation changes affected host(s), user, source IP, training domain/file indicators, event times and matching scenario narrative/objective text.
- Intermediate investigations add one benign baseline event; Advanced investigations add three. These events are not added to the expected-evidence rubric, requiring students to distinguish signal from noise.
- Generated incidents are projected into the existing shared SIEM/Windows telemetry and endpoint inventory using the generated host, user and IP.
- Existing classification, evidence, coverage, reasoning and response scoring is retained and uses the cloned template's aligned evidence objectives.
- The generator is local/browser-side and does not call an AI service or create real security events.

## Important scope and limitations

- “Unlimited” means students can repeatedly generate a large variety of synthetic investigations; it does not mean mathematically infinite distinct incidents. Variations are bounded by the configured entity pools and source templates.
- The source templates remain eight authored incident families. New combinations vary the scenario context and evidence values, but this is not yet a full attack-graph simulator or an unrestricted authoring engine.
- Generated investigations live in the current browser session. Cloud persistence, cross-device history, instructor analytics and server-side generation are not included.
- The generated telemetry is fictional and safe. No real SIEM, EDR, endpoint, identity provider or network is contacted.
- Existing scenario scoring still includes a lightweight written-reasoning check; it is not a semantic evaluation of analyst reasoning.

## Validation performed

- All inline JavaScript blocks parsed successfully with Node.js.
- A separate generator harness created 100 variations at each of L1, L2 and L3 (300 total) and checked unique generated IDs, level assignment, five evidence objectives, event structure and coverage of SIEM, EDR, Windows and Network sources.
- ZIP integrity checked after packaging.
- Live browser interaction, mobile rendering, deployed Supabase, and payment flows were not tested in this environment.
