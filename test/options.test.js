const test = require('node:test');
const assert = require('node:assert');
const {fakeBrowser, loadBackground, openOptions, settle} = require('./helper');

const localOnly = /^Saved on this device only/;

async function save(page, text) {
    page.inputUrl.value = text;
    await page.saveInputUrl.click();
}

test('line breaks, tabs, spaces, commas and semicolons separate the entries', async () => {
    const browser = fakeBrowser();
    const page = await openOptions(browser);

    await save(page, 'a.com\nb.com\r\nc.com\td.com e.com,f.com;g.com\n\n');

    const expected = ['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com', 'g.com'];
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, expected);
    assert.deepStrictEqual(browser.storage.sync.data.urlsToBlock, expected);
    assert.strictEqual(page.saveMessage.textContent, 'Saved');
});

test('the local list is shown, not the synced one', async () => {
    const browser = fakeBrowser();
    browser.storage.local.data.urlsToBlock = ['local.com'];
    browser.storage.sync.data.urlsToBlock = ['stale.com'];

    const page = await openOptions(browser);
    assert.strictEqual(page.inputUrl.value, 'local.com');

    await page.saveInputUrl.click();
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['local.com']);
});

test('the local list is shown when nothing is synced', async () => {
    const browser = fakeBrowser();
    browser.storage.local.data.urlsToBlock = ['local.com'];

    assert.strictEqual((await openOptions(browser)).inputUrl.value, 'local.com');
});

test('the synced list is shown only when this device has no list', async () => {
    const withoutList = fakeBrowser();
    withoutList.storage.sync.data.urlsToBlock = ['synced.com'];
    const withEmptyList = fakeBrowser();
    withEmptyList.storage.sync.data.urlsToBlock = ['synced.com'];
    withEmptyList.storage.local.data.urlsToBlock = [];

    assert.strictEqual((await openOptions(withoutList)).inputUrl.value, 'synced.com');
    assert.strictEqual((await openOptions(withEmptyList)).inputUrl.value, '');
});

test('a list too large to sync is saved on this device only, and survives reopening', async () => {
    const browser = fakeBrowser();
    browser.storage.sync.data.urlsToBlock = ['old.com'];
    const list = Array.from({length: 700}, (_, i) => 'site' + i + '.com');

    const page = await openOptions(browser);
    await save(page, list.join('\n'));

    assert.match(page.saveMessage.textContent, localOnly);
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, list);
    assert.deepStrictEqual(browser.storage.sync.data.urlsToBlock, ['old.com']);

    const reopened = await openOptions(browser);
    assert.strictEqual(reopened.inputUrl.value, list.join(' '));
    await reopened.saveInputUrl.click();
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, list);
});

test('the real sync limit decides, not the number of characters', async () => {
    const browser = fakeBrowser();
    const page = await openOptions(browser);

    // under 8000 characters, but over 8192 bytes once stored as a list
    await save(page, Array.from({length: 1800}, (_, i) => i).join(' '));
    assert.ok(page.inputUrl.value.length < 8000);
    assert.match(page.saveMessage.textContent, localOnly);

    // over 8000 characters, but small once the duplicates are gone
    await save(page, 'a.com '.repeat(2000));
    assert.strictEqual(page.saveMessage.textContent, 'Saved');
    assert.deepStrictEqual(browser.storage.sync.data.urlsToBlock, ['a.com']);
});

test('a failing sync is reported as saved on this device only', async () => {
    const browser = fakeBrowser();
    browser.storage.sync.failing = true;
    const page = await openOptions(browser);

    await save(page, 'a.com');

    assert.match(page.saveMessage.textContent, localOnly);
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['a.com']);
});

test('a failing local save is reported, and nothing is synced', async () => {
    const browser = fakeBrowser();
    browser.storage.local.failing = true;
    const page = await openOptions(browser);

    await save(page, 'a.com');

    assert.match(page.saveMessage.textContent, /^Failed to save/);
    assert.deepStrictEqual(browser.storage.sync.data, {});
});

test('input over 10,000,000 characters is cut without cutting an entry, and what is saved is what is shown', async () => {
    const browser = fakeBrowser();
    const page = await openOptions(browser);

    await save(page, 'site.com '.repeat(1200000));

    assert.ok(page.inputUrl.value.length <= 10000000);
    assert.ok(page.inputUrl.value.endsWith(' site.com'));
    assert.match(page.warningMessage.textContent, /truncated/);
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['site.com']);

    // the limit falls inside an entry: it is left out instead of being cut in half
    await save(page, 'a.com ' + 'x'.repeat(9999999) + ' tail.com');
    assert.strictEqual(page.inputUrl.value, 'a.com');
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['a.com']);

    // the limit falls on a separator: every entry before it is whole and kept
    await save(page, 'b.com ' + 'y'.repeat(9999994) + '\nlast.com');
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, ['b.com', 'y'.repeat(9999994)]);

    // one entry longer than the limit: nothing is left
    await save(page, 'z'.repeat(10000005));
    assert.deepStrictEqual(browser.storage.local.data.urlsToBlock, []);

    await save(page, 'a.com');
    assert.strictEqual(page.warningMessage.textContent, '');
});

test('a saved list is the one the blocker uses', async () => {
    const browser = fakeBrowser();
    browser.storage.local.data.isEnabled = true;
    loadBackground(browser);
    const page = await openOptions(browser);

    await save(page, 'facebook.com\ntwitter.com');
    browser.webNavigation.onBeforeNavigate.fire({tabId: 1, frameId: 0, url: 'https://twitter.com/'});
    await settle();

    assert.strictEqual(browser.tabs.updates.length, 1);
});
