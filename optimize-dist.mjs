// Post-build image compression: runs after `astro build` so the deployed
// artifact ships smaller images without changing the source assets.
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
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

// About-page JPEGs bypassed the WebP pass above (the introduction photo is
// 3235px / 1.8MB). Emit resized WebP copies, rewrite references, drop the
// originals from the deployed artifact.
for (const [rel, maxWidth] of [
  ['images/kosx-introduction-original.jpg', 1600],
  ['images/kosx-field-note.jpg', 1200]
]) {
  const jpg = path.join(DIST, rel);
  const webpRel = rel.replace(/\.jpg$/, '.webp');
  const webp = path.join(DIST, webpRel);
  const original = (await stat(jpg)).size;
  await sharp(jpg).resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 75, effort: 6 }).toFile(webp);
  before += original;
  after += (await stat(webp)).size;
  for await (const file of walk(DIST)) {
    if (!/\.(html|js|css)$/.test(file)) continue;
    const text = await readFile(file, 'utf8');
    if (text.includes('/' + rel)) {
      await writeFile(file, text.replaceAll('/' + rel, '/' + webpRel));
    }
  }
  await rm(jpg);
}

// The avatar PNG is only a build-time source for the WebP above; every
// reference has been rewritten, so do not ship the 207KB original.
await rm(avatarPng, { force: true });

// Unreferenced assets that still sit in public/ (a 1.5MB preview video and a
// transparent avatar PNG nothing links to): keep them out of the deployed
// artifact until they are removed from the repository.
for (const rel of [
  'media/writing/voidtype-preview.mp4',
  'ansyn-avatar-transparent.png'
]) {
  await rm(path.join(DIST, rel), { force: true });
}

process.stdout.write(
  `optimize-dist: images ${Math.round(before / 1024)}KB -> ${Math.round(after / 1024)}KB\n`
);
