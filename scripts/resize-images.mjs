// Makes smaller WebP copies of every uploaded photo before the site builds,
// so each visitor downloads a size that suits their screen.
// Staff keep uploading photos as normal through the admin page; this runs on every build.
//
// Input:  public/images/uploads/**  (jpg, jpeg, png, webp)
// Output: public/_resized/<name>-<hash>-<width>.webp  (not stored in git)
//         .image-sizes.json  (tells Photo.astro which sizes exist for each photo)

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, extname, basename } from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const UPLOADS = join(ROOT, 'public', 'images', 'uploads');
const OUT_DIR = join(ROOT, 'public', '_resized');
const MANIFEST = join(ROOT, '.image-sizes.json');
const WIDTHS = [480, 800, 1200, 1600];
const QUALITY = 78;

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });

const slug = (s) => s.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'image';

if (!existsSync(UPLOADS)) process.exit(0);
mkdirSync(OUT_DIR, { recursive: true });

const files = walk(UPLOADS).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
const manifest = {};
let made = 0;
const started = Date.now();

for (const file of files) {
  try {
    const buf = readFileSync(file);
    const hash = createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const rel = relative(UPLOADS, file).split('\\').join('/');
    const name = slug(rel.slice(0, -extname(rel).length));
    const ext = extname(rel).slice(1).toLowerCase();
    const meta = await sharp(buf).metadata();
    const width = meta.autoOrient?.width ?? meta.width;
    if (!width) continue;

    // Never make a copy wider than the original; always make at least one.
    let widths = WIDTHS.filter((w) => w < width);
    if (width <= 1600) widths.push(width);
    widths = [...new Set(widths)].sort((a, b) => a - b);

    const sizes = [];
    for (const w of widths) {
      const outName = `${name}-${ext}-${hash}-${w}.webp`;
      const outPath = join(OUT_DIR, outName);
      if (!existsSync(outPath)) {
        await sharp(buf).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY }).toFile(outPath);
        made++;
      }
      sizes.push({ w, url: `/_resized/${outName}` });
    }
    manifest[`/images/uploads/${rel}`] = sizes;
  } catch (err) {
    // A broken upload should not stop the site from building; it just keeps its original file.
    console.warn(`[resize-images] skipped ${basename(file)}: ${err.message}`);
  }
}

writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
console.log(`[resize-images] ${files.length} photos, ${made} new copies, ${((Date.now() - started) / 1000).toFixed(1)}s`);
