import type { BeatmapDetails } from './beatmap'
import { bpmFormatter, countFormatter, formatBpm, formatLength } from './beatmapMetricFormatting'
import type { SimulatedScore } from './pp'
import type { ModSettings, ScoreType } from './savedState'
import { getGradeSpritePath } from './GradeSprite'
import { getModColors, getModIconPath } from './ModBadge'
import { getStarRatingColors } from './StarRatingBadge'

interface ScoreImageInput {
  details: BeatmapDetails
  scoreType: ScoreType
  selectedMods: string[]
  modSettings: ModSettings
  result: SimulatedScore
  includeCover?: boolean
}

export interface ScoreImageResult {
  blob: Blob
  hasCover: boolean
}

export const BEATMAP_COVER_ORIGIN = 'https://assets.ppy.sh/*'

type PermissionsApi = {
  request: (permissions: { origins: string[] }) => Promise<boolean> | boolean
}

type ExtensionRuntimeGlobal = {
  browser?: { runtime?: { id?: string }; permissions?: PermissionsApi }
  chrome?: { runtime?: { id?: string }; permissions?: PermissionsApi }
}

export function getBeatmapCoverUrl(beatmapSetId: string | null, isDev = Boolean(import.meta.env?.DEV)): string | null {
  if (!beatmapSetId) return null
  return isDev
    ? `/assets-ppy/beatmaps/${beatmapSetId}/covers/cover@2x.jpg`
    : `https://assets.ppy.sh/beatmaps/${beatmapSetId}/covers/cover@2x.jpg`
}

export function getScoreImageFilename(beatmapId: string, scoreType: ScoreType, selectedMods: string[]): string {
  return `osu-pp-${beatmapId}-${scoreType}-${selectedMods.join('-') || 'NM'}.png`
}

export function requestBeatmapCoverAccess(
  host: ExtensionRuntimeGlobal = globalThis as ExtensionRuntimeGlobal,
): Promise<boolean> {
  const extension = host.browser?.runtime?.id
    ? host.browser
    : host.chrome?.runtime?.id
      ? host.chrome
      : null
  const request = extension?.permissions?.request
  if (!request) return Promise.resolve(true)
  try {
    return Promise.resolve(request.call(extension.permissions, { origins: [BEATMAP_COVER_ORIGIN] })).then(Boolean)
  } catch (error) {
    return Promise.reject(error)
  }
}

const WIDTH = 1600
const HEIGHT = 690
const PADDING = 40
const COVER = { x: PADDING, y: PADDING, width: WIDTH - PADDING * 2, height: 300, radius: 28 }
const COVER_INSET = 24
const COVER_CONTENT_X = COVER.x + COVER_INSET
const COVER_CONTENT_WIDTH = COVER.width - COVER_INSET * 2
const HIT_CARD_GAP = 20
const HIT_CARD_WIDTH = (WIDTH - PADDING * 2 - HIT_CARD_GAP * 3) / 4
const TOP_METRIC_Y = 360
const count = new Intl.NumberFormat('en-US')
const decimal = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function setFont(context: CanvasRenderingContext2D, size: number, weight = 400): void {
  context.font = `${weight} ${size}px Torus, sans-serif`
}

export function fitText(context: Pick<CanvasRenderingContext2D, 'measureText'>, value: string, maxWidth: number): string {
  if (context.measureText(value).width <= maxWidth) return value
  let low = 0
  let high = value.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (context.measureText(`${value.slice(0, middle)}…`).width <= maxWidth) low = middle
    else high = middle - 1
  }
  return `${value.slice(0, low).trimEnd()}…`
}

interface HeaderTextSegment {
  text: string
  size: number
  weight: number
  color: string
}

function drawHeaderLine(
  context: CanvasRenderingContext2D,
  segments: HeaderTextSegment[],
  x: number,
  y: number,
  maxWidth: number,
): void {
  let cursor = x
  for (const segment of segments) {
    context.fillStyle = segment.color
    setFont(context, segment.size, segment.weight)
    const value = cursor === x ? segment.text : ` ${segment.text}`
    const available = x + maxWidth - cursor
    if (available <= 0) return
    context.fillText(fitText(context, value, available), cursor, y)
    const width = context.measureText(value).width
    if (width > available) return
    cursor += width
  }
}

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
}

function drawMetric(context: CanvasRenderingContext2D, label: string, value: string, x: number, y: number, width: number, size = 32): void {
  context.textAlign = 'left'
  context.fillStyle = '#9aafb8'
  setFont(context, 18, 700)
  context.fillText(label, x, y)
  context.fillStyle = '#f4f8fa'
  setFont(context, size, 700)
  context.fillText(fitText(context, value, width), x, y + 39)
}

