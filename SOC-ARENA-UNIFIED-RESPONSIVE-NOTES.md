# Cyvanta SOC Arena — unified workstation & responsive pass

## What changed
- Reframed the SOC Arena as one workstation: the detection queue/incident pane is the primary workspace, investigation consoles are supporting tools, and incident generation is explicitly labelled as setup/briefing rather than a second dashboard.
- Added responsive layout rules for narrow screens: stacked console cards, horizontally scrollable tabs and event tables, wrapping filters, fluid form controls, and reduced-width KPI layouts.
- Kept existing element IDs and JavaScript handlers intact; this pass is intended to avoid breaking existing workflows.
- Existing course, authentication, payment, referral, certificate and Supabase files were retained.

## Validation performed
- Source-level markup/CSS edits only; original JavaScript and backend files retained.
- ZIP integrity and JavaScript syntax checks are performed on packaging.
- This package has **not** been visually tested in real desktop/mobile browsers, and has not been deployed against live Supabase/Razorpay. Do not treat it as production-certified until those checks are completed.

## Mobile QA still required
Test at 360px, 390px, 430px, 768px and desktop widths. Verify navigation, sign-in, course lesson, checkout, alert selection, SIEM queries, EDR/Windows tabs, scenario generation, scoring and case export.
