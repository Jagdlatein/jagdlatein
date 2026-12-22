import { requireAccountSession, requireCurrentAccount, getAccountDatabase } from '../../../../../lib/course-progress-server';
import { requireRevierIdentity, revierErrorResponse, RevierError } from '../../../../../lib/revier-server';
import { assertPushRequestActive } from '../../../../../lib/push-registration';
import { selectRegionalPage, readRegionalPage } from '../../../../../lib/revier-regional-pages-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const generationHeader = 'x-jagdlatein-account-generation';

export async function GET(req) {
  try {
    // Next can forward HEAD to a GET handler. Only GET should read a page.
    if (req.method !== 'GET') {
      const response = revierErrorResponse(new RevierError('REVIER_METHOD_INVALID', 405, 'Nur GET ist möglich.'));
      response.headers.set('Allow', 'GET');
      return response;
    }
    const session = requireAccountSession(req);
    requireRevierIdentity(session);
    if (req.headers.get(generationHeader) !== session.accountGeneration) {
      throw new RevierError('REVIER_ACCOUNT_CHANGED', 409, 'Deine Anmeldung hat sich geändert. Bitte lade die Seite neu.');
    }
    const page = selectRegionalPage(new URL(req.url).searchParams);
    const assertActive = () => assertPushRequestActive(req);
    assertActive();
    const database = getAccountDatabase('REVIER_UNAVAILABLE', session);
    await requireCurrentAccount(database, session);
    const body = await readRegionalPage(page, assertActive);
    assertActive();
    await requireCurrentAccount(database, session);
    assertActive();
    return new Response(body, { headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': String(body.length),
      'Cache-Control': 'private, no-store, max-age=0',
      'Vary': 'Cookie, X-Jagdlatein-Account-Generation',
      'X-Content-Type-Options': 'nosniff',
      [generationHeader]: session.accountGeneration,
    } });
  } catch (error) {
    return revierErrorResponse(error);
  }
}
