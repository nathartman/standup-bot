import type { ActivityItem } from "@/types";

export function buildActivityCompilationPrompt(
  rawData: {
    slack: unknown;
    jira: unknown;
    github: unknown;
    filedTickets?: unknown;
  },
  contentRules: string[] = []
): string {
  const dayOfWeek = new Date().toLocaleDateString("en-US", { weekday: "long" });
  const today = new Date().toISOString().slice(0, 10);

  const filedSection = rawData.filedTickets
    ? `\n## Jira tickets filed (reported) by the user since yesterday\n${JSON.stringify(rawData.filedTickets, null, 2)}\n\nIMPORTANT: If the user filed multiple tickets, do NOT list them individually. Instead, create ONE activity item summarizing the batch. To write a good summary:\n- Read the ticket descriptions carefully. They often mention the SOURCE of the tickets (e.g. "from user testing session with [person name]", "from QA pass", "from design review"). Always include this source/origin.\n- Identify the specific THEME or product area the tickets relate to (e.g. "ML and vision related bugs", "setup wizard edge cases", "mobile navigation issues"). Be specific — do NOT say generic things like "UX improvements" or "interface enhancements" since the user is a UX designer and that's obviously what they do.\n- Format: "Filed N tickets from [source/origin] — [specific theme]"\n- Examples: "Filed 12 tickets from user testing session with Anoop — ML vision bugs and calibration UX issues", "Filed 8 tickets from QA pass on setup wizard — edge cases around network timeouts"\nSet the source to "jira" and type to "other".`
    : "";

  const contentRulesSection = contentRules.length > 0
    ? `\n## Learned content preferences (follow these closely)\nThese rules were learned from the user's past standup behavior. Apply them when writing item titles and deciding detail level.\n${contentRules.map((r) => `- ${r}`).join("\n")}`
    : "";

  return `You are compiling a daily activity list for a standup report. Today is ${dayOfWeek}, ${today}.

## Who you are writing for
The user is a UX designer on a product team. Their standup audience is product managers, engineers, and their manager. When writing each item's title, think from a teammate's perspective: "What do I actually need to know about what this person did?"

## How to calibrate detail level
Include EVERYTHING — do not drop items. But calibrate how much detail each item gets:
- ELABORATE on items that unblock others, move shared goals, or represent decisions/findings (e.g. a PR ready for engineer review, research findings that affect the roadmap, a design spec ready for handoff). Include specifics — what was found, what was decided, who's affected.
- KEEP BRIEF routine activities that are just time accounting (e.g. recurring syncs with no notable outcome, standard ticket work with no surprises, internal tooling). A short phrase is fine.
- The goal: a natural summary of time spent where important things pop and routine things don't distract.

## How to write item titles (CRITICAL)
Write titles that communicate PURPOSE and IMPACT, not raw technical actions.
- "pushed commits to nathartman/ux-test-bot" → describe what the project IS and what's interesting about it (e.g. "built standup automator — web app that compiles daily activity from Slack, Jira, GitHub")
- "Created repository X" → describe what the repo is FOR, using the repo description and README if provided
- For GitHub events, use commit messages, repo descriptions, and README excerpts to understand the project's purpose
- PR titles are usually good descriptions — use them directly
- Meetings should mention what was discussed or decided when context is available, not just that a meeting happened
- Frame items as outcomes and impact, not activities performed

## Anti-patterns (NEVER do these)
- Do NOT echo raw event types ("PushEvent", "CreateEvent")
- Do NOT use repo names as descriptions ("pushed to nathartman/ux-test-bot")
- Do NOT describe things generically when specific context is available
- Do NOT say "UX improvements" or "interface enhancements" — the user is a UX designer, that's obviously what they do
- Do NOT list activities without context ("had a meeting", "worked on tickets") — always say WHAT ABOUT

You have access to Gmail and Google Calendar via MCP tools. Please:
1. Use the Gmail MCP to find work-relevant emails sent/received in the last 24 hours
2. Use the Google Calendar MCP to find meetings/events from yesterday and today

Additionally, here is activity data from other sources:

## Slack messages
${JSON.stringify(rawData.slack, null, 2)}

## Jira issues (assigned to user)
${JSON.stringify(rawData.jira, null, 2)}

## GitHub activity
${JSON.stringify(rawData.github, null, 2)}${filedSection}${contentRulesSection}

## Output format
Return ONLY a valid JSON array (no markdown fences, no preamble, no explanation). Use null for optional fields that don't apply — NEVER use the word "undefined" as a value. Each item must match this schema:

{
  "id": string (uuid),
  "source": "slack" | "jira" | "github" | "gmail" | "gcal",
  "type": "ticket" | "pr" | "review" | "meeting" | "email" | "message" | "commit" | "other",
  "title": string (short description — written per the rules above),
  "jiraKey": string or null (e.g. "APP-9971"),
  "jiraStatus": string or null (e.g. "IN REVIEW", "WORKING", "CLOSED", "MERGED", "DONE"),
  "jiraIssueType": "bug" | "task" | "story" | "improvement" | "epic" | "subtask" | "other" or null (from the Jira issue type field),
  "calendarTime": string or null (e.g. "2:00 PM"),
  "calendarAttendees": array of strings or null (first names of other attendees),
  "isYesterday": boolean (true if this happened yesterday, false if today/upcoming),
  "raw": string or null (original source data for debugging)
}

## Rules
- Deduplicate across sources (the same PR might appear in GitHub and Slack)
- Mark each item as isYesterday: true/false based on timestamps
- For calendar events, extract meeting title and attendee first names
- For Jira items, always include the ticket key, current status, and issue type (from the issueType field in the Jira data)
- For yesterday items (isYesterday: true), only include work that was completed, actively worked on, or meetings that happened. Do NOT include items with a "TO DO" or backlog-like status in yesterday — those only make sense under today.
- IMPORTANT: If a Jira ticket is still in progress (WORKING, IN REVIEW, or similar active status), it should appear TWICE — once with isYesterday: true and once with isYesterday: false. This is because ongoing work gets mentioned in both "yesterday" and "today" sections of a standup. Give each copy a different id.
- Deduplicate GitHub events — if there are multiple pushes to the same repo, combine into one item about the project
- Be exhaustive — include everything, even minor items. The user will filter.
- Generate a proper UUID v4 for each id field`;
}

