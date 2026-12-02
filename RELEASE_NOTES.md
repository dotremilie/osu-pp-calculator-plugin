# 0.1.0

First release of the osu! PP Calculator browser extension.

- Calculates osu!standard star rating and full-combo PP at 100%, 99%, and 98% accuracy from the beatmap open in the active tab.
- Simulates osu!stable and osu!lazer scores with hit counts, combo, accuracy, and supported mod settings.
- Shows beatmap details and adjusted stats, lets you copy a formatted score summary, and exports simulated scores as PNG score cards.
- Requests optional access to `https://assets.ppy.sh/*` only when exporting a score PNG so beatmap cover art can be included, falling back to a plain header background if unavailable.
- Saves the selected score mode and recent beatmap settings locally.

The calculator supports osu!standard beatmaps only. Extract the ZIP and load the extracted folder as an unpacked extension in Chrome or Edge. In Firefox, load the extracted `manifest.json` as a temporary add-on.
