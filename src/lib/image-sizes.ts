// Reads the list of resized photo copies made by scripts/resize-images.mjs.
// Read once per build and shared by every Photo.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type ImageCopy = { w: number; url: string };
let cache: Record<string, ImageCopy[]> | undefined;

export function imageCopies(src: string): ImageCopy[] | undefined {
  if (!cache) {
    try {
      cache = JSON.parse(readFileSync(join(process.cwd(), '.image-sizes.json'), 'utf8'));
    } catch {
      cache = {}; // No resized copies (for example in `astro dev`): the original photo is used.
    }
  }
  let key = src;
  try { key = decodeURI(src); } catch { /* keep as written */ }
  return cache![key];
}
