import test from "node:test";
import assert from "node:assert/strict";
import {
  fresh,
  options,
  place,
  position,
  readSpec,
  result,
  routes,
  spec,
  validate,
} from "../public/engine.js";

test("fresh loads are independent and scoring never edits the prior load", () => {
  const start = Object.freeze(fresh());
  assert.notStrictEqual(start, fresh());
  assert.deepEqual(start, {
    x: 0,
    w: 168,
    height: 0,
    points: 0,
    combo: 0,
    perfect: 0,
    over: false,
  });
  assert.deepEqual(place(start, 10, "three"), {
    x: 0,
    w: 168,
    height: 1,
    points: 25,
    combo: 1,
    perfect: 1,
    over: false,
  });
  assert.deepEqual(fresh(), start);
});

test("partial landings retain precisely the overlap on either side", () => {
  for (const sign of [-1, 1]) {
    const first = place(fresh(), sign * 64, "off");
    assert.deepEqual(first, {
      x: sign * 32,
      w: 104,
      height: 1,
      points: 10,
      combo: 0,
      perfect: 0,
      over: false,
    });
    const next = place(first, -sign * 40, "off");
    assert.equal(next.w, 32);
    assert.equal(next.x, -sign * 4);
    // With only 32 units left, the perfect window shrinks to eight.
    assert.equal(place(next, next.x + sign * 8, "off").perfect, 1);
    assert.equal(place(next, next.x + sign * 9, "off").w, 23);
  }
});

test("a touching edge or complete miss ends play without adding score", () => {
  const before = place(fresh(), 80, "two");
  for (const distance of [-100, -88, 88, 100]) {
    const end = place(before, before.x + distance, "two");
    assert.deepEqual(end, { ...before, over: true });
    assert.throws(() => place(end, end.x, "two"));
  }
  assert.equal(place(before, before.x + 87.5, "two").w, 0.5);
  for (const x of [NaN, Infinity, -Infinity, null, "12"]) {
    assert.throws(() => place(before, x, "two"));
  }
});

test("repairs use consecutive perfect fits, cap width and respect disabled repairs", () => {
  for (const [rule, cadence] of [
    ["two", 2],
    ["three", 3],
    ["off", Infinity],
  ]) {
    let state = place(fresh(), -72, rule);
    state = place(state, state.x, rule);
    state = place(state, state.x + 24, rule);
    assert.equal(state.combo, 0);
    assert.equal(state.perfect, 1);
    assert.equal(state.w, 72);
    for (let index = 1; index <= 16; index++) {
      state = place(state, state.x, rule);
      assert.equal(
        state.w,
        Math.min(168, 72 + 24 * Math.floor(index / cadence)),
      );
      assert.equal(state.perfect, index + 1);
      assert.equal(state.combo, index);
    }
  }
});

test("repair near either wall keeps the cargo in the playfield", () => {
  for (const sign of [-1, 1]) {
    // An eight-unit stack at the outer edge of the field.
    const thin = { ...fresh(), w: 8, x: sign * 177, combo: 1 };
    const repaired = place(thin, thin.x, "two");
    assert.equal(repaired.w, 32);
    assert.equal(repaired.x, sign * 165);
  }
});

test("perfect bonuses cap at 70 per load and restart after a cut", () => {
  let state = fresh();
  for (const reward of [25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 70, 70]) {
    const next = place(state, state.x, "off");
    assert.equal(next.points - state.points, reward);
    state = next;
  }
  const cut = place(state, 11, "off");
  assert.equal(cut.points, state.points + 10);
  assert.equal(place(cut, cut.x, "off").points, cut.points + 25);
});

test("motion alternates direction, accelerates to a cap and stays inside the dock", () => {
  for (const [pace, seconds] of [
    ["steady", 1.5],
    ["swell", 1.24],
    ["rush", 1.04],
  ]) {
    assert.equal(position(fresh(), 0, pace), -97);
    assert.equal(position(fresh(), seconds, pace), 97);
    assert.equal(position(fresh(), 2 * seconds, pace), -97);
    assert.ok(Math.abs(position(fresh(), seconds / 2, pace)) < 1e-9);
    assert.equal(position({ ...fresh(), height: 1 }, 0, pace), 97);
    assert.ok(position({ ...fresh(), height: 2 }, seconds / 2, pace) > 0);
    for (let tick = 0; tick < 300; tick++) {
      const high = { ...fresh(), w: 11, height: 40 };
      const x = position(high, tick / 31, pace);
      assert.ok(Math.abs(x) + high.w / 2 <= 181);
      assert.equal(x, position({ ...high, height: 400 }, tick / 31, pace));
    }
  }
});

test("both routes and every menu choice survive file and challenge serialization", () => {
  for (const route of Object.values(routes)) {
    for (const [key, values] of Object.entries(options)) {
      for (const value of values) {
        const settings = { ...route, [key]: value };
        const file = spec(settings);
        assert.deepEqual(file, { version: 1, app: "dock-drop", settings });
        assert.notStrictEqual(file.settings, settings);
        const hash = encodeURIComponent(JSON.stringify(file));
        assert.ok(hash.length <= 4096);
        const loaded = readSpec(JSON.parse(decodeURIComponent(hash)));
        assert.deepEqual(loaded, settings);
        assert.notStrictEqual(readSpec(file), file.settings);
      }
    }
  }
});

