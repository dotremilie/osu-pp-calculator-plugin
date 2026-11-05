import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateAccuracy, calculateGrade } from '../src/scoreRules.ts'

test('osu! stable and lazer use different grade thresholds', () => {
  const state = { n300: 91, n100: 9, n50: 0, misses: 0 }
  const accuracy = calculateAccuracy(false, state, state)

  assert.equal(calculateGrade(false, accuracy, state), 'S')
  assert.equal(calculateGrade(true, accuracy, state), 'A')
})

test('lazer osu! accuracy includes slider judgements', () => {
  const perfect = { n300: 2, osuLargeTickHits: 2, sliderEndHits: 1 }
  const score = { n300: 1, n100: 1, osuLargeTickHits: 1, sliderEndHits: 0 }

  assert.equal(calculateAccuracy(false, score, perfect), 400 / 600)
  assert.equal(calculateAccuracy(true, score, perfect), 430 / 810)
})
