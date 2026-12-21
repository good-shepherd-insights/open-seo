import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

// Runs the real pre-push hook in a throwaway repo, with pnpm stubbed out so
// only its trailer check runs.
const repo = mkdtempSync(join(tmpdir(), "pre-push-"));
const bin = join(repo, ".bin");
// A running hook exports GIT_DIR, GIT_INDEX_FILE and the like; inherited, they
// point these git calls at the real repository. Node drops undefined entries.
const env = {
  ...process.env,
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_WORK_TREE: undefined,
  GIT_PREFIX: undefined,
  PATH: `${bin}:${process.env.PATH}`,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@example.invalid",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@example.invalid",
};
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: repo, env, encoding: "utf8" }).trim();
const commit = (message: string) => {
  git("commit", "-q", "--allow-empty", "--no-verify", "-m", message);
  return git("rev-parse", "HEAD");
};
const prePush = (localSha: string, remoteSha: string) =>
  spawnSync(".githooks/pre-push", ["origin", "x"], {
    cwd: repo,
    env,
    input: `refs/heads/local ${localSha} refs/heads/local ${remoteSha}\n`,
  }).status;

git("init", "-q");
cpSync(".githooks", join(repo, ".githooks"), { recursive: true });
cpSync("scripts/check-trailers.sh", join(repo, "scripts/check-trailers.sh"));
mkdirSync(bin);
writeFileSync(join(bin, "pnpm"), "#!/bin/sh\nexit 0\n");
chmodSync(join(bin, "pnpm"), 0o755);
git("add", ".");
const main = commit("main\n\nPonytail-Review: no findings");
git("update-ref", "refs/remotes/origin/main", main);
const onRemote = commit("already on the remote, no trailer");
const reviewed = commit("new\n\nPonytail-Review: no findings");

it("does not re-check commits the remote branch already has", () => {
  expect(prePush(reviewed, onRemote)).toBe(0);
});

it("still refuses a pushed commit without a review trailer", () => {
  const unreviewed = commit("new, no trailer");
  expect(prePush(unreviewed, onRemote)).toBe(1);
});
