import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizePastedNumber } from '../src/pastedNumber.ts'

test('paste accepts grouped whole numbers and decimal commas', () => {
  assert.equal(normalizePastedNumber('1 234 567', false), '1234567')
  assert.equal(normalizePastedNumber('1,234,567', false), '1234567')
  assert.equal(normalizePastedNumber('1.234.567', false), '1234567')
  assert.equal(normalizePastedNumber('98,72', true), '98.72')
  assert.equal(normalizePastedNumber('1 234,56', true), '1234.56')
  assert.equal(normalizePastedNumber('1,234.56', true), '1234.56')
  assert.equal(normalizePastedNumber('1.234,56', true), '1234.56')
  assert.equal(normalizePastedNumber('1,23,45', false), null)
  assert.equal(normalizePastedNumber('1,5', false), null)
})
