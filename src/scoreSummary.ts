import type { BeatmapDetails } from './beatmap'
import type { SimulatedScore } from './pp'
import type { ModSettings, ScoreType } from './savedState'

const count = new Intl.NumberFormat('en-US')
const decimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const hitLabels: [keyof SimulatedScore['state'], string][] = [
  ['n300', '300'], ['n100', '100'], ['n50', '50'],
]

export function formatScoreSummary(
  beatmapId: string,
  details: BeatmapDetails,
  scoreType: ScoreType,
  selectedMods: string[],
  modSettings: ModSettings,
  result: SimulatedScore,
): string {
  const mods = selectedMods.length === 0 ? 'NM' : selectedMods.map(mod => {
    const settings = Object.entries(modSettings[mod] ?? {}).filter(([, value]) => value !== '')
    return settings.length === 0 ? mod : `${mod} (${settings.map(([name, value]) => `${name.replace(/_/g, ' ')}: ${value}`).join(', ')})`
  }).join(' + ')
  const hits = hitLabels
    .map(([key, label]) => `${count.format(Number(result.state[key] ?? 0))}×${label}`)
    .concat(`${count.format(result.state.misses ?? 0)}❌`)
    .join(' / ')
  const extras = scoreType === 'lazer'
    ? `\nSlider hits: ${count.format(result.state.osuLargeTickHits ?? 0)} large ticks / ${count.format(result.state.sliderEndHits ?? 0)} ends`
    : result.state.legacyTotalScore != null
      ? `\nScoreV1: ${count.format(result.state.legacyTotalScore)}` : ''

  const combo = ` · ${count.format(result.state.maxCombo ?? 0)}x / ${count.format(result.maxCombo)}x`
  const fcPp = Math.round(result.ppLoss * 100) > 0 ? ` (${decimal.format(result.fcPp)}pp if FC)` : ''

  return `${details.artist} - ${details.title} [${details.version}] mapped by ${details.creator}\n`
    + `https://osu.ppy.sh/beatmaps/${beatmapId}\n`
    + `${scoreType === 'lazer' ? 'Lazer' : 'Stable'} · ${mods} · ${result.grade}${result.silverGrade ? ' (silver)' : ''} · ${decimal.format(result.stars)}★\n`
    + `${decimal.format(result.accuracy * 100)}%${combo} · ${hits}${extras}\n`
    + `${decimal.format(result.pp)}pp${fcPp}`
}
