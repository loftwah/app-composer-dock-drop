import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readSpec } from "../public/engine.js";

export function readOverride(root) {
  const folder = join(root, "overrides");
  if (!existsSync(folder)) return null;
  if (!lstatSync(folder).isDirectory())
    throw Error("Use a local overrides directory.");
  const file = join(folder, "route.json");
  if (!existsSync(file)) return null;
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size > 4096)
    throw Error("Choose a local route file up to 4096 bytes.");
  return readSpec(JSON.parse(readFileSync(file, "utf8")));
}

function copyAssets(source, destination) {
  mkdirSync(destination);
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const from = join(source, entry.name),
      to = join(destination, entry.name);
    if (entry.isDirectory()) copyAssets(from, to);
    else if (entry.isFile()) copyFileSync(from, to);
    else throw Error("Public assets must be regular files or directories.");
  }
}

export function build(root, commit) {
  const settings = readOverride(root);
  const dist = join(root, "dist");
  const tmp = mkdtempSync(join(root, ".dock-build-"));
  const staging = join(tmp, "next"),
    previous = join(tmp, "previous");
  try {
    copyAssets(join(root, "public"), staging);
    const manifest = join(root, "app.manifest.json");
    if (!lstatSync(manifest).isFile())
      throw Error("Expected app.manifest.json");
    JSON.parse(readFileSync(manifest, "utf8"));
    copyFileSync(manifest, join(staging, "app.manifest.json"));
    writeFileSync(
      join(staging, "default.js"),
      "export default " + JSON.stringify(settings) + ";\n",
    );
    writeFileSync(
      join(staging, "build.json"),
      JSON.stringify({
        app: "dock-drop",
        commit,
        sha: commit,
        source: commit,
        processing: "browser-local",
        customRoute: settings !== null,
      }) + "\n",
    );
    if (existsSync(dist)) renameSync(dist, previous);
    try {
      renameSync(staging, dist);
    } catch (error) {
      if (existsSync(previous)) renameSync(previous, dist);
      throw error;
    }
    rmSync(previous, { recursive: true, force: true });
  } finally {
    // Preserve a recoverable copy if restoring an interrupted swap failed.
    if (!existsSync(previous)) rmSync(tmp, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  let commit = "uncommitted";
  try {
    commit = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {}
  build(process.cwd(), commit);
}
