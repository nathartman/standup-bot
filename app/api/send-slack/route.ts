import { NextRequest, NextResponse } from "next/server";
import { postMessage } from "@/lib/slack";
import { createServerClient } from "@/lib/supabase";
import type { SlackBlock, ActivityItem } from "@/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const blocks: SlackBlock[] = body.blocks;
    const plainText: string = body.plainText ?? "";
    const selectedItems: ActivityItem[] = body.selectedItems ?? [];
    const allItems: ActivityItem[] = body.allItems ?? [];

    const channel = process.env.SLACK_STANDUP_CHANNEL_ID;
    if (!channel) {
      return NextResponse.json(
        { error: "Missing SLACK_STANDUP_CHANNEL_ID" },
        { status: 500 }
      );
    }

    if (!blocks?.length) {
      return NextResponse.json(
        { error: "No blocks to send" },
        { status: 400 }
      );
    }

    const result = await postMessage(channel, blocks);

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error ?? "Failed to post" },
        { status: 500 }
      );
    }

    // Save to standup_history
    const supabase = createServerClient();
    const today = new Date().toISOString().slice(0, 10);

    await supabase.from("standup_history").upsert(
      {
        date: today,
        generated_blocks: blocks,
        generated_plain: plainText,
        selected_items: selectedItems,
        all_fetched_items: allItems,
      },
      { onConflict: "date" }
    );

    return NextResponse.json({ ok: true, ts: result.ts });
  } catch (error) {
    console.error("Send slack error:", error);
    return NextResponse.json(
      { error: "Failed to send message" },
      { status: 500 }
    );
  }
}
