import assert from 'node:assert/strict'
import test from 'node:test'
import { createPpFormatter } from '../src/ppFormat.ts'

test('PP keeps normal precision until the scientific threshold', () => {
  for (const digits of [0, 2]) {
    const formatter = createPpFormatter(digits)
    assert.equal(formatter.format(999_999), formatter.formatFull(999_999))
    assert.match(formatter.format(1_000_000), /E6/i)
    assert.notEqual(formatter.format(1_234_567), formatter.formatFull(1_234_567))
    assert.match(formatter.format(-1_000_000), /E6/i)
  }
})
