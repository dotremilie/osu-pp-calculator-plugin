import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import BeatmapMetrics from '../src/BeatmapMetrics'
import type { BeatmapDetails } from '../src/beatmap'

const details: BeatmapDetails = {
  beatmapSetId: null,
  title: '', artist: '', version: '', creator: '',
  circleSize: null, approachRate: null, overallDifficulty: null, drainRate: null,
  bpm: { minimum: 120, maximum: 150, mostly: 120 },
  lengthSeconds: 8.5,
  objectCount: 4,
}

function metric(markup: string, name: string): string {
  return (markup.match(new RegExp(`data-metric="${name}"[\\s\\S]*?<strong[^>]*>(.*?)</strong>`))?.[1] ?? '')
    .replace(/<[^>]+>/g, '')
}

function metricRegion(markup: string, name: string): string {
  const start = markup.indexOf(`data-metric="${name}"`)
  const end = markup.indexOf('data-metric=', start + 1)
  return markup.slice(start, end < 0 ? undefined : end)
}

test('BPM and time follow the effective playback rate', () => {
  const normal = renderToStaticMarkup(createElement(BeatmapMetrics, { details, clockRate: 1 }))
  const faster = renderToStaticMarkup(createElement(BeatmapMetrics, { details, clockRate: 1.5 }))
  const custom = renderToStaticMarkup(createElement(BeatmapMetrics, { details, clockRate: 1.25 }))
  const slower = renderToStaticMarkup(createElement(BeatmapMetrics, { details, clockRate: 0.75 }))

  assert.equal(metric(normal, 'bpm'), '120-150 (mostly 120)')
  assert.equal(metric(normal, 'length'), '0:09')
  assert.equal(metric(faster, 'bpm'), '180-225 (mostly 180)')
  assert.equal(metric(faster, 'length'), '0:06')
  assert.equal(metric(custom, 'bpm'), '150-188 (mostly 150)')
  assert.equal(metric(custom, 'length'), '0:07')
  assert.equal(metric(slower, 'bpm'), '90-113 (mostly 90)')
  assert.equal(metric(slower, 'length'), '0:12')

  for (const name of ['bpm', 'length']) {
    assert.ok(!metricRegion(normal, name).includes('text-[#b3d944]'))
    assert.ok(!metricRegion(normal, name).includes('text-[#ed7887]'))
  }
  assert.ok(metricRegion(faster, 'bpm').includes('text-[#b3d944]'))
  assert.ok(metricRegion(faster, 'bpm').includes('increased from 120-150 (mostly 120)'))
  assert.ok(metricRegion(faster, 'length').includes('text-[#ed7887]'))
  assert.ok(metricRegion(faster, 'length').includes('decreased from 0:09'))
  assert.ok(metricRegion(slower, 'bpm').includes('text-[#ed7887]'))
  assert.ok(metricRegion(slower, 'length').includes('text-[#b3d944]'))
})
