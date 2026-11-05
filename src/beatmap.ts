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
  bpm: { minimum: number; maximum: number; mostly: number } | null
  lengthSeconds: number | null
  objectCount: number
}

export function getBeatmapDetailsFromText(text: string): BeatmapDetails {
  const metadata = new Map<string, string>()
  const difficulty = new Map<string, string>()
  const timingPoints: { time: number; beatLength: number; uninherited: boolean }[] = []
  const hitObjects: { time: number; type: number; fields: string[] }[] = []
  let section = ''

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      section = trimmed.slice(1, -1)

      continue
    }

    const fields = section === 'Metadata' ? metadata : section === 'Difficulty' ? difficulty : null
    const separator = line.indexOf(':')

    if (fields && separator !== -1) {
      fields.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim())
    }

    if (!trimmed || trimmed.startsWith('//')) continue

    if (section === 'TimingPoints') {
      const values = trimmed.split(',')
      const time = Number(values[0])
      const beatLength = Number(values[1])
      if (Number.isFinite(time) && Number.isFinite(beatLength) && beatLength !== 0) {
        timingPoints.push({ time, beatLength, uninherited: values[6] !== '0' && beatLength > 0 })
      }
    } else if (section === 'HitObjects') {
      const values = trimmed.split(',')
      const time = Number(values[2])
      const type = Number(values[3])
      if (Number.isFinite(time) && Number.isInteger(type)) hitObjects.push({ time, type, fields: values })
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
  const sliderMultiplier = number('SliderMultiplier') || 1.4
  timingPoints.sort((a, b) => a.time - b.time)
  hitObjects.sort((a, b) => a.time - b.time)

  let timingIndex = 0
  let beatLength = 500
  let sliderVelocity = 1
  let lastObjectEnd = 0

  for (const object of hitObjects) {
    while (timingIndex < timingPoints.length && timingPoints[timingIndex].time <= object.time) {
      const point = timingPoints[timingIndex++]
      if (point.uninherited) {
        beatLength = point.beatLength
        sliderVelocity = 1
      } else if (point.beatLength < 0) {
        sliderVelocity = -100 / point.beatLength
      }
    }

    let end = object.time
    if (object.type & 2) {
      const slides = Number(object.fields[6])
      const length = Number(object.fields[7])
      if (slides > 0 && length > 0 && sliderMultiplier > 0 && sliderVelocity > 0) {
        end += length * slides * beatLength / (sliderMultiplier * 100 * sliderVelocity)
      }
    } else if (object.type & 8) {
      end = Number(object.fields[5]) || end
    } else if (object.type & 128) {
      end = Number(object.fields[5]?.split(':')[0]) || end
    }
    lastObjectEnd = Math.max(lastObjectEnd, end)
  }

  const tempos = timingPoints.filter(point => point.uninherited)
  const firstObjectTime = hitObjects[0]?.time ?? 0
  const tempoDurations = new Map<string, { bpm: number; duration: number }>()
  let minimumBpm = Infinity
  let maximumBpm = 0

  for (let index = 0; index < tempos.length; index++) {
    const bpm = 60000 / tempos[index].beatLength
    const start = Math.max(firstObjectTime, tempos[index].time)
    const end = Math.min(lastObjectEnd, tempos[index + 1]?.time ?? lastObjectEnd)
    const key = bpm.toFixed(2)
    const current = tempoDurations.get(key)
    tempoDurations.set(key, { bpm, duration: (current?.duration ?? 0) + Math.max(0, end - start) })
    minimumBpm = Math.min(minimumBpm, bpm)
    maximumBpm = Math.max(maximumBpm, bpm)
  }
  const mostly = [...tempoDurations.values()].reduce((best, current) =>
    current.duration > best.duration ? current : best, { bpm: 0, duration: -1 }).bpm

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
    bpm: tempos.length > 0 ? { minimum: minimumBpm, maximum: maximumBpm, mostly } : null,
    lengthSeconds: hitObjects.length > 0 ? lastObjectEnd / 1000 : null,
    objectCount: hitObjects.length,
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
