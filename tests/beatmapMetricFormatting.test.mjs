import assert from 'node:assert/strict'
import test from 'node:test'
import { formatBpm, formatLength } from '../src/beatmapMetricFormatting.ts'

test('formatLength formats missing, minute, and hour durations', () => {
  assert.equal(formatLength(null), '—')
  assert.equal(formatLength(0), '0:00')
  assert.equal(formatLength(9), '0:09')
  assert.equal(formatLength(125), '2:05')
  assert.equal(formatLength(3661), '1:01:01')
})

test('formatBpm formats missing, constant, and variable tempos', () => {
  assert.equal(formatBpm(null), '—')
  assert.equal(formatBpm({ minimum: 180, maximum: 180, mostly: 180 }), '180')
  assert.equal(formatBpm({ minimum: 179.6, maximum: 180.4, mostly: 180 }), '180')
  assert.equal(formatBpm({ minimum: 120, maximum: 150, mostly: 120 }), '120-150 (mostly 120)')
})
