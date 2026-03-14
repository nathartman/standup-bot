import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase";
import { generateStandup } from "@/lib/claude";
import type { ActivityItem } from "@/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const selectedItems: ActivityItem[] = body.selectedItems;
    const date: string = body.date;

    if (!selectedItems?.length || !date) {
      return NextResponse.json(
        { error: "Missing selectedItems or date" },
        { status: 400 }
      );
    }

    const supabase = createServerClient();

    // Fetch active style rules
    const { data: rules } = await supabase
      .from("style_rules")
      .select("rule_text")
      .eq("active", true)
      .order("created_at", { ascending: false });

    const styleRules = (rules ?? []).map((r: { rule_text: string }) => r.rule_text);

    // Fetch recent actual standups as few-shot examples
    const { data: history } = await supabase
      .from("standup_history")
      .select("actual_text")
      .not("actual_text", "is", null)
      .order("date", { ascending: false })
      .limit(15);

    const recentStandups = (history ?? [])
      .map((h: { actual_text: string | null }) => h.actual_text)
      .filter(Boolean) as string[];

    const result = await generateStandup({
      selectedItems,
      date,
      styleRules,
      recentStandups,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Generate standup error:", error);
    return NextResponse.json(
      { error: "Failed to generate standup" },
      { status: 500 }
    );
  }
}
