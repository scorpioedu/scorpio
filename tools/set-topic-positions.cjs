// The public fixture contains only set names from the public definitions and integer
// indexes into each set's topics. Never serialize the private drafts or their IDs.
const fs = require("node:fs");
const path = require("node:path");
const { loadDrafts } = require("./curriculum-profile.cjs");

function topicPositions() {
  const definitions = path.join(__dirname, "../src/data/curricula");
  const result = {};
  for (const file of fs
    .readdirSync(definitions)
    .filter((name) => name.endsWith(".json"))
    .sort()) {
    const course = JSON.parse(fs.readFileSync(path.join(definitions, file), "utf8"));
    const drafts = loadDrafts(course.id);
    for (const set of course.sets) {
      if (!set.draftIds.length) continue;
      const key = course.id + "/" + set.key;
      result[key] = set.draftIds.map((id) => {
        const draft = drafts.get(id);
        const index = set.topics.indexOf(draft?.apTopic);
        if (index < 0 || draft.problem?.apTopic !== draft.apTopic)
          throw new Error("Missing private draft or inconsistent topic for " + key);
        return index;
      });
    }
  }
  return result;
}

module.exports = { topicPositions };
if (require.main === module) {
  const output = path.join(__dirname, "../tests/fixtures/set-topic-positions.json");
  const positions = topicPositions();
  // One set per line, for reviewable diffs.
  const lines = Object.entries(positions).map(
    ([name, values]) => "  " + JSON.stringify(name) + ": [" + values.join(", ") + "]",
  );
  fs.writeFileSync(output, "{\n" + lines.join(",\n") + "\n}\n");
  console.log("Updated topic positions for " + lines.length + " sets.");
}
