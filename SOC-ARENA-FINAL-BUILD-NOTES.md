# Cyvanta SOC Arena — final engineering build notes

This build uses the supplied `cyvanta-academy-main(11).zip` as its baseline.

## SOC Arena generator changes
- Added 15 authored incident blueprints (23 total including the original scenarios).
- Added families covering web exploitation, cloud identity, credential access, lateral movement, exfiltration, DNS tunnelling, MFA/session abuse, insider-risk patterns, ransomware, password spraying, web-shell persistence, OAuth consent abuse, reconnaissance, and benign administrative/maintenance activity.
- Every added blueprint contains SIEM, EDR, Windows and Network evidence plus five grading objectives.
- Expanded fictional entity pools (hosts, identities, documentation IPs, `.invalid` training domains and filenames).
- Replaced the variation routine with seeded generation. A generated case records its seed and template ID; `window.cyvantaReplayScenario(seed, templateId, level)` recreates the same generated case in the browser.
- L1 adds no background noise; L2 adds four benign events; L3 adds ten benign events.
- The Generate Alert action can continue indefinitely; only the latest 100 generated cases are retained in the in-session picker to keep the UI manageable. Submitted attempt history remains separate in browser storage.
- Exported reports now include template, seed and difficulty metadata.

## Test
Run from the project root:
```bash
node tests/soc-arena-acceptance.test.cjs
```

## Honest verification boundary
This is a deterministic procedural training simulator using fictional telemetry. It is not a live SIEM, EDR, cloud or email-security integration. Source syntax and catalogue consistency can be checked locally. Live browser rendering, real Supabase persistence, Razorpay transactions, mobile-device behaviour and deployed access-control behaviour require separate environment-level testing and are not certified by this build.