async function loadImage(path: string): Promise<HTMLImageElement | null> {
  const image = new Image()
  image.src = path
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

export async function loadCover(
  beatmapSetId: string | null,
  {
    fetchImpl = fetch,
    createBitmap = (blob: Blob) => globalThis.createImageBitmap(blob),
    isDev = Boolean(import.meta.env?.DEV),
    timeoutMs = 15000,
  }: {
    fetchImpl?: typeof fetch
    createBitmap?: (blob: Blob) => Promise<ImageBitmap>
    isDev?: boolean
    timeoutMs?: number
  } = {},
): Promise<ImageBitmap | null> {
  const url = getBeatmapCoverUrl(beatmapSetId, isDev)
  if (!url) return null
  const controller = new AbortController()
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(url, { signal: controller.signal })
    if (!response.ok) return null
    return await createBitmap(await response.blob())
  } catch {
    return null
  } finally {
    globalThis.clearTimeout(timeout)
  }
}

function drawCover(context: CanvasRenderingContext2D, cover: ImageBitmap | null): void {
  const { x, y, width, height, radius } = COVER
  context.save()
  roundRect(context, x, y, width, height, radius)
  context.clip()
  context.fillStyle = '#30434d'
  context.fillRect(x, y, width, height)
  if (cover) {
    const scale = Math.max(width / cover.width, height / cover.height)
    const imageWidth = cover.width * scale
    const imageHeight = cover.height * scale
    context.drawImage(cover, x + (width - imageWidth) / 2, y + (height - imageHeight) / 2, imageWidth, imageHeight)
    context.fillStyle = 'rgba(13, 28, 38, .58)'
    context.fillRect(x, y, width, height)
  } else {
    const gradient = context.createLinearGradient(x, y, x + width, y + height)
    gradient.addColorStop(0, '#364d59')
    gradient.addColorStop(1, '#253640')
    context.fillStyle = gradient
    context.fillRect(x, y, width, height)
  }
  context.restore()
}

type BeatmapMetricIcon = 'bpm' | 'length' | 'objects'

function drawBeatmapMetricIcon(context: CanvasRenderingContext2D, icon: BeatmapMetricIcon, x: number, y: number): void {
  context.save()
  context.translate(x, y)
  context.scale(32 / 24, 32 / 24)
  context.strokeStyle = 'hsl(200 40% 75%)'
  context.lineWidth = 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  if (icon === 'bpm') {
    context.stroke(new Path2D('M12 11.4V9.1 M12 17l6.59-6.59 M15.05 5.7l-.218-.691a3 3 0 0 0-5.663 0L4.418 19.695A1 1 0 0 0 5.37 21h13.253a1 1 0 0 0 .951-1.31L18.45 16.2'))
    context.beginPath()
    context.arc(20, 9, 2, 0, Math.PI * 2)
  } else if (icon === 'length') {
    context.beginPath()
    context.arc(12, 12, 10, 0, Math.PI * 2)
    context.moveTo(12, 6)
    context.lineTo(12, 12)
    context.lineTo(16, 14)
  } else {
    context.beginPath()
    context.arc(12, 12, 4, 0, Math.PI * 2)
    context.moveTo(22, 12)
    context.arc(12, 12, 10, 0, Math.PI * 2)
  }
  context.stroke()
  context.restore()
}

