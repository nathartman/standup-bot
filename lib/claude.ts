import Anthropic from "@anthropic-ai/sdk";
import type { ActivityItem } from "@/types";
import {
  buildActivityCompilationPrompt,
  buildStandupGenerationPrompt,
  buildStyleDiffPrompt,
  buildContentDiffPrompt,
} from "@/lib/prompts";

const MCP_GMAIL = "https://gmail.mcp.claude.com/mcp";
const MCP_GCAL = "https://gcal.mcp.claude.com/mcp";
const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";

/** Sanitize JS-style output (undefined, trailing commas) into valid JSON. */
function sanitizeJson(raw: string): string {
  return raw
    .replace(/:\s*undefined/g, ": null")
    .replace(/,\s*([}\]])/g, "$1");
}

function getApiKey(): string {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("Missing ANTHROPIC_API_KEY");
  return key;
}

function getClient(): Anthropic {
  return new Anthropic();
}

/**
 * Compile raw activity data into a structured ActivityItem list.
 * Uses raw fetch (not SDK) because mcp_servers is not supported by the SDK.
 */
export async function compileActivities(
  rawData: {
    slack: unknown;
    jira: unknown;
    github: unknown;
    filedTickets?: unknown;
  },
  contentRules: string[] = []
): Promise<ActivityItem[]> {
  const prompt = buildActivityCompilationPrompt(rawData, contentRules);

  const res = await fetch(ANTHROPIC_API, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": getApiKey(),
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [{ role: "user", content: prompt }],
      mcp_servers: [
        { type: "url", url: MCP_GMAIL, name: "gmail" },
        { type: "url", url: MCP_GCAL, name: "gcal" },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("Claude MCP call failed:", res.status, errText);
    // Fall back to SDK call without MCP if the MCP param isn't supported
    return compileActivitiesFallback(rawData, contentRules);
  }

  const data = await res.json();

  const textParts: string[] = [];
  for (const block of data.content ?? []) {
    if (block.type === "text") {
      textParts.push(block.text);
    } else if (block.type === "mcp_tool_result") {
      const content = block.content;
      if (Array.isArray(content)) {
        for (const item of content) {
          if (typeof item?.text === "string") {
            textParts.push(item.text);
          }
        }
      }
    }
  }

  const fullText = textParts.join("\n");
  const jsonMatch = fullText.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    console.error("No JSON array found in Claude response:", fullText);
    return [];
  }

  try {
    return JSON.parse(sanitizeJson(jsonMatch[0])) as ActivityItem[];
  } catch (e) {
    console.error("Failed to parse activity JSON:", e);
    return [];
  }
}

/**
 * Fallback: compile activities without MCP (no Gmail/GCal).
 */
async function compileActivitiesFallback(
  rawData: {
    slack: unknown;
    jira: unknown;
    github: unknown;
    filedTickets?: unknown;
  },
  contentRules: string[] = []
): Promise<ActivityItem[]> {
  const client = getClient();
  const prompt = buildActivityCompilationPrompt(rawData, contentRules);

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";

  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    console.error("No JSON array in fallback response:", text);
    return [];
  }

  try {
    return JSON.parse(sanitizeJson(jsonMatch[0])) as ActivityItem[];
  } catch (e) {
    console.error("Failed to parse fallback activity JSON:", e);
    return [];
  }
}

/**
 * Generate a formatted standup from selected items.
 */
export async function generateStandup(params: {
  selectedItems: ActivityItem[];
  date: string;
  styleRules: string[];
  recentStandups: string[];
}): Promise<{ blocks: unknown; plainText: string }> {
  const client = getClient();
  const prompt = buildStandupGenerationPrompt(params);

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    messages: [{ role: "user", content: prompt }],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return { blocks: [], plainText: text };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      blocks: parsed.blocks ?? [],
      plainText: parsed.plainText ?? parsed.plain_text ?? "",
    };
  } catch {
    return { blocks: [], plainText: text };
  }
}

/**
 * Analyze style differences between generated and actual standup.
 */
export async function analyzeStyleDiff(
  generated: string,
  actual: string
): Promise<string[]> {
  const client = getClient();
  const prompt = buildStyleDiffPrompt(generated, actual);

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 2048,
    messages: [{ role: "user", content: prompt }],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";

  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return [];

  try {
    return JSON.parse(jsonMatch[0]) as string[];
  } catch {
    return [];
  }
}

/**
 * Analyze content preferences from what the user selected and how they rewrote.
 */
export async function analyzeContentPreferences(params: {
  allItems: unknown;
  selectedItems: unknown;
  generatedText: string;
  actualText: string;
}): Promise<string[]> {
  const client = getClient();
  const prompt = buildContentDiffPrompt(params);

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 2048,
    messages: [{ role: "user", content: prompt }],
  });

  const text =
    response.content[0].type === "text" ? response.content[0].text : "";

  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return [];

  try {
    return JSON.parse(jsonMatch[0]) as string[];
  } catch {
    return [];
  }
}
