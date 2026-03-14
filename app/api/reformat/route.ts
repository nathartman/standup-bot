import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const { plainText } = await req.json();
    if (!plainText) {
      return NextResponse.json({ error: "Missing plainText" }, { status: 400 });
    }

    const jiraDomain = process.env.JIRA_DOMAIN ?? "";
    const client = new Anthropic();

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: `Convert this standup text into Slack Block Kit rich_text format. Return ONLY valid JSON (no markdown fences, no explanation).

The JSON must be an array of rich_text blocks. Use:
- rich_text_section with bold text for section headers (like "yesterday", "today")
- rich_text_list with style "bullet" for bullet items
- "style": {"code": true} for status badges. A status badge is any ALL-CAPS phrase (1-3 words) at the start of a bullet line, before a ticket key or description. Common ones include WORKING, IN REVIEW, CLOSED, DONE, MERGED, but treat ANY all-caps 1-3 word prefix as a status badge
- "emoji" elements with "name": "spiral_calendar_pad" for calendar items (replace the 🗓️ emoji)
- "link" elements for Jira ticket keys with url "https://${jiraDomain}/browse/TICKET-KEY"
- A rich_text_section with "\\n" text as a spacer between sections

Here is the standup text to convert:

${plainText}`,
        },
      ],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text : "";

    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      return NextResponse.json(
        { error: "Failed to parse Block Kit" },
        { status: 500 }
      );
    }

    const blocks = JSON.parse(jsonMatch[0]);
    return NextResponse.json({ blocks });
  } catch (error) {
    console.error("Reformat error:", error);
    return NextResponse.json(
      { error: "Failed to reformat" },
      { status: 500 }
    );
  }
}
