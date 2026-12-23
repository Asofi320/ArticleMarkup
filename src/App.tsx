import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  Loader2,
  Upload,
  WrapText,
} from "lucide-react";
import {
  DEFAULT_OPTIONS,
  FormatterOptions,
  HistoryEntry,
  SAMPLE_ARTICLE,
  buildPreviewSrcDoc,
  cleanRichPasteHtml,
  computeIntegrityReport,
  countTagUsage,
  countWords,
  extractArticleTitle,
  formatTagSummary,
  wrapAsMarkdownCodeBlock,
} from "./lib/htmlUtils";
import { formatArticleLocally } from "./lib/localFormatter";
import { HtmlCodeViewer } from "./components/HtmlCodeViewer";
import { IntegrityDiffView } from "./components/IntegrityDiffView";
import { RulesPanel } from "./components/RulesPanel";
import { SavedHistoryPanel } from "./components/SavedHistoryPanel";

type ActivePage = "formatter" | "rules" | "saved";
type OutputTab = "html" | "preview" | "diff";
type MobilePane = "input" | "output";

const STORAGE_OPTIONS_KEY = "markupdesk_options_v1";
const STORAGE_HISTORY_KEY = "markupdesk_history_v1";
const STORAGE_DRAFT_KEY = "markupdesk_draft_v1";
const MAX_HISTORY_ITEMS = 25;

