const { test, expect, _electron: electron } = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');
const MOCHI_ONLINE = process.env.MOCHI_ONLINE === '1';

// Real PCM WAV, decoded by Chromium through the production media protocol.
function wave(seconds, frequency) {
    const rate = 44100, samples = rate * seconds;
    const bytes = Buffer.alloc(44 + samples * 2);
    bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
    bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
    bytes.writeUInt32LE(rate, 24); bytes.writeUInt32LE(rate * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
    bytes.write('data', 36); bytes.writeUInt32LE(samples * 2, 40);
    for (let i = 0; i < samples; i++) bytes.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * frequency / rate) * 9000), 44 + i * 2);
    return bytes;
}

let currentApp;
async function launch(profile, files = []) {
    const env = { ...process.env, MOCHI_USER_DATA: profile, ELECTRON_EXTRA_LAUNCH_ARGS: '--autoplay-policy=no-user-gesture-required' };
    delete env.ELECTRON_RUN_AS_NODE;
    const app = await electron.launch({
        ...(process.env.MOCHI_EXECUTABLE ? { executablePath: process.env.MOCHI_EXECUTABLE } : {}),
        args: [...(process.env.MOCHI_EXECUTABLE ? [] : [path.resolve('.')]), ...files],
        env,
        timeout: 60000,
    });
    currentApp = app;
    const page = await app.firstWindow();
    if (!MOCHI_ONLINE) await page.route('https://*/*', route => {
        route.abort();
    });
    // Wait for React to mount; if it fails, capture the actual DOM for diagnosis
    try {
        await expect(page.locator('.app')).toBeVisible({ timeout: 30000 });
        await expect(page.getByRole('navigation', { name: 'Navigasi utama' })).toBeVisible({ timeout: 15000 });
    } catch (err) {
        const dom = await page.locator('body').innerHTML().catch(() => '<body>empty</body>');
        console.error('FATAL: React did not mount. DOM:', dom.slice(0, 2000));
        throw err;
    }
    return { app, page };
}

