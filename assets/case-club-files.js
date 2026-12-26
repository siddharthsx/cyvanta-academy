const cyvantaExtraCaseFiles = [
  {
    id:"CYV-CASE-OPEN-LINK", title:"Anyone with the link?!", difficulty:"BEGINNER",
    area:"Data sharing", cover:"pigeon", host:"HR-LT-04", user:"hr.coordinator",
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
    area:"Alert triage", cover:"pigeon", host:"PRINT-WS-05", user:"desktop.support",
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
    area:"Access review", cover:"frog", host:"IDENTITY-APP", user:"vendor.reviewer",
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
    area:"Identity review", cover:"frog", host:"SUPPORT-LT-09", user:"support.agent",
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
    area:"Network investigation", cover:"opossum", host:"BACKUP-02", user:"svc.backup",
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
    area:"Data loss investigation", cover:"opossum", host:"DESIGN-LT-19", user:"design.analyst",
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
