// Post-build image compression: runs after `astro build` so the deployed
// artifact ships smaller images without changing the source assets.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import sharp from 'sharp';

const DIST = 'dist';

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

async function recompress(file, maxWidth, quality) {
  const original = (await stat(file)).size;
  const image = sharp(file);
  const meta = await image.metadata();
  const pipeline = meta.width > maxWidth ? image.resize({ width: maxWidth }) : image;
  const data = await pipeline.webp({ quality, effort: 6 }).toBuffer();
  if (data.length < original * 0.92) await writeFile(file, data);
}

let before = 0;
let after = 0;

for await (const file of walk(DIST)) {
  const rel = path.relative(DIST, file).split(path.sep).join('/');
  const isHobby = rel.startsWith('images/hobby/') && rel.endsWith('.webp');
  const isMedia = rel.startsWith('media/') && rel.endsWith('.webp');
  const isCover = /^images\/(voidtype-cover|study-path-cover|study-path-workflow)\.webp$/.test(rel);
  if (!isHobby && !isMedia && !isCover) continue;
  before += (await stat(file)).size;
  await recompress(file, isHobby ? (rel.includes('wide') ? 960 : 460) : isCover ? 1600 : 1200, isCover ? 75 : 72);
  after += (await stat(file)).size;
}

// Avatar: 202KB PNG shown at most ~116px. Ship a 256px WebP instead and
// point the built HTML/JS at it.
const avatarPng = path.join(DIST, 'rebornnight-avatar.png');
const avatarWebp = path.join(DIST, 'rebornnight-avatar.webp');
await sharp(avatarPng).resize(256, 256).webp({ quality: 85, effort: 6 }).toFile(avatarWebp);
before += (await stat(avatarPng)).size;
after += (await stat(avatarWebp)).size;

for await (const file of walk(DIST)) {
  if (!/\.(html|js|css)$/.test(file)) continue;
  const text = await readFile(file, 'utf8');
  if (text.includes('/rebornnight-avatar.png')) {
    await writeFile(file, text.replaceAll('/rebornnight-avatar.png', '/rebornnight-avatar.webp'));
  }
}

// Oversized logos displayed at a few dozen pixels.
for (const name of ['kosx-logo-black.png', 'kosx-logo-white.png']) {
  const file = path.join(DIST, name);
  const original = (await stat(file)).size;
  const data = await sharp(file).resize({ width: 800 }).png({ compressionLevel: 9 }).toBuffer();
  if (data.length < original) {
    await writeFile(file, data);
    before += original;
    after += data.length;
  }
}

process.stdout.write(
  `optimize-dist: images ${Math.round(before / 1024)}KB -> ${Math.round(after / 1024)}KB\n`
);
