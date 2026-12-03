// Texto aprobado de cada política (servidor): content/policies/<lang>/<slug>.md. Si aún no existe, la
// página muestra el aviso neutral de «pendiente de publicación» (nunca un texto legal de ejemplo).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Lang } from '@/lib/i18n';

export const POLICY_SLUGS = ['privacy', 'terms', 'cookies'] as const;
export type PolicySlug = (typeof POLICY_SLUGS)[number];

export async function loadPolicy(lang: Lang, slug: PolicySlug): Promise<string | null> {
  if (!POLICY_SLUGS.includes(slug) || (lang !== 'es' && lang !== 'en')) return null;
  try {
    const text = await readFile(path.join(process.cwd(), 'content', 'policies', lang, `${slug}.md`), 'utf8');
    return text.trim() ? text : null;
  } catch {
    return null;
  }
}
