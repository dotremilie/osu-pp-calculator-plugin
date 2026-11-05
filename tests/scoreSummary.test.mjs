import assert from 'node:assert/strict'
import test from 'node:test'
import { formatScoreSummary } from '../src/scoreSummary.ts'

const details = { artist: 'AliA', title: 'utopia', version: 'Feelings', creator: 'Akitoshi' }

test('copied summary uses calculated counts and mod overrides', () => {
  const summary = formatScoreSummary('2335100', details, 'lazer', ['DT', 'HD'],
    { DT: { speed_change: '1.75' } }, {
      grade: 'S', silverGrade: true, stars: 8.12, accuracy: 0.9872, pp: 612.34, fcPp: 650.12, ppLoss: 37.78,
      maxCombo: 1546,
      state: { maxCombo: 1500, n300: 1100, n100: 5, n50: 1, misses: 1,
        osuLargeTickHits: 230, sliderEndHits: 210 },
    })

  assert.match(summary, /AliA - utopia \[Feelings\] mapped by Akitoshi/)
  assert.match(summary, /beatmaps\/2335100/)
  assert.match(summary, /DT \(speed change: 1\.75\) \+ HD/)
  assert.match(summary, /98\.72% · 1,500x \/ 1,546x/)
  assert.match(summary, /1,100×300 \/ 5×100 \/ 1×50 \/ 1❌/)
  assert.match(summary, /612\.34pp \(650\.12pp if FC\)$/)
})

test('stable summary includes ScoreV1 score when provided', () => {
  const summary = formatScoreSummary('1', details, 'stable', [], {}, {
    grade: 'A', silverGrade: false, stars: 4, accuracy: 0.95, pp: 100, fcPp: 100, ppLoss: 0,
    maxCombo: 100, state: { maxCombo: 95, n300: 90, n100: 9, n50: 1, misses: 0, legacyTotalScore: 1000000 },
  })
  assert.match(summary, /Stable · NM/)
  assert.match(summary, /95x \/ 100x/)
  assert.match(summary, /90×300 \/ 9×100 \/ 1×50 \/ 0❌/)
  assert.match(summary, /ScoreV1: 1,000,000/)
  assert.match(summary, /\n100\.00pp$/)
})
