// A small fake of the browser's extension API, and loaders that run the real scripts
// from extension/src against it.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const srcDir = path.join(__dirname, '..', 'extension', 'src');

// lets the promises started by an event handler finish
const settle = () => new Promise((resolve) => setImmediate(resolve));

function fakeEvent() {
    const listeners = [];
    return {
        addListener: (listener) => listeners.push(listener),
        fire: (...args) => listeners.forEach((listener) => listener(...args))
    };
}

// Set `failing` to make every write fail. An area with maxItemBytes rejects larger items, like storage.sync.
function fakeStorageArea(areaName, onChanged, maxItemBytes) {
    const area = {
        data: {},
        failing: false,
        async get(keys) {
            const result = {};
            for (const key of keys) {
                if (key in area.data) result[key] = structuredClone(area.data[key]);
            }
            return result;
        },
        async set(items) {
            if (area.failing) throw new Error(areaName + ' storage is not available');
            const changes = {};
            for (const [key, value] of Object.entries(items)) {
                if (maxItemBytes && Buffer.byteLength(key + JSON.stringify(value)) > maxItemBytes) {
                    throw new Error('QUOTA_BYTES_PER_ITEM quota exceeded');
                }
                changes[key] = {oldValue: area.data[key], newValue: structuredClone(value)};
            }
            for (const key of Object.keys(changes)) {
                area.data[key] = structuredClone(changes[key].newValue);
            }
            onChanged.fire(changes, areaName);
        }
    };
    return area;
}

function fakeBrowser() {
    const onChanged = fakeEvent();
    const tabs = {
        // every redirect that was asked for
        updates: [],
        async update(tabId, properties) {
            tabs.updates.push({tabId, url: properties.url});
        }
    };
    return {
        storage: {
            local: fakeStorageArea('local', onChanged),
            sync: fakeStorageArea('sync', onChanged, 8192),
            onChanged
        },
        webNavigation: {onBeforeNavigate: fakeEvent(), onCommitted: fakeEvent()},
        runtime: {
            onInstalled: fakeEvent(),
            onStartup: fakeEvent(),
            getURL: (file) => 'ext://' + file,
            optionsPageOpened: false,
            async openOptionsPage() {
                this.optionsPageOpened = true;
            }
        },
        tabs
    };
}

function fakeElement() {
    const listeners = {};
    return {
        value: '',
        textContent: '',
        href: '',
        disabled: false,
        addEventListener: (type, listener) => listeners[type] = listener,
        click: () => listeners.click()
    };
}

function load(file, globals) {
    const context = vm.createContext({URL, URLSearchParams, ...globals});
    vm.runInContext(fs.readFileSync(path.join(srcDir, file), 'utf8'), context, {filename: file});
}

function loadBackground(browser) {
    load('background.js', {browser});
}

async function openOptions(browser) {
    const page = {
        inputUrl: fakeElement(),
        saveInputUrl: fakeElement(),
        saveMessage: fakeElement(),
        warningMessage: fakeElement()
    };
    load('options/options.js', {browser, ...page});
    await settle();
    return page;
}

async function openPopup(browser) {
    const page = {currentStatus: fakeElement(), settingsButton: fakeElement()};
    load('popup/popup.js', {browser, currentStatus: page.currentStatus, document: {getElementById: () => page.settingsButton}});
    await settle();
    return page;
}

// Returns the link of the blocked page, opened with the given query string.
function openBlockedPage(search) {
    const pageLink = fakeElement();
    load('blocked/blocked.js', {window: {location: {search}}, document: {getElementById: () => pageLink}});
    return pageLink;
}

module.exports = {fakeBrowser, load, loadBackground, openOptions, openPopup, openBlockedPage, settle};
