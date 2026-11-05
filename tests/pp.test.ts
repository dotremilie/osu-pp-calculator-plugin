import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateCommonFc, simulateScore } from '../src/pp'

const objects = [
  '256,192,1000,2,0,B|356:192,1,240',
  ...Array.from({ length: 80 }, (_, index) =>
    `${64 + index % 5 * 90},${64 + index % 3 * 120},${1600 + index * 260},1,0,0:0:0:0:`),
]
const beatmap = `osu file format v14
[General]
AudioFilename: test.mp3
Mode: 0
[Metadata]
Title:Adapter test
Artist:Test
Creator:Test
Version:Normal
[Difficulty]
HPDrainRate:5
CircleSize:4
OverallDifficulty:8
ApproachRate:9
SliderMultiplier:1.4
SliderTickRate:1
[TimingPoints]
0,500,4,2,0,100,1,0
[HitObjects]
${objects.join('\n')}
`

test('full combo table uses standard difficulty and decreasing accuracy', async () => {
  const [nm, hd, dt] = await calculateCommonFc(beatmap, true, ['', 'HD', 'DT'])
  for (const result of [nm, hd, dt]) {
    assert.ok(Number.isFinite(result.stars) && result.stars > 0)
    assert.ok(result.pp100 > result.pp99 && result.pp99 > result.pp98)
  }
  assert.notEqual(hd.stars, nm.stars)
  assert.notEqual(dt.stars, nm.stars)
})

test('simulated score forwards hit counts, slider misses, and Classic scoring', async () => {
  const perfect = await simulateScore(beatmap, true, [], {})
  const partial = await simulateScore(beatmap, true, [], {
    n100: 3, misses: 1, largeTickHits: 0, sliderEndHits: 0,
  })
  const stable = await simulateScore(beatmap, false, [], {})
  const classic = await simulateScore(beatmap, true, [{ acronym: 'CL' }], { n100: 3 })
  const classicWithHeads = await simulateScore(beatmap, true,
    [{ acronym: 'CL', settings: { no_slider_head_accuracy: false } }], { n100: 3 })
  assert.equal(perfect.state.n300, objects.length)
  assert.equal(partial.state.n100, 3)
  assert.equal(partial.state.misses, 1)
  assert.equal(partial.isFc, false)
  assert.ok(partial.pp < perfect.pp)
  assert.ok(partial.ppLoss > 0)
  assert.notEqual(stable.pp, perfect.pp)
  assert.notEqual(classic.pp, classicWithHeads.pp)
})

test('dropped slider ends reduce combo and show the loss to an FC with all slider hits', async () => {
  const sliderObjects = Array.from({ length: 100 }, (_, index) => {
    const x = index % 2 ? 400 : 100
    const y = index % 4 < 2 ? 100 : 300
    const time = 1000 + index * 420
    return index % 3 === 0
      ? `${x},${y},${time},2,0,B|${x + (index % 2 ? -120 : 120)}:${y},1,180`
      : `${x},${y},${time},1,0,0:0:0:0:`
  })
  const sliderBeatmap = beatmap.replace(objects.join('\n'), sliderObjects.join('\n'))
  const perfect = await simulateScore(sliderBeatmap, true, [], {})
  const sliderEndHits = (perfect.perfectState.sliderEndHits ?? 0) - 1
  const droppedEnd = await simulateScore(sliderBeatmap, true, [], { sliderEndHits })

  assert.equal(droppedEnd.state.misses, 0)
  assert.equal(droppedEnd.state.maxCombo, perfect.maxCombo - 1)
  assert.ok(droppedEnd.pp < perfect.pp)
  assert.equal(droppedEnd.fcPp, perfect.pp)
  assert.ok(droppedEnd.ppLoss > 0)
})

test('speed and difficulty settings reach the calculator', async () => {
  const base = await simulateScore(beatmap, true, [], {})
  const doubleTime = await simulateScore(beatmap, true, [{ acronym: 'DT' }], {})
  const speed = await simulateScore(beatmap, true, [{ acronym: 'DT', settings: { speed_change: 1.25 } }], {})
  const halfTime = await simulateScore(beatmap, true, [{ acronym: 'HT' }], {})
  const adjusted = await simulateScore(beatmap, true, [{ acronym: 'DA', settings: { circle_size: 5, approach_rate: 8, overall_difficulty: 7 } }], {})
  assert.notEqual(speed.stars, base.stars)
  assert.equal(base.beatmapStats.clockRate, 1)
  assert.equal(doubleTime.beatmapStats.clockRate, 1.5)
  assert.equal(speed.beatmapStats.clockRate, 1.25)
  assert.equal(halfTime.beatmapStats.clockRate, 0.75)
  assert.equal(adjusted.beatmapStats.circleSize, 5)
  assert.equal(adjusted.beatmapStats.approachRate, 8)
  assert.equal(adjusted.beatmapStats.overallDifficulty, 7)
})

test('unsupported modes and impossible score fields fail clearly', async () => {
  await assert.rejects(simulateScore(beatmap.replace('Mode: 0', 'Mode: 3'), true, [], {}), /only osu!standard/i)
  await assert.rejects(simulateScore(beatmap, true, [], { misses: objects.length + 1 }), /hit counts exceed/i)
})
