<div align="center">
  <img src="public/icons/logo-128.png" width="128" height="128" alt="osu! PP Calculator logo">
  <h1>osu! PP Calculator</h1>
  <p>Cross-browser Manifest V3 extension popup for osu! performance point calculation.</p>
  <p>
    <a href="https://github.com/dotremilie/osu-pp-calculator-plugin/actions/workflows/ci.yml"><img src="https://github.com/dotremilie/osu-pp-calculator-plugin/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
    <a href="https://github.com/dotremilie/osu-pp-calculator-plugin/actions/workflows/publish-chrome.yml"><img src="https://github.com/dotremilie/osu-pp-calculator-plugin/actions/workflows/publish-chrome.yml/badge.svg" alt="Chrome Web Store publishing status"></a>
    <a href="https://github.com/dotremilie/osu-pp-calculator-plugin/actions/workflows/publish-firefox.yml"><img src="https://github.com/dotremilie/osu-pp-calculator-plugin/actions/workflows/publish-firefox.yml/badge.svg" alt="Firefox Add-ons publishing status"></a>
  </p>
</div>

The plugin uses [`osu-pp-standard`](https://www.npmjs.com/package/osu-pp-standard) and `osu-parsers` for osu!standard difficulty and PP calculation, and owns browser-extension concerns such as active-tab detection, `.osu` fetching, score simulation, local state persistence, score summary copying, and score PNG export. The calculator currently supports osu!standard only, so beatmaps in other modes show an unsupported-mode message.

## Development

Install and run the plugin:

```bash
npm install
npm run dev
```

During `npm run dev` or `npm run build:dev`, the popup uses `https://osu.ppy.sh/beatmapsets/357466#osu/787430` instead of reading a browser tab. Vite proxies `/osu/` and `/assets-ppy/` requests for the dev server, so `.osu` loading and score PNG cover rendering work outside an installed extension. The development extension build enables its action on any page. `npm run build` uses the active tab.

To test the hardcoded beatmap in an unpacked extension, run `npm run build:dev` and load `dist/`. This overwrites `dist/`; run `npm run build` to restore the production behavior.

To preview error states in the development browser, run these commands in its console after the calculator loads:

```js
ppDebug.beatmapNotFound()        // HTTP 404 while loading the beatmap
ppDebug.beatmapServerError()     // HTTP 503 while loading the beatmap
ppDebug.invalidBeatmap()         // Beatmap rejected during PP calculation
ppDebug.ppCalculationFailed()    // PP calculation runtime failure
ppDebug.comboTooHigh()           // Score combo exceeds the map maximum
ppDebug.scoreCalculationFailed() // Score calculation runtime failure
```

These commands are available only in development builds after the calculator loads. Each injects an error into the corresponding load or calculation path, so the normal error handling determines the message and available action. Retry and Revert return to the normal calculation.

## Build

```bash
npm test
npm run build
```

The built extension is emitted to `dist/`.

## Load The Extension

### Chrome or Edge

1. Open `chrome://extensions` or `edge://extensions`.
2. Enable Developer mode.
3. Choose **Load unpacked**.
4. Select this repo's `dist/` folder.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Choose **Load Temporary Add-on**.
3. Select `dist/manifest.json`.

## Usage

Open an osu! beatmap page such as:

```text
https://osu.ppy.sh/beatmapsets/...#osu/...
```

Then open the extension popup. The plugin reads the active tab URL, extracts the beatmap ID, fetches `https://osu.ppy.sh/osu/{beatmapId}`, and calculates full-combo PP at 100%, 99%, and 98% accuracy, star rating, and simulated osu!stable or osu!lazer scores.

When exporting a simulated score as a PNG, the extension requests optional access to `https://assets.ppy.sh/*` to include the beatmap cover image. If cover access is declined or the cover is unavailable, the PNG is still generated using a fallback header background.
