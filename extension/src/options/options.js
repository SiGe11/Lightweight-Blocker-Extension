if (!globalThis.browser) globalThis.browser = chrome;

function constructOptions() {
    function setBlockingUrls(result) {
        // directly set the textarea value to avoid a redundant local variable
        inputUrl.value = Array.from(result.urlsToBlock || []).join(' ');
    }

    browser.storage.local.get(['urlsToBlock']).then(function (result) {
        setBlockingUrls(result);
        // the local list is the one that is enforced; sync is only used if this device has no list yet
        if (result.urlsToBlock === undefined) {
            browser.storage.sync.get(['urlsToBlock']).then(setBlockingUrls).catch(()=>{});
        }
    }).catch(()=>{});

    saveInputUrl.addEventListener('click', saveUrl);
}

function sanitizeInput(str) {
    return str.replace(/[^a-zA-Z\d-._~:/?#[\]@!$&'()*+,;=\s]/g, "");
}

async function saveUrl() {
    inputUrl.value = sanitizeInput(inputUrl.value);
    warningMessage.textContent = '';
    if (inputUrl.value.length > 10000000) {
        warningMessage.textContent = 'Input exceeds 10,000,000 characters. Data is truncated.';
        // cut after the last whole entry, so that no entry is cut in half
        let end = 10000000;
        while (end > 0 && !/[\s,;]/.test(inputUrl.value[end])) end--;
        inputUrl.value = inputUrl.value.slice(0, end);
    }
    let urlsToBlock = Array.from(new Set(inputUrl.value.split(/\s|,|;/).filter(Boolean)));

    try {
        await browser.storage.local.set({urlsToBlock: urlsToBlock});
    } catch (error) {
        saveMessage.textContent = 'Failed to save: ' + error.message;
        return;
    }
    try {
        await browser.storage.sync.set({urlsToBlock: urlsToBlock});
        saveMessage.textContent = 'Saved';
    } catch (error) {
        saveMessage.textContent = 'Saved on this device only. The list is too large to sync, or sync is not available.';
    }
}

constructOptions();
