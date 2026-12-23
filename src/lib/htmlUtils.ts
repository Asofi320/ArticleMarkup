export interface FormatterOptions {
  keepExistingHtml: boolean;
  demoteExtraH1: boolean;
  includeTableSections: boolean;
  preserveRichPaste: boolean;
}

export interface HistoryEntry {
  id: string;
  title: string;
  input: string;
  outputHtml: string;
  createdAt: string;
  wordCount: number;
  exactMatch: boolean;
}

export interface TagCounts {
  h1: number;
  h2: number;
  h3: number;
  p: number;
  ul: number;
  ol: number;
  li: number;
  strong: number;
  em: number;
  a: number;
  table: number;
}

export type DiffSegmentType = "equal" | "removed" | "added";

export interface DiffSegment {
  type: DiffSegmentType;
  value: string;
}

export interface IntegrityReport {
  exactMatch: boolean;
  sourceWordCount: number;
  outputWordCount: number;
  removedCount: number;
  addedCount: number;
  diff: DiffSegment[];
  matchPercent: number;
}

export const DEFAULT_OPTIONS: FormatterOptions = {
  keepExistingHtml: true,
  demoteExtraH1: true,
  includeTableSections: false,
  preserveRichPaste: true,
};

export const SAMPLE_ARTICLE = `Complete Guide to Editorial SEO in 2026

Search engines reward articles that are clear, well structured, and genuinely helpful to readers. Publishing a strong article is only half the work — clean HTML structure helps both readers and crawlers understand every section.

Why Semantic HTML Matters

When editors paste drafts straight from word processors, hidden styles and wrapper tags often pollute the page. Clean semantic headings make your content easier to scan and easier to maintain across CMS migrations.

- Use a single H1 tag for the main article title.
- Organize primary topics under H2 headings.
- Group detailed subtopics under H3 headings.
- Keep paragraphs focused and concise for readability.

Building a Reliable Publishing Workflow

A repeatable formatting process saves hours every week and prevents accidental edits to approved copy. Follow this simple checklist before hitting publish:

1. Verify every heading follows a logical hierarchy without skipping levels.
2. Confirm all **bold emphasis**, *italic titles*, and [internal links](https://example.com/editorial-guide) are intact.
3. Review tables and numerical claims against the original source draft.

Key Formatting Elements Compared

| Element | HTML Tag | Primary Purpose |
| Main Title | <h1> | Identifies the primary topic of the article |
| Section Heading | <h2> | Separates major thematic sections |
| Subheading | <h3> | Breaks complex sections into clear subtopics |
| Body Copy | <p> | Holds standard narrative paragraphs |

Final Review Notes

Never sacrifice exact wording when cleaning markup. Exact phrasing, dates like March 14, 2026, and verified statistics such as 98.4% accuracy should remain completely unchanged from draft to publication.`;

