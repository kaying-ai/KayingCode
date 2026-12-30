import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { runInNewContext } from "node:vm";

const run = promisify(execFile);
const root = resolve(import.meta.dirname, "..");
const vendor = join(root, "vendor/instant-games-open-mcp");
const bundle = () => readFile(join(vendor, "dist/maker.js"), "utf8");

function functionSource(source: string, name: string) {
  const match = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`).exec(source);
  assert.ok(match, `${name} is missing from the distributed runtime`);
  const start = match.index;
  const braceStart = source.indexOf("{", start);
  const modes: Array<{ type: "code" | "template"; braces: number }> = [{ type: "code", braces: 0 }];
  for (let i = braceStart; i < source.length; i += 1) {
    const top = modes[modes.length - 1];
    const ch = source[i];
    const next = source[i + 1];
    if (top.type === "template") {
      if (ch === "\\") i += 1;
      else if (ch === "`") modes.pop();
      else if (ch === "$" && next === "{") {
        modes.push({ type: "code", braces: 0 });
        i += 1;
      }
      continue;
    }
    if (ch === "/" && next === "/") {
      const end = source.indexOf("\n", i);
      i = end === -1 ? source.length : end;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      i += 1;
      while (i < source.length) {
        if (source[i] === "\\") i += 2;
        else if (source[i] === ch) break;
        else i += 1;
      }
      continue;
    }
    if (ch === "`") {
      modes.push({ type: "template" });
      continue;
    }
    if (ch === "{") top.braces += 1;
    else if (ch === "}") {
      if (top.braces === 0 && modes.length > 1) {
        modes.pop();
      } else {
        top.braces -= 1;
        if (top.braces === 0 && modes.length === 1) return source.slice(start, i + 1);
      }
    }
  }
  assert.fail(`${name} is unbalanced in the distributed runtime`);
}

test("locked Maker distribution and notices match the audited upstream", async () => {
  const lock = JSON.parse(await readFile(join(vendor, "upstream-lock.json"), "utf8"));
  const notices = await readFile(join(root, "THIRD_PARTY_NOTICES.md"), "utf8");
  for (const pkg of lock.packages) {
    assert.ok(notices.includes(`\`${pkg.packageName}\` ${pkg.version}`));
    for (const file of pkg.distFiles) {
      const bytes = await readFile(join(vendor, "dist", file));
      assert.equal(createHash("sha512").update(bytes).digest("hex"), pkg.distSha512[file]);
    }
  }
  const maker = lock.packages.find(
    (pkg: { packageName: string }) => pkg.packageName === "@taptap/maker-mcp",
  );
  assert.equal(maker.version, "1.0.1");
  assert.equal(lock.packages.length, 1);
  assert.deepEqual(maker.distFiles, ["maker.js"]);
  const source = await bundle();
  assert.ok(source.includes(`TapTap Maker MCP version: ${maker.version}`));
  assert.match(source, /failure\.stderr\/stdout.+重试插件发布/u);
  assert.doesNotMatch(
    source,
    /再用 `taptap-maker git sync --target-dir <项目目录>` 合并并重试原提交\/构建操作/u,
  );
  const push = functionSource(source, "pushMakerProject");
  for (const forbidden of [
    "remoteSyncStatus",
    "pulledFromRemote",
    "inspectMakerRemoteSyncStatus(",
    "mergeMakerRemote(",
  ]) {
    assert.ok(!push.includes(forbidden), `pushMakerProject must not keep ${forbidden}`);
  }
  assert.ok(push.includes("pushMakerProjectWithHistoryFallback"));
  assert.ok(push.includes("repairCloudWorkspace"), "upstream cloud repair must be retained");
  assert.ok(push.includes("mergeMakerProjectHistoryPreservingLocal"));
});

