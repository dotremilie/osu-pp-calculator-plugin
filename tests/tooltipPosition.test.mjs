import assert from 'node:assert/strict'
import test from 'node:test'
import { getTooltipPosition } from '../src/tooltipPosition.ts'

const area = { left: 0, top: 0, right: 520, bottom: 600 }
const bubble = { width: 180, height: 80 }

test('tooltips stay inside the popup at every edge', () => {
  for (const anchor of [
    { left: 0, right: 30, top: 0, bottom: 20 },
    { left: 490, right: 520, top: 0, bottom: 20 },
    { left: 0, right: 30, top: 580, bottom: 600 },
    { left: 490, right: 520, top: 580, bottom: 600 },
  ]) {
    const position = getTooltipPosition(anchor, bubble, area)
    assert.ok(position.left >= area.left + 12)
    assert.ok(position.left + bubble.width <= area.right - 12)
    assert.ok(position.top >= area.top + 12)
    assert.ok(position.top + bubble.height <= area.bottom - 12)
  }
})

test('oversized tooltips are limited to the visible popup area', () => {
  const smallArea = { left: 100, top: 50, right: 240, bottom: 140 }
  const position = getTooltipPosition(
    { left: 150, right: 170, top: 80, bottom: 100 },
    { width: 300, height: 200 }, smallArea,
  )
  assert.deepEqual(position, { left: 112, top: 62, maxWidth: 116, maxHeight: 66 })
})
