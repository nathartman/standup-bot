export interface GitHubEvent {
  id: string;
  type: string;
  repo: { name: string };
  created_at: string;
  payload: Record<string, unknown>;
}

export interface GitHubPR {
  title: string;
  number: number;
  state: string;
  html_url: string;
  repository_url: string;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  user: { login: string };
}

export interface EnrichedEvent {
  type: string;
  repo: string;
  created: string;
  detail?: string;
  commitMessages?: string[];
  prTitle?: string;
  prAction?: string;
  repoDescription?: string;
  isNewRepo?: boolean;
}

function getAuth(): { username: string; headers: HeadersInit } {
  const pat = process.env.GITHUB_PAT;
  const username = process.env.GITHUB_USERNAME;

  if (!pat || !username) {
    throw new Error("Missing GitHub environment variables");
  }

  return {
    username,
    headers: {
      Authorization: `Bearer ${pat}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  };
}

export async function fetchRecentPRs(): Promise<GitHubPR[]> {
  const { username, headers } = getAuth();
  const { sinceISO } = await import("@/lib/time").then((m) => m.getActivityWindow());

  const queries = [
    `author:${username} type:pr updated:>=${sinceISO.slice(0, 10)}`,
    `reviewed-by:${username} type:pr updated:>=${sinceISO.slice(0, 10)}`,
  ];

  const allPRs: GitHubPR[] = [];

  for (const q of queries) {
    const res = await fetch(
      `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=updated&per_page=30`,
      { headers }
    );

    if (!res.ok) {
      console.error("GitHub search failed:", res.status, await res.text());
      continue;
    }

    const data = await res.json();
    allPRs.push(...(data.items ?? []));
  }

  const seen = new Set<string>();
  return allPRs.filter((pr) => {
    if (seen.has(pr.html_url)) return false;
    seen.add(pr.html_url);
    return true;
  });
}

export async function fetchRecentEvents(): Promise<GitHubEvent[]> {
  const { username, headers } = getAuth();

  const res = await fetch(
    `https://api.github.com/users/${username}/events?per_page=50`,
    { headers }
  );

  if (!res.ok) {
    console.error("GitHub events failed:", res.status, await res.text());
    return [];
  }

  const events: GitHubEvent[] = await res.json();
  const { since } = await import("@/lib/time").then((m) => m.getActivityWindow());
  return events.filter((e) => new Date(e.created_at).getTime() > since.getTime());
}

/** Extract meaningful fields from event payloads. */
export function enrichEvent(event: GitHubEvent): EnrichedEvent {
  const base: EnrichedEvent = {
    type: event.type,
    repo: event.repo.name,
    created: event.created_at,
  };

  const p = event.payload;

  switch (event.type) {
    case "PushEvent": {
      const commits = p.commits as Array<{ message: string }> | undefined;
      if (commits?.length) {
        base.commitMessages = commits.slice(0, 5).map((c) => c.message.split("\n")[0]);
      }
      break;
    }
    case "CreateEvent": {
      const refType = p.ref_type as string | undefined;
      const description = p.description as string | undefined;
      if (refType === "repository") {
        base.isNewRepo = true;
        base.detail = "created repository";
      } else {
        base.detail = `created ${refType ?? "ref"}`;
      }
      if (description) base.repoDescription = description;
      break;
    }
    case "PullRequestEvent": {
      const pr = p.pull_request as { title?: string } | undefined;
      base.prTitle = pr?.title ?? undefined;
      base.prAction = p.action as string | undefined;
      break;
    }
    case "IssuesEvent": {
      const issue = p.issue as { title?: string } | undefined;
      base.detail = `${p.action ?? "updated"} issue: ${issue?.title ?? ""}`;
      break;
    }
    case "PullRequestReviewEvent": {
      const pr2 = p.pull_request as { title?: string } | undefined;
      base.detail = `reviewed PR: ${pr2?.title ?? ""}`;
      break;
    }
    default:
      break;
  }

  return base;
}

/** Fetch repo description and README excerpt for new repos. */
export async function fetchRepoDescription(
  repoFullName: string
): Promise<string> {
  const { headers } = getAuth();

  const repoRes = await fetch(
    `https://api.github.com/repos/${repoFullName}`,
    { headers }
  );

  if (!repoRes.ok) return "";

  const repo = await repoRes.json();
  const parts: string[] = [];

  if (repo.description) parts.push(repo.description);

  // Try to get the first ~500 chars of the README
  const readmeRes = await fetch(
    `https://api.github.com/repos/${repoFullName}/readme`,
    { headers: { ...headers, Accept: "application/vnd.github.raw+json" } }
  );

  if (readmeRes.ok) {
    const readmeText = await readmeRes.text();
    const excerpt = readmeText.slice(0, 500).replace(/[#*_`]/g, "").trim();
    if (excerpt) parts.push(excerpt);
  }

  return parts.join("\n");
}
