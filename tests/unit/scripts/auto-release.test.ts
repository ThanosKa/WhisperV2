import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";

const SCRIPT = path.resolve(__dirname, "../../../scripts/auto-release.js");

const Package = z.object({ version: z.string() });

const outsideGit = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

const GIT_ENV = {
  ...outsideGit,
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_SYSTEM: os.devNull,
  GIT_TERMINAL_PROMPT: "0",
};

function git({ cwd, args }: { cwd: string; args: string[] }): string {
  const result = spawnSync("git", args, {
    cwd,
    env: GIT_ENV,
    encoding: "utf8",
  });
  if (result.status !== 0)
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

const writePackage = ({ dir, version }: { dir: string; version: string }) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    `${JSON.stringify({ name: "fixture", version }, null, 4)}\n`,
  );
};

describe("pnpm release", () => {
  let work: string;
  let origin: string;
  let repo: string;

  beforeEach(() => {
    work = fs.mkdtempSync(path.join(os.tmpdir(), "auto-release-"));
    origin = path.join(work, "origin.git");
    repo = path.join(work, "repo");
    fs.mkdirSync(origin);
    git({ cwd: origin, args: ["init", "--bare", "--initial-branch=main"] });

    fs.mkdirSync(path.join(repo, "scripts"), { recursive: true });
    git({ cwd: repo, args: ["init", "--initial-branch=main"] });
    git({ cwd: repo, args: ["config", "user.email", "release@example.test"] });
    git({ cwd: repo, args: ["config", "user.name", "Release Test"] });
    git({ cwd: repo, args: ["config", "commit.gpgsign", "false"] });
    git({ cwd: repo, args: ["remote", "add", "origin", origin] });

    writePackage({ dir: repo, version: "1.0.0" });
    writePackage({ dir: path.join(repo, "whisper_web"), version: "1.0.0" });
    fs.writeFileSync(path.join(repo, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
    fs.copyFileSync(SCRIPT, path.join(repo, "scripts", "auto-release.js"));
    git({ cwd: repo, args: ["add", "."] });
    git({ cwd: repo, args: ["commit", "-m", "Initial commit"] });
    git({ cwd: repo, args: ["push", "--set-upstream", "origin", "main"] });
  });

  afterEach(() => {
    fs.rmSync(work, { recursive: true, force: true });
  });

  test("bumps both package.json files, commits, tags and pushes in a pnpm repo", () => {
    const result = spawnSync(
      "node",
      [path.join(repo, "scripts", "auto-release.js")],
      { cwd: repo, env: GIT_ENV, encoding: "utf8" },
    );

    expect(result.status).toBe(0);
    expect(git({ cwd: repo, args: ["log", "-1", "--format=%s"] })).toBe(
      "Release v1.0.1",
    );
    expect(git({ cwd: repo, args: ["tag", "--list"] })).toBe("v1.0.1");
    expect(git({ cwd: repo, args: ["status", "--porcelain"] })).toBe("");
    expect(git({ cwd: origin, args: ["tag", "--list"] })).toBe("v1.0.1");
    expect(
      git({ cwd: origin, args: ["log", "-1", "--format=%s", "main"] }),
    ).toBe("Release v1.0.1");
    for (const file of ["package.json", "whisper_web/package.json"]) {
      const committed = git({ cwd: repo, args: ["show", `HEAD:${file}`] });
      expect(Package.parse(JSON.parse(committed)).version).toBe("1.0.1");
    }
  });
});
