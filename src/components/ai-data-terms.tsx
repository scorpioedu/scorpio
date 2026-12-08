import { DocList, docLink } from "@/components/docs-prose";
import { PROVIDER_DATA_TERMS } from "@/lib/ai/provider-data-terms";
import { activeProviderInfo } from "@/lib/ai/provider-info";

/**
 * What the AI company in use says it does with the text Scorpio sends it, each line linked to the
 * company's own page. Follows the provider switch.
 */
export function AiDataTerms() {
  const provider = activeProviderInfo();
  const { checkedOn, terms } = PROVIDER_DATA_TERMS[provider.id];
  return (
    <>
      <DocList
        items={terms.map((item) => ({
          term: item.term,
          description: (
            <>
              {item.text}{" "}
              <a
                href={item.source.href}
                target="_blank"
                rel="noopener noreferrer"
                className={docLink}
              >
                {item.source.label}
              </a>
            </>
          ),
        }))}
      />
      <p className="text-xs text-muted-foreground/80">
        These are {provider.company}&apos;s own published statements, read on {checkedOn}. Scorpio
        cannot check them from the inside, and {provider.company} can change them.
      </p>
    </>
  );
}
