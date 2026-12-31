// Shared build guard. Do not include secret values in messages or the public bundle.
function publicAiProvider(env) {
  const release = env.VERCEL_ENV === "production" || env.VERCEL_TARGET_ENV === "production";
  if ((release || env.AI_PROVIDER !== undefined) && env.AI_PROVIDER !== "claude")
    throw new Error("AI_PROVIDER must be exactly claude. No other AI provider is supported.");
  if (env.NEXT_PUBLIC_AI_PROVIDER && env.NEXT_PUBLIC_AI_PROVIDER !== "claude")
    throw new Error(
      "NEXT_PUBLIC_AI_PROVIDER disagrees with AI_PROVIDER. Remove the public override.",
    );
  if (env.AI_MODEL?.trim() && env.AI_MODEL.trim() !== "claude-haiku-5-5")
    throw new Error("AI_MODEL must match the disclosed Claude Haiku 5.5 model.");
  if (release) {
    const key = env.ANTHROPIC_API_KEY?.trim() || env.CLAUDE_API_KEY?.trim();
    if (!key || !/^[!-~]+$/.test(key))
      throw new Error("A server-only ANTHROPIC_API_KEY is required for a production release.");
  }
  // Local builds may omit credentials. The server still requires explicit
  // AI_PROVIDER=claude and a key before it can make a request.
  return "claude";
}

module.exports = { publicAiProvider };
