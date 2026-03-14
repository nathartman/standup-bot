import {
  MessageSquare,
  GitPullRequest,
  GitCommit,
  Mail,
  Calendar,
  Bug,
  SquareCheckBig,
  FileText,
  ArrowUp,
} from "lucide-react";
import type { ActivityItem } from "@/types";

const sourceIconMap = {
  slack: MessageSquare,
  github: GitPullRequest,
  gmail: Mail,
  gcal: Calendar,
} as const;

const sourceColorMap = {
  slack: "text-purple-500",
  github: "text-gray-700 dark:text-gray-300",
  gmail: "text-red-500",
  gcal: "text-green-500",
} as const;

const jiraTypeConfig: Record<string, { icon: typeof Bug; color: string }> = {
  bug: { icon: Bug, color: "text-red-500" },
  task: { icon: SquareCheckBig, color: "text-blue-500" },
  story: { icon: FileText, color: "text-orange-500" },
  improvement: { icon: ArrowUp, color: "text-green-500" },
};

const jiraFallback = jiraTypeConfig.task;

interface SourceIconProps {
  source: ActivityItem["source"];
  jiraIssueType?: ActivityItem["jiraIssueType"];
  type?: ActivityItem["type"];
  className?: string;
}

export function SourceIcon({
  source,
  jiraIssueType,
  type,
  className,
}: SourceIconProps) {
  if (source === "jira") {
    const config = jiraTypeConfig[jiraIssueType ?? ""] ?? jiraFallback;
    const Icon = config.icon;
    return (
      <Icon
        className={`h-4 w-4 shrink-0 ${config.color} ${className ?? ""}`}
        aria-label={`jira ${jiraIssueType ?? "issue"}`}
      />
    );
  }

  if (source === "github" && type === "commit") {
    return (
      <GitCommit
        className={`h-4 w-4 shrink-0 text-gray-700 dark:text-gray-300 ${className ?? ""}`}
        aria-label="github commit"
      />
    );
  }

  const Icon = sourceIconMap[source as keyof typeof sourceIconMap] ?? FileText;
  const color =
    sourceColorMap[source as keyof typeof sourceColorMap] ?? "text-gray-500";

  return (
    <Icon
      className={`h-4 w-4 shrink-0 ${color} ${className ?? ""}`}
      aria-label={source}
    />
  );
}
