// When a new tab opens a GitHub page that is already open, switch to the open tab
// and close the new one. Navigation inside an existing tab is left alone.
const wghBrowser = globalThis.browser && globalThis.browser.tabs ? globalThis.browser : globalThis.chrome;
const WGH_DEDUPE_ORIGINS = new Set(['https://github.com', 'https://gist.github.com']);
const WGH_DEDUPE_URL_PATTERNS = ['https://github.com/*', 'https://gist.github.com/*'];
// Tracking parameters GitHub adds to notification and email links; they do not change the page.
const WGH_IGNORED_PARAMS = ['notification_referrer_id', 'notifications_query', 'email_source', 'email_token'];
// Tabs created since the extension started that have not reached their first web page yet.
const wghNewTabs = new Map();

// Identifies the page: origin, path without trailing slashes, and meaningful query. The hash is
// excluded so a link to a comment still finds the open issue or pull request.
function getPageKey(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (error) {
    return null;
  }
  if (!WGH_DEDUPE_ORIGINS.has(parsed.origin)) return null;
  WGH_IGNORED_PARAMS.forEach((name) => parsed.searchParams.delete(name));
  const path = parsed.pathname.replace(/\/+$/, '') || '/';
  return parsed.origin + path + parsed.search;
}

function getHash(url) {
  const index = url.indexOf('#');
  return index === -1 ? '' : url.slice(index);
}

// Picks the open tab to switch to: same window first, then the most recently used.
function findOpenTab(tabs, newTab, url, openerTabId) {
  const key = getPageKey(url);
  if (!key) return null;
  const matches = tabs.filter((tab) => tab.id !== newTab.id && !!tab.incognito === !!newTab.incognito &&
    getPageKey(tab.url || '') === key);
  // Duplicate Tab opens a copy whose opener is the original; that copy is intentional.
  if (matches.some((tab) => tab.id === openerTabId)) return null;
  matches.sort((a, b) => (b.windowId === newTab.windowId) - (a.windowId === newTab.windowId) ||
    (b.lastAccessed || 0) - (a.lastAccessed || 0));
  return matches[0] || null;
}

async function switchToOpenTab(newTab, url, openerTabId) {
  if (!getPageKey(url)) return;
  const tabs = await wghBrowser.tabs.query({url: WGH_DEDUPE_URL_PATTERNS});
  const openTab = findOpenTab(tabs, newTab, url, openerTabId);
  if (!openTab) return;
  const hash = getHash(url);
  const properties = {};
  if (hash && hash !== getHash(openTab.url)) {
    // Only the fragment changes, so the open page scrolls instead of reloading.
    properties.url = openTab.url.split('#')[0] + hash;
  }
  if (newTab.active) properties.active = true;
  if (Object.keys(properties).length) await wghBrowser.tabs.update(openTab.id, properties);
  if (newTab.active) await wghBrowser.windows.update(openTab.windowId, {focused: true});
  await wghBrowser.tabs.remove(newTab.id);
}

wghBrowser.tabs.onCreated.addListener((tab) => {
  wghNewTabs.set(tab.id, tab.openerTabId);
});

wghBrowser.tabs.onRemoved.addListener((tabId) => {
  wghNewTabs.delete(tabId);
});

wghBrowser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!changeInfo.url || !wghNewTabs.has(tabId)) return;
  // The new-tab page and about:blank come first when typing an address; wait for the real page.
  if (!/^https?:/.test(changeInfo.url)) return;
  const openerTabId = wghNewTabs.get(tabId);
  wghNewTabs.delete(tabId);
  switchToOpenTab(tab, changeInfo.url, openerTabId).catch((error) => {
    console.error('Wide GitHub: could not switch to the open tab', error);
  });
});
