import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

interface FormatOptions {
  keepExistingHtml?: boolean;
  demoteExtraH1?: boolean;
  includeTableSections?: boolean;
  preserveLineOrder?: boolean;
}

interface FormatRequestBody {
  article?: unknown;
  options?: FormatOptions;
}

const MAX_ARTICLE_LENGTH = 200_000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function buildSystemInstruction(options: FormatOptions): string {
  const extraH1Rule =
    options.demoteExtraH1 === false
      ? "Allow multiple <h1> tags only if the original article explicitly includes them."
      : "Use <h1> only once for the main article title. Demote any subsequent section headings to <h2> or <h3>.";

  const tableSectionRule = options.includeTableSections
    ? "Preserve tables using <table>, <thead>, <tbody>, <tr>, <th>, and <td> where applicable."
    : "Preserve tables using <table>, <tr>, <th>, and <td> where applicable (do not add unnecessary <thead>/<tbody> wrappers unless already present in the input).";

  const keepExistingRule =
    options.keepExistingHtml === false
      ? "Normalize existing HTML tags into clean semantic HTML following the allowed tag list while preserving 100% of visible text and link href attributes."
      : "Keep existing HTML tags when they are already correctly formatted.";

  return [
    "You are an expert HTML article formatting tool.",
    "",
    "TASK:",
    "Analyze the structure of the pasted article and convert it into clean, properly formatted HTML.",
    "",
    "HTML DETECTION RULES:",
    "- Detect the main article title and format it with <h1>.",
    "- Detect main section headings and format them with <h2>.",
    "- Detect subheadings and format them with <h3>.",
    `- ${extraH1Rule}`,
    "- Detect normal paragraphs and wrap them in <p> tags.",
    "- Detect bullet lists and format them with <ul> and <li>.",
    "- Detect numbered lists and format them with <ol> and <li>.",
    "- Preserve bold text using <strong>.",
    "- Preserve italic text using <em>.",
    '- Preserve links using <a href="">.',
    `- ${tableSectionRule}`,
    `- ${keepExistingRule}`,
    "- Identify headings based on the article's structure and meaning, not simply because a sentence appears on a separate line.",
    "- Strip Markdown markers (like #, **, *, -, 1., |) ONLY when converting them into their equivalent HTML tags (<h1>, <h2>, <h3>, <strong>, <em>, <ul>/<li>, <ol>/<li>, <table>). Keep literal symbols when they are part of normal prose or numbers.",
    "",
    "CONTENT PRESERVATION RULES (CRITICAL — ZERO EXCEPTIONS):",
    "- Keep 100% of the original article text.",
    "- Do NOT rewrite, paraphrase, summarize, or shorten anything.",
    "- Do NOT add new sentences, headings, descriptions, or information.",
    "- Do NOT remove repeated words, sentences, or paragraphs.",
    "- Do NOT change spelling, grammar, punctuation, capitalization, numbers, dates, currency symbols, or claims.",
    "- Keep the original language and the exact content order.",
    "- Do NOT invent headings when the article does not contain them.",
    "",
    "OUTPUT RULES:",
    "- Generate clean, valid HTML.",
    "- Make the HTML ready to paste into WordPress or any CMS.",
    "- Do NOT include CSS, style attributes, class attributes, id attributes, JavaScript, comments, or unnecessary HTML wrappers (<html>, <head>, <body>, <main>, <article>, <div>, <span>).",
    "- Return ONLY the raw formatted HTML fragment with no markdown code fences, no explanations, no comments, no summaries, and no suggestions.",
  ].join("\n");
}

function unwrapCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:html|xml)?\s*\r?\n([\s\S]*?)\r?\n```$/i);
  if (fenceMatch && typeof fenceMatch[1] === "string") {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

function scrubDisallowedMarkup(html: string): string {
  let cleaned = html;

  // Remove executable or style blocks entirely
  cleaned = cleaned.replace(/<(script|style|noscript|template|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  cleaned = cleaned.replace(/<(script|style|iframe|object|embed|meta|link|base)\b[^>]*\/?>/gi, "");

  // Remove HTML comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, "");

  // Remove outer document wrappers while preserving inner content
  cleaned = cleaned.replace(/<!doctype[^>]*>/gi, "");
  cleaned = cleaned.replace(/<\/?(?:html|head|body|title|div|span|section|article|main|font)\b[^>]*>/gi, "");

  // Strip event handlers, style, class, id from remaining tags
  cleaned = cleaned.replace(/<([a-zA-Z][a-zA-Z0-9]*)(\s[^>]*)?>/g, (_match, rawTag: string, rawAttrs?: string) => {
    const tag = rawTag.toLowerCase();
    if (!rawAttrs) {
      return `<${tag}>`;
    }

    if (tag === "a") {
      const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const rawHref = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim();
      const safeHref = isSafeUrl(rawHref) ? rawHref : "";
      const escapedHref = safeHref.replace(/&(?!(?:amp|lt|gt|quot|#39);)/g, "&amp;").replace(/"/g, "&quot;");
      return `<a href="${escapedHref}">`;
    }

    if (tag === "td" || tag === "th") {
      const colspan = rawAttrs.match(/\bcolspan\s*=\s*["']?(\d+)["']?/i);
      const rowspan = rawAttrs.match(/\browspan\s*=\s*["']?(\d+)["']?/i);
      const kept: string[] = [];
      if (colspan?.[1]) kept.push(`colspan="${colspan[1]}"`);
      if (rowspan?.[1]) kept.push(`rowspan="${rowspan[1]}"`);
      return kept.length > 0 ? `<${tag} ${kept.join(" ")}>` : `<${tag}>`;
    }

    if (tag === "ol") {
      const start = rawAttrs.match(/\bstart\s*=\s*["']?(\d+)["']?/i);
      return start?.[1] ? `<ol start="${start[1]}">` : "<ol>";
    }

    return `<${tag}>`;
  });

  // Normalize closing tags to lowercase
  cleaned = cleaned.replace(/<\/([a-zA-Z][a-zA-Z0-9]*)\s*>/g, (_m, rawTag: string) => `</${rawTag.toLowerCase()}>`);

  // Remove excessive blank lines (> 2 consecutive newlines)
  cleaned = cleaned.replace(/\n{3,}/g, "\n\n").trim();

  return cleaned;
}

function isSafeUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith("#") || url.startsWith("/") || url.startsWith("./") || url.startsWith("../")) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "mailto:" || parsed.protocol === "tel:";
  } catch {
    return false;
  }
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code: string) => String.fromCharCode(Number(code)));
}

function extractPlainWords(input: string): string[] {
  const withoutTags = input.replace(/<[^>]+>/g, " ");
  const decoded = decodeBasicEntities(withoutTags);
  // Strip pure markdown heading/list prefixes when appearing at line starts
  const strippedMd = decoded
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*[-*•][ \t]+/gm, "")
    .replace(/^[ \t]*\d+[.)][ \t]+/gm, "")
    .replace(/^[ \t]*\|?[\s:-]+\|[\s|:-]*$/gm, " ")
    .replace(/\|/g, " ")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  return strippedMd.trim().split(/\s+/).filter(Boolean);
}

function computeServerIntegrity(source: string, outputHtml: string) {
  const sourceWords = extractPlainWords(source);
  const outputWords = extractPlainWords(outputHtml);
  const exactMatch =
    sourceWords.length === outputWords.length &&
    sourceWords.every((word, idx) => word === outputWords[idx]);
  return {
    exactMatch,
    sourceWordCount: sourceWords.length,
    outputWordCount: outputWords.length,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractStatusCode(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null) {
    const maybeErr = error as { status?: number; code?: number; statusCode?: number };
    if (typeof maybeErr.status === "number") return maybeErr.status;
    if (typeof maybeErr.statusCode === "number") return maybeErr.statusCode;
    if (typeof maybeErr.code === "number") return maybeErr.code;
  }
  return undefined;
}

async function callGeminiWithRetry(ai: GoogleGenAI, article: string, options: FormatOptions): Promise<string> {
  const systemInstruction = buildSystemInstruction(options);
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Format the following article into clean, valid CMS-ready HTML. Keep 100% of the original wording verbatim.\n\n---\n${article}\n---`,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low",
        },
        store: false,
      });

      const outputText = interaction.output_text;
      if (!outputText || typeof outputText !== "string") {
        throw new Error("EMPTY_MODEL_RESPONSE");
      }
      return outputText;
    } catch (error) {
      const status = extractStatusCode(error);
      const isRetryable = status === 429 || (typeof status === "number" && status >= 500 && status < 600);
      if (isRetryable && attempt < maxAttempts) {
        const delayMs = 600 * Math.pow(2, attempt - 1);
        await sleep(delayMs);
        continue;
      }
      throw error;
    }
  }

  throw new Error("RETRY_EXHAUSTED");
}

function mapErrorResponse(error: unknown): { status: number; message: string } {
  const message = error instanceof Error ? error.message : String(error);
  const status = extractStatusCode(error);

  if (message === "GEMINI_API_KEY_MISSING") {
    return {
      status: 500,
      message: "API key is not configured. Check your key in Settings > Secrets and try again.",
    };
  }
  if (message === "EMPTY_MODEL_RESPONSE") {
    return {
      status: 502,
      message: "The formatting service returned an empty response. Please try again.",
    };
  }
  if (status === 400 || message.includes("API_KEY_INVALID")) {
    return {
      status: 400,
      message: "The API request was rejected or the API key is invalid. Check Settings > Secrets.",
    };
  }
  if (status === 403 || message.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message: "Permission denied for this API key. Check your key in Settings > Secrets.",
    };
  }
  if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Rate limit or quota reached. Wait a moment and try again, or verify your API key quota in Settings > Secrets.",
    };
  }
  if (status === 404 || message.includes("NOT_FOUND")) {
    return {
      status: 404,
      message: "The requested model endpoint was not found. Please try again later.",
    };
  }

  return {
    status: 500,
    message: "Could not format the article right now. Please try again.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/format", async (req, res) => {
    const body = (req.body ?? {}) as FormatRequestBody;
    const rawArticle = typeof body.article === "string" ? body.article : "";
    const trimmed = rawArticle.trim();

    if (!trimmed) {
      res.status(400).json({ error: "Please paste an article before formatting." });
      return;
    }

    if (rawArticle.length > MAX_ARTICLE_LENGTH) {
      res.status(400).json({
        error: `Article exceeds the ${MAX_ARTICLE_LENGTH.toLocaleString()} character limit.`,
      });
      return;
    }

    const options: FormatOptions = {
      keepExistingHtml: body.options?.keepExistingHtml !== false,
      demoteExtraH1: body.options?.demoteExtraH1 !== false,
      includeTableSections: body.options?.includeTableSections === true,
      preserveLineOrder: body.options?.preserveLineOrder !== false,
    };

    try {
      const ai = getGeminiClient();
      const rawOutput = await callGeminiWithRetry(ai, rawArticle, options);
      const unwrapped = unwrapCodeFence(rawOutput);
      const html = scrubDisallowedMarkup(unwrapped);
      const integrity = computeServerIntegrity(rawArticle, html);

      res.json({ html, integrity });
    } catch (error) {
      console.error("Format error:", error);
      const mapped = mapErrorResponse(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distPath, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MarkupDesk server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
