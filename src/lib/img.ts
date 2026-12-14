/** Image URLs for /img/<id>. Pure helpers: safe in server and client components. */

/** Widths the image route is asked for. Keep in step with the allow-list in src/app/img/[id]/route.ts. */
export const IMG_WIDTHS = [160, 320, 480, 640, 960, 1400] as const;
export type ImgWidth = (typeof IMG_WIDTHS)[number];

/** Uploads are stored at most 1400px wide (see /api/upload); product photos are usually 4:5. */
export const FALLBACK_DIMS = { width: 800, height: 1000 } as const;
export type Dims = { width: number; height: number };

/** `/img/<id>` or, with a width, `/img/<id>?w=<width>` (a resized copy once the route supports it). */
export function imgUrl(id: string | null | undefined, w?: ImgWidth): string | null {
  if (!id) return null;
  return w ? `/img/${id}?w=${w}` : `/img/${id}`;
}

/**
 * A srcset for responsive <img>. Widths above the stored image's own width are dropped (no upscaling),
 * and the original is always the last candidate.
 */
export function imgSrcSet(id: string, natural?: number | null): string {
  const max = natural && natural > 0 ? natural : FALLBACK_DIMS.width;
  const steps: string[] = IMG_WIDTHS.filter((w) => w < max).map((w) => `/img/${id}?w=${w} ${w}w`);
  steps.push(`/img/${id} ${max}w`);
  return steps.join(", ");
}
