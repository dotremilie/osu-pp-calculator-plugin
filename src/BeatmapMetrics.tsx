import { useLayoutEffect, useRef, useState } from 'react'
import type { BeatmapDetails } from './beatmap'
import AnimatedNumber from './AnimatedNumber'
import MetricValue from './MetricValue'
import Tooltip from './Tooltip'

const bpmFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })
const countFormatter = new Intl.NumberFormat()
const lengthFormatter = { format: (seconds: number) => formatLength(Math.ceil(seconds)) }

function formatLength(seconds: number | null): string {
  if (seconds === null) return '—'
  const minutes = Math.floor(seconds / 60)
  const remainder = String(seconds % 60).padStart(2, '0')
  if (minutes < 60) return `${minutes}:${remainder}`
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${remainder}`
}

function formatBpm(bpm: BeatmapDetails['bpm']): string {
  if (!bpm) return '—'
  const minimum = bpmFormatter.format(bpm.minimum)
  const maximum = bpmFormatter.format(bpm.maximum)
  return minimum === maximum ? minimum : `${minimum}-${maximum} (mostly ${bpmFormatter.format(bpm.mostly)})`
}

function AnimatedBpm({ bpm, compact }: { bpm: NonNullable<BeatmapDetails['bpm']>; compact: boolean }) {
  if (bpmFormatter.format(bpm.minimum) === bpmFormatter.format(bpm.maximum)) {
    return <AnimatedNumber value={bpm.minimum} formatter={bpmFormatter} />
  }
  if (compact) return <>mostly <AnimatedNumber value={bpm.mostly} formatter={bpmFormatter} /></>
  return <>
    <AnimatedNumber value={bpm.minimum} formatter={bpmFormatter} />-
    <AnimatedNumber value={bpm.maximum} formatter={bpmFormatter} /> (mostly <AnimatedNumber value={bpm.mostly} formatter={bpmFormatter} />)
  </>
}

function BeatmapMetrics({ details, clockRate }: { details: BeatmapDetails; clockRate: number }) {
  const moddedBpm = details.bpm && {
    minimum: details.bpm.minimum * clockRate,
    maximum: details.bpm.maximum * clockRate,
    mostly: details.bpm.mostly * clockRate,
  }
  const bpm = formatBpm(moddedBpm)
  const originalBpm = formatBpm(details.bpm)
  const bpmChange = bpm === originalBpm ? 0 : Math.sign(clockRate - 1)
  const compactBpm = moddedBpm && bpm.includes(' (mostly ') ? `mostly ${bpmFormatter.format(moddedBpm.mostly)}` : bpm
  const originalLengthSeconds = details.lengthSeconds === null ? null : Math.ceil(details.lengthSeconds)
  const lengthSeconds = details.lengthSeconds === null ? null : Math.ceil(details.lengthSeconds / clockRate)
  const length = formatLength(lengthSeconds)
  const lengthChange = originalLengthSeconds === null || lengthSeconds === null ? 0 : Math.sign(lengthSeconds - originalLengthSeconds)
  const objects = countFormatter.format(details.objectCount)
  const [showCompactBpm, setShowCompactBpm] = useState(false)
  const stripRef = useRef<HTMLDivElement>(null)
  const bpmMeasureRef = useRef<HTMLSpanElement>(null)
  const lengthMeasureRef = useRef<HTMLSpanElement>(null)
  const objectsMeasureRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const strip = stripRef.current
    const measure = bpmMeasureRef.current
    const lengthMeasure = lengthMeasureRef.current
    const objectsMeasure = objectsMeasureRef.current
    if (!strip || !measure || !lengthMeasure || !objectsMeasure) return

    const update = () => {
      const items = Array.from(strip.querySelectorAll<HTMLSpanElement>(':scope > span[data-metric]'))
      const values = items.map(item => item.querySelector('strong'))
      if (items.length !== 3 || values.some(value => !value)) return

      const style = getComputedStyle(strip)
      const itemChrome = items.reduce((width, item, index) =>
        width + item.getBoundingClientRect().width - values[index]!.getBoundingClientRect().width, 0)
      const required = measure.getBoundingClientRect().width
        + lengthMeasure.getBoundingClientRect().width + objectsMeasure.getBoundingClientRect().width + itemChrome
        + Number.parseFloat(style.columnGap) * (items.length - 1)
        + Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
      setShowCompactBpm(compactBpm !== bpm && required > (strip.parentElement?.clientWidth ?? strip.clientWidth) + 1)
    }

    update()
    const observer = new ResizeObserver(update)
    if (strip.parentElement) observer.observe(strip.parentElement)
    return () => observer.disconnect()
  }, [bpm, compactBpm, length, objects])

  return (
    <div ref={stripRef} className="relative mt-auto flex w-max max-w-full items-center gap-2 overflow-hidden rounded-md bg-primary-b5/80 px-2 py-1 text-xs tabular-nums">
      <span ref={bpmMeasureRef} aria-hidden="true" className="invisible pointer-events-none absolute whitespace-nowrap font-bold">{bpm}</span>
      <span ref={lengthMeasureRef} aria-hidden="true" className="invisible pointer-events-none absolute whitespace-nowrap font-bold">{length}</span>
      <span ref={objectsMeasureRef} aria-hidden="true" className="invisible pointer-events-none absolute whitespace-nowrap font-bold">{objects}</span>
      <Tooltip dataMetric="bpm" className="items-center gap-1" content={`BPM: ${bpm}`}>
        <span className="sr-only">BPM</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0 text-primary-l2">
          <path d="M12 11.4V9.1" />
          <path d="m12 17 6.59-6.59" />
          <path d="m15.05 5.7-.218-.691a3 3 0 0 0-5.663 0L4.418 19.695A1 1 0 0 0 5.37 21h13.253a1 1 0 0 0 .951-1.31L18.45 16.2" />
          <circle cx="20" cy="9" r="2" />
        </svg>
        <MetricValue change={bpmChange} original={originalBpm}>
          <strong className="min-w-0 truncate">{moddedBpm ? <AnimatedBpm bpm={moddedBpm} compact={showCompactBpm} /> : '—'}</strong>
        </MetricValue>
      </Tooltip>
      <Tooltip dataMetric="length" className="items-center gap-1" content={`Length: ${length} (time until the last hit object)`}>
        <span className="sr-only">Length</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0 text-primary-l2">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 6v6l4 2" />
        </svg>
        <MetricValue change={lengthChange} original={formatLength(originalLengthSeconds)}>
          <strong className="min-w-0 truncate">{lengthSeconds === null ? '—' : <AnimatedNumber value={lengthSeconds} formatter={lengthFormatter} />}</strong>
        </MetricValue>
      </Tooltip>
      <Tooltip dataMetric="objects" className="items-center gap-1" content={`Objects: ${objects}`}>
        <span className="sr-only">Objects</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0 text-primary-l2">
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="10" />
        </svg>
        <strong className="min-w-0 truncate"><AnimatedNumber value={details.objectCount} formatter={countFormatter} /></strong>
      </Tooltip>
    </div>
  )
}

export default BeatmapMetrics
