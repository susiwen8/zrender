const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const playwright = require('playwright');

const engine = process.argv[2] || 'chrome';
const url = name => pathToFileURL(path.resolve(__dirname, name)).href;

async function regression(page, fallback) {
    await page.goto(url('test.html') + (fallback ? '?fallback' : ''));
    await page.waitForFunction(() => /DONE|FAIL/.test(document.querySelector('#log').textContent));
    const log = await page.locator('#log').textContent();
    console.log(log);
    assert.match(log, /DONE$/);
    const native = await page.evaluate(
        () =>
            'content' in HTMLCanvasElement.prototype &&
            typeof CanvasRenderingContext2D.prototype.drawElementImage === 'function'
    );
    if (fallback || engine === 'chrome') {
        assert.equal(native, !fallback, 'Chrome must exercise the native path before forced fallback');
    }
    assert.equal(log.includes('PASS unsupported fallback'), !native);
    return native;
}

async function main() {
    const browser =
        engine === 'chrome'
            ? await playwright.chromium.launch({channel: 'chrome'})
            : await playwright[engine].launch();
    try {
        console.log(engine, browser.version());
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const native = await regression(page, false);
        if (native) {
            await regression(page, true);
        }
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
