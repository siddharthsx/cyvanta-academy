# Cyvanta SOC Simulation Lab — v3.2 engine upgrade

## What changed

- Expanded the scenario range from 3 to 8 multi-source incidents: phishing/PowerShell, password spraying, LSASS credential access, MFA fatigue, ransomware precursor, DNS tunnelling/data staging, lateral movement, and web application/database compromise.
- Added scenario-specific evidence validation checklists. Each scenario has five distinct observations, with explicit point values. Unsupported selected observations reduce the evidence score.
- Replaced generic keyword-count scoring in the attack scenario engine with a transparent 100-point rubric: classification (20), supported evidence (50), four-console coverage (10), written reasoning (10), and response choice (20), with penalties for unsupported selections.
- Added a shared scenario telemetry projection. Selecting a scenario makes its synthetic event records available to both the SIEM-style query workbench and Windows event workbench; the EDR inventory also includes the scenario's affected endpoint/asset and process evidence.
- Namespaced scenario attempt history by authenticated user ID (or guest) in browser storage to prevent the prior shared-key collision between accounts on the same browser.
- Kept the training-only disclaimer: these are fictional records and simulated actions, not a live SIEM, EDR agent, or production response connection.

## Important limitations

- Scenario attempts remain browser-local. This change does not implement Supabase persistence or cross-device learner history.
- This does not convert the custom SPL-style query parser into Splunk, nor connect a real SIEM/EDR product.
- Trial and premium enforcement still require a separate server-side access-control review; a browser-only simulation cannot be protected by a visual overlay alone.
- No live Razorpay transaction or deployed Supabase function was exercised in this build.

## Validation performed

- Main inline JavaScript syntax checked with Node.js.
- Scenario catalogue and rubric metadata statically checked.
- ZIP integrity checked after packaging.
- A local Chromium/Playwright browser run was attempted, but navigation to the local test server was blocked by the execution environment (`ERR_BLOCKED_BY_ADMINISTRATOR`). Therefore no visual, interaction, or mobile-browser pass is claimed.
