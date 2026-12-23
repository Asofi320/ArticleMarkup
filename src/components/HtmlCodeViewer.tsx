import React, { useMemo } from "react";
import { tokenizeHtmlLine, HtmlToken } from "../lib/htmlUtils";

interface HtmlCodeViewerProps {
  html: string;
  wordWrap: boolean;
}

const TOKEN_CLASS: Record<HtmlToken["kind"], string> = {
  text: "text-[#1F2937]",
  bracket: "text-[#6B7280]",
  tag: "text-[#1D4ED8] font-medium",
  attrName: "text-[#0F766E]",
  attrValue: "text-[#B45309]",
};

export const HtmlCodeViewer: React.FC<HtmlCodeViewerProps> = ({ html, wordWrap }) => {
  const lines = useMemo(() => {
    return html.split(/\r?\n/).map((line) => tokenizeHtmlLine(line));
  }, [html]);

  return (
    <div
      className="h-full overflow-auto editor-scroll bg-white font-mono text-[13px] leading-[1.68]"
      role="region"
      aria-label="Formatted HTML code"
    >
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((tokens, index) => (
            <tr key={index} className="hover:bg-[#F9FAFB]">
              <td
                aria-hidden="true"
                className="select-none align-top text-right pr-4 pl-4 py-[1px] text-[#9CA3AF] tabular-nums w-12 border-r border-[#F3F4F6]"
              >
                {index + 1}
              </td>
              <td
                className={`align-top pl-4 pr-5 py-[1px] ${
                  wordWrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"
                }`}
              >
                {tokens.length === 0 ? (
                  "\u00A0"
                ) : (
                  tokens.map((tok, tokenIdx) => (
                    <span key={tokenIdx} className={TOKEN_CLASS[tok.kind]}>
                      {tok.text}
                    </span>
                  ))
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
