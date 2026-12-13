// Draws the app icon: a padlock that is also a gullak (coin slot), in the ₹100 lavender.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const art = (scale = 1) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <path d="M190 236V184a66 66 0 0 1 132 0v52" fill="none" stroke="#ffffff" stroke-width="34" stroke-linecap="round"/>
    <rect x="132" y="222" width="248" height="190" rx="44" fill="#CFC3F7"/>
    <circle cx="256" cy="284" r="30" fill="#E0A019"/>
    <circle cx="256" cy="284" r="19" fill="none" stroke="#B57F0C" stroke-width="5"/>
    <rect x="216" y="303" width="80" height="22" fill="#CFC3F7"/>
    <rect x="198" y="296" width="116" height="16" rx="8" fill="#3B2790"/>
    <path d="M176 360h160" stroke="#A993EE" stroke-width="10" stroke-linecap="round"/>
  </g>`;
const svg = (scale, rx) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6A4FD6"/><stop offset="1" stop-color="#4A2FB0"/></linearGradient></defs>
  <rect width="512" height="512" rx="${rx}" fill="url(#g)"/>${art(scale)}</svg>`;

writeFileSync('public/icons/icon.svg', svg(1, 112));
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, scale, rx] of [['icon-192.png', 192, 1, 112], ['icon-512.png', 512, 1, 112], ['icon-maskable-512.png', 512, 0.78, 0]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${svg(scale, rx).replace('<svg ', `<svg width="${size}" height="${size}" `)}`);
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: true });
}
await browser.close();
console.log('icons done');
