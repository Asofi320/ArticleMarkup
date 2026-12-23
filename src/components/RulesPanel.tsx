import React from "react";
import { FormatterOptions } from "../lib/htmlUtils";

interface RulesPanelProps {
  options: FormatterOptions;
  onChange: (next: FormatterOptions) => void;
}

const DETECTION_RULES = [
  "Detect the main article title and format it with <h1>.",
  "Detect main section headings and format them with <h2>.",
  "Detect subheadings and format them with <h3>.",
  "Detect normal paragraphs and wrap them in <p> tags.",
  "Detect bullet lists and format them with <ul> and <li>.",
  "Detect numbered lists and format them with <ol> and <li>.",
  "Preserve bold text using <strong> and italic text using <em>.",
  'Preserve links using <a href="">.',
  "Preserve tables using <table>, <tr>, <th>, and <td> where applicable.",
  "Identify headings from structure and meaning, not line breaks alone.",
];

const PRESERVATION_RULES = [
  "Keep 100% of the original article text verbatim.",
  "Do not rewrite, paraphrase, summarize, or shorten anything.",
  "Do not add new sentences, headings, descriptions, or information.",
  "Do not remove repeated words, sentences, or paragraphs.",
  "Do not change spelling, grammar, punctuation, numbers, dates, or claims.",
  "Keep the original language and exact content order.",
  "Do not invent headings when the article does not contain them.",
];

const OUTPUT_RULES = [
  "Clean, valid HTML fragment ready to paste into WordPress or any CMS.",
  "No CSS, inline styles, classes, JavaScript, or unnecessary wrapper tags.",
  "No explanations, comments, summaries, or extra text outside the HTML.",
  "Automatic word-by-word integrity verification after every run.",
];

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ id, label, description, checked, onToggle }) => (
  <div className="flex items-start justify-between gap-6 py-4 border-b border-[#E5E7EB] last:border-b-0">
    <div>
      <label htmlFor={id} className="block text-[14px] font-semibold text-[#111827] cursor-pointer">
        {label}
      </label>
      <p className="text-[13px] text-[#4B5563] mt-0.5 leading-relaxed">{description}</p>
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onToggle(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
        checked ? "bg-[#2563EB]" : "bg-[#D1D5DB]"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  </div>
);

export const RulesPanel: React.FC<RulesPanelProps> = ({ options, onChange }) => {
  return (
    <div className="max-w-[1100px] mx-auto px-6 py-8">
      <div className="mb-8">
        <h1 className="text-[28px] font-bold tracking-tight text-[#111827]" style={{ textWrap: "balance" }}>
          Formatting Rules & Preferences
        </h1>
        <p className="text-[15px] text-[#4B5563] mt-1.5 max-w-[68ch] leading-relaxed">
          Every conversion enforces these detection, preservation, and output constraints automatically. Adjust optional parsing preferences below.
        </p>
      </div>

      <section className="bg-white border border-[#E5E7EB] rounded-lg px-6 py-2 mb-8">
        <ToggleRow
          id="opt-keep-html"
          label="Keep existing valid HTML tags"
          description="Retains properly formatted tags already present in your pasted draft instead of re-wrapping them."
          checked={options.keepExistingHtml}
          onToggle={(keepExistingHtml) => onChange({ ...options, keepExistingHtml })}
        />
        <ToggleRow
          id="opt-rich-paste"
          label="Convert pasted rich text automatically"
          description="When pasting from Google Docs, Word, or web pages, preserves bold, italic, links, lists, and tables while stripping inline styles and wrapper tags."
          checked={options.preserveRichPaste}
          onToggle={(preserveRichPaste) => onChange({ ...options, preserveRichPaste })}
        />
        <ToggleRow
          id="opt-demote-h1"
          label="Use a single H1 tag per article"
          description="Demotes any extra main-level headings after the article title to H2 or H3 for standard WordPress and SEO structure."
          checked={options.demoteExtraH1}
          onToggle={(demoteExtraH1) => onChange({ ...options, demoteExtraH1 })}
        />
        <ToggleRow
          id="opt-table-sections"
          label="Wrap table rows in thead and tbody"
          description="Off by default to keep tables minimal with table, tr, th, and td tags only. Turn on if your CMS theme requires explicit thead/tbody sections."
          checked={options.includeTableSections}
          onToggle={(includeTableSections) => onChange({ ...options, includeTableSections })}
        />
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
          <h2 className="text-[15px] font-semibold text-[#111827] pb-3 border-b border-[#E5E7EB]">
            HTML detection rules
          </h2>
          <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#374151] leading-relaxed list-disc pl-4">
            {DETECTION_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
          <h2 className="text-[15px] font-semibold text-[#111827] pb-3 border-b border-[#E5E7EB]">
            Content preservation rules
          </h2>
          <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#374151] leading-relaxed list-disc pl-4">
            {PRESERVATION_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-lg p-6">
          <h2 className="text-[15px] font-semibold text-[#111827] pb-3 border-b border-[#E5E7EB]">
            Output rules
          </h2>
          <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#374151] leading-relaxed list-disc pl-4">
            {OUTPUT_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
