const test = require('node:test');
const assert = require('node:assert');
const {fakeBrowser, openPopup, settle} = require('./helper');

test('the popup shows the status and switches blocking on and off', async () => {
    const browser = fakeBrowser();
    const page = await openPopup(browser);
    assert.strictEqual(page.currentStatus.textContent, 'Inactive');

    page.currentStatus.click();
    await settle();
    assert.strictEqual(page.currentStatus.textContent, 'Active');
    assert.strictEqual(browser.storage.local.data.isEnabled, true);

    page.currentStatus.click();
    await settle();
    assert.strictEqual(page.currentStatus.textContent, 'Inactive');
    assert.strictEqual(browser.storage.local.data.isEnabled, false);
});

test('the settings button opens the options page', async () => {
    const browser = fakeBrowser();
    const page = await openPopup(browser);

    page.settingsButton.click();

    assert.ok(browser.runtime.optionsPageOpened);
});
