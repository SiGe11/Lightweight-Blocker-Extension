# Lightweight Blocker

A minimalist, lightweight site blocker extension for Google Chrome and Firefox, with privacy and security in mind, for productivity.

Add to Firefox: https://addons.mozilla.org/en-US/firefox/addon/lightweight-blocker/

Add to Chrome: https://chrome.google.com/webstore/detail/lightweight-blocker/gppkhppnogcgodjackcgcfoepdngfcpm

- minimalist: the UI and the feature set are extremely basic. The blocker needs to do one thing and do it well: blocking unwanted pages.
- lightweight: the extension must be extremely fast, ensuring no noticeable delay when loading pages.
- private: the extension doesn't collect any data.
- secure: there should be no security holes and security issues with the application.

To ensure these quadruple attributes, we avoid using any third-party libraries and prioritize simplicity and effectiveness in every aspect.
In that way, we can ensure that the extension doesn't have security holes or doesn't collect any
private data.

The whole extension is open source, under MIT license, at: https://github.com/SiGe11/Lightweight-Blocker-Extension

## Configuration
You can configure which pages to block from the Options menu (accessed by right-clicking the extension's icon, or with the settings button in its popup).
You can list the pages to be blocked in the text area. These can be separated with spaces, commas, semicolons or line breaks. The blocker distinguishes between subdomains. You should specify all subdomains, even 'www'.

By default, the blocker is inactive. You can activate it by left-clicking on the icon of the extension and clicking on the
extension's current status.

## Build
Both browsers are built from the shared code in `extension/`. The differences between the manifests are in `manifests/`.
You need Node.js and the `zip` command. There are no dependencies to install.

```
npm run build
```

This runs the tests, and only if they all pass, recreates `dist/chrome`, `dist/firefox`, and one zip per browser for the stores
(`dist/lightweight-blocker-<version>-chrome.zip` and `-firefox.zip`). Each build contains the extension, its manifest and the licenses.
`node build.js` builds without running the tests, and `npm test` runs only the tests. The tests need no browser.

For a new release, change `version` in `manifests/base.json`; both builds take it from there.

To try a build:
- Chrome: open `chrome://extensions`, turn on Developer mode, click "Load unpacked", and select `dist/chrome`.
- Firefox (140 or newer): open `about:debugging#/runtime/this-firefox`, click "Load Temporary Add-on", and select `dist/firefox/manifest.json`.

## Store images
The screenshots (1280x800, for both stores) and Chrome's small promo tile (440x280) are in `store/`. To render them again after a change to the pages:

```
npm run screenshots
```

This builds the extension, opens its real pages in a headless browser, and saves the images. The scenes around the pages are in `store/scenes/`.
It needs Node.js 22 or newer and a browser that can load an unpacked extension from the command line: Chromium or Chrome for Testing,
not Google Chrome (it stopped allowing this in version 137). A Chromium installed by Playwright is found automatically; otherwise set
`CHROMIUM` to the browser's executable, for example `CHROMIUM=/path/to/chrome npm run screenshots`.

## FAQ
### Why do I see the loaded page for some seconds before it is blocked?
To ensure the speed the extension checks the pages for blocking asynchronously. This way it has a quasi-zero impact on pages where
that should be blocked.