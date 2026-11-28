import { normalizeRevierSettings } from './revier-core';

// Account data stays in this page's memory. No shared-device localStorage copy.
export async function requestRevierSettings({ signal, settings, accountKey, revision } = {}) {
  const writing = settings !== undefined;
  const response = await fetch('/api/account/revier', {
    credentials: 'same-origin', cache: 'no-store', signal,
    ...(writing ? { method: 'PUT', headers: { 'Content-Type': 'application/json',
      'X-Jagdlatein-Revier-Account': accountKey, 'X-Jagdlatein-Revier-Revision': String(revision) },
      body: JSON.stringify(settings) } : {}),
  });
  const body = await response.json();
  if (!response.ok) throw Object.assign(new Error(body?.message || 'Dein Revier konnte nicht geladen werden.'), { status: response.status, code: body?.code });
  if (writing && body?.accountKey !== accountKey) throw Object.assign(new Error('Deine Anmeldung hat sich geändert. Bitte neu laden.'), { status: 409, code: 'REVIER_ACCOUNT_CHANGED' });
  const normalized = normalizeRevierSettings(body?.settings);
  if (!normalized || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body?.accountKey || '') || !Number.isSafeInteger(body.revision) || body.revision < 0 ||
      (writing && (body.accountKey !== accountKey || body.revision !== revision + 1 || JSON.stringify(normalized) !== JSON.stringify(normalizeRevierSettings(settings))))) {
    throw new Error('Die Speicherung wurde nicht eindeutig bestätigt. Bitte neu laden.');
  }
  return { ...body, settings: normalized };
}

export async function requestRevierUpdates(territory, { signal, accountKey } = {}) {
  const query = new URLSearchParams({ country: territory.country, region: territory.region });
  const response = await fetch(`/api/revier/updates?${query}`, { credentials: 'same-origin', cache: 'no-store', signal });
  const body = await response.json();
  if (!response.ok) throw Object.assign(new Error(body?.message || 'Die Quellen sind gerade nicht erreichbar.'), { status: response.status });
  if (body?.accountKey !== accountKey || !Array.isArray(body.sources)) throw Object.assign(new Error('Deine Anmeldung hat sich geändert. Bitte neu laden.'), { status: 409 });
  return body;
}

export function downloadRevierFile(content, name, type = 'application/vnd.google-earth.kml+xml') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement('a');
  try { anchor.href = url; anchor.download = name; document.body.appendChild(anchor); anchor.click(); }
  finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
