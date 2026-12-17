if (!globalThis.browser) globalThis.browser = chrome;

// Checked before a page starts loading, and again when it is shown, so that a redirect
// to a listed site (for example from a link shortener) is blocked too.
browser.webNavigation.onBeforeNavigate.addListener(onNavigation);
browser.webNavigation.onCommitted.addListener(onNavigation);

function onNavigation(details) {
    // only the page of the tab itself, not the frames inside it
    if (details.frameId !== 0) return;

    browser.storage.local.get(['isEnabled']).then(function (result) {
        if (result.isEnabled) {
            checkBlocking(details.tabId, details.url);
        }
    });
}

browser.storage.onChanged.addListener(function (changes, areaName) {
    if (areaName === 'sync' && changes.urlsToBlock) {
        copySyncedList(changes.urlsToBlock.newValue, changes.urlsToBlock.oldValue);
    }
});

browser.runtime.onInstalled.addListener(adoptSyncedList);
browser.runtime.onStartup.addListener(adoptSyncedList);

async function checkBlocking(tabId, navUrl) {
    browser.storage.local.get(['urlsToBlock']).then(async function (result) {
        let urlsToBlock = new Set(result.urlsToBlock || []);
        const urlObj = new URL(navUrl);
        let tabDomain = urlObj.hostname;
        if (!tabDomain || tabDomain.trim().length === 0) {
            return;
        }
        if (urlsToBlock.has(tabDomain)) {
            await blockUrls(tabId, navUrl);
        }
    });
}

async function blockUrls(blockedTabId, originalUrl) {
    const blockedPage = browser.runtime.getURL(
        `src/blocked/blocked.html?page=${encodeURIComponent(originalUrl)}`
    );
    await browser.tabs.update(blockedTabId, {url: blockedPage});
}

// Copies the synced list to this device, unless the device has its own, different list
// (for example one that is too large to sync).
async function copySyncedList(newList, oldList) {
    if (!newList) return;

    const result = await browser.storage.local.get(['urlsToBlock']);
    if (result.urlsToBlock === undefined || JSON.stringify(result.urlsToBlock) === JSON.stringify(oldList)) {
        await browser.storage.local.set({urlsToBlock: newList});
    }
}

// A device without a list takes over the one that is already synced.
async function adoptSyncedList() {
    const result = await browser.storage.sync.get(['urlsToBlock']);
    await copySyncedList(result.urlsToBlock);
}