export function countWords(text: string): number {
  const cleaned = text.replace(/<[^>]+>/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export function countTagUsage(html: string): TagCounts {
  const count = (tag: string): number => {
    const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>`, "gi");
    return (html.match(regex) || []).length;
  };
  return {
    h1: count("h1"),
    h2: count("h2"),
    h3: count("h3"),
    p: count("p"),
    ul: count("ul"),
    ol: count("ol"),
    li: count("li"),
    strong: count("strong"),
    em: count("em"),
    a: count("a"),
    table: count("table"),
  };
}

export function formatTagSummary(counts: TagCounts): string {
  const entries: Array<[string, number]> = [
    ["h1", counts.h1],
    ["h2", counts.h2],
    ["h3", counts.h3],
    ["p", counts.p],
    ["ul", counts.ul],
    ["ol", counts.ol],
    ["a", counts.a],
    ["table", counts.table],
  ];
  const nonZero = entries.filter(([, value]) => value > 0);
  if (nonZero.length === 0) return "No semantic tags";
  return nonZero.map(([name, value]) => `${value} ${name}`).join(" · ");
}

export function extractArticleTitle(html: string, fallbackInput: string): string {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match?.[1]) {
    const text = h1Match[1].replace(/<[^>]+>/g, "").trim();
    if (text) return text.slice(0, 80);
  }
  const firstLine = fallbackInput
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, "").replace(/<[^>]+>/g, "").trim())
    .find(Boolean);
  return firstLine ? firstLine.slice(0, 80) : "Untitled article";
}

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

/**
 * Converts pasted rich-text HTML (Google Docs, Word, web pages) into minimal semantic HTML
 * while stripping all CSS styles, classes, scripts, and unnecessary wrapper elements.
 */
export function cleanRichPasteHtml(rawHtml: string): string | null {
  if (!rawHtml || typeof DOMParser === "undefined") return null;

  const hasSemanticFormatting = /<(?:h[1-6]|strong|b|em|i|a\s+href|ul|ol|table)\b/i.test(rawHtml);
  const hasStyledBoldOrItalic = /font-weight\s*:\s*(?:bold|[6-9]00)|font-style\s*:\s*italic/i.test(rawHtml);
  if (!hasSemanticFormatting && !hasStyledBoldOrItalic) {
    return null;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");

  const serializeNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || "").replace(/\u00a0/g, " ");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (["script", "style", "meta", "link", "noscript", "head", "title"].includes(tag)) {
      return "";
    }

    const inner = Array.from(el.childNodes).map(serializeNode).join("");

    // Detect Google Docs / Word inline bold/italic spans
    const styleAttr = el.getAttribute("style") || "";
    const isBoldStyle = /font-weight\s*:\s*(?:bold|[6-9]00)/i.test(styleAttr);
    const isItalicStyle = /font-style\s*:\s*italic/i.test(styleAttr);

    const wrapInlineStyles = (content: string): string => {
      if (!content.trim()) return content;
      let result = content;
      if (isItalicStyle && tag !== "em" && tag !== "i") result = `<em>${result}</em>`;
      if (isBoldStyle && tag !== "strong" && tag !== "b") result = `<strong>${result}</strong>`;
      return result;
    };

    switch (tag) {
      case "h1":
      case "h2":
      case "h3":
        return `\n<${tag}>${inner.trim()}</${tag}>\n`;
      case "h4":
      case "h5":
      case "h6":
        return `\n<h3>${inner.trim()}</h3>\n`;
      case "p": {
        const trimmed = inner.trim();
        return trimmed ? `\n<p>${trimmed}</p>\n` : "";
      }
      case "br":
        return "\n";
      case "strong":
      case "b":
        return inner.trim() ? `<strong>${inner}</strong>` : inner;
      case "em":
      case "i":
        return inner.trim() ? `<em>${inner}</em>` : inner;
      case "a": {
        const href = el.getAttribute("href") || "";
        const safe = isSafeHref(href) ? href : "";
        return inner.trim() ? `<a href="${escapeAttr(safe)}">${inner}</a>` : inner;
      }
      case "ul":
        return `\n<ul>\n${inner.trim()}\n</ul>\n`;
      case "ol":
        return `\n<ol>\n${inner.trim()}\n</ol>\n`;
      case "li":
        return `<li>${inner.trim()}</li>\n`;
      case "table":
        return `\n<table>\n${inner.trim()}\n</table>\n`;
      case "tr":
        return `<tr>\n${inner.trim()}\n</tr>\n`;
      case "th":
        return `<th>${inner.trim()}</th>\n`;
      case "td":
        return `<td>${inner.trim()}</td>\n`;
      case "div":
      case "section":
      case "article":
      case "main":
      case "header":
      case "footer":
        return `\n${wrapInlineStyles(inner)}\n`;
      default:
        return wrapInlineStyles(inner);
    }
  };

  const cleaned = Array.from(doc.body.childNodes)
    .map(serializeNode)
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return cleaned || null;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Sanitizes HTML strictly to the allowed CMS article tags for safe rendering inside a sandboxed iframe.
 */
export function sanitizePreviewHtml(rawHtml: string): string {
  if (!rawHtml || typeof DOMParser === "undefined") return "";

  const allowedTags = new Set([
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "ul",
    "ol",
    "li",
    "strong",
    "b",
    "em",
    "i",
    "a",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "br",
    "blockquote",
    "code",
  ]);

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");

  const renderNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.textContent || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return "";
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (["script", "style", "iframe", "object", "embed", "noscript"].includes(tag)) {
      return "";
    }
    const children = Array.from(el.childNodes).map(renderNode).join("");
    if (!allowedTags.has(tag)) {
      return children;
    }
    if (tag === "br") {
      return "<br />";
    }
    if (tag === "a") {
      const href = el.getAttribute("href") || "";
      const safe = isSafeHref(href) ? escapeAttr(href) : "";
      return `<a href="${safe}" rel="noopener noreferrer">${children}</a>`;
    }
    if (tag === "td" || tag === "th") {
      const attrs: string[] = [];
      const colspan = el.getAttribute("colspan");
      const rowspan = el.getAttribute("rowspan");
      if (colspan && /^\d+$/.test(colspan)) attrs.push(`colspan="${colspan}"`);
      if (rowspan && /^\d+$/.test(rowspan)) attrs.push(`rowspan="${rowspan}"`);
      return `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}>${children}</${tag}>`;
    }
    if (tag === "ol") {
      const start = el.getAttribute("start");
      const attr = start && /^\d+$/.test(start) ? ` start="${start}"` : "";
      return `<ol${attr}>${children}</ol>`;
    }
    return `<${tag}>${children}</${tag}>`;
  };

  return Array.from(doc.body.childNodes).map(renderNode).join("");
}

export function buildPreviewSrcDoc(rawHtml: string): string {
  const safeBody = sanitizePreviewHtml(rawHtml);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;0,8..60,700;1,8..60,400&display=swap" rel="stylesheet" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 28px 32px 48px;
    font-family: "Source Serif 4", Georgia, serif;
    font-size: 16.5px;
    line-height: 1.72;
    color: #18181b;
    background: #ffffff;
    max-width: 74ch;
  }
  h1, h2, h3, h4 {
    font-family: "Plus Jakarta Sans", -apple-system, sans-serif;
    color: #0f172a;
    letter-spacing: -0.02em;
    line-height: 1.28;
    margin-top: 1.65em;
    margin-bottom: 0.55em;
  }
  h1 {
    font-size: 1.85rem;
    font-weight: 700;
    margin-top: 0;
    margin-bottom: 0.65em;
    line-height: 1.2;
  }
  h2 {
    font-size: 1.32rem;
    font-weight: 700;
    padding-bottom: 0.3em;
    border-bottom: 1px solid #e5e7eb;
  }
  h3 {
    font-size: 1.08rem;
    font-weight: 600;
  }
  p {
    margin: 0 0 1.05em;
  }
  ul, ol {
    margin: 0 0 1.15em;
    padding-left: 1.5em;
  }
  li {
    margin-bottom: 0.42em;
  }
  strong, b {
    font-weight: 700;
    color: #0f172a;
  }
  em, i {
    font-style: italic;
  }
  a {
    color: #2563eb;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 1.25em 0 1.4em;
    font-family: "Plus Jakarta Sans", -apple-system, sans-serif;
    font-size: 14px;
    line-height: 1.5;
  }
  th, td {
    border: 1px solid #e5e7eb;
    padding: 9px 12px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #f6f7f9;
    font-weight: 600;
    color: #0f172a;
  }
  blockquote {
    margin: 1.2em 0;
    padding: 0.75em 1.1em;
    background: #f6f7f9;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    color: #374151;
  }
</style>
</head>
<body>${safeBody}</body>
</html>`;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)));
}