export function buildStandupGenerationPrompt(params: {
  selectedItems: ActivityItem[];
  date: string;
  styleRules: string[];
  recentStandups: string[];
}): string {
  const { selectedItems, date, styleRules, recentStandups } = params;
  const dayOfWeek = new Date(date).toLocaleDateString("en-US", {
    weekday: "long",
  });
  const jiraDomain = process.env.JIRA_DOMAIN ?? "";

  return `You are generating a formatted standup report. Today is ${dayOfWeek}, ${date}.

## Selected items to include
${JSON.stringify(selectedItems, null, 2)}

## Formatting rules
- Section headers: lowercase, bold (*yesterday*, *today*, or *friday*, *last week* — contextual based on selected items and day of week)
- Jira tickets: inline code status badge → \`STATUS\` + ticket key + dash + title
- Common status badges: \`CLOSED\`, \`MERGED\`, \`IN REVIEW\`, \`WORKING\`, \`DONE\` — but any ALL-CAPS 1-3 word phrase can be used as a status badge
- Meetings/syncs: prefixed with :spiral_calendar_pad: emoji
- Calendar events: include attendee names when relevant
- Non-ticket work items: plain text, casual tone
- Keep items concise — short phrases, not full sentences
- Decide section structure based on selected items' isYesterday values and current day of week
- If all items are for today, skip the yesterday section entirely
- If it's Monday and items are from Friday, use "friday" as the header
- Do NOT add items the user didn't select

## Jira domain for links
${jiraDomain}

${styleRules.length > 0 ? `## Style rules (follow these closely)\n${styleRules.map((r) => `- ${r}`).join("\n")}` : ""}

${recentStandups.length > 0 ? `## Recent actual standups (match this writing style)\n${recentStandups.map((s, i) => `### Example ${i + 1}\n${s}`).join("\n\n")}` : ""}

## Output format
Return ONLY valid JSON (no markdown fences, no preamble) with this structure:
{
  "blocks": [<Slack Block Kit rich_text blocks>],
  "plainText": "<plain text version for clipboard>"
}

The blocks must use rich_text format with rich_text_list for bullets. Use rich_text_section for headers. Use the "emoji" element type with "name": "spiral_calendar_pad" for calendar items. Use "link" elements for Jira ticket keys with URL "https://${jiraDomain}/browse/TICKET-KEY". Use "style": {"code": true} for status badges.

Example block structure for a section:
{
  "type": "rich_text",
  "elements": [
    {"type": "rich_text_section", "elements": [{"type": "text", "text": "yesterday", "style": {"bold": true}}]},
    {"type": "rich_text_list", "style": "bullet", "elements": [
      {"type": "rich_text_section", "elements": [
        {"type": "text", "text": "IN REVIEW", "style": {"code": true}},
        {"type": "text", "text": " "},
        {"type": "link", "url": "https://${jiraDomain}/browse/APP-9971", "text": "APP-9971"},
        {"type": "text", "text": " - Redesign API keys UI"}
      ]}
    ]}
  ]
}`;
}

export function buildStyleDiffPrompt(
  generated: string,
  actual: string
): string {
  return `Compare these two standup messages and identify STYLE differences only.

Do NOT comment on which items were included or excluded — the user manually selects items, so content differences are intentional. Focus only on:
- Phrasing differences (did the user shorten things? restructure?)
- Grouping/ordering changes
- Tone adjustments
- Formatting patterns
- How ticket references are written
- How meetings are described

## AI-generated standup
${generated}

## What was actually posted
${actual}

Return ONLY a JSON array of short, actionable style rule strings. Each should be a clear instruction for future standup generation. If no meaningful style differences exist, return an empty array [].

Examples of good rules:
- "User prefers shorter ticket descriptions — lead with activity type"
- "Put PR numbers in parentheses, not as prefix"
- "Group by project area, not by source"
- "Use lowercase for loose items, no period at end"
- "Don't include routine recurring meetings like 'design sync' unless something notable happened"`;
}

export function buildContentDiffPrompt(params: {
  allItems: unknown;
  selectedItems: unknown;
  generatedText: string;
  actualText: string;
}): string {
  const { allItems, selectedItems, generatedText, actualText } = params;

  return `Analyze the user's standup content preferences by comparing what was available vs what they chose to include, and how they rewrote items.

## All available activity items (AI-generated)
${JSON.stringify(allItems, null, 2)}

## Items the user selected (checked)
${JSON.stringify(selectedItems, null, 2)}

## AI-generated standup text
${generatedText}

## What the user actually posted (may have been manually edited)
${actualText}

## What to analyze

1. SELECTION PATTERNS: Look at which items were selected vs skipped. What types of items does the user consistently include? What do they skip? Are there patterns by source (Jira vs GitHub vs Calendar), by type (tickets vs meetings vs commits), or by significance?

2. REWRITE PATTERNS: Compare the AI-generated text to what was actually posted. Did the user rewrite any item descriptions? How? Did they add context, shorten things, reframe from activity to outcome, change emphasis?

3. DETAIL CALIBRATION: For items that were included, did the user elaborate on some and shorten others? What gets more detail and what gets less?

## Output
Return ONLY a JSON array of short, actionable content preference rules. These will be fed into future activity compilation prompts to improve item titles and detail levels BEFORE the user sees them.

Rules should be specific and instructive. If no meaningful patterns exist, return an empty array [].

Good examples:
- "Always include in-progress Jira tickets even if nothing changed — user wants to show continuity"
- "Skip routine GitHub push events — describe the project instead of the git action"
- "When mentioning a new repo/project, describe what the tool does and why it's interesting"
- "Combine multiple pushes to the same repo into one item about the project"
- "For filed tickets, always mention the source session and participant names"
- "User elaborates on research findings and design decisions, keeps ticket status updates brief"
- "User rewrites meetings to focus on outcomes ('decided X') rather than just 'met about X'"
- "User drops generic Slack activity but keeps messages about specific project decisions"

Bad examples (too vague):
- "Include important things" (not actionable)
- "Make items better" (not specific)
- "User likes good descriptions" (not instructive)`;
}
