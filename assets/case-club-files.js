const cyvantaExtraCaseFiles = [
  {
    id:"CYV-CASE-OPEN-LINK", title:"Anyone with the link?!", difficulty:"BEGINNER",
    area:"Data sharing", cover:"shared-link", host:"HR-LT-04", user:"hr.coordinator",
    summary:"The office pigeon says the salary sheet is public. The pigeon might be right.",
    quip:"If the audience is “anyone,” double-check the audience.",
    brief:"An HR spreadsheet has changed from an internal share to an anyone-with-the-link share. Determine whether anyone outside the organisation viewed it and what must be secured.",
    expected:"True Positive", response:"Remove public access and notify the data owner",
    events:[
      ["10:01","SIEM","Sharing policy alert","The workbook changed from staff-only to anyone with the link."],
      ["10:02","Windows","Workbook edited","The HR coordinator edited column headers before a scheduled review."],
      ["10:03","EDR","Known managed device","The edit came from the coordinator’s regular workstation."],
      ["10:06","Network","External file retrieval","The file service reports a completed retrieval from a viewer outside the employee network."],
      ["10:07","SIEM","Download audit","An unauthenticated viewer downloaded the salary workbook via the public link."]
    ],
    clues:["The link allowed unauthenticated visitors.", "Audit records confirm an external download.", "The published file contained employee salary data."],
    decoy:"The employee’s workstation was confirmed compromised.",
    explanation:"The confirmed external download makes this a data exposure. Remove public access, preserve the audit records, and involve the data owner."
  },
  {
    id:"CYV-CASE-LOUD-PRINTER", title:"The printer cried wolf", difficulty:"BEGINNER",
    area:"Alert triage", cover:"printer", host:"PRINT-WS-05", user:"desktop.support",
    summary:"The printer made a noise. It also made an alert. Only one of those is surprising.",
    quip:"The printer has committed many crimes. Slow printing, mostly.",
    brief:"The SIEM flagged a new printing service on an office workstation. Decide whether it matches the scheduled support change or requires escalation.",
    expected:"False Positive", response:"Monitor only; no containment",
    events:[
      ["11:10","SIEM","Approved printer rollout","Change ticket IT-203 covers the affected workstation and time window."],
      ["11:12","Windows","Service installed","The vendor print helper was registered during the rollout."],
      ["11:12","EDR","Trusted installer","The process was launched by the verified endpoint management agent."],
      ["11:13","Network","Print server connection","The workstation communicated only with the approved print server."]
    ],
    clues:["An approved ticket matched the host and time.", "EDR confirmed the trusted installer.", "Network evidence matched normal print traffic."],
    decoy:"The new service accessed a host outside the organisation.",
    explanation:"The timing, trusted installer and expected destination align with the change ticket. Record the evidence and close the alert as a false positive."
  },
  {
    id:"CYV-CASE-GHOST-BADGE", title:"A badge with abandonment issues", difficulty:"INTERMEDIATE",
    area:"Access review", cover:"contractor-badge", host:"IDENTITY-APP", user:"vendor.reviewer",
    summary:"The contract is over. Apparently nobody told the account.",
    quip:"An end date is only useful if the access ends, too.",
    brief:"A former contractor still appears in an elevated role. Review the identity record, expiry date and recent access before recommending a response.",
    expected:"True Positive", response:"Remove expired access and review recent activity",
    events:[
      ["08:00","SIEM","Contract ended","The identity record lists an end date of yesterday at 18:00 UTC."],
      ["08:41","Windows","Successful app sign-in","The contractor account signed in after the assignment ended."],
      ["08:42","EDR","Normal portal client","The access came from the regular portal client."],
      ["08:45","Network","Report retrieval","The portal logged a successful download of an internal report."],
      ["08:46","SIEM","Expired role still active","The reporting application still grants the elevated Reviewer role."]
    ],
    clues:["The contract ended before the recorded login.", "The elevated role was still assigned.", "Audit records show an internal report was downloaded."],
    decoy:"A password attack is confirmed by endpoint evidence.",
    explanation:"This is a permissions incident. Remove the expired access and use the existing audit records to assess what the account accessed."
  },
  {
    id:"CYV-CASE-GUEST-LIST", title:"The guest list grew legs", difficulty:"INTERMEDIATE",
    area:"Identity review", cover:"guest-list", host:"SUPPORT-LT-09", user:"support.agent",
    summary:"One approved guest became twelve. The invite form has some explaining to do.",
    quip:"When the guest list triples, check who held the clipboard.",
    brief:"New guest accounts appeared after a help-desk change. Compare the approved settings with the actual role assignments and decide whether data access is confirmed.",
    expected:"True Positive", response:"Remove unintended guest roles and audit access",
    events:[
      ["13:05","SIEM","Guest count jump","Twelve new guest accounts were added during a workflow change."],
      ["13:08","Windows","Service account sign-in","The help-desk workflow account authenticated from the expected machine."],
      ["13:09","EDR","Approved automation process","The expected workflow application made the changes."],
      ["13:10","Network","Directory activity","Audit traffic records role assignments. No customer file retrieval is recorded."],
      ["13:12","SIEM","Role mapping mismatch","The approved guest role was Read only; the workflow assigned Support Editor."]
    ],
    clues:["The assigned role exceeded the approved permissions.", "The changes came from the expected workflow.", "The evidence does not confirm customer data retrieval."],
    decoy:"All guest accounts downloaded a customer export.",
    explanation:"The automation misassigned privileges. Correct the role mapping, remove unintended permissions, and scope what the accounts did using audit records."
  },
  {
    id:"CYV-CASE-BACKUP", title:"The backup that wouldn’t sleep", difficulty:"ADVANCED",
    area:"Network investigation", cover:"midnight-backup", host:"BACKUP-02", user:"svc.backup",
    summary:"The server moved half its files at midnight. Somebody owes the night shift a coffee.",
    quip:"Check the calendar before you call it a crime scene.",
    brief:"An unusually large overnight transfer triggered a detection. The regular backup window was rescheduled. Determine if the observed process, account, and destination match the approved job.",
    expected:"False Positive", response:"Monitor only; no containment",
    events:[
      ["23:43","SIEM","Backup moved overnight","The approved ticket moved the job to 00:10–00:45 and retained its normal internal storage target."],
      ["00:12","Windows","Expected scheduled task","The approved backup task ran under the designated service identity."],
      ["00:13","EDR","Signed backup agent","Endpoint telemetry confirms the signed backup process and configured read-only source."],
      ["00:16","Network","Large internal transfer","The destination resolves to the approved private backup repository."],
      ["00:31","SIEM","Backup success","The backup dashboard reports the expected archive output and validation result."]
    ],
    clues:["The approved ticket moved the backup into the alert window.", "The signed job ran under the expected service account.", "Traffic remained within approved storage."],
    decoy:"The transfer was sent to a previously unknown external destination.",
    explanation:"The benign explanation is supported by independent records. Document the matching change, process and destination, then tune the time-window alert."
  },
  {
    id:"CYV-CASE-FILE-TRIP", title:"The archive took a field trip", difficulty:"ADVANCED",
    area:"Data loss investigation", cover:"archive-transfer", host:"DESIGN-LT-19", user:"design.analyst",
    summary:"A confidential archive went somewhere it wasn’t supposed to. The itinerary looks suspicious.",
    quip:"An archive can have a travel itinerary. It should probably have permission, too.",
    brief:"A workstation prepared a restricted project archive and a data-loss alert followed. Reconstruct the sequence, validate what left the network, and choose a proportionate response.",
    expected:"True Positive", response:"Isolate endpoint and preserve evidence",
    events:[
      ["17:01","Windows","Archive creation observed","The audit log records creation of a restricted project archive outside the normal handover task."],
      ["17:02","EDR","Restricted source confirmed","The archive contains files labelled Project Confidential."],
      ["17:07","Network","Transfer completed","The egress log confirms a completed upload to a cloud account outside the approved vendor list."],
      ["17:07","SIEM","Matching file fingerprint","The data-loss alert matches the archive to the completed transfer."],
      ["17:13","SIEM","No approved transfer record","The data owner confirms the repository was never approved for delivery."]
    ],
    clues:["The archive held restricted project files.", "The upload completed to an unapproved destination.", "The file fingerprint links the archive to the transfer."],
    decoy:"The endpoint evidence proves how the initial account was compromised.",
    explanation:"The correlated records confirm an unauthorised transfer. Preserve the endpoint, audit and egress records, limit further exposure and escalate to the data owner."
  },
  {
    id:"CYV-CASE-IMPOSSIBLE-COMMUTE", title:"The five-minute commute", difficulty:"BEGINNER",
    area:"Suspicious sign-in", cover:"commute", host:"SALES-LT-12", user:"mira.sen",
    summary:"Mira was finishing a sales report when her account seemed to sign in from a second city. Find out who really made the trip.",
    brief:"At 09:10, the SOC receives a sign-in alert for Mira Sen. She says she has been at her Leeds workstation all morning. Check both sessions and find out whether there is a routine explanation for the second one.",
    expected:"True Positive", response:"Revoke sessions and reset credentials",
    responses:["Monitor only; no containment", "Revoke sessions and reset credentials", "Isolate the known office workstation"],
    events:[
      ["09:05","Windows","Event ID 4624 — office sign-in","Mira signs in interactively on managed device SALES-LT-12 in Leeds."],
      ["09:07","EDR","Managed device stays in office","The workstation maintains its office connection and records no second sign-in."],
      ["09:10","SIEM","Separate cloud session","The identity provider records a second successful sign-in marked Dublin, using an unfamiliar browser without a registered device."],
      ["09:11","Network","Unrecognised source","The second source is outside the company network. The company VPN audit shows no matching session."],
      ["09:13","SIEM","Employee confirms activity","Mira confirms her Leeds session and denies starting the second one."]
    ],
    clues:["The Leeds sign-in used Mira’s managed workstation.", "The second session used an unfamiliar browser and was not explained by the company VPN.", "Mira denied starting the second session."],
    decoy:"Location alone proves that the second session was unauthorised.",
    explanation:"The location estimate is a lead. The unfamiliar browser, lack of a matching VPN session, and Mira’s denial support treating the second session as unauthorised. Revoke sessions, protect the account, and check the audit trail for actions taken."
  },
  {
    id:"CYV-CASE-AFTER-CLOCKOUT", title:"The account that clocked out", difficulty:"BEGINNER",
    area:"Account offboarding", cover:"offboarding", host:"RECEPTION-LT-03", user:"reception.kiosk",
    summary:"An old reception account is back in the alert queue. Was the door actually unlocked?",
    brief:"The help desk retired a reception account yesterday. This morning, an alert claims the account was used again. Read the recorded outcome and determine whether the retired account gained access.",
    expected:"False Positive", response:"Monitor only; no containment",
    responses:["Re-enable the retired account", "Isolate the reception kiosk", "Monitor only; no containment"],
    events:[
      ["08:00","SIEM","Account disable confirmed","Offboarding ticket HR-103 shows that the legacy reception account was disabled yesterday."],
      ["08:05","Windows","Event ID 4625 — account disabled","The authentication event records a failed logon because the account is disabled."],
      ["08:06","EDR","Saved kiosk profile","The managed reception kiosk still has an old profile set to reconnect when the device starts."],
      ["08:07","Network","No session established","The application gateway returned a rejection. No file activity or authenticated session was recorded."],
      ["08:10","SIEM","Alert matched denied activity","The rule counts both successful and failed attempts under the generic label account used."]
    ],
    clues:["The account was already disabled.", "The recorded logon failed.", "The managed kiosk explains the attempt and no session was established."],
    decoy:"The retired account successfully signed in and opened a file.",
    explanation:"The alert wording overstates the result. The kiosk attempted to reconnect with the retired account and the controls blocked it. Document the evidence, have support clear the saved profile, and tune the rule to distinguish success from failure."
  },
  {
    id:"CYV-CASE-SWAPPED-INVOICE", title:"The invoice with a new address", difficulty:"INTERMEDIATE",
    area:"Payment fraud triage", cover:"invoice", host:"ACCOUNTS-LT-09", user:"finance.payables",
    summary:"A familiar supplier sends unfamiliar payment details. Check the paperwork before anyone pays.",
    brief:"Accounts Payable flags a supplier message that requests new bank details for an existing invoice. Compare the message records against the verified supplier directory and establish whether a payment went out.",
    expected:"True Positive", response:"Hold payment and escalate to finance",
    responses:["Approve the payee change", "Hold payment and escalate to finance", "Isolate the finance workstation"],
    events:[
      ["14:12","SIEM","Supplier change request","The mail system logged a message requesting new bank details for a genuine pending invoice."],
      ["14:14","Windows","Clerk session confirmed","The invoice was opened from the clerk’s normal local session."],
      ["14:15","EDR","Document preview only","The managed workstation reports a document preview and no suspicious process activity."],
      ["14:16","Network","Reply address mismatch","The mail gateway records a reply address outside the supplier’s verified domain."],
      ["14:22","SIEM","Supplier and payment confirmed","Finance called the supplier using its saved number. The supplier denied the change, and the payment was still queued."]
    ],
    clues:["The message requested a bank-detail change for a real invoice.", "The reply address did not match the verified supplier domain.", "The verified supplier denied the change and the payment had not gone out."],
    decoy:"A successful fraudulent transfer has already been confirmed.",
    explanation:"This is a suspected payment-diversion attempt with time to intervene. Hold the payment, preserve the message, and escalate through Finance’s established verification process."
  },
  {
    id:"CYV-CASE-BROWSER-PUZZLE", title:"The browser puzzle piece", difficulty:"INTERMEDIATE",
    area:"Endpoint change review", cover:"extension", host:"OPS-LT-16", user:"ops.coordinator",
    summary:"Several browsers grew the same extra button overnight. Check who put it there.",
    brief:"Endpoint monitoring flagged a browser extension appearing on several operations laptops. Verify the approved change, the installation source and the extension’s activity before recommending containment.",
    expected:"False Positive", response:"Monitor only; no containment",
    responses:["Monitor only; no containment", "Disable the operations accounts", "Isolate every device in the rollout"],
    events:[
      ["07:45","SIEM","Browser rollout approved","Change ticket IT-264 authorises the managed accessibility extension for the operations device group."],
      ["08:03","Windows","Device policy processed","The affected workstation applied the organisation’s browser policy during normal startup."],
      ["08:04","EDR","Approved package identity","Endpoint inventory records the extension identifier and package version listed in the change ticket."],
      ["08:06","Network","Expected catalogue traffic","The browser contacted the approved catalogue, and the observed activity stayed within the documented baseline."],
      ["08:10","SIEM","Rollout scope matched","Every device in the alert belongs to the approved operations device group."]
    ],
    clues:["The change ticket covered the extension and device group.", "The recorded package identity matched the approved release.", "Network activity matched the approved baseline."],
    decoy:"Endpoint evidence confirmed an unapproved installation by an employee.",
    explanation:"The change, package identity, rollout scope and network activity all support a normal deployment. Document the evidence and continue monitoring."
  },
  {
    id:"CYV-CASE-CLOUD-KEY", title:"The key that opened too many boxes", difficulty:"ADVANCED",
    area:"Cloud access investigation", cover:"cloud-key", host:"REPORTS-SRV-03", user:"svc.reports",
    summary:"A reporting key read far more than its usual folder. Work out which reads succeeded and what they exposed.",
    brief:"The storage audit flags a surge in requests under the reporting service identity. Compare its normal scope and workload with the storage outcomes. Identify what may have been exposed and what remains unverified.",
    expected:"True Positive", response:"Disable the exposed key and audit storage access",
    responses:["Wait for the regular report to run", "Block the approved report runner", "Disable the exposed key and audit storage access"],
    events:[
      ["03:00","SIEM","Baseline scope recorded","The reporting service normally reads only the daily aggregate export."],
      ["03:04","Windows","Scheduled job idle","The job history shows no reporting run during the alert window."],
      ["03:05","EDR","No matching workload","The approved report runner shows no process matching the storage activity."],
      ["03:07","Network","Unexpected external session","The service gateway observed a separate session from outside the approved workload network."],
      ["03:08","SIEM","Successful restricted reads","Storage audit records successful reads of restricted objects under the same key. Other requests were denied."]
    ],
    clues:["The approved reporting workload was idle.", "The session originated outside the approved workload network.", "Some restricted reads succeeded, while other requests were denied."],
    decoy:"Every requested object was read successfully.",
    explanation:"Treat the key as compromised. Disable it, review successful reads to scope potential exposure, and preserve the audit records. Separate denied requests from confirmed reads."
  },
  {
    id:"CYV-CASE-UPLOAD-STOP", title:"The upload that hit a red light", difficulty:"ADVANCED",
    area:"Data loss investigation", cover:"upload-stop", host:"STUDIO-LT-06", user:"studio.editor",
    summary:"The dashboard shows a large upload spike. Was the restricted file in it, or did the logs mix two separate transfers?",
    brief:"A data-loss alert and a bandwidth spike appear on the studio workstation within seconds. Match destinations and transaction outcomes before reporting what left the network.",
    expected:"True Positive", response:"Preserve the blocked attempt and escalate for review",
    responses:["Report the draft as confirmed data loss", "Preserve the blocked attempt and escalate for review", "Disable the approved press portal"],
    events:[
      ["16:40","Windows","Two exports created","The editor exported a public press kit and a separate draft under embargo."],
      ["16:42","EDR","Sensitive file identified","Endpoint monitoring identifies the embargoed draft as the restricted object in the attempted share."],
      ["16:43","Network","Approved upload completed","Transfer PUB-41 to the approved press portal ended successfully and accounts for the large bandwidth spike."],
      ["16:43","Network","Unapproved transfer blocked","Transfer DRAFT-42 to a personal file service was stopped before content was sent."],
      ["16:44","SIEM","Separate transactions correlated","The data-loss alert is tied to DRAFT-42. The press kit transfer PUB-41 was approved and is not linked to the alert."]
    ],
    clues:["The approved upload and the blocked attempt had different transaction IDs.", "The public press kit caused the bandwidth spike.", "The embargoed draft was blocked before content was sent."],
    decoy:"The bandwidth spike confirms that the embargoed draft left the network.",
    explanation:"This is a valid alert for an attempted unauthorised transfer. Preserve the records and escalate the attempt. The evidence shows the restricted draft was blocked, while the separate authorised press kit was delivered."
  }
].map(({area,cover,summary,quip,events,clues,decoy,explanation,...scenario})=>({
  area,cover,summary,quip,
  scenario:{
    ...scenario,
    catalogOnly:true,
    sourceIp:"192.0.2.42",
    events:events.map(([time,source,title,detail])=>({time:`${time}:00`,source,title,detail})),
    objectives:[...clues.map((label,index)=>({id:`clue-${index+1}`,label,weight:17})),{id:"unsupported",label:decoy,supported:false}],
    explain:explanation
  }
}));
