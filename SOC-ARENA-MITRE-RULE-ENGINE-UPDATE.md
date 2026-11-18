# SOC Arena — MITRE ATT&CK-aware incident generation v2

## Problem corrected
The previous graph composer selected two or three unrelated scenario templates at random and presented them as a generic multi-stage incident. That made unrelated attack families look repetitive and could create false causal relationships.

## New generation model
- One generated alert now represents one authored incident family. It is no longer an arbitrary concatenation of unrelated scenario templates.
- All 23 authored incident families have explicit MITRE ATT&CK Enterprise tactic and technique mappings.
- Each family has its own stable detection analytic ID and a scenario-specific detection-rule description.
- Each generated event is correlated to an ATT&CK path step and carries tactic, technique ID and technique name metadata.
- Objectives are tied to the relevant ATT&CK path step.
- The visible alert context explains the MITRE mapping and detection analytic.
- Difficulty changes background noise (Beginner: 0, Intermediate: 4, Advanced: 10) without inventing extra attack stages.
- Seeded replay remains deterministic.

## Example mappings
- Phishing to PowerShell: T1566.001, T1204.002, T1059.001, T1071.001.
- Password spray: T1110.003, T1078, T1021.
- LSASS access: T1003.001, T1543.003, T1071.001.
- MFA fatigue: T1621, T1078.004, T1114.003.
- DNS tunnelling: T1071.004 and T1048.003.
- Web shell: T1190, T1505.003 and T1059.004.
- Benign software deployment and backup maintenance remain explicit false-positive training cases.

## Validation
- Nine regression suites pass.
- Engine and integration JavaScript pass `node --check`.
- All 23 blueprints were individually generated at all three difficulty levels: 69/69 valid.
- Every generated case passed ATT&CK path, event identity, telemetry-source and objective linkage validation.
- ZIP integrity is verified.

## Scope / honest limitation
The detection analytics are scenario-specific training rule descriptions and stable IDs. They are not yet executable Sigma, KQL, SPL or EQL detections. The environment remains a fictional training simulation, not a live SIEM integration.