test("unknown route choices, incomplete data and injected state never load", () => {
  const file = spec(routes.sunset);
  for (const invalid of [
    null,
    [],
    {},
    { ...file, app: "another" },
    { ...file, version: "1" },
    { ...file, version: 2 },
    { ...file, settings: null },
  ]) {
    assert.throws(() => readSpec(invalid));
  }
  for (const key of Object.keys(routes.sunset)) {
    const settings = { ...routes.sunset };
    delete settings[key];
    assert.throws(() => validate(settings));
  }
  for (const key of [
    ...Object.keys(options),
    "points",
    "height",
    "url",
    "__proto__",
  ]) {
    const settings = { ...routes.sunset, [key]: "not-an-option" };
    assert.throws(() => spec(settings));
    assert.throws(() => readSpec({ ...file, settings }));
  }
});

test("custom text respects exact field limits and keeps Unicode intact", () => {
  for (const [field, max] of [
    ["title", 24],
    ["intro", 120],
    ["credit", 28],
  ]) {
    const valid = { ...routes.polar, [field]: "船".repeat(max) };
    assert.deepEqual(readSpec(spec(valid)), valid);
    for (const value of [
      null,
      123,
      [],
      " ",
      "a\nb",
      "a\0b",
      "a\x7fb",
      "x".repeat(max + 1),
    ]) {
      assert.throws(() => validate({ ...valid, [field]: value }));
    }
  }
});

test("a finished result is a frozen snapshot, separate from the replayable route", () => {
  const settings = { ...routes.polar };
  const landed = place(place(fresh(), 64, "two"), 32, "two");
  const end = place(landed, -100, "two");
  const published = result(end, settings);
  assert.deepEqual(published, {
    version: 1,
    app: "dock-drop",
    type: "finished",
    height: 2,
    points: 35,
    perfect: 1,
    settings: routes.polar,
  });
  settings.title = "Another route";
  assert.equal(published.settings.title, routes.polar.title);
  assert.throws(() => {
    published.settings.pace = "rush";
  }, TypeError);
  assert.throws(() => {
    published.points = 999;
  }, TypeError);
  assert.deepEqual(readSpec(spec(published.settings)), routes.polar);
});

test("unfinished, malformed and out-of-range scores cannot produce results", () => {
  const end = { ...fresh(), over: true, height: 1, points: 25, perfect: 1 };
  for (const patch of [
    { over: false },
    { height: -1 },
    { perfect: -1 },
    { perfect: 2 },
    { points: 9 },
    { points: 71 },
    { points: 25.5 },
    { points: NaN },
    { height: "1" },
    { height: Infinity },
    { points: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    assert.throws(() => result({ ...end, ...patch }, routes.sunset));
  }
  assert.throws(() => result(end, { ...routes.sunset, score: "cash" }));
});

test("a route importer rejects result envelopes and extra fields", () => {
  const file = spec(routes.sunset);
  assert.throws(() => readSpec({ ...file, points: 100 }));
  assert.throws(() => readSpec({ ...file, type: "finished" }));
  const end = place(place(fresh(), 80, "off"), -60, "off");
  assert.throws(() => readSpec(result(end, routes.sunset)));
});

test("result bounds account for streak costs, discrete points and strict completion", () => {
  const end = { ...fresh(), over: true, height: 1, points: 25, perfect: 1 };
  for (const patch of [
    { over: "false" },
    { over: 1 },
    { points: 10 },
    { points: 30 },
    { points: 70, perfect: 0 },
    { height: 3, points: 61, perfect: 2 },
    { height: 3, points: 70, perfect: 2 },
    { height: 12, points: 620, perfect: 12 },
  ]) {
    assert.throws(() => result({ ...end, ...patch }, routes.polar));
  }
  let stack = fresh();
  for (let i = 0; i < 12; i++) stack = place(stack, 0, "two");
  stack = place(stack, 80, "two");
  stack = place(stack, -60, "two");
  assert.equal(result(stack, routes.polar).points, 625);
});

test("valid runs with interrupted streaks publish the engine's exact totals", () => {
  for (const rescue of options.rescue) {
    for (let mask = 0; mask < 256; mask++) {
      let stack = fresh();
      for (let i = 0; i < 8; i++) {
        const offset = mask & (1 << i) ? 0 : i % 2 ? -12 : 12;
        stack = place(stack, stack.x + offset, rescue);
      }
      assert.equal(stack.height, 8);
      const end = place(stack, stack.x + stack.w, rescue);
      const score = result(end, { ...routes.sunset, rescue });
      assert.equal(score.points, stack.points);
      assert.equal(score.perfect, stack.perfect);
    }
  }
});
