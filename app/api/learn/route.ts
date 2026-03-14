import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase";
import { findUserMessage } from "@/lib/slack";
import { analyzeStyleDiff, analyzeContentPreferences } from "@/lib/claude";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { date } = await req.json();
    if (!date) {
      return NextResponse.json({ error: "Missing date" }, { status: 400 });
    }

    const supabase = createServerClient();

    // Get the generated standup and item data for this date
    const { data: record } = await supabase
      .from("standup_history")
      .select("generated_plain, all_fetched_items, selected_items")
      .eq("date", date)
      .single();

    if (!record?.generated_plain) {
      return NextResponse.json(
        { error: "No generated standup found for this date" },
        { status: 404 }
      );
    }

    // Fetch what was actually posted in Slack
    const channel = process.env.SLACK_STANDUP_CHANNEL_ID;
    const userId = process.env.SLACK_USER_ID;

    if (!channel || !userId) {
      return NextResponse.json(
        { error: "Missing Slack config" },
        { status: 500 }
      );
    }

    const targetDate = new Date(date);
    targetDate.setHours(0, 0, 0, 0);
    const since = String(targetDate.getTime() / 1000);

    const actualText = await findUserMessage(channel, userId, since);

    if (!actualText) {
      return NextResponse.json(
        { error: "No actual standup found in Slack for this date" },
        { status: 404 }
      );
    }

    // Save the actual text
    await supabase
      .from("standup_history")
      .update({ actual_text: actualText })
      .eq("date", date);

    // Run both analyses in parallel
    const [styleRules, contentRules] = await Promise.all([
      analyzeStyleDiff(record.generated_plain, actualText),
      record.all_fetched_items && record.selected_items
        ? analyzeContentPreferences({
            allItems: record.all_fetched_items,
            selectedItems: record.selected_items,
            generatedText: record.generated_plain,
            actualText,
          })
        : Promise.resolve([]),
    ]);

    const allNewRules = [...styleRules, ...contentRules];

    if (allNewRules.length > 0) {
      const ruleRows = allNewRules.map((rule) => ({
        rule_text: rule,
        source_date: date,
        active: true,
      }));

      await supabase.from("style_rules").insert(ruleRows);

      await supabase
        .from("standup_history")
        .update({ diff_analysis: allNewRules.join("\n") })
        .eq("date", date);
    }

    return NextResponse.json({
      newRules: allNewRules,
      styleRules,
      contentRules,
    });
  } catch (error) {
    console.error("Learn error:", error);
    return NextResponse.json(
      { error: "Learning loop failed" },
      { status: 500 }
    );
  }
}