async function screenshot(page, info, name) {
    const file = info.outputPath(`${name}.png`);
    try {
        await page.screenshot({ path: file, fullPage: true });
    } catch (error) {
        let dataUrl;
        try {
            dataUrl = await currentApp?.evaluate(async ({ BrowserWindow }) => {
                const win = BrowserWindow.getAllWindows()[0];
                return (await win.webContents.capturePage()).toDataURL();
            });
        } catch {}
        if (!dataUrl) {
            await info.attach(`${name}-capture-unavailable`, { body: error.message, contentType: 'text/plain' });
            await info.attach(`${name}-dom`, { body: await page.locator('body').innerHTML(), contentType: 'text/html' });
            return;
        }
        await fs.writeFile(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
    }
    await info.attach(name, { path: file, contentType: 'image/png' });
}

async function selectTab(page, label) {
    await page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('button', { name: label, exact: true }).click();
}

// Proves real decoding: the media element advances, then the RMS read after the
// equalizer (before the audio device) is above silence.
async function proveAudio(page) {
    await expect.poll(() => page.locator('#mochi-audio').evaluate(a => a.currentTime)).toBeGreaterThan(.4);
    // The sheet backdrop covers the nav bar — close the sheet before switching tabs
    await page.locator('.player-sheet').getByRole('button', { name: 'Tutup pemutar', exact: true }).click();
    await selectTab(page, 'Pengaturan');
    await expect.poll(
        () => page.locator('#audio-level').evaluate(el => parseFloat(el.textContent)),
        { timeout: 10000 },
    ).toBeGreaterThan(0.001);
    await expect(page.locator('#audio-state')).toHaveText('Berjalan');
    // Reopen the full player for the transport checks that follow
    await page.getByRole('button', { name: 'Buka pemutar penuh', exact: true }).click();
    await expect(page.locator('.player-sheet')).toBeVisible({ timeout: 10000 });
}

test('real local audio, seek, transport, equalizer and persistent library', async ({}, info) => {
    const profile = info.outputPath('profile');
    await fs.mkdir(profile, { recursive: true });
    const files = [info.outputPath('Lagu pertama.wav'), info.outputPath('Lagu kedua.wav')];
    await fs.writeFile(files[0], wave(45, 440));
    await fs.writeFile(files[1], wave(45, 660));

    let instance = await launch(profile, files);
    const errors = [];
    instance.page.on('pageerror', err => errors.push(err.message));

    try {
        const { page, app } = instance;

        // ── Home page ──────────────────────────────────────────────
        await screenshot(page, info, 'home-desktop');

        // ── Search: local suggestions ─────────────────────────────
        await selectTab(page, 'Cari');
        await page.getByRole('combobox', { name: 'Cari musik', exact: true }).fill('Lagu');
        await expect(page.getByRole('option', { name: 'Lagu pertama', exact: true })).toBeVisible({ timeout: 10000 });
        await page.keyboard.press('Escape');

        // ── Library: play first track ─────────────────────────────
        await selectTab(page, 'Koleksi');
        await page.getByRole('tab', { name: 'Lagu', exact: true }).click();
        await page.locator('.track-row__main').first().click();
        await expect(page.locator('.player-sheet')).toBeVisible({ timeout: 10000 });
        await proveAudio(page);
        await screenshot(page, info, 'decoded-pcm');

        // ── Pause / resume ────────────────────────────────────────
        await page.locator('#play').click();
        await expect.poll(() => page.locator('#mochi-audio').evaluate(a => a.paused)).toBe(true);
        const pausedTime = await page.locator('#mochi-audio').evaluate(a => a.currentTime);
        await page.waitForTimeout(500);
        expect(await page.locator('#mochi-audio').evaluate(a => a.currentTime)).toBe(pausedTime);
        await page.locator('#play').click();
        await expect.poll(() => page.locator('#mochi-audio').evaluate(a => a.paused)).toBe(false);

        // ── Next / previous (scoped to the sheet; the mini player has same labels) ──
        const sheet = page.locator('.player-sheet');
        await sheet.getByRole('button', { name: 'Lagu berikutnya', exact: true }).click();
        await expect(page.locator('#full-title')).toHaveText('Lagu kedua', { timeout: 5000 });
        await sheet.getByRole('button', { name: 'Lagu sebelumnya', exact: true }).click();
        await expect(page.locator('#full-title')).toHaveText('Lagu pertama', { timeout: 5000 });

        // ── Close player, mobile width ────────────────────────────
        await page.getByRole('button', { name: 'Tutup pemutar', exact: true }).click();

        await app.evaluate(({ BrowserWindow }) => {
            const win = BrowserWindow.getAllWindows()[0];
            const [w, h] = win.getSize();
            win.setBounds({ x: 0, y: 0, width: w, height: h });
            win.setContentSize(412, 892);
        });
        await selectTab(page, 'Beranda');
        await expect(page.getByRole('heading', { name: 'Dengarkan sekarang' })).toBeVisible();
        await screenshot(page, info, 'home-mobile-width');
        expect(await page.locator('html').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 0, 0)');

        // Security: no Node globals leaked to the renderer
        const security = await page.evaluate(() => ({
            require: typeof window.require,
            process: typeof window.process,
        }));
        expect(security).toEqual({ require: 'undefined', process: 'undefined' });
        expect(errors).toEqual([]);

        // ── Persistence: reload and verify ────────────────────────
        await app.close();
        instance = await launch(profile);
        await selectTab(instance.page, 'Koleksi');
        await instance.page.getByRole('tab', { name: 'Lagu', exact: true }).click();
        await expect(instance.page.locator('.track-row__main').first()).toBeVisible();

        // Default persisted volume is 0.7; history grew while tracks played above
        const saved = JSON.parse(await fs.readFile(path.join(profile, 'library.json'), 'utf8'));
        expect(saved.settings.volume).toBeLessThan(1.0);
        expect(saved.history.length).toBeGreaterThan(0);

        await instance.page.locator('.track-row__main').first().click();
        await proveAudio(instance.page);
        await screenshot(instance.page, info, 'persisted-library-audio');
    } finally {
        await instance.app.close().catch(() => {});
    }
});

test('missing audio reports a real error instead of simulated progress', async ({}, info) => {
    const profile = info.outputPath('profile');
    await fs.mkdir(profile, { recursive: true });
    const file = info.outputPath('Akan hilang.wav');
    await fs.writeFile(file, wave(1, 440));

    const { app, page } = await launch(profile, [file]);
    try {
        await fs.unlink(file);
        // Navigate to library and try to play the now-missing file
        await selectTab(page, 'Koleksi');
        await page.getByRole('tab', { name: 'Lagu', exact: true }).click();
        await page.locator('.track-row__main').first().click();
        await expect(page.locator('#playback-status')).toHaveClass(/status-text--error/, { timeout: 30000 });
        expect(await page.locator('#mochi-audio').evaluate(a => a.currentTime)).toBe(0);
        await screenshot(page, info, 'missing-file-error');
    } finally {
        await app.close();
    }
});

test('online search resolves and decodes real YouTube audio', async ({}, info) => {
    test.skip(!MOCHI_ONLINE, 'Network gate runs separately with MOCHI_ONLINE=1.');
    test.setTimeout(240000);
    const profile = info.outputPath('profile');
    await fs.mkdir(profile, { recursive: true });
    const { app, page } = await launch(profile);
    try {
        await selectTab(page, 'Cari');
        await page.getByRole('combobox', { name: 'Cari musik', exact: true }).fill('Rick Astley Never Gonna Give You Up');
        // Scope to the search form: the nav bar also has a "Cari" button
        await page.locator('.search-form').getByRole('button', { name: 'Cari', exact: true }).click();
        await expect(page.locator('.track-row').first()).toBeVisible({ timeout: 120000 });
        await page.locator('.track-row').first().click();
        await expect.poll(() => page.locator('#mochi-audio').evaluate(a => a.currentTime), { timeout: 120000 })
            .toBeGreaterThan(.4);
        await proveAudio(page);
        await screenshot(page, info, 'youtube-real-pcm');
        await info.attach('online-track', {
            body: await page.locator('#full-title').textContent(),
            contentType: 'text/plain',
        });
    } finally {
        await app.close();
    }
});
