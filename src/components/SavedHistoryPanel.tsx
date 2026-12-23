import React, { useState } from "react";
import { ArrowUpRight, Check, Copy, Trash2 } from "lucide-react";
import { HistoryEntry } from "../lib/htmlUtils";

interface SavedHistoryPanelProps {
  entries: HistoryEntry[];
  onLoad: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onGoToFormatter: () => void;
}

function formatTimestamp(iso: string): string {
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return iso;
  }
}

export const SavedHistoryPanel: React.FC<SavedHistoryPanelProps> = ({
  entries,
  onLoad,
  onDelete,
  onClearAll,
  onGoToFormatter,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (entry: HistoryEntry) => {
    try {
      await navigator.clipboard.writeText(entry.outputHtml);
      setCopiedId(entry.id);
      setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1600);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  return (
    <div className="max-w-[1100px] mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#111827]" style={{ textWrap: "balance" }}>
            Saved Articles
          </h1>
          <p className="text-[15px] text-[#4B5563] mt-1.5">
            Recent conversions stored locally in this browser for quick re-copying or editing.
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="px-3.5 py-2 text-[13px] font-medium text-[#DC2626] bg-white border border-[#E5E7EB] rounded-md hover:bg-[#FEF2F2] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            Clear all saved
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-lg px-8 py-14 text-center">
          <h2 className="text-[16px] font-semibold text-[#111827]">No saved articles yet</h2>
          <p className="text-[14px] text-[#4B5563] mt-1.5 max-w-[44ch] mx-auto">
            Format an article in the workspace and it will appear here automatically so you can restore or copy it anytime.
          </p>
          <button
            type="button"
            onClick={onGoToFormatter}
            className="mt-5 px-4 py-2 text-[13.5px] font-medium text-white bg-[#2563EB] rounded-md hover:bg-[#1D4ED8] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            Open formatter
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[12px] font-semibold text-[#4B5563]">
                  <th className="py-3 px-4">Article title</th>
                  <th className="py-3 px-4 text-right">Words</th>
                  <th className="py-3 px-4">Text check</th>
                  <th className="py-3 px-4">Formatted</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-b border-[#F3F4F6] last:border-b-0 hover:bg-[#F9FAFB] transition-colors"
                  >
                    <td className="py-3.5 px-4 max-w-[360px]">
                      <button
                        type="button"
                        onClick={() => onLoad(entry)}
                        className="text-left text-[14px] font-medium text-[#111827] hover:text-[#2563EB] transition-colors truncate block w-full"
                      >
                        {entry.title}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right text-[13px] font-mono tabular-nums text-[#4B5563] whitespace-nowrap">
                      {entry.wordCount.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-[13px] whitespace-nowrap">
                      <span className={entry.exactMatch ? "text-[#15803D] font-medium" : "text-[#B45309] font-medium"}>
                        {entry.exactMatch ? "Exact match" : "Needs review"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[13px] text-[#4B5563] tabular-nums whitespace-nowrap">
                      {formatTimestamp(entry.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoad(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12.5px] font-medium text-[#111827] bg-white border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap"
                          aria-label={`Open ${entry.title}`}
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[12.5px] font-medium text-[#111827] bg-white border border-[#E5E7EB] rounded-md hover:bg-[#F3F4F6] transition-colors whitespace-nowrap"
                          aria-label={`Copy HTML for ${entry.title}`}
                        >
                          {copiedId === entry.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(entry.id)}
                          className="inline-flex items-center justify-center p-1.5 text-[#6B7280] hover:text-[#DC2626] rounded-md hover:bg-[#FEF2F2] transition-colors"
                          aria-label={`Delete ${entry.title}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
