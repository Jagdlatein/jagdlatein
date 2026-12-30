import { siteBranding } from '../lib/brand-config';
import { publicSearchPaths } from '../lib/public-search-pages';

export default function SiteMap() {}
export async function getServerSideProps({ res }) {
  const urls = publicSearchPaths.map(path => siteBranding.site + path);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `<url><loc>${u}</loc></url>`).join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml');
  res.write(xml);
  res.end();
  return { props: {} };
}
