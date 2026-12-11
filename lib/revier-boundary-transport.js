// Same-origin transport negotiation only; authentication and catalogue limits
// are enforced independently before any boundary data is returned.
export const REVIER_BOUNDARY_TRANSPORT_HEADER = 'X-Jagdlatein-Boundary-Transport';
export const REVIER_BOUNDARY_STREAM_TRANSPORT = 'json-stream-v1';
export const REVIER_BOUNDARY_STREAM_CHUNK_BYTES = 64 * 1024;
