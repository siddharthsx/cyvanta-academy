# SOC Arena structural correction

This release addresses the exact issue shown in the supplied screenshot.

## Actual structural changes
- The SOC shell, investigation consoles and incident scenario UI are now inside one `.soc-workstation` container.
- The standalone Attack Scenario Engine panel has been removed from the page flow.
- Incident generation and analyst decision controls are now the **Incident Lab** tab in the same console navigation as SIEM, EDR, Windows Events and Case Management.
- The separate Investigation Workbench heading/card is removed; its tools are tabs within the same workstation.
- Existing element IDs and event handlers are retained where possible so existing workflows continue to target the same controls.
- Mobile layout keeps the workstation as one column and makes console tabs horizontally scrollable.

## Validation
- Existing SOC acceptance and graph tests passed.
- New structural regression test passed.
- Inline JavaScript syntax checks passed.
- ZIP integrity passed.
- No actual browser screenshot, device emulation, or deployed integration test has been performed. This release is not certified as production-ready.
