import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "../scripts/build.mjs";
import { targetFor, checkOutput } from "../scripts/deploy.mjs";
import { routes, spec } from "../public/engine.js";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "dock-build-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test("route import generates only validated settings and bad input keeps the last build", async (t) => {
  const root = fixture(t);
  mkdirSync(root + "/public");
  mkdirSync(root + "/overrides");
  const put = (file, data) => writeFileSync(root + "/" + file, data);
  const read = (file) => readFileSync(root + "/dist/" + file, "utf8");
  put("app.manifest.json", '{"id":"dock-drop"}');
  put("public/index.html", "Hello");
  put("public/default.js", "placeholder");
  build(root, "a");
  assert.equal(read("default.js"), "export default null;\n");
  assert.equal(read("app.manifest.json"), '{"id":"dock-drop"}');
  assert.equal(JSON.parse(read("build.json")).commit, "a");
  const settings = { ...routes.polar, title: 'A "quoted" route' };
  put("overrides/route.json", JSON.stringify(spec(settings)));
  build(root, "b");
  const module = await import(
    "data:text/javascript," + encodeURIComponent(read("default.js"))
  );
  assert.deepEqual(module.default, settings);
  assert(!read("default.js").includes("private"));
  put("public/index.html", "changed");
  for (const bad of [
    "{",
    JSON.stringify({ ...spec(settings), ignored: "private" }),
    " ".repeat(4097),
    JSON.stringify({ ...spec(settings), version: 2 }),
    JSON.stringify({
      ...spec(settings),
      settings: { ...settings, pace: "unknown" },
    }),
  ]) {
    put("overrides/route.json", bad);
    assert.throws(() => build(root, "c"));
    assert.equal(read("index.html"), "Hello");
    assert.equal(JSON.parse(read("build.json")).commit, "b");
  }
  assert.deepEqual(readdirSync(root).sort(), [
    "app.manifest.json",
    "dist",
    "overrides",
    "public",
  ]);
});

test("custom routes require an explicit opt-in and a separate fork account", () => {
  const remote = "git@github.com:loftwah/app-composer-dock-drop.git";
  const env = {
    DOCK_DROP_FORK_ORIGIN: "https://dock.example.workers.dev",
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  };
  assert.throws(() => targetFor(remote, routes.polar, {}));
  assert.throws(() => targetFor(remote, null, env));
  assert.throws(() => targetFor("fork", routes.polar, env));
  const enabled = { ...env, DOCK_DROP_USE_OVERRIDE: "1" };
  assert.equal(targetFor("fork", routes.polar, enabled).name, "dock");
  assert.throws(() =>
    targetFor("fork", routes.polar, {
      ...enabled,
      CLOUDFLARE_ACCOUNT_ID: targetFor(remote, null, {}).accountId,
    }),
  );
});

test("refuse extra Worker code, bindings and preview modes", (t) => {
  const root = fixture(t);
  const dir = root + "/workers/default";
  mkdirSync(dir + "/assets", { recursive: true });
  const target = targetFor(
    "https://github.com/loftwah/app-composer-dock-drop",
    null,
    {},
  );
  const config = {
    producer: { name: "cf", version: "1.4.0" },
    settings: { accountId: target.accountId },
    buildContext: { isPreview: false, mode: "production" },
  };
  const worker = {
    name: target.name,
    compatibilityDate: "2026-12-08",
    assets: { notFoundHandling: "404-page" },
    workersDev: true,
    previewUrls: false,
  };
  const write = () => {
    writeFileSync(root + "/config.json", JSON.stringify(config));
    writeFileSync(dir + "/worker.config.json", JSON.stringify(worker));
  };
  write();
  assert.equal(checkOutput(root, target), dir + "/assets");
  config.producer.version = "1.1.0";
  write();
  assert.throws(() => checkOutput(root, target));
  config.producer.version = "1.4.0";
  config.buildContext.isPreview = true;
  write();
  assert.throws(() => checkOutput(root, target));
  config.buildContext.isPreview = false;
  worker.bindings = [{}];
  write();
  assert.throws(() => checkOutput(root, target));
  delete worker.bindings;
  write();
  writeFileSync(dir + "/index.js", "");
  assert.throws(() => checkOutput(root, target));
});
