"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { SlackBlock, SlackRichTextInlineElement } from "@/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Kbd } from "@/components/kbd";
import { toast } from "sonner";

interface StandupPreviewProps {
  blocks: SlackBlock[];
  plainText: string;
  onSend: (editedText?: string) => void;
  onBack: () => void;
  sending: boolean;
}

export function StandupPreview({
  blocks,
  plainText,
  onSend,
  onBack,
  sending,
}: StandupPreviewProps) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(plainText);
  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const wasEdited = editText !== plainText;

  function handleCopy() {
    navigator.clipboard.writeText(editing ? editText : plainText);
    toast.success("Copied to clipboard");
  }

  const handleSend = useCallback(() => {
    if (sending) return;
    onSend(wasEdited ? editText : undefined);
  }, [sending, onSend, wasEdited, editText]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleSend();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleSend]);

  // Click outside to exit edit mode
  useEffect(() => {
    if (!editing) return;
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setEditing(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [editing]);

  // Auto-focus textarea when entering edit mode
  useEffect(() => {
    if (editing) {
      textareaRef.current?.focus();
    }
  }, [editing]);

  return (
    <div className="flex flex-col gap-4">
      <div ref={containerRef}>
        {editing ? (
          <Textarea
            ref={textareaRef}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="min-h-[500px] text-xs"
            style={{
              fontSize: "13px",
              fontFamily: "var(--font-geist-mono)",
              fontFeatureSettings: '"liga" 0, "calt" 0, "zero" 1, "tnum" 1',
            }}
            spellCheck={false}
          />
        ) : (
          <div
            className="cursor-text rounded-lg border bg-card p-4 transition-colors hover:border-foreground/20"
            onClick={() => setEditing(true)}
          >
            <BlockKitRenderer blocks={blocks} />
            {wasEdited && (
              <p className="mt-3 text-xs text-amber-600 dark:text-amber-400">
                Edited &mdash; Block Kit will be regenerated on send.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            onClick={onBack}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            &larr; Back to edit
          </button>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={handleCopy}>
            Copy
          </Button>
          <Button
            onClick={handleSend}
            disabled={sending}
            className="active:scale-[0.97] transition-transform gap-2"
          >
            {sending
              ? wasEdited
                ? "Regenerating & sending\u2026"
                : "Sending\u2026"
              : "Send to Slack"}
            {!sending && <Kbd keys={["⌘", "↵"]} />}
          </Button>
        </div>
      </div>
    </div>
  );
}

function BlockKitRenderer({ blocks }: { blocks: SlackBlock[] }) {
  return (
    <div className="flex flex-col gap-1">
      {blocks.map((block, bi) =>
        block.elements.map((el, ei) => {
          if (el.type === "rich_text_section") {
            const text = el.elements[0];
            if (text?.type === "text" && text.text === "\n") {
              return <div key={`${bi}-${ei}`} className="h-2" />;
            }
            return (
              <p key={`${bi}-${ei}`}>
                <InlineElements elements={el.elements} />
              </p>
            );
          }
          if (el.type === "rich_text_list") {
            return (
              <ul key={`${bi}-${ei}`} className="ml-4 list-disc space-y-0.5">
                {el.elements.map((item, ii) => (
                  <li key={ii} className="text-sm">
                    <InlineElements elements={item.elements} />
                  </li>
                ))}
              </ul>
            );
          }
          return null;
        })
      )}
    </div>
  );
}

function InlineElements({
  elements,
}: {
  elements: SlackRichTextInlineElement[];
}) {
  return (
    <>
      {elements.map((el, i) => {
        if (el.type === "text") {
          let className = "text-sm";
          if (el.style?.bold) className += " font-bold";
          if (el.style?.italic) className += " italic";
          if (el.style?.code)
            className +=
              " rounded bg-muted px-1 py-0.5 font-mono text-xs";
          return (
            <span key={i} className={className}>
              {el.text}
            </span>
          );
        }
        if (el.type === "emoji") {
          const emojiMap: Record<string, string> = {
            spiral_calendar_pad: "\uD83D\uDDD3\uFE0F",
          };
          return <span key={i}>{emojiMap[el.name] ?? `:${el.name}:`}</span>;
        }
        if (el.type === "link") {
          return (
            <a
              key={i}
              href={el.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-blue-600 hover:underline dark:text-blue-400"
            >
              {el.text ?? el.url}
            </a>
          );
        }
        return null;
      })}
    </>
  );
}
