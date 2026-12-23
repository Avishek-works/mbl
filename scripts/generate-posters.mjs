/**
 * Makes responsive WebP copies of the brand posters. Artwork is only resized, never cropped or edited.
 *   poster-originals/<name>.png  →  public/posters/<name>-{480,800,1254}.webp
 * Run after adding or replacing a poster: npm run posters. Then register it in src/config/posters.ts.
 */
import sharp from 'sharp';
import { mkdir, readdir, stat } from 'node:fs/promises';

const WIDTHS = [480, 800, 1254];
await mkdir('public/posters', { recursive: true });
const files = (await readdir('poster-originals')).filter((f) => /\.(png|jpe?g|webp)$/i.test(f));
await Promise.all(files.flatMap((f) => WIDTHS.map(async (w) => {
  const out = `public/posters/${f.replace(/\.\w+$/, '')}-${w}.webp`;
  await sharp(`poster-originals/${f}`).resize({ width: w, withoutEnlargement: true }).webp({ quality: 90, effort: 6 }).toFile(out);
  console.log(out, `${Math.round((await stat(out)).size / 1024)} KB`);
})));
