import Head from 'next/head';
import RevierKaerntenAdminPreview from '../../components/RevierKaerntenAdminPreview';
import { requireKaerntenPreviewAdmin } from '../../lib/revier-kaernten-admin-preview-server';

export async function getServerSideProps({ req, res }) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Vary', 'Cookie');
  try { await requireKaerntenPreviewAdmin(req); }
  catch (error) {
    return { redirect: { destination: error?.status === 401
      ? '/login?next=%2Fadmin%2Frevier-kaernten-vorschau'
      : error?.status === 403 ? '/konto' : '/konto?access=unavailable', permanent: false } };
  }
  return { props: {} };
}
export default function KaerntenPreviewPage() {
  return <><Head><title>Kärnten · geschützte Kartenvorschau | Jagdlatein</title><meta name="robots" content="noindex,nofollow" /></Head><RevierKaerntenAdminPreview /></>;
}
