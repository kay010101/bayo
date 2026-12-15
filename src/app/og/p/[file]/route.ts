import { productCard } from "@/lib/og/serve";

// Share card for a product link: /og/p/<productId>.png (1200×630). Always an image, never an error page.
export async function GET(req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  return productCard(req, file);
}
