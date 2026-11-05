import assert from 'node:assert/strict'
import test from 'node:test'
import { getBeatmapDetailsFromText } from '../src/beatmap.ts'

test('beatmap metrics use playable tempo duration and hit object end times', () => {
  const text = `[Metadata]
Title:Example
[Difficulty]
SliderMultiplier:1.4
[TimingPoints]
0,500,4,0,0,100,1,0
2000,-50,4,0,0,100,0,0
6000,400,4,0,0,100,1,0
[HitObjects]
256,192,1000,1,0
256,192,2500,2,0,B|300:192,2,280
256,192,4000,8,0,5000
256,192,7000,128,0,8500:0:0:0:0:
`
  const details = getBeatmapDetailsFromText(text)

  assert.deepEqual(details.bpm, { minimum: 120, maximum: 150, mostly: 120 })
  assert.equal(details.lengthSeconds, 8.5)
  assert.equal(details.objectCount, 4)
})

test('length includes the final slider tail', () => {
  const text = `[Difficulty]
SliderMultiplier:1.4
[TimingPoints]
0,500,4,0,0,100,1,0
2000,-50,4,0,0,100,0,0
[HitObjects]
256,192,1000,1,0
256,192,2500,2,0,B|300:192,2,280
`

  assert.equal(getBeatmapDetailsFromText(text).lengthSeconds, 3.5)
})
