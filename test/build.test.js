const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const root = path.join(__dirname, '..');
const readManifest = (target) => JSON.parse(fs.readFileSync(path.join(root, 'dist', target, 'manifest.json'), 'utf8'));

test('the build makes a Chrome and a Firefox extension from the same code', () => {
    execFileSync(process.execPath, ['build.js'], {cwd: root});
    const chrome = readManifest('chrome');
    const firefox = readManifest('firefox');

    assert.deepStrictEqual(chrome.background, {service_worker: 'src/background.js'});
    assert.deepStrictEqual(firefox.background, {scripts: ['src/background.js']});
    assert.strictEqual(chrome.browser_specific_settings, undefined);
    assert.strictEqual(firefox.browser_specific_settings.gecko.id, 'lightweight-blocker@sige25.dev');
    assert.deepStrictEqual(firefox.browser_specific_settings.gecko.data_collection_permissions, {required: ['none']});

    for (const manifest of [chrome, firefox]) {
        assert.strictEqual(manifest.manifest_version, 3);
        assert.strictEqual(manifest.name, 'Lightweight Blocker');
        assert.deepStrictEqual(manifest.permissions, ['storage', 'webNavigation']);
        assert.strictEqual(manifest.icons['128'], 'assets/images/icon_128.png');
    }
    for (const target of ['chrome', 'firefox']) {
        const dir = path.join(root, 'dist', target);
        // only the extension itself, so no tests or build files
        assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['LICENSE.md', 'assets', 'licenses', 'manifest.json', 'src']);
        assert.ok(fs.existsSync(path.join(dir, firefox.background.scripts[0])));
        assert.ok(fs.existsSync(path.join(dir, firefox.icons['128'])));
        assert.ok(fs.existsSync(path.join(root, 'dist', `lightweight-blocker-${firefox.version}-${target}.zip`)));
    }
});
