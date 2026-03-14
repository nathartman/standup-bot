"use client";

import { useState, useEffect, useCallback } from "react";
import type { StyleRule, StandupHistory } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { ArrowLeft, Trash2, Pencil, Check, X } from "lucide-react";
import Link from "next/link";

export default function SettingsPage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 py-8 sm:px-6">
      <header className="mb-8 flex items-center gap-3">
        <Link
          href="/"
          className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          aria-label="Back to home"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      </header>

      <Tabs defaultValue="rules" className="flex-1">
        <TabsList>
          <TabsTrigger value="rules">Style Rules</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="test">Test Slack</TabsTrigger>
        </TabsList>

        <TabsContent value="rules" className="mt-6">
          <StyleRulesTab />
        </TabsContent>

        <TabsContent value="history" className="mt-6">
          <HistoryTab />
        </TabsContent>

        <TabsContent value="test" className="mt-6">
          <TestSlackTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StyleRulesTab() {
  const [rules, setRules] = useState<StyleRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const fetchRules = useCallback(async () => {
    try {
      const res = await fetch("/api/style-rules");
      const data = await res.json();
      setRules(data.rules ?? []);
    } catch {
      toast.error("Failed to load rules");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  async function handleSave(id: string) {
    try {
      await fetch("/api/style-rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, rule_text: editText }),
      });
      setEditingId(null);
      fetchRules();
      toast.success("Rule updated");
    } catch {
      toast.error("Failed to update rule");
    }
  }

  async function handleDelete(id: string) {
    try {
      await fetch("/api/style-rules", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      fetchRules();
      toast.success("Rule removed");
    } catch {
      toast.error("Failed to delete rule");
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading rules&hellip;</p>;
  }

  if (rules.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No style rules yet. They&rsquo;ll be generated automatically as you use
        the app and the learning loop compares your edits.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="mb-2 text-sm text-muted-foreground">
        {rules.length} active rule{rules.length !== 1 && "s"}
      </p>
      {rules.map((rule) => (
        <div
          key={rule.id}
          className="flex items-start gap-2 rounded-md border p-3"
        >
          {editingId === rule.id ? (
            <form
              className="flex flex-1 items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                handleSave(rule.id);
              }}
            >
              <Input
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="flex-1"
                style={{ fontSize: "16px" }}
                autoFocus
              />
              <button
                type="submit"
                className="p-1 text-green-600 hover:text-green-700"
                aria-label="Save"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="p-1 text-muted-foreground hover:text-foreground"
                aria-label="Cancel"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <>
              <p className="flex-1 text-sm">{rule.rule_text}</p>
              <button
                onClick={() => {
                  setEditingId(rule.id);
                  setEditText(rule.rule_text);
                }}
                className="shrink-0 p-1 text-muted-foreground hover:text-foreground"
                aria-label="Edit rule"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => handleDelete(rule.id)}
                className="shrink-0 p-1 text-muted-foreground hover:text-destructive"
                aria-label="Delete rule"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function HistoryTab() {
  const [history, setHistory] = useState<StandupHistory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/history");
        const data = await res.json();
        setHistory(data.history ?? []);
      } catch {
        toast.error("Failed to load history");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground">Loading history&hellip;</p>
    );
  }

  if (history.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No standup history yet. Send your first standup to see it here.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {history.map((entry) => (
        <div key={entry.id} className="rounded-md border p-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">{entry.date}</h3>
            {entry.diff_analysis && (
              <span className="text-xs text-muted-foreground">
                has diff analysis
              </span>
            )}
          </div>

          {entry.generated_plain && (
            <div className="mb-2">
              <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">
                Generated
              </p>
              <pre className="whitespace-pre-wrap rounded bg-muted p-2 text-xs">
                {entry.generated_plain}
              </pre>
            </div>
          )}

          {entry.actual_text && (
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">
                Actually posted
              </p>
              <pre className="whitespace-pre-wrap rounded bg-muted p-2 text-xs">
                {entry.actual_text}
              </pre>
            </div>
          )}

          {entry.diff_analysis && (
            <>
              <Separator className="my-2" />
              <p className="mb-1 text-xs font-medium text-muted-foreground uppercase">
                Style diff
              </p>
              <p className="text-xs text-muted-foreground">
                {entry.diff_analysis}
              </p>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function TestSlackTab() {
  const [sending, setSending] = useState(false);

  async function handleTest() {
    setSending(true);
    try {
      const res = await fetch("/api/test-slack", { method: "POST" });
      const data = await res.json();

      if (data.ok) {
        toast.success("Test message sent to Slack!");
      } else {
        toast.error(data.error ?? "Failed to send test");
      }
    } catch {
      toast.error("Failed to send test message");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Send a hardcoded test message to your standup channel to verify Block Kit
        formatting (bold headers, bullet points, code badges, emoji, Jira links).
      </p>
      <Button
        onClick={handleTest}
        disabled={sending}
        className="w-fit active:scale-[0.97] transition-transform"
      >
        {sending ? "Sending\u2026" : "Send test message"}
      </Button>
    </div>
  );
}
