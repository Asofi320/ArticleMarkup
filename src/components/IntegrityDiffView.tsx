import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { IntegrityReport } from "../lib/htmlUtils";

interface IntegrityDiffViewProps {
  report: IntegrityReport;
}

export const IntegrityDiffView: React.FC<IntegrityDiffViewProps> = ({ report }) => {
  return (
    <div className="h-full overflow-auto editor-scroll bg-white px-6 py-5">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
        <div className="flex items-start gap-2.5">
          {report.exactMatch ? (
            <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div>
            <h3 className="text-[15px] font-semibold text-[#111827]">
              {report.exactMatch
                ? "100% of original wording preserved"
                : `${report.removedCount + report.addedCount} word ${
                    report.removedCount + report.addedCount === 1 ? "difference" : "differences"
                  } detected`}
            </h3>
            <p className="text-[13px] text-[#4B5563] mt-0.5">
              {report.exactMatch
                ? "Every word, number, date, and punctuation token matches your pasted source text in exact order."
                : "Review highlighted differences below before pasting into your CMS."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[12px] text-[#4B5563] tabular-nums font-mono whitespace-nowrap">
          <span>Source: {report.sourceWordCount} words</span>
          <span aria-hidden="true">·</span>
          <span>HTML: {report.outputWordCount} words</span>
          <span aria-hidden="true">·</span>
          <span>{report.matchPercent}% match</span>
        </div>
      </div>

      {!report.exactMatch && (
        <div className="flex items-center gap-5 pt-4 pb-1 text-[12px] text-[#4B5563]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-[2px] bg-[#FEE2E2] border border-[#FCA5A5]" aria-hidden="true" />
            <span>Removed ({report.removedCount})</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-[2px] bg-[#DCFCE7] border border-[#86EFAC]" aria-hidden="true" />
            <span>Added ({report.addedCount})</span>
          </span>
        </div>
      )}

      <div className="mt-4 font-serif text-[15.5px] leading-[1.78] text-[#1F2937] max-w-[70ch] whitespace-pre-wrap">
        {report.diff.map((segment, idx) => {
          if (segment.type === "removed") {
            return (
              <del
                key={idx}
                className="bg-[#FEE2E2] text-[#991B1B] px-1 rounded-[3px] line-through decoration-[#DC2626] mr-1"
              >
                {segment.value}
              </del>
            );
          }
          if (segment.type === "added") {
            return (
              <ins
                key={idx}
                className="bg-[#DCFCE7] text-[#166534] px-1 rounded-[3px] no-underline border-b border-[#16A34A] mr-1"
              >
                {segment.value}
              </ins>
            );
          }
          return (
            <span key={idx} className="mr-1">
              {segment.value}
            </span>
          );
        })}
      </div>
    </div>
  );
};
