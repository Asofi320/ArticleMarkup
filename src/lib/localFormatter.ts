import { FormatterOptions } from "./htmlUtils";

const BLOCK_TAG_START_RE = /^<(?:h[1-6]|p|ul|ol|li|table|thead|tbody|tfoot|tr|th|td|blockquote)\b/i;
const TABLE_SEP_RE = /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/;
const MD_HEADING_RE = /^(#{1,6})\s+(.+)$/;
const BULLET_RE = /^\s*[-*•]\s+(.+)$/;
const NUMBERED_RE = /^\s*(\d+)[.)]\s+(.+)$/;
const SENTENCE_END_RE = /[.!?;]$/;

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (
    trimmed.startsWith("#") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../")
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:" ||
      parsed.protocol === "tel:"
    );
  } catch {
    return false;
  }
}

function escapeAttr(value: string): string {
  return value.replace(/&(?!(?:amp|lt|gt|quot|#39);)/g, "&amp;").replace(/"/g, "&quot;");
}

function formatInlineMarkdown(text: string): string {
  // Preserve existing HTML tags untouched while converting inline markdown outside them
  const parts = text.split(/(<[^>]+>)/g);
  return parts
    .map((part) => {
      if (part.startsWith("<") && part.endsWith(">")) {
        return part;
      }
      let out = part;
      // Links [label](url)
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
        const href = isSafeHref(url) ? escapeAttr(url) : "";
        return `<a href="${href}">${label}</a>`;
      });
      // Bold **text** or __text__
      out = out.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");
      out = out.replace(/__([^_]+?)__/g, "<strong>$1</strong>");
      // Italic *text*
      out = out.replace(/(^|[\s(])\*([^*\n]+?)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");
      return out;
    })
    .join("");
}

function splitPipeRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isPipeTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes("|") && trimmed.split("|").filter((p) => p.trim() !== "").length >= 2;
}

function looksLikeHeading(line: string, prevBlank: boolean, nextBlank: boolean, isFirstBlock: boolean): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.length > 90) return false;
  if (BULLET_RE.test(trimmed) || NUMBERED_RE.test(trimmed)) return false;
  if (BLOCK_TAG_START_RE.test(trimmed)) return false;
  if (isPipeTableRow(trimmed)) return false;
  if (SENTENCE_END_RE.test(trimmed)) return false;
  if (trimmed.endsWith(":")) return false;
  // Require surrounding whitespace (or start of article) and at least one letter
  if (!/[A-Za-zÀ-ÿ\u0600-\u06FF\u4E00-\u9FFF]/.test(trimmed)) return false;
  if (isFirstBlock && nextBlank) return true;
  if (!prevBlank || !nextBlank) return false;
  const wordCount = trimmed.split(/\s+/).length;
  return wordCount <= 12;
}

