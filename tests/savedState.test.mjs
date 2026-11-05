import assert from 'node:assert/strict'
import test from 'node:test'
import { readBeatmapState, readSavedState, saveBeatmapState, saveScoreType } from '../src/savedState.ts'

function storage() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
}

test('mode and beatmap settings survive independently', () => {
  const local = storage()
  saveScoreType('stable', local)
  saveBeatmapState('111', { topMods: { nm: ['HD'], hr: [], dt: [] } }, local)
  saveBeatmapState('111', { simulator: { selectedMods: ['DT'], modSettings: { DT: { speed_change: '1.25' } }, inputValues: { accuracy: '98.72', n100: '3' } } }, local)
  saveBeatmapState('222', { simulator: { selectedMods: ['HR'], modSettings: {}, inputValues: { misses: '2' } } }, local)

  assert.equal(readSavedState(local).scoreType, 'stable')
  assert.deepEqual(readBeatmapState('111', local).topMods.nm, ['HD'])
  assert.equal(readBeatmapState('111', local).simulator.modSettings.DT.speed_change, '1.25')
  assert.equal(readBeatmapState('111', local).simulator.inputValues.accuracy, '98.72')
  assert.equal(readBeatmapState('222', local).simulator.inputValues.misses, '2')
  assert.equal(readBeatmapState('111', local).simulator.inputValues.misses, undefined)
})

test('malformed saved data falls back to defaults', () => {
  const local = storage()
  local.setItem('osu-pp-calculator-state-v1', '{broken')
  assert.equal(readSavedState(local).scoreType, 'lazer')
  assert.deepEqual(readBeatmapState('1', local).simulator.selectedMods, [])
})
