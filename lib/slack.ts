import type { SlackBlock } from "@/types";
import { getActivityWindow } from "@/lib/time";

const SLACK_API = "https://slack.com/api";

function getToken(): string {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) throw new Error("Missing SLACK_BOT_TOKEN");
  return token;
}

function headers(): HeadersInit {
  return { Authorization: `Bearer ${getToken()}` };
}

export async function postMessage(
  channel: string,
  blocks: SlackBlock[]
): Promise<{ ok: boolean; ts?: string; error?: string }> {
  const res = await fetch(`${SLACK_API}/chat.postMessage`, {
    method: "POST",
    headers: {
      ...headers(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ channel, blocks }),
  });

  return res.json();
}

export async function getChannelHistory(
  channel: string,
  oldest?: string
): Promise<{ messages: SlackMessage[]; ok: boolean }> {
  const params = new URLSearchParams({ channel, limit: "200" });
  if (oldest) params.set("oldest", oldest);

  const res = await fetch(
    `${SLACK_API}/conversations.history?${params.toString()}`,
    { headers: headers() }
  );

  return res.json();
}

/**
 * Find the most recent message from a specific user in a channel.
 */
export async function findUserMessage(
  channel: string,
  userId: string,
  since: string
): Promise<string | null> {
  const { messages, ok } = await getChannelHistory(channel, since);
  if (!ok) return null;

  const userMsg = messages.find((m) => m.user === userId);
  return userMsg?.text ?? null;
}

interface SlackConversation {
  id: string;
  name?: string;
  is_im?: boolean;
  is_mpim?: boolean;
  is_channel?: boolean;
  is_group?: boolean;
  is_member?: boolean;
  user?: string;
  updated?: number;
}

/**
 * Fetch the user's recent messages across DMs, group DMs, and channels.
 * Returns messages from yesterday midnight through now.
 */
export async function fetchUserRecentMessages(
  userId: string
): Promise<{ channel: string; text: string; ts: string }[]> {
  const { sinceUnix } = getActivityWindow();
  const since = String(sinceUnix);
  const allMessages: { channel: string; text: string; ts: string }[] = [];

  // Get DMs and group DMs the bot can see
  const convTypes = ["im", "mpim"];
  const conversations: SlackConversation[] = [];

  for (const type of convTypes) {
    try {
      const res = await fetch(
        `${SLACK_API}/conversations.list?types=${type}&limit=100`,
        { headers: headers() }
      );
      const data = await res.json();
      if (data.ok && data.channels) {
        conversations.push(...data.channels);
      }
    } catch {
      // non-critical
    }
  }

  // Also get public channels the bot is a member of
  try {
    const res = await fetch(
      `${SLACK_API}/conversations.list?types=public_channel&limit=200`,
      { headers: headers() }
    );
    const data = await res.json();
    if (data.ok && data.channels) {
      const memberChannels = (data.channels as SlackConversation[]).filter(
        (c) => c.is_member
      );
      conversations.push(...memberChannels);
    }
  } catch {
    // non-critical
  }

  // Fetch recent history from each conversation, keep only the user's messages
  // Limit to 20 conversations to stay within rate limits
  const toFetch = conversations.slice(0, 20);

  const results = await Promise.allSettled(
    toFetch.map(async (conv) => {
      const { messages, ok } = await getChannelHistory(conv.id, since);
      if (!ok) return [];

      return messages
        .filter((m) => m.user === userId && m.text && !m.text.startsWith("<@"))
        .map((m) => ({
          channel: conv.name ?? conv.id,
          text: m.text,
          ts: m.ts,
        }));
    })
  );

  for (const result of results) {
    if (result.status === "fulfilled") {
      allMessages.push(...result.value);
    }
  }

  return allMessages;
}

export interface SlackMessage {
  type: string;
  user?: string;
  text: string;
  ts: string;
  blocks?: SlackBlock[];
}
