import preset from "./default.js";
import {
  routes,
  options,
  fresh,
  position,
  place,
  result,
  spec,
  readSpec,
  validate,
} from "./engine.js";
import { scenery, boat, cargo, rig, poster } from "./art.js";
/** @typedef {import("./engine.js").Route} Route */

/** @template {HTMLElement} T @param {string} selector @param {new () => T} kind */
function required(selector, kind) {
  const el = document.querySelector(selector);
  if (!(el instanceof kind)) throw Error("Check the markup for " + selector);
  return el;
}
/** @param {string} selector */
const $ = (selector) => required(selector, HTMLElement);
/** @param {HTMLCanvasElement} surface */
function context(surface) {
  const c = surface.getContext("2d");
  if (!c) throw Error("This game needs a 2D canvas.");
  return c;
}
const audioButton = required("#audio", HTMLButtonElement);
const pauseButton = required("#pause", HTMLButtonElement);
const panel = required("#panel", HTMLDialogElement);
const editor = required("#editor", HTMLDialogElement);
const guide = required("#guide", HTMLDialogElement);
const navigation = required("#app-navigation", HTMLDialogElement);
const fileInput = required("#file", HTMLInputElement);
const routeForm = required("form", HTMLFormElement);
const canvas = required("canvas", HTMLCanvasElement),
  ctx = context(canvas),
  back = document.createElement("canvas");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
/** @param {string} k */
const get = (k) => {
  try {
    return localStorage.getItem("dock:" + k);
  } catch {
    return null;
  }
};
/** @param {string} k @param {string | number} v */
function set(k, v) {
  try {
    localStorage.setItem("dock:" + k, String(v));
  } catch {}
}
/** @type {{x: number, w: number}[]} */
let stack = [];
/** @type {{x: number, y: number, v: number, w: number, i: number, age: number} | null} */
let cut = null;
/** @type {AudioContext | undefined} */
let audio;
/** @type {"home" | "play" | "pause" | "end"} */
let mode = "home";
let cfg = routes.sunset,
  state = fresh(),
  now = 0,
  t = 0,
  flight = 0,
  hold = 0,
  previous = 0,
  comboTime = 0,
  top = 0,
  scale = 1,
  sw = 0,
  sh = 0,
  frame = 0,
  muted = get("audio") !== "on";
