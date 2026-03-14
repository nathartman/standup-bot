import type {
  SlackBlock,
  SlackRichTextSection,
  SlackRichTextList,
  SlackRichTextInlineElement,
} from "@/types";

export function buildSectionHeader(text: string): SlackRichTextSection {
  return {
    type: "rich_text_section",
    elements: [{ type: "text", text, style: { bold: true } }],
  };
}

export function buildSpacer(): SlackRichTextSection {
  return {
    type: "rich_text_section",
    elements: [{ type: "text", text: "\n" }],
  };
}

export function buildBulletList(
  items: SlackRichTextSection[]
): SlackRichTextList {
  return {
    type: "rich_text_list",
    style: "bullet",
    elements: items,
  };
}

export function buildStatusItem(
  status: string,
  ticketKey: string,
  title: string,
  jiraDomain?: string
): SlackRichTextSection {
  const elements: SlackRichTextInlineElement[] = [
    { type: "text", text: status, style: { code: true } },
    { type: "text", text: " " },
  ];

  if (jiraDomain) {
    elements.push({
      type: "link",
      url: `https://${jiraDomain}/browse/${ticketKey}`,
      text: ticketKey,
    });
    elements.push({ type: "text", text: ` - ${title}` });
  } else {
    elements.push({ type: "text", text: `${ticketKey} - ${title}` });
  }

  return { type: "rich_text_section", elements };
}

export function buildCalendarItem(title: string): SlackRichTextSection {
  return {
    type: "rich_text_section",
    elements: [
      { type: "emoji", name: "spiral_calendar_pad" },
      { type: "text", text: ` ${title}` },
    ],
  };
}

export function buildPlainItem(text: string): SlackRichTextSection {
  return {
    type: "rich_text_section",
    elements: [{ type: "text", text }],
  };
}

/**
 * Build a complete standup Block Kit message from sections.
 * Each section has a header and list of bullet items.
 */
export function buildStandupBlocks(
  sections: { header: string; items: SlackRichTextSection[] }[]
): SlackBlock[] {
  const elements: (SlackRichTextSection | SlackRichTextList)[] = [];

  sections.forEach((section, i) => {
    if (i > 0) {
      elements.push(buildSpacer());
    }
    elements.push(buildSectionHeader(section.header));
    elements.push(buildBulletList(section.items));
  });

  return [{ type: "rich_text", elements }];
}
