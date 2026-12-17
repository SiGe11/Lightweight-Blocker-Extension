const test = require('node:test');
const assert = require('node:assert');
const {fakeBrowser, load, loadBackground, settle} = require('./helper');

const blockedPage = 'ext://src/blocked/blocked.html?page=';

function startBlocker(localData) {
    const browser = fakeBrowser();
    Object.assign(browser.storage.local.data, localData);
    loadBackground(browser);
    return browser;
}

// Returns the redirects made after a navigation.
async function navigate(browser, url, details) {
    browser.webNavigation.onBeforeNavigate.fire({tabId: 1, frameId: 0, url, ...details});
    await settle();
    return browser.tabs.updates;
}

test('a listed site is redirected to the blocked page', async () => {
    const browser = startBlocker({isEnabled: true, urlsToBlock: ['facebook.com']});

    assert.deepStrictEqual(await navigate(browser, 'https://facebook.com/news?id=1'), [
        {tabId: 1, url: blockedPage + 'https%3A%2F%2Ffacebook.com%2Fnews%3Fid%3D1'}
    ]);
});

test('a listed site is blocked in a background tab too', async () => {
    // The fake has no way to tell which tab is active, so asking for it would fail here.
    const browser = startBlocker({isEnabled: true, urlsToBlock: ['facebook.com']});

    const updates = await navigate(browser, 'https://facebook.com/', {tabId: 7});

    assert.strictEqual(updates.length, 1);
    assert.strictEqual(updates[0].tabId, 7);
});

test('a redirect to a listed site is blocked when the page is shown', async () => {
    const browser = startBlocker({isEnabled: true, urlsToBlock: ['facebook.com']});

    // a link shortener: the navigation starts elsewhere and ends on the listed site
    await navigate(browser, 'https://short.example/abc');
    assert.deepStrictEqual(browser.tabs.updates, []);

    browser.webNavigation.onCommitted.fire({tabId: 1, frameId: 0, url: 'https://facebook.com/'});
    await settle();
    assert.deepStrictEqual(browser.tabs.updates, [
        {tabId: 1, url: blockedPage + 'https%3A%2F%2Ffacebook.com%2F'}
    ]);
});

test('nothing is redirected while blocking is off', async () => {
    const off = startBlocker({isEnabled: false, urlsToBlock: ['facebook.com']});
    const neverTurnedOn = startBlocker({urlsToBlock: ['facebook.com']});

    assert.deepStrictEqual(await navigate(off, 'https://facebook.com/'), []);
    assert.deepStrictEqual(await navigate(neverTurnedOn, 'https://facebook.com/'), []);
});

test('a site that is not on the list is not redirected', async () => {
    const browser = startBlocker({isEnabled: true, urlsToBlock: ['facebook.com']});

    await navigate(browser, 'https://example.org/');
    await navigate(browser, 'https://www.facebook.com/');
    await navigate(browser, 'about:blank');

    assert.deepStrictEqual(browser.tabs.updates, []);
});

test('frames inside a page are ignored', async () => {
    const browser = startBlocker({isEnabled: true, urlsToBlock: ['facebook.com']});

    assert.deepStrictEqual(await navigate(browser, 'https://facebook.com/', {frameId: 5}), []);
});

test('the chrome namespace is used when there is no browser namespace', async () => {
    const chrome = fakeBrowser();
    Object.assign(chrome.storage.local.data, {isEnabled: true, urlsToBlock: ['facebook.com']});
    load('background.js', {chrome});

    assert.strictEqual((await navigate(chrome, 'https://facebook.com/')).length, 1);
});

test('a list changed on another device is adopted when this device had the same list', async () => {
    const browser = startBlocker({urlsToBlock: ['a.com']});
    browser.storage.sync.data.urlsToBlock = ['a.com'];

    await browser.storage.sync.set({urlsToBlock: ['a.com', 'b.com']});
    await settle();

    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['a.com', 'b.com']);
});

test('a list changed on another device is not adopted when this device has its own list', async () => {
    const browser = startBlocker({urlsToBlock: ['own.com']});
    browser.storage.sync.data.urlsToBlock = ['a.com'];

    await browser.storage.sync.set({urlsToBlock: ['a.com', 'b.com']});
    await settle();

    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['own.com']);
});

test('a synced list that was removed leaves the local list alone', async () => {
    const browser = startBlocker({urlsToBlock: ['a.com']});

    browser.storage.onChanged.fire({urlsToBlock: {oldValue: ['a.com']}}, 'sync');
    await settle();

    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['a.com']);
});

test('a device without a list adopts the synced one on install and on startup', async () => {
    for (const event of ['onInstalled', 'onStartup']) {
        const browser = fakeBrowser();
        browser.storage.sync.data.urlsToBlock = ['synced.com'];
        loadBackground(browser);

        browser.runtime[event].fire();
        await settle();

        assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['synced.com']);
    }
});

test('a device with a list, even an empty one, keeps it on startup', async () => {
    for (const ownList of [['own.com'], []]) {
        const browser = startBlocker({urlsToBlock: ownList});
        browser.storage.sync.data.urlsToBlock = ['synced.com'];

        browser.runtime.onStartup.fire();
        await settle();

        assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ownList);
    }
});
