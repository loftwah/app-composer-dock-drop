const colors = [
  "#fa5848",
  "#1bafad",
  "#ffbc38",
  "#7365ee",
  "#db3b61",
  "#3485d0",
];
/** @param {CanvasRenderingContext2D} c */
function pen(c) {
  /** @param {number} x @param {number} y @param {number} w @param {number} h @param {string | CanvasGradient} color */
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  /** @param {number} x @param {number} y @param {number} r @param {string | CanvasGradient} color */
  const disk = (x, y, r, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  /** @param {string | CanvasGradient} color @param {...number} v */
  const path = (color, ...v) => {
    c.beginPath();
    c.moveTo(v[0], v[1]);
    for (let j = 2; j < v.length; j += 2) c.lineTo(v[j], v[j + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  /** @param {number} a @param {number} b @param {number} x @param {number} y @param {string | CanvasGradient} color @param {number} w */
  const line = (a, b, x, y, color, w = 2) => {
    c.beginPath();
    c.moveTo(a, b);
    c.lineTo(x, y);
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  };
  return { rect, disk, path, line };
}
/** @param {CanvasRenderingContext2D} c @param {number} w @param {number} h @param {boolean} night */
export function scenery(c, w, h, night) {
  const { rect, disk, path, line } = pen(c);
  let n = 3021;
  const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const sky = c.createLinearGradient(0, 0, 0, h);
  const stops = night
    ? ["#0a1544", "#254698", "#39bea8", "#ffb1c5", "#304692"]
    : ["#332657", "#a3447a", "#ff7968", "#ffd887", "#ad424e"];
  stops.forEach((s, i) => sky.addColorStop(i / 4, s));
  rect(0, 0, w, h, sky);
  let y = h * 0.72;
  const unit = Math.min(w, h);
  const sx = w * 0.5 + unit * 0.18,
    sy = y - unit * 0.19;
  for (let i = 0; i < 160; i++)
    disk(rand() * w, rand() * y, rand() * 1.4, "#fff9");
  if (night) {
    for (let i = 0; i < 160; i++) {
      let xx = (w * i) / 160,
        yy =
          h * (0.33 + 0.075 * Math.sin(i * 0.07) + 0.04 * Math.sin(i * 0.12));
      const g = c.createLinearGradient(0, yy - h * 0.27, 0, yy);
      g.addColorStop(0, "#4ad6ef00");
      g.addColorStop(1, "#61ffc257");
      rect(xx, yy - h * 0.27, w / 160 + 1, h * 0.27, g);
    }
  }
  const r = unit * 0.132;
  for (let i = 6; i; i--) disk(sx, sy, r * (1 + i * 0.22), "#ffe7a010");
  disk(sx, sy, r, night ? "#ddf8fc" : "#fff4ac");
  if (night) {
    disk(sx - r * 0.37, sy - r * 0.25, r * 0.89, "#3472a1");
  }
  for (let i = 0; i < 21; i++) {
    const x = rand() * w,
      top = rand() * y * 0.52 + y * 0.34,
      ww = rand() * unit * 0.18;
    rect(x - ww / 2, top, ww, rand() * 3 + 1, "#fff3e550");
    rect(x - ww / 4, top - 3, ww / 2, 3, "#ffd3bd40");
  }
  for (let l = 0; l < 3; l++) {
    for (let x = -unit * 0.1; x < w + unit * 0.1; x += unit * 0.105) {
      const peak = y - (0.08 + rand() * 0.18 - l * 0.046) * unit;
      path(
        (night
          ? ["#597cb6", "#2f5088", "#233967"]
          : ["#d07483", "#965175", "#613961"])[l],
        x - unit * 0.18,
        y,
        x,
        peak,
        x + unit * 0.17,
        y,
      );
      if (night)
        path(
          "#c7ecff80",
          x - unit * 0.04,
          peak + (y - peak) * 0.22,
          x,
          peak,
          x + unit * 0.045,
          peak + (y - peak) * 0.26,
          x,
          peak + (y - peak) * 0.15,
        );
    }
  }
  const ink = "#232347";
  for (let x = 0; x < w;) {
    const bw = unit * (0.018 + 0.055 * rand()),
      bh = rand() * unit * 0.11;
    rect(x, y - bh, bw, bh, ink);
    for (let i = 4; i < bw - 2; i += 6)
      for (let j = 4; j < bh - 3; j += 8)
        if (rand() > 0.58) rect(x + i, y - j, 3, 3, "#ffcd86");
    x += bw + 1;
  }
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side === 1 ? w * 0.08 : w * 0.92, y);
    c.scale((side * unit) / 480, unit / 480);
    const a = side === 1 ? -152 : -122;
    for (let k = 0; k < 2; k++) {
      line(k * 18, a, k * 18 - 13, 0, ink, 5);
      line(k * 18 - 13, 0, k * 18 + 6, a + 52, ink, 4);
    }
    for (let i = 0; i < 5; i++)
      line(-6, a + 50 + i * 16, 19, a + 66 + i * 16, ink);
    line(-30, a + 40, 115, a - 4, ink, 5);
    line(-30, a + 32, 115, a - 11, ink, 3);
    for (let i = 0; i < 11; i++)
      line(-28 + i * 13, a + 32 - i * 4, -16 + i * 13, a + 36 - i * 4, ink);
    line(0, a - 5, -25, a + 31, ink);
    line(0, a - 5, 85, a - 2, ink);
    line(91, a - 1, 91, a + 36, ink, 1);
    rect(87, a + 34, 8, 6, ink);
    rect(-22, a + 36, 21, 14, ink);
    disk(0, a - 5, 3, "#ff7050");
    c.restore();
  }
  const water = c.createLinearGradient(0, y, 0, h);
  water.addColorStop(0, night ? "#2978a9" : "#9d5076");
  water.addColorStop(0.78, "#161b45");
  water.addColorStop(1, "#101834");
  rect(0, y, w, h - y, water);
  for (let i = 0; i < 370; i++) {
    const v = rand(),
      x = i % 2 ? sx + (rand() - 0.5) * unit * (0.38 - v * 0.3) : w * rand();
    rect(
      x,
      y + (h - y) * v * v,
      3 + rand() * unit * 0.055,
      rand() * 2 + 0.5,
      i % 2 ? (night ? "#8efbfa4d" : "#ffbc6a60") : "#93acde52",
    );
  }
}
/** @param {CanvasRenderingContext2D} c @param {number} x @param {number} y @param {number} width @param {number} i @param {boolean} ice */
export function cargo(c, x, y, width, i, ice) {
  const { rect, line, path } = pen(c),
    w = width,
    l = x - w / 2;
  c.save();
  c.beginPath();
  c.rect(l, y - 28, w, 28);
  c.clip();
  rect(l, y - 28, w, 28, "#192749");
  rect(
    l + 1,
    y - 27,
    w - 2,
    24,
    ice ? ["#65d6f3", "#9690ff", "#accfff"][i % 3] : colors[i % colors.length],
  );
  if (ice) {
    for (let n = 0; n < w; n += 28)
      path("#ecffff66", l + n, y - 26, l + n + 15, y - 3, l + n + 28, y - 25);
    rect(l, y - 27, w, 5, "#f8ffff");
  } else {
    for (let n = 6; n < w - 4; n += 8) {
      rect(l + n, y - 23, 3, 16, "#1d1c4940");
      rect(l + n + 3, y - 23, 1.4, 16, "#fffcda65");
    }
    if (w > 42) {
      rect(l + 8, y - 20, 24, 11, "#fff2cc");
      for (let n = 0; n < 3; n++)
        line(l + 11 + n * 6, y - 12, l + 16 + n * 6, y - 18, "#222952", 3);
    }
  }
  rect(l, y - 27, w, 2, "#ffffeeab");
  rect(l, y - 6, w, 4, "#16143e55");
  for (let n of [l + 1, l + w - 4]) rect(n, y - 26, 3, 22, "#15214466");
  c.restore();
}
/** @param {CanvasRenderingContext2D} c @param {number} y */
export function boat(c, y) {
  const { rect, path, disk } = pen(c);
  path("#101a3b", -124, y, 124, y, 101, y + 36, -106, y + 36);
  path("#df4544", -111, y + 24, 108, y + 24, 100, y + 36, -105, y + 36);
  rect(-124, y, 248, 5, "#ffcc5b");
  rect(-119, y + 5, 238, 2, "#ee793d");
  for (let i = -100; i <= 100; i += 40) {
    disk(i, y + 16, 8, "#354364");
    disk(i, y + 16, 4, "#101735");
  }
}
/** @param {CanvasRenderingContext2D} c @param {number} x @param {number} y @param {number} w */
export function rig(c, x, y, w) {
  const { rect, line } = pen(c);
  for (let side of [-1, 1])
    line(x + side * 6, y - 61, x + side * w * 0.38, y - 31, "#14254b", 2.4);
  rect(x - 9, y - 70, 18, 14, "#202348");
  rect(x - 6, y - 70, 12, 8, "#ffdf42");
  rect(x - w / 2 - 3, y - 34, w + 6, 6, "#242142");
  for (let i = -w / 2; i < w / 2; i += 14)
    line(x + i, y - 29, x + i + 5, y - 34, "#ffda54", 5);
}
/** @param {CanvasRenderingContext2D} c @param {import("./engine.js").Route} config @param {string} text */
export function poster(c, config, text) {
  const w = c.canvas.width,
    h = c.canvas.height;
  scenery(c, w, h, config.theme === "polar");
  c.save();
  c.translate(w * 0.74, h * 0.75);
  c.scale(1.55, 1.55);
  boat(c, 0);
  for (let i = 0; i < 5; i++)
    cargo(c, i * 4, -i * 28, 168 - i * 10, i, config.layout === "ice");
  cargo(c, -46, -172, 128, 5, config.layout === "ice");
  rig(c, -46, -172, 128);
  c.restore();
  c.save();
  c.translate(60, h * 0.45);
  c.fillStyle = "#ffdd55";
  c.font = "900 32px system-ui";
  c.fillText(config.credit.toUpperCase(), 0, -106, 525);
  c.fillStyle = "white";
  c.shadowColor = "#192049";
  c.shadowOffsetY = 7;
  c.font = "1000 96px system-ui";
  c.fillText(config.title.toUpperCase(), 0, 0, 535);
  c.shadowOffsetY = 3;
  c.font = "850 42px system-ui";
  c.fillText(text, 0, 74, 510);
  c.restore();
}
