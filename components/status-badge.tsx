const statusColors: Record<string, string> = {
  CLOSED: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  DONE: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  MERGED: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
  "IN REVIEW": "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  WORKING: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
};

interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const color =
    statusColors[status] ??
    "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400";

  return (
    <code
      className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium leading-none ${color}`}
    >
      {status}
    </code>
  );
}
