import type { MetadataRoute } from 'next';
import seed from '../../db/seed-products.json';
import { BRANDS } from '@/lib/brands';
import { sitemapFor } from '@/lib/seo';
import { config } from '@/server/config';

export default function sitemap(): MetadataRoute.Sitemap {
  const skus = (seed as unknown as { sku: string }[]).map((p) => p.sku);
  return sitemapFor(process.env.ALLOW_INDEXING === 'true', config.siteUrl, skus, BRANDS.map((b) => b.slug));
}
