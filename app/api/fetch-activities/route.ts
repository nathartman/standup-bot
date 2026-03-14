import { NextResponse } from "next/server";
import { getChannelHistory, fetchUserRecentMessages } from "@/lib/slack";
import { fetchRecentIssues, normalizeJiraStatus, normalizeJiraIssueType } from "@/lib/jira";
import {
  fetchRecentPRs,
  fetchRecentEvents,
  enrichEvent,
  fetchRepoDescription,
} from "@/lib/github";
import { compileActivities } from "@/lib/claude";
import { createServerClient } from "@/lib/supabase";

export const maxDuration = 60;

/** Extract plain text from Jira's Atlassian Document Format (ADF) or plain strings. */
function extractAdfText(description: unknown): string {
  if (!description) return "";
  if (typeof description === "string") return description;
  if (typeof description === "object" && description !== null) {
    const texts: string[] = [];
    function walk(node: unknown) {
      if (!node || typeof node !== "object") return;
      const n = node as Record<string, unknown>;
      if (n.type === "text" && typeof n.text === "string") {
        texts.push(n.text);
      }
      if (Array.isArray(n.content)) {
        for (const child of n.content) walk(child);
      }
    }
    walk(description);
    return texts.join(" ");
  }
  return "";
}

export async function POST() {
  try {
    const channel = process.env.SLACK_STANDUP_CHANNEL_ID;
    const userId = process.env.SLACK_USER_ID;

    // Parallel fetch from all direct API sources
    const [slackRecentResult, jiraResult, prsResult, eventsResult] =
      await Promise.allSettled([
        userId
          ? fetchUserRecentMessages(userId)
          : Promise.resolve([]),
        fetchRecentIssues(),
        fetchRecentPRs(),
        fetchRecentEvents(),
      ]);

    const slackMessages =
      slackRecentResult.status === "fulfilled" ? slackRecentResult.value : [];
    const jiraIssues =
      jiraResult.status === "fulfilled" ? jiraResult.value : [];
    const githubPRs =
      prsResult.status === "fulfilled" ? prsResult.value : [];
    const githubEvents =
      eventsResult.status === "fulfilled" ? eventsResult.value : [];

    // Separate tickets the user reported (filed) from assigned tickets
    const jiraEmail = process.env.JIRA_EMAIL?.toLowerCase();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);
    const sinceMs = yesterday.getTime();

    const reportedTickets = jiraIssues.filter((issue) => {
      const isReporter =
        issue.fields.reporter?.emailAddress?.toLowerCase() === jiraEmail;
      const createdRecently =
        issue.fields.created && new Date(issue.fields.created).getTime() > sinceMs;
      return isReporter && createdRecently;
    });

    const assignedTickets = jiraIssues.filter((issue) => {
      const isReportedOnly =
        issue.fields.reporter?.emailAddress?.toLowerCase() === jiraEmail &&
        issue.fields.created &&
        new Date(issue.fields.created).getTime() > sinceMs &&
        issue.fields.assignee?.displayName !== issue.fields.reporter?.displayName;
      return !isReportedOnly;
    });

    // Normalize assigned Jira tickets for Claude
    const jiraData = assignedTickets.map((issue) => ({
      key: issue.key,
      summary: issue.fields.summary,
      status: normalizeJiraStatus(issue.fields.status.name),
      issueType: normalizeJiraIssueType(issue.fields.issuetype?.name ?? "task"),
      updated: issue.fields.updated,
    }));

    // Summarize filed tickets as a group
    const filedTicketsSummary = reportedTickets.length > 0
      ? {
          count: reportedTickets.length,
          tickets: reportedTickets.map((issue) => ({
            key: issue.key,
            summary: issue.fields.summary,
            type: issue.fields.issuetype?.name,
            description: extractAdfText(issue.fields.description).slice(0, 300),
          })),
        }
      : null;

    // Enrich and deduplicate GitHub events
    const seenEvents = new Set<string>();
    const dedupedEvents = githubEvents.filter((e) => {
      const key = `${e.type}:${e.repo.name}`;
      if (seenEvents.has(key)) return false;
      seenEvents.add(key);
      return true;
    });

    const enrichedEvents = dedupedEvents.map(enrichEvent);

    // Fetch descriptions for any newly created repos
    for (const event of enrichedEvents) {
      if (event.isNewRepo && !event.repoDescription) {
        try {
          event.repoDescription = await fetchRepoDescription(event.repo);
        } catch {
          // non-critical
        }
      }
    }

    const githubData = {
      prs: githubPRs.map((pr) => ({
        title: pr.title,
        number: pr.number,
        state: pr.state,
        url: pr.html_url,
        merged: !!pr.merged_at,
        updated: pr.updated_at,
      })),
      events: enrichedEvents,
    };

    // Load learned content rules from Supabase
    const supabase = createServerClient();
    const { data: rules } = await supabase
      .from("style_rules")
      .select("rule_text")
      .eq("active", true)
      .order("created_at", { ascending: false });

    const contentRules = (rules ?? []).map((r: { rule_text: string }) => r.rule_text);

    // Send all raw data to Claude for compilation (+ MCP for Gmail/GCal)
    const activities = await compileActivities(
      {
        slack: slackMessages,
        jira: jiraData,
        github: githubData,
        filedTickets: filedTicketsSummary,
      },
      contentRules
    );

    // Fetch yesterday's actual standup for the learning loop
    let previousStandup: string | null = null;
    if (channel && userId) {
      const yesterday = Date.now() / 1000 - 48 * 60 * 60;
      const { messages } = await getChannelHistory(
        channel,
        String(yesterday)
      );
      const userMsg = messages.find((m) => m.user === userId);
      previousStandup = userMsg?.text ?? null;
    }

    return NextResponse.json({ activities, previousStandup });
  } catch (error) {
    console.error("Fetch activities error:", error);
    return NextResponse.json(
      { error: "Failed to fetch activities" },
      { status: 500 }
    );
  }
}