export function extractTokensForDiff(input: string): string[] {
  const withoutTags = input.replace(/<[^>]+>/g, " ");
  const decoded = decodeEntities(withoutTags);
  const strippedMd = decoded
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*[-*•][ \t]+/gm, "")
    .replace(/^[ \t]*\d+[.)][ \t]+/gm, "")
    .replace(/^[ \t]*\|?[\s:-]+\|[\s|:-]*$/gm, " ")
    .replace(/\|/g, " ")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1$2")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  return strippedMd.trim().split(/\s+/).filter(Boolean);
}

/**
 * Computes an exact word-level comparison between original input and formatted HTML visible text.
 * Uses prefix/suffix trimming + LCS on the middle window to stay fast on long articles.
 */
export function computeIntegrityReport(source: string, outputHtml: string): IntegrityReport {
  const a = extractTokensForDiff(source);
  const b = extractTokensForDiff(outputHtml);

  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);

  const segments: DiffSegment[] = [];
  if (prefix > 0) {
    segments.push({ type: "equal", value: a.slice(0, prefix).join(" ") });
  }

  let removedCount = 0;
  let addedCount = 0;

  if (midA.length === 0 && midB.length === 0) {
    // exact match!
  } else if (midA.length * midB.length > 400_000) {
    // Fallback for extremely large changed sections to keep UI responsive
    if (midA.length > 0) {
      removedCount = midA.length;
      segments.push({ type: "removed", value: midA.join(" ") });
    }
    if (midB.length > 0) {
      addedCount = midB.length;
      segments.push({ type: "added", value: midB.join(" ") });
    }
  } else {
    const m = midA.length;
    const n = midB.length;
    const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (midA[i] === midB[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    const pushToken = (type: DiffSegmentType, token: string) => {
      const last = segments[segments.length - 1];
      if (last && last.type === type) {
        last.value += " " + token;
      } else {
        segments.push({ type, value: token });
      }
    };

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        pushToken("equal", midA[i]);
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        pushToken("removed", midA[i]);
        removedCount++;
        i++;
      } else {
        pushToken("added", midB[j]);
        addedCount++;
        j++;
      }
    }
    while (i < m) {
      pushToken("removed", midA[i]);
      removedCount++;
      i++;
    }
    while (j < n) {
      pushToken("added", midB[j]);
      addedCount++;
      j++;
    }
  }

  if (suffix > 0) {
    const suffixText = a.slice(a.length - suffix).join(" ");
    const last = segments[segments.length - 1];
    if (last && last.type === "equal") {
      last.value += " " + suffixText;
    } else {
      segments.push({ type: "equal", value: suffixText });
    }
  }

  const exactMatch = removedCount === 0 && addedCount === 0;
  const denom = Math.max(a.length, b.length, 1);
  const unchanged = Math.max(0, Math.min(a.length, b.length) - Math.max(removedCount, addedCount));
  const matchPercent = exactMatch ? 100 : Math.round((unchanged / denom) * 1000) / 10;

  return {
    exactMatch,
    sourceWordCount: a.length,
    outputWordCount: b.length,
    removedCount,
    addedCount,
    diff: segments,
    matchPercent,
  };
}

