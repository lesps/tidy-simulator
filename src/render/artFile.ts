declare const __ART_WEBP__: boolean;

/**
 * Where a picture the manifest names as a PNG is in the built site: the build ships every picture as
 * lossless WebP made from the art's PNGs (scripts/webp.ts), while the dev server and the tests use the PNGs.
 */
export const ART_WEBP = typeof __ART_WEBP__ === 'boolean' && __ART_WEBP__;

export function artFile(file: string): string {
  return ART_WEBP ? file.replace(/\.png$/, '.webp') : file;
}
