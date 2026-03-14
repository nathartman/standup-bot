export interface ActivityItem {
  id: string;
  source: "slack" | "jira" | "github" | "gmail" | "gcal";
  type:
    | "ticket"
    | "pr"
    | "review"
    | "meeting"
    | "email"
    | "message"
    | "commit"
    | "other";
  title: string;
  jiraKey?: string;
  jiraStatus?: string;
  jiraIssueType?: "bug" | "task" | "story" | "improvement" | "epic" | "subtask" | "other";
  calendarTime?: string;
  calendarAttendees?: string[];
  isYesterday: boolean;
  raw?: string;
}

export interface StyleRule {
  id: string;
  rule_text: string;
  created_at: string;
  source_date: string | null;
  active: boolean;
}

export interface StandupHistory {
  id: string;
  date: string;
  generated_blocks: SlackBlock[] | null;
  generated_plain: string | null;
  actual_text: string | null;
  selected_items: ActivityItem[] | null;
  all_fetched_items: ActivityItem[] | null;
  diff_analysis: string | null;
  created_at: string;
}

// Slack Block Kit types (rich_text format)

export interface SlackTextElement {
  type: "text";
  text: string;
  style?: {
    bold?: boolean;
    italic?: boolean;
    code?: boolean;
  };
}

export interface SlackEmojiElement {
  type: "emoji";
  name: string;
}

export interface SlackLinkElement {
  type: "link";
  url: string;
  text?: string;
  style?: {
    bold?: boolean;
    code?: boolean;
  };
}

export type SlackRichTextInlineElement =
  | SlackTextElement
  | SlackEmojiElement
  | SlackLinkElement;

export interface SlackRichTextSection {
  type: "rich_text_section";
  elements: SlackRichTextInlineElement[];
}

export interface SlackRichTextList {
  type: "rich_text_list";
  style: "bullet" | "ordered";
  elements: SlackRichTextSection[];
}

export interface SlackBlock {
  type: "rich_text";
  elements: (SlackRichTextSection | SlackRichTextList)[];
}

export type AppPhase =
  | "idle"
  | "fetching"
  | "curating"
  | "generating"
  | "previewing";

export interface FetchProgress {
  slack: "pending" | "fetching" | "done" | "error";
  jira: "pending" | "fetching" | "done" | "error";
  github: "pending" | "fetching" | "done" | "error";
  gmail: "pending" | "fetching" | "done" | "error";
  gcal: "pending" | "fetching" | "done" | "error";
}
