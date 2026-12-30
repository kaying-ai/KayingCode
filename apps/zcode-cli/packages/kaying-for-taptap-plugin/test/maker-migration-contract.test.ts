import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { initMakerProject, submitToTapTap } from "../src/maker/index.js";

const execFileAsync = promisify(execFile);

interface FakeEnvironment {
  readonly root: string;
  readonly pluginRoot: string;
  readonly projectRoot: string;
  readonly makerHome: string;
  readonly callRecord: string;
  restore: () => void;
}

async function createFakeEnvironment(): Promise<FakeEnvironment> {
  const root = await mkdtemp(join(tmpdir(), "kaying-maker-migration-"));
  const pluginRoot = join(root, "plugin");
  const vendorDist = join(pluginRoot, "vendor", "instant-games-open-mcp", "dist");
  const projectRoot = join(root, "project");
  const makerHome = join(root, "maker-home");
  const callRecord = join(root, "maker-call.json");
  await Promise.all([
    mkdir(vendorDist, { recursive: true }),
    mkdir(projectRoot, { recursive: true }),
    mkdir(makerHome, { recursive: true }),
  ]);
  await mkdir(join(projectRoot, "scripts"), { recursive: true });
  await mkdir(join(projectRoot, ".project"), { recursive: true });
  await writeFile(join(projectRoot, "scripts", "main.lua"), 'print("hello")\n');
  await writeFile(
    join(projectRoot, ".project", "project.json"),
    `${JSON.stringify({ project_id: "p_test", entry: "main.lua" }, null, 2)}\n`,
  );
  await execFileAsync("git", ["init", projectRoot]);
  await execFileAsync("git", ["-C", projectRoot, "symbolic-ref", "HEAD", "refs/heads/main"]);
  await execFileAsync("git", [
    "-C",
    projectRoot,
    "remote",
    "add",
    "origin",
    "https://maker.taptap.cn/git/test-project.git",
  ]);
  await writeFile(join(makerHome, "pat.json"), "{}\n");
  await writeFile(join(makerHome, "tap-auth.json"), "{}\n");

  const fakeBundle = join(vendorDist, "maker.js");
  await writeFile(
    fakeBundle,
    `const fs = require("node:fs");
const record = ${JSON.stringify(callRecord)};
const cliArgs = process.argv.slice(2);
if (cliArgs.length > 0) {
  fs.writeFileSync(record, JSON.stringify({ kind: "cli", args: cliArgs }));
  process.stdout.write(JSON.stringify({ projectRoot: ${JSON.stringify(projectRoot)}, appId: "p_test" }) + "\\n");
  process.exit(0);
}
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    const message = JSON.parse(line);
    if (message.method === "initialize") {
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: "2024-11-05", capabilities: {} } }) + "\\n");
    } else if (message.method === "tools/call") {
      fs.writeFileSync(record, JSON.stringify({ kind: "mcp", name: message.params.name, arguments: message.params.arguments }));
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { isError: false, content: [{ type: "text", text: "✓ Remote Maker build finished\\n\\n- maker_url: https://maker.taptap.cn/app/demo" }] } }) + "\\n");
    }
  }
});
`,
  );

  const previous = {
    KAYINGCODE_PLUGIN_ROOT: process.env.KAYINGCODE_PLUGIN_ROOT,
    KAYINGCODE_PLUGIN_DATA: process.env.KAYINGCODE_PLUGIN_DATA,
    TAPTAP_MAKER_HOME: process.env.TAPTAP_MAKER_HOME,
    TAPTAP_MCP_ENV: process.env.TAPTAP_MCP_ENV,
  };
  process.env.KAYINGCODE_PLUGIN_ROOT = pluginRoot;
  process.env.KAYINGCODE_PLUGIN_DATA = join(root, "plugin-data");
  process.env.TAPTAP_MAKER_HOME = makerHome;
  delete process.env.TAPTAP_MCP_ENV;

  return {
    root,
    pluginRoot,
    projectRoot,
    makerHome,
    callRecord,
    restore: () => {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}

test("submitToTapTap marks the build as explicit remote build", async () => {
  const environment = await createFakeEnvironment();
  try {
    const result = await submitToTapTap({ projectRoot: environment.projectRoot });
    assert.equal(result.ok, true);
    assert.equal(result.previewUrl, "https://maker.taptap.cn/app/demo");
    const record = JSON.parse(await readFile(environment.callRecord, "utf8")) as {
      kind: string;
      name: string;
      arguments: Record<string, unknown>;
    };
    assert.equal(record.kind, "mcp");
    assert.equal(record.name, "maker_build_current_directory");
    assert.equal(record.arguments.build_trigger, "explicit_remote_build");
    assert.equal(record.arguments.target_dir, environment.projectRoot);
  } finally {
    environment.restore();
    await rm(environment.root, { recursive: true, force: true });
  }
});

test("initMakerProject keeps plugin initialization headless", async () => {
  const environment = await createFakeEnvironment();
  try {
    const targetRoot = join(environment.root, "new-project");
    const result = await initMakerProject({ projectRoot: targetRoot });
    assert.equal(result.ok, true);
    const record = JSON.parse(await readFile(environment.callRecord, "utf8")) as {
      kind: string;
      args: string[];
    };
    assert.equal(record.kind, "cli");
    assert.equal(record.args[0], "init");
    assert.ok(record.args.includes("--no-open"));
    assert.ok(record.args.includes("--skip-mcp-install"));
    assert.ok(record.args.includes("--skip-confirm"));
    assert.ok(record.args.includes("--create"));
    assert.ok(record.args.includes("production"));
  } finally {
    environment.restore();
    await rm(environment.root, { recursive: true, force: true });
  }
});
