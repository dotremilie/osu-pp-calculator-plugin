const HASH_BEATMAP_REGEX = /#(osu|taiko|fruits|catch|mania)\/(\d+)/i
const DIRECT_BEATMAP_REGEX = /^\/(?:b|beatmaps)\/(\d+)/i
const OSU_HOSTS = new Set(['osu.ppy.sh', 'new.ppy.sh'])

let cachedBeatmapText: { beatmapId: string; text: string } | null = null

export function getBeatmapIdFromUrl(value?: string): string | null {
  if (!value) {
    return null
  }

  try {
    const url = new URL(value)

    if (!OSU_HOSTS.has(url.hostname)) {
      return null
    }

    const hashMatch = url.hash.match(HASH_BEATMAP_REGEX)

    if (hashMatch) {
      return hashMatch[2]
    }

    return url.pathname.match(DIRECT_BEATMAP_REGEX)?.[1] ?? null
  } catch {
    return null
  }
}

export interface BeatmapDetails {
  beatmapSetId: string | null
  title: string
  artist: string
  version: string
  creator: string
  circleSize: number | null
  approachRate: number | null
  overallDifficulty: number | null
  drainRate: number | null
}

export function getBeatmapDetailsFromText(text: string): BeatmapDetails {
  const metadata = new Map<string, string>()
  const difficulty = new Map<string, string>()
  let section = ''

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      section = trimmed.slice(1, -1)

      if (metadata.size > 0 && difficulty.size > 0 && section !== 'Metadata' && section !== 'Difficulty') {
        break
      }
      continue
    }

    const fields = section === 'Metadata' ? metadata : section === 'Difficulty' ? difficulty : null
    const separator = line.indexOf(':')

    if (fields && separator !== -1) {
      fields.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim())
    }
  }

  const number = (key: string): number | null => {
    const value = difficulty.get(key)
    if (!value) return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  const beatmapSetId = metadata.get('BeatmapSetID')
  const overallDifficulty = number('OverallDifficulty')

  return {
    beatmapSetId: beatmapSetId && /^[1-9]\d*$/.test(beatmapSetId) ? beatmapSetId : null,
    title: metadata.get('Title') ?? '',
    artist: metadata.get('Artist') ?? '',
    version: metadata.get('Version') ?? '',
    creator: metadata.get('Creator') ?? '',
    circleSize: number('CircleSize'),
    approachRate: number('ApproachRate') ?? overallDifficulty,
    overallDifficulty,
    drainRate: number('HPDrainRate'),
  }
}

export async function getBeatmapText(beatmapId: string): Promise<string> {
  if (cachedBeatmapText?.beatmapId === beatmapId) {
    return cachedBeatmapText.text
  }

  const url = import.meta.env.DEV
    ? `/osu/${beatmapId}`
    : `https://osu.ppy.sh/osu/${beatmapId}`
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`Beatmap request failed with ${response.status}`)
  }

  const text = await response.text()
  cachedBeatmapText = { beatmapId, text }
  return text
}
