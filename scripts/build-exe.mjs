#!/usr/bin/env node
// Builds the desktop app: dist/LastZSimulator.exe, for 32-bit Windows (x86),
// which also runs on 64-bit Windows. Needs Go (https://go.dev/dl/).
//
// Copies the app (index.html, src/, assets/) into desktop/web, where the Go
// program embeds it, runs the Go tests and builds. With --host it also builds
// dist/lastz-simulator for this computer, to try it out here.
//
// Usage: node scripts/build-exe.mjs [--host]

import { cpSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DESKTOP = join(ROOT, "desktop");
const WEB = join(DESKTOP, "web");
const DIST = join(ROOT, "dist");

rmSync(WEB, { recursive: true, force: true });
mkdirSync(WEB, { recursive: true });
cpSync(join(ROOT, "index.html"), join(WEB, "index.html"));
for (const dir of ["src", "assets"]) cpSync(join(ROOT, dir), join(WEB, dir), { recursive: true });

const git = (...args) => { try { return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim(); } catch { return ""; } };
const commit = git("rev-parse", "--short", "HEAD");
const dirty = git("status", "--porcelain") ? "+changes" : "";
const version = `${new Date().toISOString().slice(0, 10)}${commit ? `-${commit}${dirty}` : ""}`;

const go = (args, env = {}) => execFileSync("go", args, { cwd: DESKTOP, stdio: "inherit", env: { ...process.env, CGO_ENABLED: "0", ...env } });
go(["vet", "./..."]);
go(["test", "./..."]);
const build = (out, env) => go(["build", "-trimpath", "-ldflags", `-s -w -X main.version=${version}`, "-o", join(DIST, out), "."], env);
build("LastZSimulator.exe", { GOOS: "windows", GOARCH: "386" });
console.log(`built dist/LastZSimulator.exe (version ${version})`);
if (process.argv.includes("--host")) {
  build("lastz-simulator", {});
  console.log("built dist/lastz-simulator for this computer");
}