/** @param {string} s @param {boolean} b */
const show = (s, b) => ($(s).hidden = !b);
/** @param {string} s @param {string | number} v */
const text = (s, v) => ($(s).textContent = String(v));
const metric = () => (cfg.score === "height" ? "height" : "points");
const scoreKey = () => [cfg.pace, cfg.rescue, cfg.score].join("/");
/** @param {number[]} notes */
function sound(notes, miss = false) {
  if (muted || cfg.sound === "silent") return;
  try {
    const ac = (audio ??= new AudioContext());
    if (ac.state === "suspended") ac.resume();
    notes.forEach((hz, i) => {
      const osc = ac.createOscillator(),
        g = ac.createGain(),
        at = ac.currentTime + 0.066 * i;
      osc.type = cfg.sound === "chimes" ? "sine" : "triangle";
      osc.frequency.value = hz;
      if (miss) osc.frequency.exponentialRampToValueAtTime(65, at + 0.22);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.14, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.33);
      osc.connect(g).connect(ac.destination);
      osc.start(at);
      osc.stop(at + 0.35);
    });
  } catch {
    muted = true;
    audioLabel();
  }
}
function audioLabel() {
  text(
    "#audio",
    cfg.sound === "silent" ? "Silent" : muted ? "Sound off" : "Sound on",
  );
  audioButton.disabled = cfg.sound === "silent";
  audioButton.setAttribute(
    "aria-pressed",
    String(!muted && cfg.sound !== "silent"),
  );
}
audioButton.onclick = () => {
  muted = !muted;
  set("audio", muted ? "off" : "on");
  audioLabel();
  sound([392, 587]);
};
function resize() {
  sw = canvas.clientWidth;
  sh = canvas.clientHeight;
  let d = Math.min(2, devicePixelRatio || 1);
  canvas.width = back.width = Math.round(sw * d);
  canvas.height = back.height = Math.round(sh * d);
  const bc = context(back);
  bc.scale(d, d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  scenery(bc, sw, sh, cfg.theme === "polar");
  const wide = innerHeight <= 510 && innerWidth > innerHeight;
  scale = Math.min(
    (wide ? sw * 0.38 : sw) / 390,
    sh / (wide ? 345 : 545),
    1.65,
  );
  top = wide
    ? sh * 0.64
    : Math.min(sh * 0.67, sh - $("#dock").offsetHeight - 35);
  draw();
}
new ResizeObserver(resize).observe($("#field"));
function draw() {
  if (!sw || !sh) return;
  const home = mode === "home";
  ctx.drawImage(back, 0, 0, sw, sh);
  ctx.save();
  ctx.translate(sw / 2, top);
  ctx.scale(scale, scale);
  const ice = cfg.layout === "ice";
  const count = home ? 3 : state.height;
  const lift = home ? 0 : Math.max(0, count - 3) * 28;
  const landing = -Math.min(count, 3) * 28;
  const sway = home && !reduced.matches ? Math.sin(now * 1.25) * 0.8 : 0;
  ctx.translate(0, sway);
  if (count < 6) boat(ctx, lift);
  if (count === 0) {
    ctx.fillStyle = "#11234a";
    ctx.fillRect(-84, 0, 168, 7);
    ctx.fillStyle = "#ffdc42";
    for (let i = -82; i < 84; i += 12) ctx.fillRect(i, 1, 7, 5);
  }
  if (home) {
    for (let i = 0; i < 3; i++) cargo(ctx, 0, -i * 28, 200 - i * 16, i, ice);
  } else
    for (let i = Math.max(0, count - 8); i < stack.length; i++)
      cargo(ctx, stack[i].x, lift - i * 28, stack[i].w, i, ice);
  if (cut && cut.age < 0.68 && !reduced.matches) {
    ctx.save();
    ctx.translate(cut.x + cut.v * cut.age, cut.y + 740 * cut.age ** 2);
    ctx.rotate(cut.v * 0.034 * cut.age);
    cargo(ctx, 0, 0, cut.w, cut.i, ice);
    ctx.restore();
  }
  if (!state.over) {
    const x = home
      ? -34 + (reduced.matches ? 0 : Math.sin(now * 0.9) * 34)
      : position(state, t, cfg.pace);
    const raised = home ? 36 : 70;
    const y = landing - raised * (flight ? 1 - flight ** 2 : 1);
    if (!home) {
      ctx.fillStyle = "#fff6";
      ctx.fillRect(state.x - state.w / 2, landing - 2, state.w, 3);
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = "#fffb";
      for (const edge of [-1, 1]) {
        let left = state.x + (edge * state.w) / 2;
        ctx.beginPath();
        ctx.moveTo(left, landing - 4);
        ctx.lineTo(left, landing - raised);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    cargo(ctx, x, y, state.w, count, ice);
    if (!flight) rig(ctx, x, y, state.w);
  }
  ctx.restore();
}
const loads = () => state.height + (state.height === 1 ? " load" : " loads");
function update() {
  text("#metric", metric() === "height" ? "Loads" : "Points");
  text("#count", state[metric()]);
  text(
    "#other",
    (metric() === "height" ? state.points + " points" : loads()) +
      " · " +
      state.perfect +
      " perfect",
  );
}
let missHint = "";
function land() {
  const x = position(state, t, cfg.pace),
    next = place(state, x, cfg.rescue);
  flight = 0;
  const sign = Math.sign(x - state.x);
  if (next.over || !next.combo)
    cut = {
      x: next.over ? x : x + (sign * next.w) / 2,
      y: -Math.min(state.height, 3) * 28,
      v: sign * 121,
      w: next.over ? state.w : state.w - next.w,
      i: state.height,
      age: 0,
    };
  if (next.over) {
    const side = sign > 0 ? "right" : "left";
    missHint =
      Math.abs(x - state.x) - state.w < 6
        ? "Just off the " + side + " edge. Aim for the centre."
        : "Too far " + side + ". Drop while the cargo overlaps the stack.";
    state = next;
    sound([310], true);
    hold = 0.48;
    return;
  }
  text(
    "#announce",
    next.w > state.w
      ? "Perfect · repaired!"
      : next.combo
        ? "Perfect × " + next.combo
        : Math.max(1, Math.round((next.w / fresh().w) * 100)) + "% width left",
  );
  comboTime = 0.72;
  if (next.combo) {
    const pitch = 392 * 2 ** (Math.min(12, next.combo) / 12);
    sound([pitch, pitch * 1.5, pitch * 2]);
  } else sound([160, 220]);
  state = next;
  stack.push({ w: state.w, x: state.x });
  t = 0;
  hold = 0.1;
  update();
}
/** @param {number} ms */
function loop(ms) {
  const dt = Math.min(0.065, (ms - previous) / 1000);
  previous = ms;
  now += dt;
  if (mode === "play") {
    if (cut) cut.age += dt;
    if (comboTime > 0 && (comboTime -= dt) <= 0) text("#announce", "");
    if (hold > 0) {
      hold -= dt;
      if (hold <= 0 && state.over) finish();
    } else if (flight) {
      flight += dt / 0.15;
      if (flight >= 1) land();
    } else if (!state.over) t += dt;
  }
  draw();
  if (mode === "play" || (mode === "home" && !reduced.matches))
    frame = requestAnimationFrame(loop);
}
function run() {
  cancelAnimationFrame(frame);
  previous = performance.now();
  frame = requestAnimationFrame(loop);
}
/** @param {Route} config */
function home(config) {
  if (panel.open) panel.close();
  cfg = validate(config);
  document.title = cfg.title + " · " + cfg.credit;
  mode = "home";
  state = fresh();
  cut = null;
  flight = hold = 0;
  show("#home", true);
  show("#hud", false);
  show("#routes", true);
  show("#under", true);
  for (const [k, route] of Object.entries(routes))
    $("#" + k).setAttribute(
      "aria-pressed",
      String(JSON.stringify(cfg) === JSON.stringify(route)),
    );
  text("h1", cfg.title);
  text("#intro", cfg.intro);
  text("#best", "Best " + (Number(get(scoreKey())) || 0));
  text("#drop", "Start stacking");
  text("#announce", "");
  $("h1").style.fontSize =
    cfg.title.length > 10 ? "clamp(20px,min(6vw,6vh),48px)" : "";
  show("#pause", false);
  show("#apps", true);
  pauseButton.disabled = true;
  audioLabel();
  resize();
  run();
}
function start() {
  if (panel.open) panel.close();
  state = fresh();
  stack = [];
  t = 0;
  flight = hold = 0;
  cut = null;
  mode = "play";
  show("#home", false);
  show("#hud", true);
  show("#routes", false);
  show("#under", false);
  text("#drop", "Drop");
  text("#announce", "");
  show("#apps", false);
  show("#pause", true);
  pauseButton.disabled = false;
  sound([330, 494]);
  update();
  resize();
  run();
}
function drop() {
  if (mode !== "play" || flight || hold > 0 || state.over) return;
  flight = 0.001;
  if (reduced.matches) land();
  draw();
}
function pause() {
  if (mode !== "play") return;
  if (state.over) return finish();
  mode = "pause";
  cancelAnimationFrame(frame);
  text("#panel h2", "Paused");
  const interval = cfg.rescue === "two" ? 2 : 3;
  const needed = interval - (state.combo % interval);
  const width = Math.max(1, Math.round((state.w / fresh().w) * 100));
  const repair =
    cfg.rescue === "off" || state.w >= fresh().w
      ? ""
      : " · " +
        needed +
        (needed === 1 ? " perfect landing" : " perfect landings in a row") +
        " to repair";
  text("#summary", loads() + " · " + width + "% width left" + repair);
  text("#resume", "Resume");
  show("#share", false);
  text("#feedback", "");
  panel.showModal();
}
function resume() {
  if (mode === "end") return start();
  panel.close();
  mode = "play";
  run();
}
function finish() {
  if (mode !== "play") return;
  mode = "end";
  const prior = Number(get(scoreKey())) || 0;
  if (state[metric()] > prior) set(scoreKey(), state[metric()]);
  text(
    "#panel h2",
    state[metric()] > prior
      ? "New best!"
      : state.height
        ? "Cargo overboard!"
        : "Just missed!",
  );
  text(
    "#summary",
    loads() + " · " + state.points + " points · " + state.perfect + " perfect",
  );
  text("#resume", "Stack again");
  text("#feedback", missHint);
  show("#share", true);
  panel.showModal();
  window.dispatchEvent(
    new CustomEvent("dock-drop:result", { detail: result(state, cfg) }),
  );
}
$("#field").onpointerdown = (e) => {
  if (
    e.button === 0 &&
    e.isPrimary &&
    e.target instanceof Element &&
    !e.target.closest("button")
  )
    drop();
};
$("#drop").onclick = () => (mode === "home" ? start() : drop());
pauseButton.onclick = pause;
$("#resume").onclick = resume;
$("#menu").onclick = () => home(cfg);
panel.oncancel = (/** @type {Event} */ e) => {
  e.preventDefault();
  if (mode === "pause") resume();
  else home(cfg);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
window.addEventListener("blur", pause);
// The menu belongs to the start screen. Keep its keyboard shortcut out of play.
window.addEventListener(
  "keydown",
  (e) => {
    if (
      mode !== "home" &&
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "k"
    )
      e.stopPropagation();
  },
  true,
);
document.onkeydown = (e) => {
  if (navigation.open) return;
  if (e.altKey || e.ctrlKey || e.metaKey || editor.open || guide.open) return;
  if (e.code === "KeyP") {
    if (!e.repeat) {
      if (mode === "pause") resume();
      else pause();
    }
    return;
  }
  if (e.code === "Space" && mode === "home" && e.target === document.body) {
    e.preventDefault();
    if (!e.repeat) start();
    return;
  }
  if (
    e.code === "Space" &&
    mode === "play" &&
    e.target instanceof Element &&
    !e.target.closest("button:not(#drop),a")
  ) {
    e.preventDefault();
    if (!e.repeat) drop();
  }
};
for (const [k, route] of Object.entries(routes))
  $("#" + k).onclick = () => home(route);
$("#help").onclick = () => {
  text(
    "#rule",
    cfg.rescue === "off"
      ? "Perfect fits protect your width."
      : "Land " +
          cfg.rescue +
          " perfect fits in a row to restore some lost width.",
  );
  guide.showModal();
};
$("#guide button").onclick = () => guide.close();
/** @param {Blob} blob @param {string} name */
function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$("#card").onclick = () => {
  const out = document.createElement("canvas");
  out.width = 1200;
  out.height = 630;
  poster(context(out), cfg, loads() + " · " + state.points + " pts");
  out.toBlob((blob) => {
    if (blob) save(blob, "dock-drop.png");
  });
};
$("#copy").onclick = async () => {
  const u = new URL(location.pathname, location.origin);
  u.hash = encodeURIComponent(JSON.stringify(spec(cfg)));
  try {
    await navigator.clipboard.writeText(u.href);
    text("#feedback", "Challenge copied. Everyone starts at zero.");
  } catch {
    text("#feedback", u.href);
  }
};

for (const [k, list] of Object.entries(options)) {
  const l = document.createElement("label");
  l.textContent =
    {
      layout: "Load",
      pace: "Motion",
      score: "Main score",
      rescue: "Repair streak",
      theme: "Harbour",
      sound: "Sound",
    }[k] ?? k;
  const sel = document.createElement("select");
  sel.name = k;
  for (const v of list) sel.add(new Option(v[0].toUpperCase() + v.slice(1), v));
  l.append(sel);
  $("#choices").append(l);
}
/** @param {Route} data */
const fill = (data) => {
  for (const [k, v] of Object.entries(data)) {
    const field = routeForm.elements.namedItem(k);
    if (
      field instanceof HTMLInputElement ||
      field instanceof HTMLSelectElement ||
      field instanceof HTMLTextAreaElement
    )
      field.value = v;
  }
};
$("#remix").onclick = () => {
  fill(cfg);
  text("#error", "");
  editor.showModal();
};
$("#cancel").onclick = () => editor.close();
/** @param {(config: Route) => void} cb */
function useForm(cb) {
  try {
    cb(validate(Object.fromEntries(new FormData(routeForm))));
  } catch (e) {
    text("#error", e instanceof Error ? e.message : String(e));
  }
}
routeForm.onsubmit = (/** @type {SubmitEvent} */ e) => {
  e.preventDefault();
  useForm((config) => {
    editor.close();
    home(config);
  });
};
$("#export").onclick = () =>
  useForm((config) =>
    save(
      new Blob([JSON.stringify(spec(config), null, 2)], {
        type: "application/json",
      }),
      "dock-drop.json",
    ),
  );
$("#import").onclick = () => fileInput.click();
fileInput.onchange = async () => {
  const f = fileInput.files?.[0];
  if (!f) return;
  fileInput.value = "";
  try {
    if (f.size > 4096) throw Error();
    fill(readSpec(JSON.parse(await f.text())));
    text("#error", "Route loaded. Choose Play this remix.");
  } catch {
    text(
      "#error",
      "Choose a valid Dock Drop route file. Your settings are unchanged.",
    );
  }
};
function load() {
  try {
    const hash = location.hash.slice(1);
    if (hash.length > 4096) throw Error();
    home(
      hash === "polar"
        ? routes.polar
        : hash
          ? readSpec(JSON.parse(decodeURIComponent(hash)))
          : (preset ?? routes.sunset),
    );
  } catch {
    home(routes.sunset);
    text(
      "#intro",
      "This route could not load. Try Sunset port or Polar night.",
    );
  }
}
load();
window.addEventListener("hashchange", () => {
  for (const dialog of document.querySelectorAll("dialog[open]"))
    if (dialog instanceof HTMLDialogElement) dialog.close();
  load();
});
