// Run before Firebase discovers Functions and reads dotenv files. No secrets
// are copied. A new checkout gets the same provider as an existing deployment.
const fs = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");

function prepareFirebaseAi(directory, project) {
  if (!project || !/^[a-z0-9-]+$/.test(project)) throw new Error("Firebase project ID required");
  const projectFile = path.join(directory, ".env." + project);
  for (const file of [path.join(directory, ".env"), projectFile]) {
    if (!fs.existsSync(file)) continue;
    const env = parseEnv(fs.readFileSync(file, "utf8"));
    if (env.AI_PROVIDER !== undefined && env.AI_PROVIDER !== "claude")
      throw new Error("Conflicting AI_PROVIDER in " + path.basename(file));
    if (env.AI_MODEL?.trim() && env.AI_MODEL.trim() !== "claude-haiku-5-5")
      throw new Error("Conflicting AI_MODEL in " + path.basename(file));
    if (env.ANTHROPIC_API_KEY !== undefined)
      throw new Error("Keep ANTHROPIC_API_KEY in Firebase Secret Manager only.");
    if (env.AI_PROVIDER === "claude" && file === projectFile) return;
  }
  if (fs.existsSync(projectFile))
    throw new Error(
      "Add AI_PROVIDER=claude to " + path.basename(projectFile) + " before deploying.",
    );
  fs.writeFileSync(projectFile, "AI_PROVIDER=claude\n", { flag: "wx", mode: 0o600 });
}

if (require.main === module)
  prepareFirebaseAi(process.env.RESOURCE_DIR, process.env.GCLOUD_PROJECT);
module.exports = { prepareFirebaseAi };
