import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { rankDiscovery } from "../src/tools/command-discovery.js";
import { gameCommandTool, isLocalRuntimeLaunchOperation } from "../src/tools/game-command-tool.js";
import { publishTool } from "../src/tools/high-level-tools.js";
import { KAYING_FOR_TAPTAP_WORKFLOW_RULES } from "../src/tools/workflow-rules.js";

test("publish discovery and loaded skills forbid automatic local runtime fallback", async () => {
  const guidance = [
    publishTool.description,
    ...KAYING_FOR_TAPTAP_WORKFLOW_RULES.map((rule) => rule.content),
    ...(await Promise.all(
      ["game-publisher", "game-qa", "autodev-loop"].map((name) =>
        readFile(new URL(`../skills/${name}/SKILL.md`, import.meta.url), "utf8"),
      ),
    )),
  ];
  for (const content of guidance) {
    assert.match(content, /right-side/);
    assert.match(content, /Do not run a local\s+runtime/i);
    assert.match(content, /unless the user\s+explicitly requests local\s+runtime\s+execution/i);
  }
  assert.match(publishTool.description, /taptap-preview:\*/);
  assert.match(publishTool.description, /do not open the preview URL in a new browser tab/);
});

test("gameCommandTool blocks local runtime launch operations unless user explicitly requested", async () => {
  for (const operation of [
    "runtime.run",
    "runtime.smoke",
    "capture.game_view",
    "capture.scene_view",
  ]) {
    assert.equal(isLocalRuntimeLaunchOperation(operation), true);
    await assert.rejects(
      () =>
        gameCommandTool.execute({
          action: "prepare",
          projectRoot: "/tmp/demo-game",
          operation,
        }),
      /userRequestedLocalRuntime=true/u,
    );
    await assert.rejects(
      () =>
        gameCommandTool.execute({
          action: "execute",
          projectRoot: "/tmp/demo-game",
          operation,
          userRequestedLocalRuntime: false,
        }),
      /userRequestedLocalRuntime=true/u,
    );
  }
  assert.equal(isLocalRuntimeLaunchOperation("runtime.logs"), false);
  assert.equal(isLocalRuntimeLaunchOperation("project.validate"), false);
});

test("command discovery does not promote local runtime commands for preview queries", () => {
  const entries = [
    { id: "runtime.run", domain: "runtime", description: "Launch local UrhoX runtime" },
    { id: "capture.game_view", domain: "capture", description: "Capture viewport via runtime" },
    { id: "project.validate", domain: "project", description: "Validate project structure" },
  ];
  assert.deepEqual(
    rankDiscovery(entries, "预览", (entry) => entry),
    [],
  );
  assert.deepEqual(
    rankDiscovery(entries, "preview", (entry) => entry),
    [],
  );
});

test("upstream diagnostic guidance preserves plugin runtime and local project ownership", async () => {
  const publisher = await readFile(
    new URL("../skills/game-publisher/SKILL.md", import.meta.url),
    "utf8",
  );
  const engineer = await readFile(
    new URL("../skills/gameplay-engineer/SKILL.md", import.meta.url),
    "utf8",
  );
  assert.match(publisher, /cloud_workspace_blocked/);
  assert.match(publisher, /cloudRepair/);
  assert.match(publisher.replace(/\s+/g, " "), /Do not run.*git sync/);
  assert.match(engineer, /\.project\/settings\.json/);
  assert.match(engineer, /@runtime/);
  assert.match(engineer, /identity.*entry.*version/);
  for (const skill of [publisher, engineer]) {
    assert.doesNotMatch(skill, /npx\s+.*@taptap\/maker|taptap-maker upgrade/);
  }
});
