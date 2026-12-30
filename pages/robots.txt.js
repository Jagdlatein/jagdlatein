import { siteBranding } from '../lib/brand-config';

export default function Robots() {}
export async function getServerSideProps({ res }) {
  const body = [
    'User-agent: *',
    'Allow: /',
    `Sitemap: ${siteBranding.site}/sitemap.xml`
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain');
  res.write(body);
  res.end();
  return { props: {} };
}
