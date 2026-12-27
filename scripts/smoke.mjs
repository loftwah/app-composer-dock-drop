import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { mkdtemp, readFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const base = new URL(process.argv[2] || "http://127.0.0.1:4496/");
const dir = await mkdtemp(join(tmpdir(), "dock-drop-"));
console.log(base.href, dir);
function png(bytes, w, h) {
  assert.equal(bytes.toString("hex", 0, 8), "89504e470d0a1a0a");
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [w, h]);
}
async function smoke(engine, touch) {
  const id = engine.name() + (touch ? "-phone" : "-desktop");
  const browser = await engine.launch();
  try {
    const viewport = touch
      ? { width: 390, height: 844 }
      : { width: 1280, height: 800 };
    const page = await browser.newPage({
      viewport,
      hasTouch: touch,
      isMobile: touch,
    });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const el = (s) => page.locator(s);
    const press = (s) => (touch ? el(s).tap() : el(s).click());
    const label = async (s, expected) =>
      assert.equal(await el(s).textContent(), expected, s);
    const shot = (name) =>
      page.screenshot({ path: join(dir, id + "-" + name + ".png") });
    async function download(selector) {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        press(selector),
      ]);
      const path = join(dir, id + "-" + file.suggestedFilename());
      await copyFile(await file.path(), path);
      return path;
    }
    // Drive the real animation loop in fixed increments, independent of machine speed.
    await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-01-01T00:00:30Z"));
    await page.addInitScript(() => {
      window.results = [];
      addEventListener("dock-drop:result", (e) =>
        window.results.push(e.detail),
      );
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (s) => {
            window.challenge = s;
          },
        },
      });
    });
    await page.goto(base.href);
    await page.clock.runFor(48);
    await label("h1", "Dock Drop");
    assert.match(await page.title(), /Dock Drop.*Maestro/);
    assert.equal(
      await el("header a").getAttribute("href"),
      "https://composer.loftwah.com/games",
    );
    if (!touch) {
      const asset = async (path) => {
        const url = new URL(path, base);
        assert.equal(url.origin, base.origin);
        const response = await page.request.get(url.href);
        assert.equal(response.status(), 200, path);
        return response;
      };
      const manifest = await (
        await asset(await el('link[rel="manifest"]').getAttribute("href"))
      ).json();
      assert.equal(manifest.name, "Dock Drop");
      assert.equal(manifest.display, "standalone");
      assert.equal(manifest.start_url, "/");
      for (const size of [192, 512]) {
        const icon = manifest.icons.find((i) => i.sizes === size + "x" + size);
        assert.ok(icon);
        png(await (await asset(icon.src)).body(), size, size);
      }
      assert.equal(
        await el('meta[property="og:title"]').getAttribute("content"),
        await page.title(),
      );
      const cover = new URL(
        await el('meta[property="og:image"]').getAttribute("content"),
      );
      assert.equal(cover.protocol, "https:");
      if (base.protocol === "https:") assert.equal(cover.origin, base.origin);
      png(await (await asset(cover.pathname)).body(), 1200, 630);
    }
    await shot("home");
    const dialog = el("#app-navigation");
    const search = dialog.locator("input");
    if (touch) await page.setViewportSize({ width: 320, height: 670 });
    await press("#apps");
    assert(await dialog.isVisible());
    assert(
      await dialog.evaluate(
        (d) =>
          d.scrollWidth <= d.clientWidth &&
          d.getBoundingClientRect().right <= innerWidth + 1,
      ),
    );
    await page.screenshot({
      path: join(dir, id + "-apps.png"),
      animations: "disabled",
    });
    for (const [name, href] of [
      ["Spin", "https://spin.loftwah.com/"],
      ["Top Nine", "https://composer.loftwah.com/top-nine"],
      ["Media Studio", "https://composer.loftwah.com/media-studio"],
    ]) {
      await search.fill(name);
      assert(await dialog.locator('a[href="' + href + '"]').isVisible());
    }
    await search.fill("no such app");
    await press("[data-reset-search]");
    await press("[data-close-apps]");
    await page.waitForFunction(
      () => document.activeElement === document.getElementById("apps"),
    );
    await label("#drop", "Start stacking");
    if (touch) await page.setViewportSize(viewport);
    await press("#audio");
    await label("#audio", "Sound on");
    await press("#audio");
    await press("#polar");
    await label("h1", "Ice Run");
    await press("#help");
    await el("#guide").waitFor();
    await press("#guide button");
    await shot("polar");
    await press("#sunset");
    await press("#drop");
    assert(await el("#apps").isHidden());
    await page.keyboard.press("Control+k");
    assert(await dialog.isHidden());
    await page.clock.runFor(752);
    if (touch) await page.touchscreen.tap(195, 360);
    else await page.keyboard.press("Space");
    await page.clock.runFor(304);
    await label("#count", "25");
    await label("#other", "1 load · 1 perfect");
    await shot("perfect");
    if (touch) await press("#pause");
    else await page.keyboard.press("p");
    await label("#panel h2", "Paused");
    await page.clock.runFor(1000);
    await press("#resume");
    await press("#drop");
    await page.clock.runFor(320);
    await label("#count", "35");
    await press("#drop");
    await page.clock.runFor(800);
    await el("#share").waitFor();
    await shot("result");
    const events = await page.evaluate(() => window.results);
    assert.equal(events.length, 1);
    assert.deepEqual(
      [
        events[0].app,
        events[0].type,
        events[0].height,
        events[0].points,
        events[0].perfect,
      ],
      ["dock-drop", "finished", 2, 35, 1],
    );
    png(await readFile(await download("#card")), 1200, 630);
    await press("#copy");
    const challenge = await page.evaluate(() => window.challenge);
    assert.equal(new URL(challenge).origin, base.origin);
    assert.deepEqual(
      JSON.parse(decodeURIComponent(new URL(challenge).hash.slice(1))).settings,
      events[0].settings,
    );
    await press("#resume");
    await label("#count", "0");
    await press("#pause");
    await press("#menu");
    await label("#best", "Best 35");
    await press("#remix");
    await el("[name=title]").fill("Test port");
    await el("[name=score]").selectOption("height");
    await el("[name=sound]").selectOption("silent");
    const route = await download("#export");
    await el("[name=title]").fill("Temporary");
    await el("#file").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await page.waitForFunction(() =>
      document.querySelector("#error").textContent.includes("valid"),
    );
    assert.equal(await el("[name=title]").inputValue(), "Temporary");
    await el("#file").setInputFiles(route);
    await page.waitForFunction(
      () => document.querySelector("[name=title]").value === "Test port",
    );
    await shot("editor");
    await press("#editor .main");
    await label("h1", "Test port");
    await label("#audio", "Silent");
    await press("#drop");
    await label("#metric", "Loads");
    await page.goto(challenge);
    await page.getByRole("heading", { name: "Dock Drop" }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Dock Drop" }).waitFor();
    await label("h1", "Dock Drop");
    await label("#best", "Best 35");
    if (touch) {
      await page.setViewportSize({ width: 844, height: 390 });
      await page.clock.runFor(80);
      await shot("wide");
      await press("#drop");
      await label("#count", "0");
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(new URL("/#polar", base).href);
    await page.getByRole("heading", { name: "Ice Run" }).waitFor();
    await label("h1", "Ice Run");
    await press("#drop");
    await page.clock.runFor(624);
    await press("#drop");
    await label("#count", "1");
    await label("#metric", "Loads");
    await page.goto(new URL("/#invalid", base).href);
    await page.getByText(/could not load/i).waitFor();
    await label("h1", "Dock Drop");
    assert.match(await el("#intro").textContent(), /could not load/i);
    assert.deepEqual(errors, []);
    console.log(id, "gameplay and remix passed");
  } finally {
    await browser.close();
  }
}
for (const engine of [chromium, webkit])
  for (const touch of [false, true]) await smoke(engine, touch);