function drawBeatmapMetrics(context: CanvasRenderingContext2D, details: BeatmapDetails, clockRate: number): void {
  const moddedBpm = details.bpm && {
    minimum: details.bpm.minimum * clockRate,
    maximum: details.bpm.maximum * clockRate,
    mostly: details.bpm.mostly * clockRate,
  }
  const bpm = formatBpm(moddedBpm)
  const originalLength = details.lengthSeconds === null ? null : Math.ceil(details.lengthSeconds)
  const moddedLength = details.lengthSeconds === null ? null : Math.ceil(details.lengthSeconds / clockRate)
  const metrics: { icon: BeatmapMetricIcon; value: string; change: number }[] = [
    { icon: 'bpm', value: bpm, change: bpm === formatBpm(details.bpm) ? 0 : Math.sign(clockRate - 1) },
    { icon: 'length', value: formatLength(moddedLength), change: originalLength === null || moddedLength === null ? 0 : Math.sign(moddedLength - originalLength) },
    { icon: 'objects', value: countFormatter.format(details.objectCount), change: 0 },
  ]
  const measureWidth = () => {
    setFont(context, 30, 700)
    return 32 + metrics.reduce((sum, metric) => sum + 32 + 8 + (metric.change ? 24 : 0) + context.measureText(metric.value).width, 0) + 24 * (metrics.length - 1)
  }
  if (moddedBpm && measureWidth() > COVER_CONTENT_WIDTH) {
    metrics[0].value = `mostly ${bpmFormatter.format(moddedBpm.mostly)}`
  }

  const x = COVER_CONTENT_X
  const y = 251
  const width = measureWidth()
  roundRect(context, x, y, width, 54, 12)
  context.fillStyle = 'hsl(200 10% 15% / 80%)'
  context.fill()

  let cursor = x + 16
  for (const metric of metrics) {
    drawBeatmapMetricIcon(context, metric.icon, cursor, y + 11)
    cursor += 40
    context.fillStyle = metric.change > 0 ? '#b3d944' : metric.change < 0 ? '#ed7887' : '#fff'
    if (metric.change) {
      context.strokeStyle = context.fillStyle
      context.lineWidth = 3
      context.lineCap = 'round'
      context.lineJoin = 'round'
      context.beginPath()
      const peak = metric.change > 0 ? y + 20 : y + 33
      const edge = metric.change > 0 ? y + 33 : y + 20
      context.moveTo(cursor, edge)
      context.lineTo(cursor + 9, peak)
      context.lineTo(cursor + 18, edge)
      context.stroke()
      cursor += 24
    }
    setFont(context, 30, 700)
    context.fillText(metric.value, cursor, y + 38)
    cursor += context.measureText(metric.value).width + 24
  }
}

function drawContainedImage(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number): void {
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight)
  const drawnWidth = image.naturalWidth * scale
  const drawnHeight = image.naturalHeight * scale
  context.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight)
}

function drawTintedImage(context: CanvasRenderingContext2D, image: HTMLImageElement, color: string, x: number, y: number, width: number, height: number): void {
  const layer = document.createElement('canvas')
  layer.width = width
  layer.height = height
  const layerContext = layer.getContext('2d')
  if (!layerContext) return
  layerContext.drawImage(image, 0, 0, width, height)
  layerContext.globalCompositeOperation = 'source-in'
  layerContext.fillStyle = color
  layerContext.fillRect(0, 0, width, height)
  context.drawImage(layer, x, y)
}

async function drawModIcons(context: CanvasRenderingContext2D, selectedMods: string[], modSettings: ModSettings): Promise<void> {
  const mods = selectedMods.length > 0 ? selectedMods : ['NM']
  const visibleMods = mods.slice(0, 10)
  const badgeWidth = 72
  const badgeHeight = 51
  const badgeStep = 82
  const badge = await loadImage('/icons/mods/mod-icon.svg')
  const icons = await Promise.all(visibleMods.map(mod => {
    const path = getModIconPath(mod)
    return path ? loadImage(path) : Promise.resolve(null)
  }))
  visibleMods.forEach((mod, index) => {
    const x = PADDING + index * badgeStep
    const y = TOP_METRIC_Y
    const { background, foreground } = getModColors(mod)
    if (badge) drawTintedImage(context, badge, background, x, y, badgeWidth, badgeHeight)
    if (icons[index]) drawTintedImage(context, icons[index], foreground, x + 2, y + 2, badgeWidth - 4, badgeHeight - 4)
    else {
      context.fillStyle = '#fff'
      setFont(context, 27, 700)
      context.fillText(mod, x + 6, y + 36)
    }
    if (Object.values(modSettings[mod] ?? {}).some(value => value !== '')) {
      context.beginPath()
      context.arc(x + badgeWidth - 3, y + 5, 6, 0, Math.PI * 2)
      context.fillStyle = background
      context.fill()
      context.strokeStyle = '#1d2b34'
      context.lineWidth = 2
      context.stroke()
    }
  })
  if (mods.length > visibleMods.length) {
    context.fillStyle = '#c6d6dc'
    setFont(context, 27, 700)
    context.fillText(`+${mods.length - visibleMods.length}`, PADDING + visibleMods.length * badgeStep, 396)
  }
}

