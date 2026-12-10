import type { APIRoute } from 'astro';
import { PARTNERS } from '../config/partners';

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  const base = (site?.toString() ?? 'https://marketbreakoutlive.example/').replace(/\/$/, '');
  const today = new Date().toISOString().slice(0, 10);
  const routes: { path: string; priority: string; freq: string }[] = [
    { path: '', priority: '1.0', freq: 'daily' },
    ...PARTNERS.map((p) => ({ path: `/partners/${p.slug}`, priority: '0.9', freq: 'weekly' })),
    { path: '/our-journey', priority: '0.7', freq: 'monthly' },
    { path: '/contact', priority: '0.6', freq: 'monthly' },
    { path: '/disclosures', priority: '0.3', freq: 'yearly' },
    { path: '/privacy-policy', priority: '0.2', freq: 'yearly' },
    { path: '/terms-and-conditions', priority: '0.2', freq: 'yearly' },
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map((r) => `  <url><loc>${base}${r.path}</loc><lastmod>${today}</lastmod><changefreq>${r.freq}</changefreq><priority>${r.priority}</priority></url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
