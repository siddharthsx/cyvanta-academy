# Instructor answer key · Network investigation

## Expected timeline (UTC)
- 09:45:12 — `winword.exe` launches `powershell.exe` PID 5880 for `employee01` on FIN-WS-042.
- 09:45:18 — host queries `cdn-update.example.test`; resolver returns `198.51.100.77` (TTL 300).
- 09:45:21 — TCP flow from `192.168.30.42:52140` to `198.51.100.77:443`; PCAP shows SYN, SYN-ACK, ACK.
- Firewall records `OUTBOUND-HTTPS` / ALLOW.

## Defensible interpretation
The process ancestry, DNS query and outbound TCP flow are temporally related and warrant validation. DNS establishes the observed query/answer. The handshake establishes TCP transport state at the capture point. ALLOW establishes the firewall policy decision. None proves application-layer success, malicious payload execution or exfiltration.

## High-value follow-up
Inspect email/document provenance; PowerShell command line and script-block logs; complete EDR process tree and file/hash; proxy/TLS metadata; bytes transferred and session duration; destination context in the training environment; and any subsequent identity, persistence or lateral-movement events. Preserve raw records and account for timezone, NAT and capture limitations.
