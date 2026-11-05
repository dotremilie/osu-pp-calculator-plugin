# osu-pp-calculator-plugin

A cross-browser Manifest V3 extension popup using the same core stack as `osu-beatmap-preview-plugin`: React 19, TypeScript, Vite 6, Tailwind CSS 4, npm, and `webextension-polyfill`.

The project includes the upstream `rosu-pp-js` web bindings. On an osu! beatmap page, the popup reads the active tab URL, extracts the beatmap ID, and fetches the `.osu` file from `https://osu.ppy.sh/osu/{beatmapId}`, as in `osu-beatmap-preview-plugin`. It parses the file with `rosu.Beatmap`, calculates unmodded max PP and a provisional full-combo score at 98.4% accuracy with `HitresultGenerator.Closest`, and displays both PP values and the star rating. The WebAssembly objects are freed after calculation.

During `npm run dev` or `npm run build:dev`, the popup uses `https://osu.ppy.sh/beatmapsets/1117851#osu/2335100` instead of reading a browser tab. Vite proxies the `.osu` request for the dev server, so it works outside an installed extension. The development extension build enables its action on any page. `npm run build` uses the active tab.

## Development

```bash
npm install
npm run dev
```

To test the hardcoded beatmap in an unpacked extension, run `npm run build:dev` and load `dist/`. This overwrites `dist/`; run `npm run build` to restore the production behavior.

## Build

```bash
npm run build
```

Load `dist/` as an unpacked extension in Chrome or Edge. In Firefox, load `dist/manifest.json` as a temporary add-on.
