// The Perfect Matchup logo, and every icon, splash and share image made from it.
// Run: node brand/make-assets.mjs   (uses sharp from server/node_modules and fonts from app/node_modules)
//
// The mark: a heart made of two halves. Raspberry is one person, gold the other; the gold half sits a
// little higher (match, then up), and a spark marks the moment they click. Below 48px the spark is left
// out so the shape stays crisp.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = (p) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); return path.join(root, p); };

// Let the SVG renderer see the brand fonts (Sora) without installing them system-wide.
const fontDir = path.join(root, 'app/node_modules/@expo-google-fonts');
const conf = path.join(os.tmpdir(), 'pm-fonts.conf');
fs.writeFileSync(conf, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include><dir>${fontDir}</dir><cachedir>${os.tmpdir()}/pm-fontcache</cachedir></fontconfig>`);
process.env.FONTCONFIG_FILE = conf;
const sharp = createRequire(path.join(root, 'server/package.json'))('sharp');

const HEART = 'M32 57C17 46.5 5 36.6 5 23.2 5 14.6 11.6 8.5 19.2 8.5c5.4 0 9.6 2.9 12.8 7.4 3.2-4.5 7.4-7.4 12.8-7.4C52.4 8.5 59 14.6 59 23.2 59 36.6 47 46.5 32 57z';
const SPARK = 'M0-10C1.2-3.2 3.2-1.2 10 0 3.2 1.2 1.2 3.2 0 10-1.2 3.2-3.2 1.2-10 0-3.2-1.2-1.2-3.2 0-10z';
const GAP = 2.8, LIFT = 4.5;

const gradients = (p) => `
<linearGradient id="${p}r" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#FF4D80"/><stop offset=".6" stop-color="#D81B4F"/><stop offset="1" stop-color="#A3103A"/></linearGradient>
<linearGradient id="${p}g" x1=".3" y1="1" x2=".7" y2="0"><stop offset="0" stop-color="#FF8A3D"/><stop offset=".55" stop-color="#FFB443"/><stop offset="1" stop-color="#FFE08A"/></linearGradient>
<clipPath id="${p}L"><rect x="-5" y="-5" width="${32 - GAP / 2 + 5}" height="80"/></clipPath>
<clipPath id="${p}R"><rect x="${32 + GAP / 2}" y="-5" width="40" height="80"/></clipPath>`;

/** The mark in a 64-unit box. left/right/spark are fills; pass spark=null for small sizes. */
const mark = (p, { left = `url(#${p}r)`, right = `url(#${p}g)`, spark = '#FFE08A' } = {}) => `
<path d="${HEART}" fill="${left}" clip-path="url(#${p}L)"/>
<g transform="translate(0 ${-LIFT})"><path d="${HEART}" fill="${right}" clip-path="url(#${p}R)"/></g>
${spark ? `<path transform="translate(55 ${7.5 - LIFT}) scale(.42)" d="${SPARK}" fill="${spark}"/>` : ''}`;

// Place the 64-unit mark (its drawn area is about 54 x 57) centred in a w x h box at the given size.
const place = (w, h, size, body, dy = 0) => {
  const s = size / 64;
  return `<g transform="translate(${(w - size) / 2} ${(h - size) / 2 + size * 0.06 + dy}) scale(${s})">${body}</g>`;
};
const svg = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const night = (id) => `<radialGradient id="${id}" cx=".5" cy=".42" r=".72"><stop offset="0" stop-color="#5A0E2C"/><stop offset=".55" stop-color="#2A0716"/><stop offset="1" stop-color="#14030B"/></radialGradient>`;
const png = (buf, file) => sharp(buf).png().toFile(out(file));

// 1. Vector logos for the web and print.
const logoSvg = (spark = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${gradients('a')}</defs><g transform="translate(0 4)">${mark('a', spark ? {} : { spark: null })}</g></svg>\n`;
fs.writeFileSync(out('brand/logo.svg'), logoSvg(true));
fs.writeFileSync(out('brand/logo-small.svg'), logoSvg(false));
fs.writeFileSync(out('site/assets/logo.svg'), logoSvg(true));

// 2. App store icon: full-bleed night with a soft raspberry glow, no transparency (the OS rounds the corners).
await png(svg(1024, 1024, `<defs>${night('n')}${gradients('i')}<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FF3D74" stop-opacity=".45"/><stop offset="1" stop-color="#FF3D74" stop-opacity="0"/></radialGradient></defs>
<rect width="1024" height="1024" fill="url(#n)"/><circle cx="512" cy="540" r="420" fill="url(#glow)"/>${place(1024, 1024, 660, mark('i'))}`), 'app/assets/icon.png');

// 3. Android adaptive icon: mark inside the 66% safe zone over a night background, plus a monochrome silhouette.
await png(svg(1024, 1024, `<defs>${gradients('f')}</defs>${place(1024, 1024, 520, mark('f'))}`), 'app/assets/android-icon-foreground.png');
await png(svg(1024, 1024, `<defs>${night('n')}<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FF3D74" stop-opacity=".4"/><stop offset="1" stop-color="#FF3D74" stop-opacity="0"/></radialGradient></defs><rect width="1024" height="1024" fill="url(#n)"/><circle cx="512" cy="540" r="380" fill="url(#glow)"/>`), 'app/assets/android-icon-background.png');
await png(svg(1024, 1024, `<defs>${gradients('m')}</defs>${place(1024, 1024, 520, mark('m', { left: '#fff', right: '#fff', spark: '#fff' }))}`), 'app/assets/android-icon-monochrome.png');

// 4. Splash: the mark on transparent; the night background colour comes from app.json.
await png(svg(1024, 1024, `<defs>${gradients('s')}</defs>${place(1024, 1024, 740, mark('s'))}`), 'app/assets/splash-icon.png');

// 5. The mark alone, for use inside the app (wordmark, empty states).
await png(svg(512, 512, `<defs>${gradients('k')}</defs>${place(512, 512, 440, mark('k'), -8)}`), 'app/assets/mark.png');

// 6. Favicons: small sizes drop the spark. Each size is drawn from the vector (not shrunk from one PNG) so tabs stay crisp,
// and the heart fills more of the tile the smaller it gets. favicon.ico bundles 16/32/48 for browsers that ask for /favicon.ico.
const tile = (size, spark, fill = 0.86) => svg(size, size, `<defs>${night('n')}${gradients('t')}</defs><rect width="${size}" height="${size}" rx="${size * 0.22}" fill="url(#n)"/>${place(size, size, size * fill, mark('t', spark ? {} : { spark: null }))}`);
const favFill = { 16: 0.98, 32: 0.92, 48: 0.88 };
const fav = {};
for (const px of [16, 32, 48]) fav[px] = await sharp(tile(px * 8, false, favFill[px])).resize(px, px).png().toBuffer();
const ico = (imgs) => {
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4);
  let offset = 6 + 16 * imgs.length; const dir = [];
  for (const [px, buf] of imgs) {
    const d = Buffer.alloc(16); d[0] = px; d[1] = px; d.writeUInt16LE(1, 4); d.writeUInt16LE(32, 6); d.writeUInt32LE(buf.length, 8); d.writeUInt32LE(offset, 12);
    dir.push(d); offset += buf.length;
  }
  return Buffer.concat([head, ...dir, ...imgs.map(([, buf]) => buf)]);
};
const icoBuf = ico([[16, fav[16]], [32, fav[32]], [48, fav[48]]]);
for (const f of ['site/favicon.ico', 'app/public/favicon.ico']) fs.writeFileSync(out(f), icoBuf);
for (const f of ['site/assets/favicon.png', 'app/assets/favicon.png']) fs.writeFileSync(out(f), fav[48]);
fs.writeFileSync(out('site/assets/favicon-32.png'), fav[32]);
fs.writeFileSync(out('site/assets/favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${night('n')}${gradients('v')}</defs><rect width="64" height="64" rx="14" fill="url(#n)"/>${place(64, 64, 64 * 0.88, mark('v', { spark: null }))}</svg>\n`);
fs.copyFileSync(out('site/assets/favicon.svg'), out('app/public/favicon.svg'));
await sharp(svg(180, 180, `<defs>${night('n')}${gradients('t')}</defs><rect width="180" height="180" fill="url(#n)"/>${place(180, 180, 130, mark('t'))}`)).png().toFile(out('site/assets/apple-touch-icon.png'));
fs.copyFileSync(out('site/assets/apple-touch-icon.png'), out('app/public/apple-touch-icon.png'));

// 7. Share image for links (1200x630).
await png(svg(1200, 630, `<defs>${night('n')}${gradients('o')}<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FF3D74" stop-opacity=".5"/><stop offset="1" stop-color="#FF3D74" stop-opacity="0"/></radialGradient></defs>
<rect width="1200" height="630" fill="#14030B"/><rect width="1200" height="630" fill="url(#n)"/><circle cx="270" cy="330" r="300" fill="url(#glow)"/>
${`<g transform="translate(100 150) scale(5.2)">${mark('o')}</g>`}
<text x="490" y="300" font-family="Sora" font-weight="800" font-size="76" fill="#fff" letter-spacing="-3">perfect<tspan fill="#FF9AB6" dx="22">match</tspan></text>
<g transform="translate(1062 214) rotate(-6)"><rect width="104" height="62" rx="14" fill="#FFC83D"/><rect y="44" width="18" height="18" fill="#FFC83D"/><text x="16" y="45" font-family="Sora" font-weight="700" font-size="40" fill="#3B2600">up</text><path d="M85 46V20M76 29l9-9 9 9" fill="none" stroke="#3B2600" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>
<text x="494" y="378" font-family="Sora" font-weight="500" font-size="36" fill="#fff" fill-opacity=".86">Match up. <tspan fill="#FFC83D">Then meet up.</tspan></text>`), 'site/assets/og.png');
console.log('Brand assets written');
