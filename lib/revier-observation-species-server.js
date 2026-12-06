import { europeanWildlife } from "./european-wildlife";
import { projectRevierObservationSpecies } from "./revier-observation-species";

// Imported only by getServerSideProps. The account page receives routing
// metadata, never the full biological or legal atlas in its browser bundle.
export const revierObservationSpecies = projectRevierObservationSpecies(europeanWildlife);
