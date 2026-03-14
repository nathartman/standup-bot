"use client";

import { useState, useCallback } from "react";
import type { ActivityItem, AppPhase, SlackBlock } from "@/types";
import { Button } from "@/components/ui/button";
import { ActivityList } from "@/components/activity-list";
import { StandupPreview } from "@/components/standup-preview";
import { toast } from "sonner";
import { Settings, CheckCircle2, Circle, Loader2 } from "lucide-react";
import Link from "next/link";

interface FetchStatus {
  label: string;
  state: "pending" | "fetching" | "done" | "error";
}

export default function Home() {
  const [phase, setPhase] = useState<AppPhase>("idle");
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [blocks, setBlocks] = useState<SlackBlock[]>([]);
  const [plainText, setPlainText] = useState("");
  const [sending, setSending] = useState(false);
  const [fetchStatuses, setFetchStatuses] = useState<FetchStatus[]>([]);

  const handleFetch = useCallback(async () => {
    setPhase("fetching");

    // All sources fetch in parallel, then Claude compiles
    setFetchStatuses([
      { label: "Slack", state: "fetching" },
      { label: "Jira", state: "fetching" },
      { label: "GitHub", state: "fetching" },
      { label: "Gmail", state: "fetching" },
      { label: "Calendar", state: "fetching" },
      { label: "Compiling activity list", state: "pending" },
    ]);

    // After a few seconds, mark fetches done and show compile step.
    // The actual server does all fetches in ~2-4s, then Claude takes the rest.
    const compileTimer = setTimeout(() => {
      setFetchStatuses((prev) => {
        const next = [...prev];
        for (let i = 0; i < 5; i++) {
          next[i] = { ...next[i], state: "done" };
        }
        next[5] = { ...next[5], state: "fetching" };
        return next;
      });
    }, 3000);

    try {
      const res = await fetch("/api/fetch-activities", { method: "POST" });
      clearTimeout(compileTimer);

      if (!res.ok) throw new Error("Fetch failed");

      const data = await res.json();
      setActivities(data.activities ?? []);
      setSelected(new Set());

      setFetchStatuses((prev) =>
        prev.map((s) => ({ ...s, state: "done" as const }))
      );

      setTimeout(() => setPhase("curating"), 400);
    } catch (err) {
      clearTimeout(compileTimer);
      toast.error("Failed to fetch activities");
      console.error(err);
      setPhase("idle");
    }
  }, []);

  const handleToggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleGenerate = useCallback(async () => {
    setPhase("generating");

    try {
      const selectedItems = activities.filter((a) => selected.has(a.id));
      const res = await fetch("/api/generate-standup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectedItems,
          date: new Date().toISOString().slice(0, 10),
        }),
      });

      if (!res.ok) throw new Error("Generation failed");

      const data = await res.json();
      setBlocks(data.blocks ?? []);
      setPlainText(data.plainText ?? "");
      setPhase("previewing");
    } catch (err) {
      toast.error("Failed to generate standup");
      console.error(err);
      setPhase("curating");
    }
  }, [activities, selected]);

  const handleSend = useCallback(async (editedText?: string) => {
    setSending(true);

    try {
      let finalBlocks = blocks;
      let finalPlainText = plainText;

      // If the user edited the text, regenerate Block Kit from it
      if (editedText) {
        const reformatRes = await fetch("/api/reformat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plainText: editedText }),
        });

        if (!reformatRes.ok) throw new Error("Reformat failed");

        const reformatData = await reformatRes.json();
        finalBlocks = reformatData.blocks;
        finalPlainText = editedText;
      }

      const res = await fetch("/api/send-slack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blocks: finalBlocks,
          plainText: finalPlainText,
          selectedItems: activities.filter((a) => selected.has(a.id)),
          allItems: activities,
        }),
      });

      if (!res.ok) throw new Error("Send failed");

      toast.success("Standup posted to Slack!");
      setPhase("idle");
    } catch (err) {
      toast.error("Failed to send to Slack");
      console.error(err);
    } finally {
      setSending(false);
    }
  }, [blocks, plainText, activities, selected]);

  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 py-8 sm:px-6">
      <header className="mb-8 flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">
          Standup Automator
        </h1>
        <Link
          href="/settings"
          className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          aria-label="Settings"
        >
          <Settings className="h-5 w-5" />
        </Link>
      </header>

      <main className="flex-1">
        {phase === "idle" && (
          <IdleView onFetch={handleFetch} />
        )}

        {phase === "fetching" && (
          <FetchingView statuses={fetchStatuses} />
        )}

        {phase === "curating" && (
          <ActivityList
            activities={activities}
            selected={selected}
            onToggle={handleToggle}
            onGenerate={handleGenerate}
            generating={false}
          />
        )}

        {phase === "generating" && (
          <div className="flex flex-col items-center justify-center gap-3 py-20">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Generating your standup&hellip;
            </p>
          </div>
        )}

        {phase === "previewing" && (
          <StandupPreview
            blocks={blocks}
            plainText={plainText}
            onSend={handleSend}
            onBack={() => setPhase("curating")}
            sending={sending}
          />
        )}
      </main>
    </div>
  );
}

function IdleView({ onFetch }: { onFetch: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20">
      <p className="text-sm text-muted-foreground">
        Pull in your latest activity and build today&rsquo;s standup.
      </p>
      <Button
        size="lg"
        onClick={onFetch}
        className="active:scale-[0.97] transition-transform"
      >
        Fetch activities
      </Button>
    </div>
  );
}

function FetchingView({ statuses }: { statuses: FetchStatus[] }) {
  return (
    <div className="flex flex-col gap-2.5 py-16 max-w-xs mx-auto">
      {statuses.map((s) => (
        <div key={s.label} className="flex items-center gap-2.5 h-6">
          <div className="w-4 h-4 flex items-center justify-center shrink-0">
            {s.state === "done" ? (
              <CheckCircle2 className="h-4 w-4 text-green-500" />
            ) : s.state === "error" ? (
              <span className="text-destructive text-xs">✗</span>
            ) : s.state === "fetching" ? (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            ) : (
              <Circle className="h-4 w-4 text-muted-foreground/30" />
            )}
          </div>
          <span
            className={`text-sm ${
              s.state === "done"
                ? "text-foreground"
                : s.state === "fetching"
                  ? "text-foreground"
                  : "text-muted-foreground/40"
            }`}
          >
            {s.label}
          </span>
        </div>
      ))}
    </div>
  );
}
