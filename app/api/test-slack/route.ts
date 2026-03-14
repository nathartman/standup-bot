import { NextResponse } from "next/server";
import { postMessage } from "@/lib/slack";
import {
  buildStandupBlocks,
  buildStatusItem,
  buildCalendarItem,
  buildPlainItem,
} from "@/lib/block-kit";

export async function POST() {
  // Send as a private DM to yourself, not to the public channel
  const channel = process.env.SLACK_USER_ID;
  if (!channel) {
    return NextResponse.json(
      { error: "Missing SLACK_USER_ID" },
      { status: 500 }
    );
  }

  const jiraDomain = process.env.JIRA_DOMAIN;

  const blocks = buildStandupBlocks([
    {
      header: "yesterday",
      items: [
        buildStatusItem("IN REVIEW", "APP-9971", "Redesign API keys UI for better usability", jiraDomain),
        buildStatusItem("WORKING", "APP-10042", "Setup wizard proposal", jiraDomain),
        buildCalendarItem("sync with Ian, Steve, Grant about setup wizard"),
        buildPlainItem("reviewed design mockups for onboarding flow"),
      ],
    },
    {
      header: "today",
      items: [
        buildStatusItem("IN REVIEW", "APP-9971", "Redesign API keys UI for better usability", jiraDomain),
        buildStatusItem("WORKING", "APP-10100", "Dashboard performance improvements", jiraDomain),
        buildCalendarItem("design review with team"),
        buildPlainItem("wrap up PR feedback from yesterday"),
      ],
    },
  ]);

  const result = await postMessage(channel, blocks);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error ?? "Failed to post message" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, ts: result.ts });
}
