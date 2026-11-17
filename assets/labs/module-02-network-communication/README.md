# Module 02 · Network Communication Lab

Synthetic training data for the lesson “Network Communication Fundamentals: OSI, TCP/IP, Packet Analysis and Network Investigation”.

## Scenario
- Workstation: FIN-WS-042 (`192.168.30.42`)
- Gateway: `192.168.30.1` · DNS resolver: `192.168.30.10`
- User: `employee01` · Process: `winword.exe` → `powershell.exe` (PID 5880)
- Domain: `cdn-update.example.test` → `198.51.100.77`, TTL 300
- Flow: `192.168.30.42:52140` → `198.51.100.77:443/TCP`
- Firewall: `OUTBOUND-HTTPS`, action `ALLOW`

`.test` is reserved for testing and `198.51.100.0/24` is reserved for documentation. These are not real threat indicators. The PCAP contains Ethernet/IPv4/TCP headers, a three-way handshake and an illustrative data segment. The payload is **not a valid TLS handshake**. TCP establishment and a firewall ALLOW do not prove benignness, application success or exfiltration.

## Files
- `cyvanta_network_investigation.pcap` — open in Wireshark
- `dns_events.csv`, `firewall_events.csv`, `endpoint_events.csv` — correlate on host and UTC time
- `student_worksheet.md` — learner submission template
- `instructor_answer_key.md` — expected reasoning and evidence limits
