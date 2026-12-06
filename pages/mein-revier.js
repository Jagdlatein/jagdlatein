import MeinRevier from '../components/MeinRevier';
import { getAccountPageProps } from '../lib/account-page';
import { revierObservationSpecies } from '../lib/revier-observation-species-server';

export function getServerSideProps(context) {
  const result = getAccountPageProps(context);
  return result.props ? { ...result, props: { ...result.props, observationSpecies: revierObservationSpecies } } : result;
}
export default function MeinRevierPage({ observationSpecies } = {}) { return <MeinRevier observationSpecies={observationSpecies} />; }
