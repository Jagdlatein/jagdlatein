import MeinRevier from '../components/MeinRevier';
import { getAccountPageProps } from '../lib/account-page';

export function getServerSideProps(context) { return getAccountPageProps(context); }
export default function MeinRevierPage() { return <MeinRevier />; }
