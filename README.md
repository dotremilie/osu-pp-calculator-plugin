# osu-pp-calculator-plugin

A cross-browser Manifest V3 extension popup using the same core stack as `osu-beatmap-preview-plugin`: React 19, TypeScript, Vite 6, Tailwind CSS 4, npm, and `webextension-polyfill`.

The popup uses [`osu-pp-standard`](https://www.npmjs.com/package/osu-pp-standard) for osu!standard difficulty and PP. On an osu! beatmap page, it reads the active tab URL, extracts the beatmap ID, and fetches the `.osu` file from `https://osu.ppy.sh/osu/{beatmapId}`, as in `osu-beatmap-preview-plugin`. `osu-parsers` decodes the file; the popup calculates full-combo PP at 100%, 99%, and 98% accuracy, star rating, and simulated scores. The library currently supports osu!standard only, so maps in other modes show an unsupported-mode message.

During `npm run dev` or `npm run build:dev`, the popup uses `https://osu.ppy.sh/beatmapsets/357466#osu/787430` instead of reading a browser tab. Vite proxies the `.osu` request for the dev server, so it works outside an installed extension. The development extension build enables its action on any page. `npm run build` uses the active tab.

## Development

```bash
npm install
npm run dev
```

To test the hardcoded beatmap in an unpacked extension, run `npm run build:dev` and load `dist/`. This overwrites `dist/`; run `npm run build` to restore the production behavior.

To preview error states in the development browser, run these commands in its console after the calculator loads:

```js
ppDebug.beatmapNotFound()       // HTTP 404 while loading the beatmap
ppDebug.beatmapServerError()    // HTTP 503 while loading the beatmap
ppDebug.invalidBeatmap()       // Beatmap rejected during PP calculation
ppDebug.ppCalculationFailed()  // PP calculation runtime failure
ppDebug.comboTooHigh()         // Score combo exceeds the map maximum
ppDebug.scoreCalculationFailed() // Score calculation runtime failure
```

These commands are available only in development builds after the calculator loads. Each injects an error into the corresponding load or calculation path, so the normal error handling determines the message and available action. Retry and Revert return to the normal calculation.

## Build

```bash
npm run build
```

Load `dist/` as an unpacked extension in Chrome or Edge. In Firefox, load `dist/manifest.json` as a temporary add-on.
