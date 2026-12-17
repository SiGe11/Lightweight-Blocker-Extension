// Builds one store screenshot around the extension's real pages. The scene is chosen with ?s=popup, options or blocked.
// store/screenshots.js opens this page inside a copy of the built extension, so the paths are relative to its root.
const scene = new URLSearchParams(location.search).get('s');
const $ = (id) => document.getElementById(id);
const icon = '../assets/images/icon_32.png';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// an extension page in the address bar: its name, then the path
function showExtensionAddress(path) {
    $('url').innerHTML = `<span class="chip"><img src="${icon}" alt="">Lightweight Blocker</span><span class="path">${path}</span>`;
}

function openPage(src) {
    return new Promise((resolve) => {
        const frame = document.createElement('iframe');
        frame.className = 'page';
        frame.src = src;
        frame.onload = () => resolve(frame);
        $('content').appendChild(frame);
    });
}

async function showPopup() {
    $('tabIcon').src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5.5" fill="#c9ced4"/></svg>');
    $('tabTitle').textContent = 'Example Domain';
    $('url').textContent = 'example.com';
    // a neutral page under the popup
    $('content').innerHTML = '<div class="fake"><div class="img"></div><div class="h"></div>'
        + '<div class="p"></div>'.repeat(3) + '<div class="p" style="width:70%"></div><br>'
        + '<div class="p"></div>'.repeat(4) + '<div class="p" style="width:45%"></div></div>';
    $('ext').classList.add('on');

    const popup = document.createElement('iframe');
    popup.className = 'popup';
    popup.src = '../src/popup/popup.html';
    // laid out as narrow as possible first, like Chrome does with a popup
    popup.style.width = '1px';
    popup.style.height = '100px';
    document.querySelector('.window').appendChild(popup);
    await new Promise((resolve) => popup.onload = resolve);
    // The page starts as "Inactive" and shows the real state once it has read it. Blocking is on here, so wait for that.
    const status = popup.contentDocument.getElementById('currentStatus');
    for (let tries = 0; status.textContent !== 'Active' && tries < 100; tries++) await wait(50);
    await wait(300);

    // then sized to that content, as Chrome does, so a line that would wrap in Chrome wraps here too
    const body = popup.contentDocument.body;
    body.style.display = 'inline-block';
    const size = body.getBoundingClientRect();
    popup.style.width = Math.ceil(size.width + 40) + 'px';
    popup.style.height = Math.ceil(size.height + 40) + 'px';
    body.style.display = '';
}

async function showOptions() {
    $('tabIcon').src = icon;
    $('tabTitle').textContent = 'LB Options';
    showExtensionAddress('/src/options/options.html');
    const frame = await openPage('../src/options/options.html');
    await wait(300);

    // typed one per line and saved, as a user would
    const page = frame.contentDocument;
    page.getElementById('inputUrl').value = ['www.facebook.com', 'www.youtube.com', 'www.reddit.com', 'x.com', 'www.instagram.com'].join('\n');
    page.getElementById('saveInputUrl').click();
    await wait(500);
}

async function showBlocked() {
    $('tabIcon').src = icon;
    $('tabTitle').textContent = 'Blocked';
    showExtensionAddress('/src/blocked/blocked.html');
    const frame = await openPage('../src/blocked/blocked.html?page=' + encodeURIComponent('https://www.youtube.com/'));
    await wait(300);
    const link = frame.contentDocument.getElementById('pageLink');

    // the browser shows where a link goes while the pointer is on it
    const status = document.createElement('div');
    status.className = 'status';
    status.textContent = link.href;
    $('content').appendChild(status);

    const box = link.getBoundingClientRect();
    const pointer = document.createElement('img');
    pointer.className = 'cursor';
    pointer.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10m0-.5a1.5 1.5 0 0 1 3 0v1m0-.5a1.5 1.5 0 0 1 3 0v1.5m0-1a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.9-2.5L4.3 15a1.5 1.5 0 0 1 2.4-1.8L9 15.5" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>');
    // the fingertip is about 9 px right of the image's corner
    pointer.style.left = (box.left + box.width * 0.45 - 9) + 'px';
    pointer.style.top = (box.top + box.height * 0.6 - 2) + 'px';
    $('content').appendChild(pointer);
}

const scenes = {popup: showPopup, options: showOptions, blocked: showBlocked};
// the title tells store/screenshots.js that the scene is ready
scenes[scene]().then(() => document.title = 'ready');