function loadStoredOptions(): FormatterOptions {
  try {
    const raw = localStorage.getItem(STORAGE_OPTIONS_KEY);
    if (!raw) return DEFAULT_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<FormatterOptions>;
    return {
      keepExistingHtml: parsed.keepExistingHtml !== false,
      demoteExtraH1: parsed.demoteExtraH1 !== false,
      includeTableSections: parsed.includeTableSections === true,
      preserveRichPaste: parsed.preserveRichPaste !== false,
    };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

function loadStoredHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function loadStoredDraft(): string {
  try {
    return localStorage.getItem(STORAGE_DRAFT_KEY) || "";
  } catch {
    return "";
  }
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>("formatter");
  const [outputTab, setOutputTab] = useState<OutputTab>("html");
  const [mobilePane, setMobilePane] = useState<MobilePane>("input");

  const [inputText, setInputText] = useState<string>(() => loadStoredDraft());
  const [outputHtml, setOutputHtml] = useState<string>("");
  const [lastFormattedSource, setLastFormattedSource] = useState<string>("");
  const [options, setOptions] = useState<FormatterOptions>(() => loadStoredOptions());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadStoredHistory());

  const [isFormatting, setIsFormatting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [staticModeNotice, setStaticModeNotice] = useState<boolean>(false);
  const [wordWrap, setWordWrap] = useState<boolean>(true);
  const [copiedMode, setCopiedMode] = useState<"raw" | "fence" | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);

  const [richPasteUndo, setRichPasteUndo] = useState<{
    before: string;
    plain: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_OPTIONS_KEY, JSON.stringify(options));
    } catch {
      // Ignore storage quota errors
    }
  }, [options]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DRAFT_KEY, inputText);
    } catch {
      // Ignore storage quota errors
    }
  }, [inputText]);

  const inputWords = useMemo(() => countWords(inputText), [inputText]);
  const inputChars = inputText.length;

  const integrityReport = useMemo(() => {
    if (!outputHtml) return null;
    return computeIntegrityReport(lastFormattedSource || inputText, outputHtml);
  }, [lastFormattedSource, inputText, outputHtml]);

  const tagSummary = useMemo(() => {
    if (!outputHtml) return "";
    return formatTagSummary(countTagUsage(outputHtml));
  }, [outputHtml]);

  const previewSrcDoc = useMemo(() => {
    if (!outputHtml) return "";
    return buildPreviewSrcDoc(outputHtml);
  }, [outputHtml]);

  const handleFormat = useCallback(async () => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setActivePage("formatter");
      setMobilePane("input");
      setErrorMessage("Paste an article into the editor before formatting.");
      textareaRef.current?.focus();
      return;
    }

    setActivePage("formatter");
    setMobilePane("output");
    setIsFormatting(true);
    setErrorMessage(null);
    setRichPasteUndo(null);

    const saveResult = (formatted: string) => {
      setOutputHtml(formatted);
      setLastFormattedSource(inputText);
      setOutputTab("html");

      const report = computeIntegrityReport(inputText, formatted);
      const entry: HistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: extractArticleTitle(formatted, inputText),
        input: inputText,
        outputHtml: formatted,
        createdAt: new Date().toISOString(),
        wordCount: report.sourceWordCount,
        exactMatch: report.exactMatch,
      };
      setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
    };

    const isStaticHost =
      typeof window !== "undefined" && window.location.hostname.endsWith(".github.io");

    if (isStaticHost) {
      try {
        const formatted = formatArticleLocally(inputText, options);
        saveResult(formatted);
        setStaticModeNotice(true);
      } finally {
        setIsFormatting(false);
      }
      return;
    }

    try {
      const response = await fetch("/api/format", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          article: inputText,
          options: {
            keepExistingHtml: options.keepExistingHtml,
            demoteExtraH1: options.demoteExtraH1,
            includeTableSections: options.includeTableSections,
          },
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      const isJson = contentType.includes("application/json");

      // Static hosts (without Express backend) return HTML/plain 404 or 405 for /api/*
      if ((response.status === 404 || response.status === 405) && !isJson) {
        const formatted = formatArticleLocally(inputText, options);
        saveResult(formatted);
        setStaticModeNotice(true);
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as {
        html?: string;
        error?: string;
      };

      if (!response.ok || typeof payload.html !== "string") {
        throw new Error(payload.error || "Could not format the article right now. Please try again.");
      }

      setStaticModeNotice(false);
      saveResult(payload.html);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Network error while formatting the article. Please try again.";
      setErrorMessage(message);
    } finally {
      setIsFormatting(false);
    }
  }, [inputText, options]);

  const handleTextareaKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void handleFormat();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!options.preserveRichPaste) return;
    const htmlData = event.clipboardData.getData("text/html");
    if (!htmlData) return;

    const cleanedRich = cleanRichPasteHtml(htmlData);
    if (!cleanedRich) return;

    const plainData = event.clipboardData.getData("text/plain");
    // Only intercept if rich HTML actually added semantic tags beyond bare text
    if (!/<(?:h[1-3]|strong|em|a\s+href|ul|ol|table)\b/i.test(cleanedRich)) {
      return;
    }

    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart ?? inputText.length;
    const end = target.selectionEnd ?? inputText.length;
    const previous = inputText;
    const nextValue = previous.slice(0, start) + cleanedRich + previous.slice(end);
    const plainInserted = previous.slice(0, start) + (plainData || cleanedRich.replace(/<[^>]+>/g, "")) + previous.slice(end);

    setInputText(nextValue);
    setRichPasteUndo({ before: previous, plain: plainInserted });
    setErrorMessage(null);
  };

  const handleFileImport = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setInputText(content);
      setRichPasteUndo(null);
      setErrorMessage(null);
      setActivePage("formatter");
      setMobilePane("input");
    };
    reader.readAsText(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      handleFileImport(file);
    }
  };

  const handleCopy = async (mode: "raw" | "fence") => {
    if (!outputHtml) return;
    const payload = mode === "fence" ? wrapAsMarkdownCodeBlock(outputHtml) : outputHtml;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode((prev) => (prev === mode ? null : prev)), 1800);
    } catch {
      setErrorMessage("Clipboard access was blocked by the browser. Select and copy the code manually.");
    }
  };

  const handleDownload = () => {
    if (!outputHtml) return;
    const title = extractArticleTitle(outputHtml, inputText)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50);
    const filename = `${title || "formatted-article"}.html`;
    const blob = new Blob([outputHtml + "\n"], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleClear = () => {
    setInputText("");
    setOutputHtml("");
    setLastFormattedSource("");
    setErrorMessage(null);
    setRichPasteUndo(null);
    textareaRef.current?.focus();
  };

  const handleLoadSample = () => {
    setInputText(SAMPLE_ARTICLE);
    setOutputHtml("");
    setLastFormattedSource("");
    setErrorMessage(null);
    setRichPasteUndo(null);
    setMobilePane("input");
    textareaRef.current?.focus();
  };

  const handleLoadHistoryEntry = (entry: HistoryEntry) => {
    setInputText(entry.input);
    setOutputHtml(entry.outputHtml);
    setLastFormattedSource(entry.input);
    setErrorMessage(null);
    setRichPasteUndo(null);
    setOutputTab("html");
    setActivePage("formatter");
    setMobilePane("output");
  };

  const handleDeleteHistoryEntry = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#111827]">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-[60px] bg-white border-b border-[#E5E7EB] px-4 sm:px-6 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActivePage("formatter")}
          className="text-[18px] font-bold tracking-[-0.025em] text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm"
        >
          MarkupDesk
        </button>

        <nav aria-label="Primary navigation" className="flex items-center gap-6 text-[14px] font-medium">
          <button
            type="button"
            onClick={() => setActivePage("formatter")}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm ${
              activePage === "formatter"
                ? "text-[#111827] border-[#2563EB]"
                : "text-[#4B5563] border-transparent hover:text-[#111827]"
            }`}
          >
            Formatter
          </button>
          <button
            type="button"
            onClick={() => setActivePage("rules")}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm ${
              activePage === "rules"
                ? "text-[#111827] border-[#2563EB]"
                : "text-[#4B5563] border-transparent hover:text-[#111827]"
            }`}
          >
            Rules
          </button>
          <button
            type="button"
            onClick={() => setActivePage("saved")}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm ${
              activePage === "saved"
                ? "text-[#111827] border-[#2563EB]"
                : "text-[#4B5563] border-transparent hover:text-[#111827]"
            }`}
          >
            Saved
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => void handleFormat()}
            disabled={isFormatting}
            className="inline-flex items-center gap-2 px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-md hover:bg-[#1D4ED8] disabled:opacity-65 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            {isFormatting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Formatting</span>
              </>
            ) : (
              <span>Format HTML</span>
            )}
          </button>
        </div>
      </header>

      <main className="flex-1">
        {activePage === "rules" && <RulesPanel options={options} onChange={setOptions} />}

        {activePage === "saved" && (
          <SavedHistoryPanel
            entries={history}
            onLoad={handleLoadHistoryEntry}
            onDelete={handleDeleteHistoryEntry}
            onClearAll={() => setHistory([])}
            onGoToFormatter={() => setActivePage("formatter")}
          />
        )}

        {activePage === "formatter" && (
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-4 flex flex-col">
            {/* Mobile pane toggle */}
            <div className="lg:hidden mb-3 inline-flex self-start p-1 bg-[#E5E7EB]/70 rounded-lg">
              <button
                type="button"
                onClick={() => setMobilePane("input")}
                className={`px-3.5 py-1.5 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  mobilePane === "input" ? "bg-white text-[#111827] shadow-sm" : "text-[#4B5563]"
                }`}
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setMobilePane("output")}
                className={`px-3.5 py-1.5 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  mobilePane === "output" ? "bg-white text-[#111827] shadow-sm" : "text-[#4B5563]"
                }`}
              >
                Formatted HTML
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-3 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-[13.5px] text-[#991B1B]"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-[12.5px] font-semibold text-[#991B1B] underline underline-offset-2 hover:text-[#7F1D1D] whitespace-nowrap"
                >
                  Dismiss
                </button>
              </div>
            )}

            {staticModeNotice && !errorMessage && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#EFF6FF] border border-[#DBEAFE] rounded-lg text-[13px] text-[#1E3A8A]">
                <span>
                  Static hosting detected — formatted using the built-in local HTML parser because no backend server is running.
                </span>
                <button
                  type="button"
                  onClick={() => setStaticModeNotice(false)}
                  className="text-[12.5px] font-semibold text-[#1E40AF] underline underline-offset-2 hover:text-[#1E3A8A] whitespace-nowrap"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch lg:h-[calc(100vh-108px)] min-h-[540px]">
              {/* Left Pane: Original Article Input */}
              <section
                aria-label="Original article editor"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleDrop}
                className={`bg-white border rounded-lg flex flex-col overflow-hidden transition-colors ${
                  isDraggingFile ? "border-[#2563EB] ring-2 ring-[#2563EB]/20" : "border-[#E5E7EB]"
                } ${mobilePane === "output" ? "hidden lg:flex" : "flex"} min-h-[500px] lg:min-h-0`}
              >
                <div className="h-[52px] px-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <h1 className="text-[14px] font-semibold text-[#111827] whitespace-nowrap">
                      Original article
                    </h1>
                    <span className="text-[12px] text-[#6B7280] font-mono tabular-nums whitespace-nowrap truncate">
                      {inputWords.toLocaleString()} words · {inputChars.toLocaleString()} chars
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.md,.markdown,.html,.htm"
                      className="hidden"
                      onChange={(e) => {
                        handleFileImport(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="px-2.5 py-1.5 text-[12.5px] font-medium text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      Sample
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12.5px] font-medium text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Import</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClear}
                      disabled={!inputText && !outputHtml}
                      className="px-2.5 py-1.5 text-[12.5px] font-medium text-[#374151] hover:text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-40 disabled:pointer-events-none rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {richPasteUndo && (
                  <div className="px-4 py-2 bg-[#EFF6FF] border-b border-[#DBEAFE] flex items-center justify-between gap-3 text-[12.5px] text-[#1E3A8A]">
                    <span>Kept bold, italic, links, lists, or tables from your pasted text.</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setInputText(richPasteUndo.plain);
                          setRichPasteUndo(null);
                        }}
                        className="font-semibold underline underline-offset-2 hover:text-[#1D4ED8] whitespace-nowrap"
                      >
                        Paste plain text
                      </button>
                      <button
                        type="button"
                        onClick={() => setRichPasteUndo(null)}
                        className="text-[#1E40AF] hover:text-[#1E3A8A] whitespace-nowrap"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                <textarea
                  ref={textareaRef}
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    if (richPasteUndo) setRichPasteUndo(null);
                  }}
                  onPaste={handlePaste}
                  onKeyDown={handleTextareaKeyDown}
                  spellCheck={false}
                  placeholder={
                    "Paste your article here to convert it into clean, WordPress-ready HTML.\n\nSupports plain text, Markdown, rich text from Google Docs or Word, and existing HTML tags. Every word, date, number, and punctuation mark is preserved verbatim."
                  }
                  className="flex-1 w-full resize-none bg-white px-6 py-5 text-[14.5px] leading-[1.7] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none editor-scroll"
                />

                <div className="h-[40px] px-4 border-t border-[#F3F4F6] bg-[#FAFAFB] flex items-center justify-between gap-3 text-[12px] text-[#6B7280] shrink-0">
                  <span className="truncate">Press Ctrl/⌘ + Enter to format · Drop .txt, .md, or .html files</span>
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => ({
                        ...prev,
                        preserveRichPaste: !prev.preserveRichPaste,
                      }))
                    }
                    className="font-medium text-[#374151] hover:text-[#111827] whitespace-nowrap shrink-0"
                  >
                    Rich paste: {options.preserveRichPaste ? "On" : "Off"}
                  </button>
                </div>
              </section>

              {/* Right Pane: Formatted HTML Output */}
              <section
                aria-label="Formatted HTML output"
                className={`bg-white border border-[#E5E7EB] rounded-lg flex flex-col overflow-hidden ${
                  mobilePane === "input" ? "hidden lg:flex" : "flex"
                } min-h-[500px] lg:min-h-0`}
              >
                <div className="h-[52px] px-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3 shrink-0">
                  <div className="inline-flex items-center p-0.5 bg-[#F3F4F6] rounded-md shrink-0">
                    <button
                      type="button"
                      onClick={() => setOutputTab("html")}
                      className={`px-3 py-1 text-[12.5px] font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 ${
                        outputTab === "html"
                          ? "bg-white text-[#111827] shadow-sm"
                          : "text-[#4B5563] hover:text-[#111827]"
                      }`}
                    >
                      HTML
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputTab("preview")}
                      className={`px-3 py-1 text-[12.5px] font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 ${
                        outputTab === "preview"
                          ? "bg-white text-[#111827] shadow-sm"
                          : "text-[#4B5563] hover:text-[#111827]"
                      }`}
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputTab("diff")}
                      className={`px-3 py-1 text-[12.5px] font-medium rounded-[5px] transition-colors whitespace-nowrap shrink-0 ${
                        outputTab === "diff"
                          ? "bg-white text-[#111827] shadow-sm"
                          : "text-[#4B5563] hover:text-[#111827]"
                      }`}
                    >
                      Text check
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {outputTab === "html" && (
                      <button
                        type="button"
                        onClick={() => setWordWrap((prev) => !prev)}
                        title={wordWrap ? "Disable line wrap" : "Enable line wrap"}
                        aria-label={wordWrap ? "Disable line wrap" : "Enable line wrap"}
                        aria-pressed={wordWrap}
                        className={`inline-flex items-center justify-center p-1.5 rounded-md transition-colors shrink-0 ${
                          wordWrap
                            ? "text-[#1D4ED8] bg-[#EFF6FF]"
                            : "text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]"
                        }`}
                      >
                        <WrapText className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy("raw")}
                      disabled={!outputHtml}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12.5px] font-medium text-[#111827] bg-white border border-[#E5E7EB] rounded-md hover:bg-[#F9FAFB] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedMode === "raw" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy HTML</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy("fence")}
                      disabled={!outputHtml}
                      title="Copy wrapped inside a single markdown html code block"
                      className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12.5px] font-medium text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-40 disabled:pointer-events-none rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedMode === "fence" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Copied block</span>
                        </>
                      ) : (
                        <>
                          <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Code block</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={!outputHtml}
                      title="Download .html file"
                      aria-label="Download formatted HTML file"
                      className="inline-flex items-center justify-center p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-40 disabled:pointer-events-none rounded-md transition-colors shrink-0"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-hidden bg-white">
                  {isFormatting ? (
                    <div className="p-6 space-y-3" aria-live="polite" aria-label="Formatting article">
                      <div className="h-4 w-2/3 bg-[#F3F4F6] rounded animate-pulse" />
                      <div className="h-3.5 w-full bg-[#F3F4F6] rounded animate-pulse" />
                      <div className="h-3.5 w-11/12 bg-[#F3F4F6] rounded animate-pulse" />
                      <div className="h-3.5 w-4/5 bg-[#F3F4F6] rounded animate-pulse" />
                      <div className="h-4 w-1/2 bg-[#F3F4F6] rounded animate-pulse mt-6" />
                      <div className="h-3.5 w-full bg-[#F3F4F6] rounded animate-pulse" />
                      <div className="h-3.5 w-10/12 bg-[#F3F4F6] rounded animate-pulse" />
                      <div className="h-3.5 w-9/12 bg-[#F3F4F6] rounded animate-pulse" />
                      <p className="pt-4 text-[13px] text-[#6B7280]">
                        Analyzing structure and generating clean CMS-ready HTML…
                      </p>
                    </div>
                  ) : !outputHtml ? (
                    <div className="h-full flex flex-col items-center justify-center px-8 text-center">
                      <FileCode2 className="w-9 h-9 text-[#9CA3AF] mb-3" strokeWidth={1.5} aria-hidden="true" />
                      <h2 className="text-[16px] font-semibold text-[#111827]">
                        Ready to format your article
                      </h2>
                      <p className="text-[14px] text-[#4B5563] mt-1.5 max-w-[44ch] leading-relaxed">
                        Your clean HTML fragment appears here with semantic headings, paragraphs, lists, emphasis, links, and tables — zero CSS, JS, or wording changes.
                      </p>
                      <div className="mt-5 flex items-center gap-3">
                        {inputText.trim() ? (
                          <button
                            type="button"
                            onClick={() => void handleFormat()}
                            className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-md hover:bg-[#1D4ED8] transition-colors whitespace-nowrap"
                          >
                            Format pasted article
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleLoadSample}
                            className="px-4 py-2 text-[13.5px] font-medium text-[#111827] bg-white border border-[#E5E7EB] rounded-md hover:bg-[#F9FAFB] transition-colors whitespace-nowrap"
                          >
                            Try sample article
                          </button>
                        )}
                      </div>
                    </div>
                  ) : outputTab === "html" ? (
                    <HtmlCodeViewer html={outputHtml} wordWrap={wordWrap} />
                  ) : outputTab === "preview" ? (
                    <iframe
                      title="Rendered HTML article preview"
                      sandbox=""
                      srcDoc={previewSrcDoc}
                      className="w-full h-full border-0 bg-white"
                    />
                  ) : (
                    integrityReport && <IntegrityDiffView report={integrityReport} />
                  )}
                </div>

                <div className="h-[40px] px-4 border-t border-[#F3F4F6] bg-[#FAFAFB] flex items-center justify-between gap-3 text-[12px] shrink-0">
                  {outputHtml && integrityReport ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setOutputTab("diff")}
                        className="inline-flex items-center gap-1.5 font-medium hover:underline underline-offset-2 whitespace-nowrap shrink-0"
                      >
                        {integrityReport.exactMatch ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                            <span className="text-[#15803D]">Exact match · 100%</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                            <span className="text-[#B45309] tabular-nums">
                              {integrityReport.removedCount + integrityReport.addedCount} differences · Review
                            </span>
                          </>
                        )}
                      </button>
                      <span className="text-[#6B7280] font-mono tabular-nums truncate">
                        {tagSummary}
                      </span>
                    </>
                  ) : (
                    <span className="text-[#6B7280] truncate">
                      Outputs CMS-ready HTML with no CSS, JS, or wrappers
                    </span>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
