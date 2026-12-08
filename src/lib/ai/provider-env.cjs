// The public mirror of the AI_PROVIDER switch (docs/claude-migration-plan.md, section 5).
//
// This is a CommonJS file on purpose: next.config.mjs imports it directly (Node cannot load
// TypeScript there) and the jest tests require it.
//
// Site wording (privacy page, class-settings disclosure, pricing, billing) reads
// NEXT_PUBLIC_AI_PROVIDER so server and client render the same text, while the transport and billing
// follow the server's AI_PROVIDER. next.config.mjs sets the mirror from AI_PROVIDER at build time, so
// flipping the one switch and redeploying moves both together. A build whose environment sets
// NEXT_PUBLIC_AI_PROVIDER to a different provider fails here instead of shipping a disclosure that
// names the wrong company.

/** "claude" or "gemini", read the same way as everywhere else: anything but "claude" is Gemini. */
function normalizeProvider(value) {
  return value === "claude" ? "claude" : "gemini";
}

/**
 * The value next.config.mjs bakes into NEXT_PUBLIC_AI_PROVIDER.
 * @param {Record<string, string | undefined>} env
 * @returns {"claude" | "gemini"}
 */
function publicAiProvider(env) {
  const provider = normalizeProvider(env.AI_PROVIDER);
  const mirror = env.NEXT_PUBLIC_AI_PROVIDER;
  if (mirror !== undefined && mirror.trim() !== "" && normalizeProvider(mirror) !== provider) {
    throw new Error(
      `NEXT_PUBLIC_AI_PROVIDER ("${mirror}") disagrees with AI_PROVIDER ("${provider}"). ` +
        "Unset NEXT_PUBLIC_AI_PROVIDER: next.config.mjs derives it from AI_PROVIDER.",
    );
  }
  return provider;
}

module.exports = { publicAiProvider };
