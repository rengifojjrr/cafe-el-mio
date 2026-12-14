import type { MetadataRoute } from 'next';
import { robotsFor } from '@/lib/seo';
import { config } from '@/server/config';

export default function robots(): MetadataRoute.Robots {
  return robotsFor(process.env.ALLOW_INDEXING === 'true', config.siteUrl);
}
