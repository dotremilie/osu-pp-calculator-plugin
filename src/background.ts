import browser from 'webextension-polyfill'
import { getBeatmapIdFromUrl } from './beatmap'

const run = (promise: Promise<unknown>): void => {
  void promise.catch(console.error)
}

const updateActionForTab = async (tabId: number, url?: string): Promise<void> => {
  const isDevelopmentBuild = import.meta.env.VITE_USE_SAMPLE_BEATMAP === 'true'
  const isAvailable = isDevelopmentBuild || getBeatmapIdFromUrl(url) !== null
  let title = 'Open an osu! beatmap to use this extension'

  if (isDevelopmentBuild) {
    title = 'Load development beatmap'
  } else if (isAvailable) {
    title = 'Load this osu! beatmap'
  }

  await Promise.all([
    isAvailable ? browser.action.enable(tabId) : browser.action.disable(tabId),
    browser.action.setTitle({ tabId, title }),
  ])
}

const syncAllTabs = async (): Promise<void> => {
  await browser.action.disable()
  const tabs = await browser.tabs.query({})

  await Promise.all(tabs.map(tab => tab.id === undefined
    ? Promise.resolve()
    : updateActionForTab(tab.id, tab.url)))
}

browser.tabs.onCreated.addListener(tab => {
  if (tab.id !== undefined) {
    run(updateActionForTab(tab.id, tab.url))
  }
})

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url !== undefined || changeInfo.status === 'loading') {
    run(updateActionForTab(tabId, changeInfo.url ?? tab.url))
  }
})

browser.tabs.onActivated.addListener(({ tabId }) => {
  run(browser.tabs.get(tabId).then(tab => updateActionForTab(tabId, tab.url)))
})

browser.runtime.onInstalled.addListener(() => {
  run(syncAllTabs())
})

browser.runtime.onStartup.addListener(() => {
  run(syncAllTabs())
})

run(syncAllTabs())