function scrubOutput(html: string): string {
  let cleaned = html;
  cleaned = cleaned.replace(/<(script|style|noscript|template|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  cleaned = cleaned.replace(/<(script|style|iframe|object|embed|meta|link|base)\b[^>]*\/?>/gi, "");
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, "");
  cleaned = cleaned.replace(/<!doctype[^>]*>/gi, "");
  cleaned = cleaned.replace(/<\/?(?:html|head|body|title|div|span|section|article|main|font)\b[^>]*>/gi, "");
  return cleaned.replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Deterministic rule-based HTML article formatter used on static hosts (like GitHub Pages)
 * where no backend server is running. Preserves 100% of original wording verbatim.
 */
export function formatArticleLocally(
  article: string,
  options: Pick<FormatterOptions, "keepExistingHtml" | "demoteExtraH1" | "includeTableSections">
): string {
  const normalized = article.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const output: string[] = [];
  let hasH1 = false;
  let i = 0;

  const pushHeading = (rawLevel: number, text: string) => {
    let level = Math.min(3, Math.max(1, rawLevel));
    if (level === 1) {
      if (hasH1 && options.demoteExtraH1) {
        level = 2;
      } else {
        hasH1 = true;
      }
    }
    output.push(`<h${level}>${formatInlineMarkdown(text.trim())}</h${level}>`);
  };

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Preserve already-formatted HTML block elements verbatim
    if (options.keepExistingHtml && BLOCK_TAG_START_RE.test(trimmed)) {
      const blockLines: string[] = [];
      const tagMatch = trimmed.match(/^<([a-zA-Z0-9]+)\b/);
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : "";
      const closeRe = new RegExp(`</${tagName}\\s*>`, "i");

      while (i < lines.length) {
        blockLines.push(lines[i]);
        const joined = blockLines.join("\n");
        if (closeRe.test(joined) || /\/>$/.test(lines[i].trim())) {
          i++;
          break;
        }
        if (i + 1 < lines.length && !lines[i + 1].trim() && !["ul", "ol", "table"].includes(tagName)) {
          i++;
          break;
        }
        i++;
      }

      let block = blockLines.join("\n").trim();
      if (tagName === "h1") {
        if (hasH1 && options.demoteExtraH1) {
          block = block.replace(/^<h1\b[^>]*>/i, "<h2>").replace(/<\/h1>$/i, "</h2>");
        } else {
          hasH1 = true;
        }
      }
      output.push(block);
      continue;
    }

    // Markdown heading (#, ##, ###)
    const mdHeading = trimmed.match(MD_HEADING_RE);
    if (mdHeading) {
      pushHeading(mdHeading[1].length, mdHeading[2]);
      i++;
      continue;
    }

    // Pipe table
    if (isPipeTableRow(trimmed)) {
      const tableRows: string[][] = [];
      while (i < lines.length) {
        const current = lines[i].trim();
        if (!current) break;
        if (TABLE_SEP_RE.test(current)) {
          i++;
          continue;
        }
        if (!isPipeTableRow(current)) break;
        tableRows.push(splitPipeRow(current));
        i++;
      }

      if (tableRows.length > 0) {
        const renderRow = (cells: string[], cellTag: "th" | "td") =>
          `<tr>\n${cells.map((c) => `  <${cellTag}>${formatInlineMarkdown(c)}</${cellTag}>`).join("\n")}\n</tr>`;

        if (options.includeTableSections && tableRows.length > 1) {
          const head = `<thead>\n${renderRow(tableRows[0], "th")}\n</thead>`;
          const body = `<tbody>\n${tableRows.slice(1).map((r) => renderRow(r, "td")).join("\n")}\n</tbody>`;
          output.push(`<table>\n${head}\n${body}\n</table>`);
        } else {
          const head = renderRow(tableRows[0], "th");
          const body = tableRows.slice(1).map((r) => renderRow(r, "td"));
          output.push(`<table>\n${[head, ...body].join("\n")}\n</table>`);
        }
        continue;
      }
    }

    // Bullet list
    if (BULLET_RE.test(rawLine)) {
      const items: string[] = [];
      while (i < lines.length) {
        const match = lines[i].match(BULLET_RE);
        if (!match) break;
        items.push(`  <li>${formatInlineMarkdown(match[1].trim())}</li>`);
        i++;
      }
      output.push(`<ul>\n${items.join("\n")}\n</ul>`);
      continue;
    }

    // Numbered list
    if (NUMBERED_RE.test(rawLine)) {
      const items: string[] = [];
      while (i < lines.length) {
        const match = lines[i].match(NUMBERED_RE);
        if (!match) break;
        items.push(`  <li>${formatInlineMarkdown(match[2].trim())}</li>`);
        i++;
      }
      output.push(`<ol>\n${items.join("\n")}\n</ol>`);
      continue;
    }

    // Structural heading detection
    const prevBlank = i === 0 || !lines[i - 1].trim();
    const nextBlank = i === lines.length - 1 || !lines[i + 1].trim();
    const isFirstBlock = output.length === 0;

    if (looksLikeHeading(trimmed, prevBlank, nextBlank, isFirstBlock)) {
      pushHeading(hasH1 ? 2 : 1, trimmed);
      i++;
      continue;
    }

    // Normal paragraph (collect consecutive non-blank prose lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i].trim();
      if (!current) break;
      if (
        BULLET_RE.test(lines[i]) ||
        NUMBERED_RE.test(lines[i]) ||
        MD_HEADING_RE.test(current) ||
        isPipeTableRow(current) ||
        (options.keepExistingHtml && BLOCK_TAG_START_RE.test(current))
      ) {
        break;
      }
      paraLines.push(current);
      i++;
    }

    if (paraLines.length > 0) {
      output.push(`<p>${formatInlineMarkdown(paraLines.join(" "))}</p>`);
    }
  }

  return scrubOutput(output.join("\n\n"));
}
