import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
const b = await chromium.launch();
try {
  const p = await b.newPage();
  await p.goto(process.argv[2] ?? "http://127.0.0.1:4496/");
  for (const [name, size] of [
    ["cover", 1200],
    ["icon", 512],
    ["small", 192],
  ]) {
    const value = await p.evaluate(async (size) => {
      const { poster, scenery, boat, cargo, rig } = await import("/art.js");
      const { routes } = await import("/engine.js");
      const out = document.createElement("canvas");
      out.width = size;
      out.height = size === 1200 ? 630 : size;
      const c = out.getContext("2d");
      if (size === 1200) poster(c, routes.sunset, "One tap to land each load");
      else {
        c.scale(size / 512, size / 512);
        scenery(c, 512, 512, false);
        c.translate(256, 386);
        c.scale(1.74, 1.74);
        boat(c, 0);
        for (let i = 0; i < 3; i++)
          cargo(c, i * 7, -i * 28, 168 - i * 14, i, false);
        cargo(c, -29, -128, 132, 3, false);
        rig(c, -29, -128, 132);
      }
      return out.toDataURL().split(",")[1];
    }, size);
    await writeFile("public/" + name + ".png", Buffer.from(value, "base64"));
  }
} finally {
  await b.close();
}
