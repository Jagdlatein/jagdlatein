import { requireAccountSession, requireCurrentAccount, getAccountDatabase } from '../../../../lib/course-progress-server';
import { requireRevierIdentity, revierErrorResponse } from '../../../../lib/revier-server';
import { validateBoundarySelection, getOfficialBoundaryResponse, officialBoundaryHttpResponse } from '../../../../lib/revier-boundaries-server';
import { assertPushRequestActive } from '../../../../lib/push-registration';
import { REVIER_BOUNDARY_TRANSPORT_HEADER, REVIER_BOUNDARY_STREAM_TRANSPORT } from '../../../../lib/revier-boundary-transport';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
export async function GET(req) {
  try {
    const session = requireAccountSession(req); requireRevierIdentity(session);
    const selection = validateBoundarySelection(new URL(req.url).searchParams);
    const database = getAccountDatabase('REVIER_UNAVAILABLE', session);
    await requireCurrentAccount(database, session); assertPushRequestActive(req);
    const data = await getOfficialBoundaryResponse(selection);
    await requireCurrentAccount(database, session); assertPushRequestActive(req);
    return officialBoundaryHttpResponse({ ...data, accountKey: session.accountGeneration }, {
      streamJSON: req.headers?.get?.(REVIER_BOUNDARY_TRANSPORT_HEADER) === REVIER_BOUNDARY_STREAM_TRANSPORT,
    });
  } catch (error) { return revierErrorResponse(error); }
}
