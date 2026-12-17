// Builds dist/chrome and dist/firefox from the shared extension/ folder, plus one zip per browser.
const fs = require('fs');
const path = require('path');
const {execFileSync} = require('child_process');

const root = __dirname;
const dist = path.join(root, 'dist');

function readManifest(name) {
    return JSON.parse(fs.readFileSync(path.join(root, 'manifests', name + '.json'), 'utf8'));
}

function build(target) {
    const outDir = path.join(dist, target);
    // top-level keys of the browser's manifest are added to (or replace) those of the base
    const manifest = {...readManifest('base'), ...readManifest(target)};

    fs.cpSync(path.join(root, 'extension'), outDir, {
        recursive: true,
        filter: (source) => path.basename(source) !== '.DS_Store'
    });
    fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    // the MIT license has to be shipped with every copy
    fs.copyFileSync(path.join(root, 'LICENSE.md'), path.join(outDir, 'LICENSE.md'));

    const zipFile = path.join(dist, `lightweight-blocker-${manifest.version}-${target}.zip`);
    execFileSync('zip', ['-q', '-r', '-X', zipFile, '.'], {cwd: outDir, stdio: 'inherit'});
    console.log(`Built ${path.relative(root, outDir)} and ${path.relative(root, zipFile)}`);
}

fs.rmSync(dist, {recursive: true, force: true});
['chrome', 'firefox'].forEach(build);
