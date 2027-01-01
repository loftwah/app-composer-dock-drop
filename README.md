# Dock Drop

[Play at sunset](https://composer-dock-drop.loftwah.workers.dev/) or [try Ice Run](https://composer-dock-drop.loftwah.workers.dev/#polar). Tap the harbour or press Space to drop a load. Anything hanging over the edge falls away. Line up three perfect landings at sunset to regain some width. Ice Run changes speed mid-crossing and repairs the stack after two.

Sound starts off. Use P to pause. The browser keeps your best score for each combination of motion, repairs and scoring. Use Install or Add to Home Screen where available. Open the game online. There is no offline cache, login, score server or model call.

## Make your own route

Open [Init](https://composer.loftwah.com/init/dock-drop) or choose Remix in the game. Try Rush with repairs off. Save the JSON file and load it through Remix on another device. A challenge link includes the settings in its fragment, so keep private details out of the text. The PNG result carries your title and credit.

For an independent build, clone this repo at the revision in the Init handoff. Run `pnpm install --frozen-lockfile`. Keep the exported file as `overrides/route.json` outside Git and back it up separately. Run `pnpm test` and `pnpm build`, then serve dist with `python3 -m http.server 4496 --bind 127.0.0.1 --directory dist`. Check the title, rules and result card. For example, change the title to Night Shift, set pace to rush and compare the first crossing with steady (1.04 versus 1.5 seconds).

Keep changes to the route in that file when merging upstream. The build validates the version and every setting before replacing dist. If validation fails, keep serving the previous build and migrate a copy of the file against app.manifest.json. The installed app name, links and social cover belong to the site. Review and update them separately for a fork.

## Verify and release

Run `pnpm check` to check types, formatting, tests and the build. For a focused check, `pnpm lint` uses the existing TypeScript checks for unused locals and parameters in the game and configuration. `pnpm format:check` checks the game scripts, tools, tests and configuration with Prettier. The earlier `pnpm check:format` command still works.

Run `pnpm exec playwright install chromium webkit` and `node scripts/smoke.mjs http://127.0.0.1:4496/` on a default build. The browser checks use emulated touch and a test clipboard. Run `node scripts/art.mjs` against that server to redraw the icons and cover from the original canvas artwork. The game synthesises sounds in the browser.

The window emits `dock-drop:result` on a miss. Its frozen detail contains version 1, app dock-drop, type finished, integer height, points and perfect counts and validated settings. These local results can be fabricated. Never grant rewards from them.

`pnpm deploy` checks pushed main, the account, assets and test suite, previews the upload and verifies the live files. The official deployment refuses local overrides. For a fork use a separate origin repository, change the account and Worker in cloudflare.config.ts and set CLOUDFLARE_ACCOUNT_ID and DOCK_DROP_FORK_ORIGIN to your own account and HTTPS workers.dev origin. Publishing a custom route also requires DOCK_DROP_USE_OVERRIDE=1. Confirm the target and permission to publish before deploying.
