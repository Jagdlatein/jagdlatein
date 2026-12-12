// Bounded, account-bound read-only pages for the normal Revier map.
import path from 'node:path';
import { requireAccountSession, requireCurrentAccount, getAccountDatabase } from '../../../../../lib/course-progress-server';
import { requireRevierIdentity, revierErrorResponse, RevierError } from '../../../../../lib/revier-server';
import { assertPushRequestActive } from '../../../../../lib/push-registration';
import { validateKaerntenPageSelection, createPinnedKaerntenPageStore, KaerntenPageError } from '../../../../../lib/revier-kaernten-pages-server';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=30;
const store=createPinnedKaerntenPageStore(path.join(process.cwd(),'data/geodata/k-jagdgebiete-20260217-v1'));
export async function GET(req){
  try{
    const session=requireAccountSession(req);requireRevierIdentity(session);
    if(req.headers?.get?.('x-jagdlatein-account-generation')!==session.accountGeneration)throw new RevierError('REVIER_ACCOUNT_CHANGED',409,'Deine Anmeldung hat sich geändert. Bitte lade die Seite neu.');
    const selection=validateKaerntenPageSelection(new URL(req.url).searchParams),database=getAccountDatabase('REVIER_UNAVAILABLE',session);
    await requireCurrentAccount(database,session);assertPushRequestActive(req);
    const data=await store.read(selection,session.accountGeneration,()=>assertPushRequestActive(req));
    await requireCurrentAccount(database,session);assertPushRequestActive(req);
    return new Response(data.body,{status:200,headers:data.headers});
  }catch(error){return revierErrorResponse(error instanceof KaerntenPageError?new RevierError(error.code,error.status,error.message):error);}
}
