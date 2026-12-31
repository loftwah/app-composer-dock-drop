import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { readOverride } from "./build.mjs";

const account = "1003dc1d93af0ebea56b2f1252f89627";
const worker = "composer-dock-drop";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const json = (path) => JSON.parse(readFileSync(path, "utf8"));

export function targetFor(remote, override, env) {
  const official =
    /^(?:git@github\.com:|https:\/\/github\.com\/)loftwah\/app-composer-dock-drop(?:\.git)?$/i.test(
      remote,
    );
  if (official) {
    if (
      override ||
      env.DOCK_DROP_FORK_ORIGIN ||
      (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_ACCOUNT_ID !== account)
    )
      throw Error("Use the reviewed Maestro account and default route.");
    return {
      accountId: account,
      name: worker,
      origin: "https://composer-dock-drop.loftwah.workers.dev",
    };
  }
  const origin = env.DOCK_DROP_FORK_ORIGIN;
  const match = /^https:\/\/([a-z0-9-]+)\.([a-z0-9-]+)\.workers\.dev$/.exec(
    origin,
  );
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  if (
    !match ||
    match[2] === "loftwah" ||
    !/^[a-f0-9]{32}$/.test(accountId) ||
    accountId === account
  )
    throw Error("Set an independent fork origin and account.");
  if (override && env.DOCK_DROP_USE_OVERRIDE !== "1")
    throw Error(
      "Set DOCK_DROP_USE_OVERRIDE=1 to publish the custom route on this fork.",
    );
  return { accountId, name: match[1], origin };
}

export function checkOutput(root, { accountId, name }) {
  assert.deepEqual(json(root + "/config.json"), {
    producer: { name: "cf", version: "1.4.0" },
    settings: { accountId },
    buildContext: { isPreview: false, mode: "production" },
  });
  assert.deepEqual(readdirSync(root + "/workers"), ["default"]);
  const dir = root + "/workers/default";
  assert.deepEqual(readdirSync(dir).sort(), ["assets", "worker.config.json"]);
  assert.deepEqual(json(dir + "/worker.config.json"), {
    name,
    compatibilityDate: "2026-12-08",
    assets: { notFoundHandling: "404-page" },
    workersDev: true,
    previewUrls: false,
  });
  return dir + "/assets";
}

function snapshot(root) {
  const entries = new Map();
  for (const file of readdirSync(root, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (file.isDirectory()) continue;
    assert(file.isFile(), "Expected a regular static asset.");
    const path = file.parentPath + "/" + file.name;
    entries.set(path.slice(root.length), readFileSync(path));
  }
  return entries;
}

async function verify(origin, files) {
  const pending = new Map(files);
  pending.delete("/_headers");
  for (let attempt = 0; attempt < 10 && pending.size; attempt++) {
    if (attempt) await delay(2000);
    await Promise.all(
      [...pending].map(async ([path, bytes]) => {
        const response = await fetch(
          origin + (path === "/index.html" ? "/" : path),
          {
            cache: "no-store",
            redirect: "error",
            signal: AbortSignal.timeout(12000),
          },
        );
        if (
          !response.ok ||
          !bytes.equals(Buffer.from(await response.arrayBuffer()))
        )
          return;
        if (path === "/index.html")
          assert.match(
            response.headers.get("content-security-policy") ?? "",
            /default-src 'self'/,
          );
        pending.delete(path);
      }),
    );
  }
  assert.equal(
    pending.size,
    0,
    "Live assets differ: " + [...pending.keys()].join(", "),
  );
}

async function deploy() {
  const sha = git("rev-parse", "HEAD");
  const route = readOverride(".");
  const target = targetFor(
    git("remote", "get-url", "origin"),
    route,
    process.env,
  );
  function guard() {
    assert.equal(git("branch", "--show-current"), "main");
    assert.equal(git("rev-parse", "HEAD"), sha);
    assert.equal(
      git("status", "--porcelain"),
      "",
      "Release requires clean main.",
    );
    assert.equal(
      git("ls-remote", "--exit-code", "origin", "refs/heads/main").split(
        /\s/,
      )[0],
      sha,
      "Push main first.",
    );
    assert.equal(
      git(
        "ls-files",
        "--others",
        "--ignored",
        "--exclude-standard",
        "--",
        "public",
      ),
      "",
      "Remove ignored public assets before release.",
    );
    assert.deepEqual(readOverride("."), route);
  }
  const run = (...args) =>
    execFileSync("pnpm", args, {
      stdio: "inherit",
      env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: target.accountId },
    });
  guard();
  run("audit", "--audit-level", "low");
  run("check:types");
  run("test");
  run("build");
  assert.equal(json("dist/build.json").commit, sha);
  const files = snapshot("dist");
  assert.equal(
    files.get("/default.js").toString(),
    "export default " + JSON.stringify(route) + ";\n",
  );
  run("exec", "cf", "build", "--mode", "production");
  const check = () =>
    assert.deepEqual(
      snapshot(checkOutput(".cloudflare/output/v1", target)),
      files,
    );
  const command = [
    "exec",
    "cf",
    "deploy",
    "--mode",
    "production",
    "--prebuilt",
    "--no-provision",
  ];
  check();
  run(...command, "--dry-run");
  guard();
  check();
  run(...command, "--message", "Dock Drop " + sha);
  await verify(target.origin, files);
  console.log(
    JSON.stringify({
      origin: target.origin,
      commit: sha,
      verifiedAssets: files.size - 1,
      verifiedAt: new Date().toISOString(),
    }),
  );
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await deploy();
