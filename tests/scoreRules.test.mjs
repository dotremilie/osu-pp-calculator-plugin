import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateAccuracy, calculateGrade } from '../src/scoreRules.ts'

test('osu! stable and lazer use different grade thresholds', () => {
  const state = { n300: 91, n100: 9, n50: 0, misses: 0 }
  const accuracy = calculateAccuracy(0, false, state, state)

  assert.equal(calculateGrade(0, false, accuracy, state), 'S')
  assert.equal(calculateGrade(0, true, accuracy, state), 'A')
})

test('lazer osu! accuracy includes slider judgements', () => {
  const perfect = { n300: 2, osuLargeTickHits: 2, sliderEndHits: 1 }
  const score = { n300: 1, n100: 1, osuLargeTickHits: 1, sliderEndHits: 0 }

  assert.equal(calculateAccuracy(0, false, score, perfect), 400 / 600)
  assert.equal(calculateAccuracy(0, true, score, perfect), 430 / 810)
})

test('catch tiny misses reduce accuracy and mania lazer can earn SS with 300s', () => {
  const catchState = { n300: 50, n100: 20, n50: 25, nKatu: 4, misses: 1 }
  assert.equal(calculateAccuracy(2, true, catchState, catchState), 0.95)

  const maniaState = { nGeki: 50, n300: 50, nKatu: 0, n100: 0, n50: 0, misses: 0 }
  const accuracy = calculateAccuracy(3, true, maniaState, maniaState)
  assert.ok(accuracy < 1)
  assert.equal(calculateGrade(3, true, accuracy, maniaState), 'SS')
})
