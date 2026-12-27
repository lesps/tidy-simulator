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
