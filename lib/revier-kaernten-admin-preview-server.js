// Server-only, temporary read-only Kärnten inspection. No new role or credential.
import { getSignedAccountAccess } from './account-access';
import { sessionRenewalRequired } from './course-progress-server';
import { requireRevierIdentity, RevierError } from './revier-server';

export async function requireKaerntenPreviewAdmin(req, expectedSession = null) {
  const access = await getSignedAccountAccess(req, { refresh: true });
  if (!access) throw sessionRenewalRequired();
  requireRevierIdentity(access);
  if (expectedSession && (access.email !== expectedSession.email || access.accountGeneration !== expectedSession.accountGeneration))
    throw new RevierError('REVIER_ACCOUNT_CHANGED', 409, 'Deine Anmeldung hat sich geändert. Bitte lade die Seite neu.');
  if (access.admin !== true) throw new RevierError('K_PREVIEW_ADMIN_REQUIRED', 403, 'Diese Kartenvorschau ist nur für die Administration freigegeben.');
  return access;
}
