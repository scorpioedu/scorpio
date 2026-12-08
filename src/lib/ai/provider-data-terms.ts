/**
 * What each AI company says it does with text sent through its API, for the privacy page and the
 * page for schools and families. These are the companies' own published statements, read on
 * 8 December 2026; every line carries the page it came from so a reader can check it. Re-read the
 * sources before changing a line, and never state more than the source does (for example, do not
 * say text is "not kept at all").
 */
import type { AiProviderId } from "./provider-info";

export interface DataTerm {
  term: string;
  text: string;
  source: { label: string; href: string };
}

export const PROVIDER_DATA_TERMS: Record<AiProviderId, { checkedOn: string; terms: DataTerm[] }> = {
  claude: {
    checkedOn: "December 8, 2026",
    terms: [
      {
        term: "Training",
        text: "Anthropic's commercial terms say it may not train its models on text sent through the API.",
        source: {
          label: "Anthropic Commercial Terms",
          href: "https://www.anthropic.com/legal/commercial-terms",
        },
      },
      {
        term: "How long it is kept",
        text: "Anthropic says it deletes API inputs and outputs within 30 days. Text flagged for breaking its usage policy can be kept for up to 2 years, and the law can require longer.",
        source: {
          label: "Anthropic Privacy Center",
          href: "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data",
        },
      },
      {
        term: "Where",
        text: "Anthropic stores API data in the United States. The model itself may run in other regions.",
        source: {
          label: "Anthropic data residency",
          href: "https://platform.claude.com/docs/en/manage-claude/data-residency",
        },
      },
      {
        term: "Under-18s",
        text: "Anthropic allows products for under-18s when the organisation follows child-privacy law, adds safeguards and tells users they are talking to an AI.",
        source: {
          label: "Anthropic guidelines for organisations serving minors",
          href: "https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors",
        },
      },
    ],
  },
  gemini: {
    checkedOn: "December 8, 2026",
    terms: [
      {
        term: "Training",
        text: "Google's terms for the paid Gemini API say it does not use prompts or responses to improve its products.",
        source: { label: "Gemini API terms", href: "https://ai.google.dev/gemini-api/terms" },
      },
      {
        term: "How long it is kept",
        text: "Google logs prompts and responses for a limited period to detect abuse. Its abuse-monitoring page gives 55 days.",
        source: {
          label: "Gemini API abuse monitoring",
          href: "https://ai.google.dev/gemini-api/docs/usage-policies",
        },
      },
    ],
  },
};
