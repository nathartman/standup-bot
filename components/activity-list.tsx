"use client";

import { useEffect } from "react";
import type { ActivityItem } from "@/types";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { SourceIcon } from "@/components/source-icon";
import { StatusBadge } from "@/components/status-badge";
import { Kbd } from "@/components/kbd";

interface ActivityListProps {
  activities: ActivityItem[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onGenerate: () => void;
  generating: boolean;
}

export function ActivityList({
  activities,
  selected,
  onToggle,
  onGenerate,
  generating,
}: ActivityListProps) {
  const canGenerate = selected.size > 0 && !generating;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canGenerate) {
        e.preventDefault();
        onGenerate();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canGenerate, onGenerate]);
  const yesterdayItems = activities.filter((a) => a.isYesterday);
  const todayItems = activities.filter((a) => !a.isYesterday);
  const count = selected.size;
  const total = activities.length;

  return (
    <div className="flex flex-col gap-6">
      {yesterdayItems.length > 0 && (
        <Section
          label="yesterday"
          items={yesterdayItems}
          selected={selected}
          onToggle={onToggle}
        />
      )}

      {todayItems.length > 0 && (
        <Section
          label="today"
          items={todayItems}
          selected={selected}
          onToggle={onToggle}
        />
      )}

      <div className="flex items-center justify-between border-t pt-4">
        <span
          className="text-sm text-muted-foreground"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {count} of {total} selected
        </span>
        <Button
          onClick={onGenerate}
          disabled={count === 0 || generating}
          className="active:scale-[0.97] transition-transform gap-2"
        >
          {generating ? "Generating\u2026" : "Generate standup"}
          {!generating && <Kbd keys={["⌘", "↵"]} />}
        </Button>
      </div>
    </div>
  );
}

function Section({
  label,
  items,
  selected,
  onToggle,
}: {
  label: string;
  items: ActivityItem[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-normal text-muted-foreground uppercase tracking-wide" style={{ fontFamily: "var(--font-geist-mono)" }}>
        {label}
      </h3>
      <div className="rounded-lg border divide-y">
        {items.map((item) => {
          const checked = selected.has(item.id);
          return (
            <label
              key={item.id}
              className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 min-h-[44px] transition-colors ${
                checked
                  ? "bg-accent/50"
                  : "hover:bg-accent/30"
              }`}
            >
              <Checkbox
                checked={checked}
                onCheckedChange={() => onToggle(item.id)}
                aria-label={`Select: ${item.title}`}
              />
              <SourceIcon source={item.source} jiraIssueType={item.jiraIssueType} type={item.type} />
              {item.jiraStatus && <StatusBadge status={item.jiraStatus} />}
              <span className={`text-sm leading-snug ${checked ? "" : "text-muted-foreground"}`}>
                {item.jiraKey && (
                  <span className="font-medium text-foreground">{item.jiraKey}</span>
                )}
                {item.jiraKey && " - "}
                {item.calendarTime && (
                  <span className="text-muted-foreground">
                    {item.calendarTime}{" "}
                  </span>
                )}
                {item.title}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
