export interface JiraIssue {
  key: string;
  fields: {
    summary: string;
    description?: unknown;
    status: { name: string };
    issuetype: { name: string };
    updated: string;
    created?: string;
    assignee?: { displayName: string };
    reporter?: { displayName: string; emailAddress?: string };
  };
}

function getAuth(): { domain: string; headers: HeadersInit } {
  const token = process.env.JIRA_API_TOKEN;
  const email = process.env.JIRA_EMAIL;
  const domain = process.env.JIRA_DOMAIN;

  if (!token || !email || !domain) {
    throw new Error("Missing Jira environment variables");
  }

  return {
    domain,
    headers: {
      Authorization: `Basic ${Buffer.from(`${email}:${token}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
  };
}

export async function fetchRecentIssues(): Promise<JiraIssue[]> {
  const { domain, headers } = getAuth();

  // Yesterday's date for JQL
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const sinceDate = yesterday.toISOString().slice(0, 10);

  const queries = [
    // Updated since yesterday midnight
    `assignee = currentUser() AND updated >= "${sinceDate}" ORDER BY updated DESC`,
    // All in-progress / in-review tickets regardless of when they were last updated
    'assignee = currentUser() AND status in ("In Progress", "In Development", "In Review", "Code Review", "Peer Review", "Working", "Review") ORDER BY updated DESC',
    // Tickets I filed since yesterday midnight
    `reporter = currentUser() AND created >= "${sinceDate}" ORDER BY created DESC`,
  ];

  const allIssues: JiraIssue[] = [];

  for (const jql of queries) {
    const res = await fetch(
      `https://${domain}/rest/api/3/search/jql`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          jql,
          fields: ["summary", "description", "status", "issuetype", "updated", "created", "assignee", "reporter"],
          maxResults: 50,
        }),
      }
    );

    if (!res.ok) {
      console.error("Jira fetch failed:", res.status, await res.text());
      continue;
    }

    const data = await res.json();
    allIssues.push(...(data.issues ?? []));
  }

  // Deduplicate by issue key
  const seen = new Set<string>();
  return allIssues.filter((issue) => {
    if (seen.has(issue.key)) return false;
    seen.add(issue.key);
    return true;
  });
}

export function normalizeJiraIssueType(
  issueType: string
): "bug" | "task" | "story" | "improvement" | "epic" | "subtask" | "other" {
  const t = issueType.toLowerCase();
  if (t === "bug") return "bug";
  if (t === "story" || t === "user story") return "story";
  if (t === "epic") return "epic";
  if (t === "sub-task" || t === "subtask") return "subtask";
  if (t === "improvement" || t === "enhancement") return "improvement";
  if (t === "task") return "task";
  return "other";
}

export function normalizeJiraStatus(status: string): string {
  const s = status.toUpperCase().trim();
  const map: Record<string, string> = {
    "IN PROGRESS": "WORKING",
    "IN DEVELOPMENT": "WORKING",
    REVIEW: "IN REVIEW",
    "CODE REVIEW": "IN REVIEW",
    "PEER REVIEW": "IN REVIEW",
    CLOSED: "CLOSED",
    DONE: "DONE",
    MERGED: "MERGED",
    RESOLVED: "DONE",
  };
  return map[s] ?? s;
}