export async function renderScoreImage({
  details,
  scoreType,
  selectedMods,
  modSettings,
  result,
  includeCover = true,
}: ScoreImageInput): Promise<ScoreImageResult> {
  try {
    await Promise.all([document.fonts.load('400 24px Torus'), document.fonts.load('700 42px Torus')])
  } catch { /* Canvas falls back to a system font if Torus is unavailable. */ }

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas is unavailable.')

  context.save()
  roundRect(context, 0, 0, WIDTH, HEIGHT, 28)
  context.clip()
  context.fillStyle = '#1d2b34'
  context.fillRect(0, 0, WIDTH, HEIGHT)

  const [cover, gradeImage] = await Promise.all([
    includeCover ? loadCover(details.beatmapSetId) : Promise.resolve(null),
    loadImage(getGradeSpritePath(scoreType, result.grade, result.silverGrade)),
  ])
  const hasCover = cover !== null
  drawCover(context, cover)
  cover?.close()

  context.textBaseline = 'alphabetic'
  context.textAlign = 'left'

  context.save()
  context.shadowColor = 'rgba(0, 0, 0, .3)'
  context.shadowBlur = 9
  context.shadowOffsetY = 4
  drawHeaderLine(context, [
    { text: details.title, size: 58, weight: 700, color: '#fff' },
  ], COVER_CONTENT_X, 120, COVER_CONTENT_WIDTH)
  drawHeaderLine(context, [
    { text: `by ${details.artist}`, size: 44, weight: 400, color: '#fff' },
  ], COVER_CONTENT_X, 175, COVER_CONTENT_WIDTH)
  drawHeaderLine(context, [
    { text: details.version, size: 40, weight: 700, color: '#fff' },
    { text: 'mapped by', size: 40, weight: 400, color: 'hsl(200 40% 75%)' },
    { text: details.creator, size: 40, weight: 400, color: '#fff' },
  ], COVER_CONTENT_X, 228, COVER_CONTENT_WIDTH)
  context.restore()

  drawBeatmapMetrics(context, details, result.beatmapStats.clockRate)

  await drawModIcons(context, selectedMods, modSettings)
  context.fillStyle = '#fff'
  setFont(context, 88, 700)
  context.fillText(fitText(context, `${decimal.format(result.pp)}pp`, 700), PADDING, 505)
  if (Math.round(result.ppLoss * 100) > 0) {
    context.fillStyle = '#9dd8e8'
    setFont(context, 25, 700)
    context.fillText(`${decimal.format(result.fcPp)}pp if FC`, PADDING, 546)
  }

  context.fillStyle = '#9aafb8'
  setFont(context, 18, 700)
  context.fillText('GRADE', 1020, TOP_METRIC_Y + 12)
  context.fillText('STARS', 1262, TOP_METRIC_Y + 12)
  if (gradeImage) drawContainedImage(context, gradeImage, 1020, TOP_METRIC_Y + 24, 110, 78)
  else {
    context.fillStyle = '#fff'
    setFont(context, 60, 700)
    context.fillText(result.grade, 1020, TOP_METRIC_Y + 99)
  }
  const starColors = getStarRatingColors(result.stars)
  const starText = `★ ${decimal.format(result.stars)}`
  setFont(context, 38, 700)
  const starBadgeWidth = context.measureText(starText).width + 48
  roundRect(context, 1262, TOP_METRIC_Y + 24, starBadgeWidth, 62, 31)
  context.fillStyle = starColors.background
  context.fill()
  context.fillStyle = starColors.text
  context.fillText(starText, 1286, TOP_METRIC_Y + 69)
  drawMetric(context, 'ACCURACY', `${decimal.format(result.accuracy * 100)}%`, 1020, 513, 200, 30)
  drawMetric(context, 'COMBO', `${count.format(result.state.maxCombo ?? 0)}x / ${count.format(result.maxCombo)}x`, 1262, 513, 240, 28)

  const hits = [
    { label: '300', value: result.state.n300 ?? 0, color: '#f4f8fa' },
    { label: '100', value: result.state.n100 ?? 0, color: '#b3d944' },
    { label: '50', value: result.state.n50 ?? 0, color: '#ffdd55' },
    { label: 'MISS', value: result.state.misses ?? 0, color: '#ed7887' },
  ]
  hits.forEach(({ label, value, color }, index) => {
    const x = PADDING + index * (HIT_CARD_WIDTH + HIT_CARD_GAP)
    roundRect(context, x, 574, HIT_CARD_WIDTH, 76, 12)
    context.fillStyle = '#2c3b43'
    context.fill()
    context.fillStyle = color
    setFont(context, 34, 700)
    context.fillText(count.format(value), x + 16, 613)
    context.fillStyle = '#9aafb8'
    setFont(context, 17, 700)
    context.fillText(label, x + 16, 635)
  })

  context.restore()
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(created => {
    if (created) resolve(created)
    else reject(new Error('Could not create PNG.'))
  }, 'image/png'))
  return { blob, hasCover }
}
