/**
 * @typedef {{
 *   title: string, intro: string, credit: string,
 *   theme: "sunset" | "polar", layout: "freight" | "ice",
 *   pace: "steady" | "swell" | "rush", rescue: "three" | "two" | "off",
 *   sound: "bells" | "chimes" | "silent", score: "points" | "height"
 * }} Route
 * @typedef {ReturnType<typeof fresh>} Stack
 */

/** @type {{sunset: Route, polar: Route}} */
export const routes = {
  sunset: {
    title: "Dock Drop",
    intro: "Land the cargo on the barge. Keep the widest stack you can.",
    theme: "sunset",
    layout: "freight",
    pace: "steady",
    rescue: "three",
    sound: "bells",
    score: "points",
    credit: "Maestro",
  },
  polar: {
    title: "Ice Run",
    intro: "Catch the drifting ice. Tap when the edges line up.",
    theme: "polar",
    layout: "ice",
    pace: "swell",
    rescue: "two",
    sound: "chimes",
    score: "height",
    credit: "Maestro",
  },
};
/** @satisfies {{[K in Exclude<keyof Route, "title" | "intro" | "credit">]: Route[K][]}} */
export const options = {
  theme: ["sunset", "polar"],
  layout: ["freight", "ice"],
  pace: ["steady", "swell", "rush"],
  rescue: ["three", "two", "off"],
  sound: ["bells", "chimes", "silent"],
  score: ["points", "height"],
};
/** @param {unknown} raw @returns {Route} */
export function validate(raw) {
  if (
    typeof raw !== "object" ||
    raw === null ||
    Object.keys(raw).sort().join() != Object.keys(routes.sunset).sort().join()
  )
    throw Error("Check the fields in your route.");
  const fields = /** @type {Record<string, unknown>} */ (raw);
  for (const [k, list] of Object.entries(options))
    if (!list.some((value) => value === fields[k]))
      throw Error("Check your " + k + " choice.");
  for (const [k, max] of Object.entries({
    title: 24,
    intro: 120,
    credit: 28,
  })) {
    const v = fields[k];
    if (
      typeof v !== "string" ||
      !v.trim() ||
      v.length > max ||
      /[\x00-\x1f\x7f]/.test(v)
    )
      throw Error("Check the " + k + " text.");
  }
  // Copy only the validated fields in the canonical route order.
  return /** @type {Route} */ (
    Object.fromEntries(Object.keys(routes.sunset).map((k) => [k, fields[k]]))
  );
}
/** @param {unknown} raw */
export function readSpec(raw) {
  if (
    typeof raw !== "object" ||
    raw === null ||
    Object.keys(raw).sort().join() !== "app,settings,version" ||
    !("settings" in raw && "version" in raw && "app" in raw) ||
    raw.version !== 1 ||
    raw.app !== "dock-drop"
  )
    throw Error("Choose a Dock Drop version 1 file.");
  return validate(raw.settings);
}
/** @param {Route} settings */
export const spec = (settings) => ({
  version: 1,
  app: "dock-drop",
  settings: validate(settings),
});
export const fresh = () => ({
  x: 0,
  w: 168,
  height: 0,
  points: 0,
  combo: 0,
  perfect: 0,
  over: false,
});
/** @param {Stack} s @param {number} t @param {Route["pace"]} pace */
export function position(s, t, pace) {
  const reach = 181 - s.w / 2;
  const seconds =
    [1.5, 1.24, 1.04][options.pace.indexOf(pace)] /
    (1 + Math.min(1.35, s.height * 0.036));
  const phase = (t / seconds) % 2;
  let u = 1 - Math.abs(1 - phase);
  if (pace === "swell") u -= Math.sin(u * 2 * Math.PI) * 0.09;
  return (s.height % 2 ? -1 : 1) * reach * (2 * u - 1);
}
/** @param {Stack} s @param {number} x @param {Route["rescue"]} rule */
export function place(s, x, rule) {
  if (s.over || !Number.isFinite(x)) throw Error("Start a fresh load.");
  const distance = Math.abs(x - s.x);
  if (distance >= s.w) return { ...s, over: true };
  const exact = distance <= Math.min(10, s.w * 0.25);
  const combo = exact ? s.combo + 1 : 0;
  const every = { two: 2, three: 3, off: Infinity }[rule];
  const w = exact
    ? Math.min(168, s.w + (combo % every === 0 ? 24 : 0))
    : s.w - distance;
  const center = exact ? s.x : (x + s.x) / 2;
  return {
    w,
    x: Math.min(181 - w / 2, Math.max(w / 2 - 181, center)),
    height: s.height + 1,
    points: s.points + (exact ? 20 + Math.min(10, combo) * 5 : 10),
    combo,
    perfect: s.perfect + Number(exact),
    over: false,
  };
}
/** @param {Stack} s @param {Route} config */
export function result(s, config) {
  const n = Math.min(10, s.perfect);
  const maximum =
    10 * (s.height - s.perfect) +
    20 * n +
    (5 * n * (n + 1)) / 2 +
    70 * (s.perfect - n);
  if (
    s.over !== true ||
    ![s.height, s.points, s.perfect].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    ) ||
    s.perfect > s.height ||
    s.points % 5 !== 0 ||
    s.points < s.height * 10 + 15 * s.perfect ||
    s.points > maximum
  )
    throw Error("Invalid result.");
  return Object.freeze({
    version: 1,
    app: "dock-drop",
    type: "finished",
    height: s.height,
    points: s.points,
    perfect: s.perfect,
    settings: Object.freeze(validate(config)),
  });
}