export interface HtmlToken {
  kind: "text" | "bracket" | "tag" | "attrName" | "attrValue";
  text: string;
}

/**
 * Lightweight tokenizer for syntax-highlighting HTML code safely in React without dangerouslySetInnerHTML.
 */
export function tokenizeHtmlLine(line: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  const tagRegex = /<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s+[a-zA-Z_:][a-zA-Z0-9_.:-]*(?:=(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*\s*\/?>/g;
  let lastIndex = 0;

  for (const match of line.matchAll(tagRegex)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      tokens.push({ kind: "text", text: line.slice(lastIndex, start) });
    }

    const fullTag = match[0];
    const openMatch = fullTag.match(/^(<\/?)([a-zA-Z][a-zA-Z0-9]*)([\s\S]*?)(\/?>)$/);
    if (!openMatch) {
      tokens.push({ kind: "tag", text: fullTag });
    } else {
      tokens.push({ kind: "bracket", text: openMatch[1] });
      tokens.push({ kind: "tag", text: openMatch[2] });

      const attrChunk = openMatch[3];
      if (attrChunk) {
        const attrRegex = /(\s+)([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:(=)("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;
        let attrPos = 0;
        for (const attrMatch of attrChunk.matchAll(attrRegex)) {
          const aStart = attrMatch.index ?? 0;
          if (aStart > attrPos) {
            tokens.push({ kind: "text", text: attrChunk.slice(attrPos, aStart) });
          }
          tokens.push({ kind: "text", text: attrMatch[1] });
          tokens.push({ kind: "attrName", text: attrMatch[2] });
          if (attrMatch[3]) {
            tokens.push({ kind: "bracket", text: attrMatch[3] });
          }
          if (attrMatch[4]) {
            tokens.push({ kind: "attrValue", text: attrMatch[4] });
          }
          attrPos = aStart + attrMatch[0].length;
        }
        if (attrPos < attrChunk.length) {
          tokens.push({ kind: "text", text: attrChunk.slice(attrPos) });
        }
      }

      tokens.push({ kind: "bracket", text: openMatch[4] });
    }

    lastIndex = start + fullTag.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ kind: "text", text: line.slice(lastIndex) });
  }

  return tokens;
}

export function wrapAsMarkdownCodeBlock(html: string): string {
  return "```html\n" + html.trim() + "\n```";
}
