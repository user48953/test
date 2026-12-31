#!/usr/bin/env node
// Builds the desktop app: dist/LastZSimulator.exe, for 32-bit Windows (x86),
// which also runs on 64-bit Windows, and dist/LastZSimulator-windows-x86.zip
// with it, its read-me and the licenses of the code it includes. Needs Go
// (https://go.dev/dl/), and the internet the first time, for Go's modules.
//
// Copies the app (index.html, src/, assets/) into desktop/web, where the Go
// program embeds it, writes the program's icon and Windows resources, runs the
// Go tests and builds. With --host it also builds dist/lastz-simulator for this
// computer, to try it out here (in the browser: the app window is Windows-only).
//
// Usage: node scripts/build-exe.mjs [--host]

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DESKTOP = join(ROOT, "desktop");
const WEB = join(DESKTOP, "web");
const DIST = join(ROOT, "dist");
const PACKAGE = join(DIST, "LastZSimulator");
const SYSO = join(DESKTOP, "rsrc_windows_386.syso");

rmSync(WEB, { recursive: true, force: true });
mkdirSync(WEB, { recursive: true });
cpSync(join(ROOT, "index.html"), join(WEB, "index.html"));
for (const dir of ["src", "assets"]) cpSync(join(ROOT, dir), join(WEB, dir), { recursive: true });

const git = (...args) => { try { return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim(); } catch { return ""; } };
const commit = git("rev-parse", "--short", "HEAD");
const dirty = git("status", "--porcelain") ? "+changes" : "";
const version = `${new Date().toISOString().slice(0, 10)}${commit ? `-${commit}${dirty}` : ""}`;

const go = (args, env = {}) => execFileSync("go", args, { cwd: DESKTOP, stdio: "inherit", env: { ...process.env, CGO_ENABLED: "0", ...env } });
const goOut = (args, env = {}) => execFileSync("go", args, { cwd: DESKTOP, encoding: "utf8", env: { ...process.env, ...env } });

go(["vet", "./..."]);
go(["vet", "./..."], { GOOS: "windows", GOARCH: "386" });
go(["test", "./..."]);
go(["run", "./cmd/mkres", version, SYSO]); // icon, manifest and version, linked into the .exe
const ldflags = `-s -w -X main.version=${version}`;
const build = (out, env, extra = "") => go(["build", "-trimpath", "-ldflags", `${ldflags}${extra}`, "-o", out, "."], env);
// -H windowsgui: no console window; the app has its own (see desktop/window_windows.go).
build(join(DIST, "LastZSimulator.exe"), { GOOS: "windows", GOARCH: "386" }, " -H windowsgui");
console.log(`built dist/LastZSimulator.exe (version ${version})`);

// The licenses of the code in the .exe: Go, the WebView2 library and loader, and Go's Windows package.
const mods = JSON.parse(`[${goOut(["list", "-deps", "-json=ImportPath,Module", "."], { GOOS: "windows", GOARCH: "386" }).replace(/}\s*{/g, "},{")}]`)
  .map((p) => p.Module).filter((m) => m && !m.Main);
const seen = new Map(mods.map((m) => [m.Path, m]));
const goroot = goOut(["env", "GOROOT"]).trim();
const modDir = (path) => JSON.parse(goOut(["list", "-m", "-json", path])).Dir;
const notices = [["Go (the language's runtime and standard library)", join(goroot, "LICENSE")]];
for (const path of [...seen.keys()].sort()) {
  const dir = modDir(path);
  notices.push([path, ["LICENSE", "LICENSE.md", "LICENSE.txt"].map((f) => join(dir, f)).find((f) => { try { readFileSync(f); return true; } catch { return false; } })]);
  if (path === "github.com/jchv/go-webview2") notices.push(["Microsoft WebView2 SDK (WebView2Loader.dll)", join(dir, "webviewloader/sdk/LICENSE.txt")]);
}
const text = ["Last Z Simulator includes the following software, under these licenses.", ""]
  .concat(notices.flatMap(([name, file]) => [`=== ${name}`, "", readFileSync(file, "utf8").trim(), ""]))
  .join("\r\n").replace(/\r?\n/g, "\r\n");

rmSync(PACKAGE, { recursive: true, force: true });
mkdirSync(PACKAGE, { recursive: true });
cpSync(join(DIST, "LastZSimulator.exe"), join(PACKAGE, "LastZSimulator.exe"));
writeFileSync(join(PACKAGE, "THIRD-PARTY-NOTICES.txt"), text);
writeFileSync(join(PACKAGE, "README.txt"), readFileSync(join(DESKTOP, "README.txt"), "utf8")
  .replace("{version}", version).replace(/\r?\n/g, "\r\n"));
rmSync(join(DIST, "LastZSimulator-windows-x86.zip"), { force: true });
try {
  execFileSync("zip", ["-9", "-X", "-q", "-r", "LastZSimulator-windows-x86.zip", "LastZSimulator"], { cwd: DIST });
  console.log("packed dist/LastZSimulator-windows-x86.zip");
} catch {
  console.log("zip isn't installed: the files to zip are in dist/LastZSimulator/");
}

if (process.argv.includes("--host")) {
  build(join(DIST, "lastz-simulator"), {});
  console.log("built dist/lastz-simulator for this computer");
}