for (const scenario of ["diverged", "cloud repair"])
  test(`distributed push workflow preserves local files and deletions after ${scenario}`, async () => {
    const temp = await mkdtemp(join(tmpdir(), "maker-history-policy-"));
    const git = async (cwd: string, args: string[]) =>
      (
        await run("git", args, { cwd, env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1" } })
      ).stdout.trim();
    try {
      const remote = join(temp, "remote.git"),
        local = join(temp, "local"),
        peer = join(temp, "peer");
      await git(temp, ["init", "--bare", "--initial-branch=main", remote]);
      await git(temp, ["clone", remote, local]);
      const commit = async (cwd: string) => {
        await git(cwd, ["add", "-A"]);
        await git(cwd, [
          "-c",
          "user.name=Fixture",
          "-c",
          "user.email=fixture@example.invalid",
          "commit",
          "-m",
          "fixture",
        ]);
      };
      await writeFile(join(local, "scene.lua"), "original");
      await writeFile(join(local, "removed.lua"), "old");
      await commit(local);
      await git(local, ["push", "origin", "main"]);
      await git(temp, ["clone", remote, peer]);
      await writeFile(join(peer, "scene.lua"), "remote changed scene");
      await writeFile(join(peer, "remote-only.lua"), "remote content");
      await commit(peer);
      await git(peer, ["push", "origin", "main"]);
      await writeFile(join(local, "scene.lua"), "local scene");
      await rm(join(local, "removed.lua"));
      await commit(local);
      const expectedTree = await git(local, ["rev-parse", "HEAD^{tree}"]);
      const source = await bundle();
      const progress: unknown[] = [];
      let firstPush = true;
      const push = runInNewContext(
        `${functionSource(source, "mergeMakerProjectHistoryPreservingLocal")}\n${functionSource(source, "pushMakerProjectWithHistoryFallback")}\n${functionSource(source, "pushMakerProject")}\npushMakerProject`,
        {
          ensureGitAvailable() {},
          path13: { resolve },
          resolveUsableMakerGitWorkspace: (cwd: string) => ({ projectRoot: cwd }),
          loadProjectConfig: () => ({ project_id: "fixture" }),
          ensureAuthenticatedOrigin: async () => {},
          readGit: (args: string[], cwd: string) => git(cwd, args),
          currentBranch: async () => "main",
          readUnpushedCommitState: async () => ({ hasUnpushedCommits: true }),
          readAheadState: async () => ({}),
          repairCloudWorkspace: async () => ({ status: "repaired" }),
          gitStepWithTransientRetry: async (args: string[], options: { cwd: string }) => {
            if (args[0] === "push" && firstPush) {
              firstPush = false;
              if (scenario === "cloud repair") throw new Error("cloud_workspace_blocked");
            }
            await git(options.cwd, args);
            return 0;
          },
          gitStep: (args: string[], options: { cwd: string }) => git(options.cwd, args),
          toMakerGitFailure: (error: Error) => ({
            classification:
              error.message === "cloud_workspace_blocked" ? error.message : "remote_rejected",
            message: error.message,
          }),
        },
      );
      const result = await push({
        cwd: local,
        onProgress: (event: unknown) => progress.push(event),
      });
      assert.equal(result.pushed, true);
      assert.equal(result.commitHash, await git(local, ["rev-parse", "--short", "HEAD"]));
      if (scenario === "cloud repair") assert.equal(result.cloudRepair.status, "repaired");
      assert.equal(await git(local, ["rev-parse", "HEAD^{tree}"]), expectedTree);
      assert.equal(await git(remote, ["rev-parse", "main^{tree}"]), expectedTree);
      assert.equal(
        (await git(local, ["rev-list", "--parents", "-1", "HEAD"])).split(" ").length,
        3,
      );
      assert.ok(progress.length > 0);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  });

test("distributed push helper leaves auth and cloud repair failures to their existing owners", async () => {
  const source = await bundle();
  for (const classification of ["auth", "cloud_workspace_blocked", "remote_transient"]) {
    const failure = new Error(classification);
    let calls = 0;
    const helper = runInNewContext(
      `${functionSource(source, "pushMakerProjectWithHistoryFallback")}\npushMakerProjectWithHistoryFallback`,
      {
        gitStepWithTransientRetry: async () => {
          calls += 1;
          throw failure;
        },
        toMakerGitFailure: () => ({ classification, message: "rejected" }),
      },
    );
    await assert.rejects(helper("main", "/unused"), (error) => error === failure);
    assert.equal(calls, 1);
  }
});
