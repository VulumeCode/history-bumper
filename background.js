/*
Default settings. If there is nothing in storage, use these values.
*/
var defaultSettings = {
  onActivated: true,
  onClosed: true,
  onWindowClosed: false,
};


var settingsCache = defaultSettings;

function cacheStoredSettings(storedSettings) {
  settingsCache = storedSettings
}


/*
On startup, check whether we have stored settings.
If we don't, then store the default settings.
*/
async function checkStoredSettings() {
  const storedSettings = await browser.storage.local.get()
  console.log('checkStoredSettings', storedSettings)
  if (!Object.keys(storedSettings).length) {
    browser.storage.local.set(defaultSettings);
  } else {
    cacheStoredSettings(storedSettings)
  }
}

checkStoredSettings()
browser.storage.onChanged.addListener(async (_changes, area) => {
  console.log('onChanged', _changes)
  if (area === "local") {
    checkStoredSettings()
  }
})



// Current URL per tab, so a closed tab bumps the page it was on, not a stale one.
const tabUrls = {};

browser.tabs.query({}).then((tabs) => tabs.forEach((t) => tabUrls[t.id] ??= t.url));
browser.tabs.onUpdated.addListener((tabId, _changeInfo, tab) => tabUrls[tabId] = tab.url, { properties: ["url"] });

async function bump(url) {
  if (!url.match(/^about:/)) {
    await browser.history.addUrl(
      {
        url: url,
        transition: "auto_bookmark"
      }
    )
    console.log("bumped", url);
  }
}


browser.tabs.onActivated.addListener(async (activeInfo) => {
  if (settingsCache.onActivated) {
    console.log("onActivated", activeInfo);
    const tab = await browser.tabs.get(activeInfo.tabId);
    bump(tab.url)
  }
}
);

browser.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === browser.windows.WINDOW_ID_NONE) return; // Firefox lost focus; windows.get(-1) rejects
  if (settingsCache.onActivated) {
    console.log("Newly focused window: ", windowId);
    const win = await browser.windows.get(windowId);

    if (win.type == "normal") {
      let tabs = await browser.tabs.query({ active: true, windowId });
      bump(tabs[0].url);
    }
  }
});

browser.tabs.onRemoved.addListener((tabId, removeInfo) => {
  const url = tabUrls[tabId];
  delete tabUrls[tabId];
  if (url && settingsCache.onClosed) {
    if (!removeInfo.isWindowClosing || settingsCache.onWindowClosed) {
      console.log("onRemoved", url, removeInfo)
      bump(url)
    }
  }
})