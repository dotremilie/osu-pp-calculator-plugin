import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BEATMAP_COVER_ORIGIN,
  fitText,
  getBeatmapCoverUrl,
  getScoreImageFilename,
  loadCover,
  requestBeatmapCoverAccess,
} from '../src/scoreImage'

test('getBeatmapCoverUrl builds production and dev cover URLs', () => {
  assert.equal(getBeatmapCoverUrl(null, false), null)
  assert.equal(getBeatmapCoverUrl('357466', false), 'https://assets.ppy.sh/beatmaps/357466/covers/cover@2x.jpg')
  assert.equal(getBeatmapCoverUrl('357466', true), '/assets-ppy/beatmaps/357466/covers/cover@2x.jpg')
})

test('getScoreImageFilename formats mods with NM fallback', () => {
  assert.equal(getScoreImageFilename('787430', 'lazer', []), 'osu-pp-787430-lazer-NM.png')
  assert.equal(getScoreImageFilename('787430', 'stable', ['HD', 'DT']), 'osu-pp-787430-stable-HD-DT.png')
})

test('fitText truncates overflowing strings with an ellipsis', () => {
  const context = { measureText: (value: string) => ({ width: value.length * 10 }) as TextMetrics }
  assert.equal(fitText(context, 'Short', 100), 'Short')
  assert.equal(fitText(context, 'Hello world title', 70), 'Hello…')
})

test('requestBeatmapCoverAccess handles Firefox, Chrome, and standalone dev contexts', async () => {
  const requested: string[][] = []

  const firefoxGranted = await requestBeatmapCoverAccess({
    browser: {
      runtime: { id: 'osu-pp-calculator-plugin@dotremilie' },
      permissions: {
        request: ({ origins }) => {
          requested.push(origins)
          return Promise.resolve(true)
        },
      },
    },
  })
  assert.equal(firefoxGranted, true)
  assert.deepEqual(requested, [[BEATMAP_COVER_ORIGIN]])

  const chromeDenied = await requestBeatmapCoverAccess({
    chrome: {
      runtime: { id: 'abcdefghijklmnop' },
      permissions: {
        request: () => Promise.resolve(false),
      },
    },
  })
  assert.equal(chromeDenied, false)

  const standaloneDev = await requestBeatmapCoverAccess({})
  assert.equal(standaloneDev, true)
})

test('loadCover returns null cleanly when beatmapSetId is missing or fetch fails', async () => {
  let called = false
  const missing = await loadCover(null, {
    fetchImpl: async () => {
      called = true
      throw new Error('should not fetch')
    },
  })
  assert.equal(missing, null)
  assert.equal(called, false)

  const notFound = await loadCover('357466', {
    isDev: false,
    fetchImpl: async () => new Response(null, { status: 404 }),
  })
  assert.equal(notFound, null)

  const networkError = await loadCover('357466', {
    isDev: false,
    fetchImpl: async () => { throw new Error('offline') },
  })
  assert.equal(networkError, null)

  const fakeBitmap = { width: 900, height: 250, close() {} } as ImageBitmap
  let fetchedUrl = ''
  const loaded = await loadCover('357466', {
    isDev: false,
    fetchImpl: async input => {
      fetchedUrl = String(input)
      return new Response(new Blob(['cover']))
    },
    createBitmap: async () => fakeBitmap,
  })
  assert.equal(fetchedUrl, 'https://assets.ppy.sh/beatmaps/357466/covers/cover@2x.jpg')
  assert.equal(loaded, fakeBitmap)
})
