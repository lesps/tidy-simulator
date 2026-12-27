/** What the offline download holds, as globs over the built site: every picture the game loads is in it. */
export const OFFLINE_GLOBS = [
  '**/*.{js,css,html,svg,json,webmanifest}',
  'icons/*.png',
  'fonts/*.woff2',
  // Sharp copies of the sprites, which is what the game draws (lossless WebP, made by the build).
  'art/**/*@*x.webp',
  // Big rooms' backdrops and furniture layers, drawn at their own resolution.
  'art/angled/*.webp',
  'art/turned*/*.webp',
];

type Pic = { file: string; fileHD?: string; room?: string };

/**
 * The rooms on hold's pictures, as the manifest names them (items, backdrops and furniture of any room but
 * the Kitchen; `packOf` in AssetLoader): left out of the offline download and loaded when a run needs them.
 */
export function packFiles(manifest: { items: Record<string, Pic>; ui: Record<string, Pic> }): string[] {
  const out: string[] = [];
  for (const v of [...Object.values(manifest.items), ...Object.values(manifest.ui)]) {
    const folder = v.file.split('/')[0];
    if (!(folder === 'items' || folder === 'rooms' || folder === 'furniture') || !v.room || v.room === 'kitchen') continue;
    out.push(v.file);
    if (v.fileHD && v.fileHD !== v.file) out.push(v.fileHD);
  }
  return out;
}
