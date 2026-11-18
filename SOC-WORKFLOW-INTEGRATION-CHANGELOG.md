# Cyvanta SOC workflow integration update

## Student-facing workflow
1. Generate a training alert from the SOC monitoring toolbar (choose L1/L2/L3 there).
2. The generated incident is inserted into the SOC detection queue with a `scenarioId` link to the training engine's scenario.
3. Selecting a linked alert loads the same scenario into the SIEM, EDR, Windows and Network investigation consoles.
4. Opening those real console tabs records the corresponding evidence source as inspected.
5. The SOAR & Assessment tab presents the response playbook, selected response action, simulated dry-run outcome, classification, evidence checklist, reasoning and final score.
6. The assessment requires all four evidence sources and a completed simulated playbook run.

## UI / architecture changes
- Removed the student-facing "Incident Lab" label. The training engine remains internal and powers scenario generation, evidence reveal and scoring.
- Moved difficulty selection and new-alert generation to the SOC monitoring toolbar.
- Removed the duplicate classification/submit/containment form from the alert details pane. Alert details now hand off to the investigation workspace.
- Added a dedicated Network console to complete the SIEM, EDR, Windows and Network pivot workflow.
- Renamed the internal tab to "SOAR & Assessment".
- Ensured scenario-specific expected response is always selectable, so each authored scenario can be assessed against its own response rubric.

## Simulation boundary
- The playbook is a local training dry-run. It records the selected action and simulated outcome only.
- No live SOAR integration, endpoint isolation, account disablement, firewall change, or external security tool connection is performed.
- Existing scoring is training rubric logic, not a production SOC decision system.

## Validation performed
- Existing SOC engine, graph, unified-workstation, mobile-sidebar and device-adaptive tests passed.
- New SOC workflow integration tests passed.
- Inline JavaScript syntax checks passed.
- ZIP integrity passed.
- No live browser/mobile, Supabase, Razorpay or production SOAR integration test was performed.
