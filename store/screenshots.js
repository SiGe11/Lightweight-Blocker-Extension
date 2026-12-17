// Renders the store images in store/ from the extension's real pages: node store/screenshots.js (or npm run screenshots).
// Needs Node 22 or newer and a Chromium that loads unpacked extensions from the command line. Google Chrome no longer
// does (since version 137), but Chromium and Chrome for Testing do. It uses Playwright's copy if one is installed;
// otherwise set CHROMIUM to the browser's executable.
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawn, execFileSync} = require('child_process');

const root = path.join(__dirname, '..');
const sites = ['www.facebook.com', 'www.youtube.com', 'www.reddit.com', 'x.com', 'www.instagram.com'];
// Each scene is laid out in CSS pixels and captured at `scale`, so 640x400 at 2 gives 1280x800 images.
const images = [
    {file: 'screenshot-1-popup.png', page: 'scenes/scene.html?s=popup', width: 640, height: 400, scale: 2},
    {file: 'screenshot-2-options.png', page: 'scenes/scene.html?s=options', width: 640, height: 400, scale: 2},
    {file: 'screenshot-3-blocked.png', page: 'scenes/scene.html?s=blocked', width: 640, height: 400, scale: 2},
    {file: 'promo-small-440x280.png', page: 'scenes/promo.html', width: 440, height: 280, scale: 1}
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, what, timeout = 15000) {
    for (const end = Date.now() + timeout; Date.now() < end; await sleep(100)) {
        const result = await check();
        if (result) return result;
    }
    throw new Error('Timed out waiting for ' + what);
}

function findChromium() {
    if (process.env.CHROMIUM) return process.env.CHROMIUM;

    const caches = [
        path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
        path.join(os.homedir(), '.cache', 'ms-playwright'),
        path.join(process.env.LOCALAPPDATA || '', 'ms-playwright')
    ];
    const executables = [
        'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'Chromium.app/Contents/MacOS/Chromium',
        'chrome',
        'chrome.exe'
    ];
    for (const cache of caches.filter((dir) => fs.existsSync(dir))) {
        const versions = fs.readdirSync(cache)
            .filter((dir) => /^chromium-\d+$/.test(dir))
            .sort((a, b) => b.split('-')[1] - a.split('-')[1]);
        for (const version of versions) {
            for (const platform of fs.readdirSync(path.join(cache, version)).filter((dir) => dir.startsWith('chrome-'))) {
                for (const executable of executables) {
                    const file = path.join(cache, version, platform, executable);
                    if (fs.existsSync(file)) return file;
                }
            }
        }
    }
    throw new Error('No Chromium found. Set CHROMIUM to the executable of Chromium or Chrome for Testing.');
}

// A minimal Chrome DevTools Protocol client over the browser's WebSocket.
async function connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = () => reject(new Error('Could not connect to the browser'));
    });
    let lastId = 0;
    const pending = new Map();
    socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (!pending.has(message.id)) return;
        const {resolve, reject} = pending.get(message.id);
        pending.delete(message.id);
        message.error ? reject(new Error(message.error.message)) : resolve(message.result);
    };
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
        pending.set(++lastId, {resolve, reject});
        socket.send(JSON.stringify({id: lastId, method, params, sessionId}));
    });
    return {send, close: () => socket.close()};
}

async function main() {
    const chromium = findChromium();
    execFileSync(process.execPath, [path.join(root, 'build.js')], {stdio: 'inherit'});

    // the built Chrome extension, with the scenes added next to its own pages
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'lightweight-blocker-screenshots-'));
    const extension = path.join(temp, 'extension');
    const profile = path.join(temp, 'profile');
    fs.cpSync(path.join(root, 'dist', 'chrome'), extension, {recursive: true});
    fs.cpSync(path.join(__dirname, 'scenes'), path.join(extension, 'scenes'), {recursive: true});

    const browser = spawn(chromium, [
        '--headless=new', '--user-data-dir=' + profile, '--remote-debugging-port=0',
        '--disable-extensions-except=' + extension, '--load-extension=' + extension,
        '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--force-color-profile=srgb', '--lang=en-US',
        'about:blank'
    ], {stdio: 'ignore'});
    const exited = new Promise((resolve) => browser.on('exit', resolve));
    let devtools;

    try {
        const portFile = path.join(profile, 'DevToolsActivePort');
        await waitFor(() => fs.existsSync(portFile) && fs.readFileSync(portFile, 'utf8').includes('\n'), 'the browser to start');
        const [port, socketPath] = fs.readFileSync(portFile, 'utf8').split('\n');
        devtools = await connect(`ws://127.0.0.1:${port}${socketPath}`);
        const {send} = devtools;

        // the extension's background script, to set what the pages show
        const worker = await waitFor(async () => (await send('Target.getTargets')).targetInfos.find((target) =>
            target.type === 'service_worker' && target.url.startsWith('chrome-extension://') && target.url.endsWith('/src/background.js')
        ), 'the extension to load (Google Chrome refuses to load it this way; use Chromium or Chrome for Testing)');
        const extensionId = new URL(worker.url).host;
        const {sessionId: workerSession} = await send('Target.attachToTarget', {targetId: worker.targetId, flatten: true});
        const evaluate = async (expression) => {
            const {result, exceptionDetails} = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true}, workerSession);
            if (exceptionDetails) throw new Error('In the extension: ' + (exceptionDetails.exception?.description || exceptionDetails.text));
            return result.value;
        };
        // the worker can be listed a moment before the extension's API is available in it
        await waitFor(() => evaluate(`typeof chrome === 'object' && !!chrome.storage`), 'the extension API');
        const state = JSON.stringify({isEnabled: true, urlsToBlock: sites});
        await evaluate(`chrome.storage.local.set(${state})`);
        // blocking must be on, or the popup shows "Inactive"
        await waitFor(async () => await evaluate(`chrome.storage.local.get(['isEnabled', 'urlsToBlock']).then(JSON.stringify)`) === state, 'the settings to be saved');

        for (const image of images) {
            const {targetId} = await send('Target.createTarget', {url: 'about:blank'});
            const {sessionId} = await send('Target.attachToTarget', {targetId, flatten: true});
            await send('Emulation.setDeviceMetricsOverride', {width: image.width, height: image.height, deviceScaleFactor: image.scale, mobile: false}, sessionId);
            await send('Page.navigate', {url: `chrome-extension://${extensionId}/${image.page}`}, sessionId);
            await waitFor(async () => (await send('Runtime.evaluate', {expression: 'document.title', returnByValue: true}, sessionId)).result.value === 'ready', image.file);
            await sleep(400);
            const {data} = await send('Page.captureScreenshot', {format: 'png'}, sessionId);
            fs.writeFileSync(path.join(__dirname, image.file), Buffer.from(data, 'base64'));
            console.log(`Saved store/${image.file} (${image.width * image.scale}x${image.height * image.scale})`);
            await send('Target.closeTarget', {targetId});
        }
    } finally {
        if (devtools) devtools.close();
        browser.kill();
        await exited;
        fs.rmSync(temp, {recursive: true, force: true});
    }
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
