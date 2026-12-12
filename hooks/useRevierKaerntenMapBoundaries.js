import { useEffect, useRef, useState } from 'react';
import { KAERNTEN_VERSION } from '../lib/revier-kaernten-catalogue';
import { startKaerntenPageJob } from '../lib/revier-kaernten-page-job';
import { recognizeKaerntenMapDataset } from '../lib/revier-kaernten-map-pages';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const address=()=>typeof window==='undefined'?null:window.location.href;
const path=()=>typeof window==='undefined'?null:window.location.pathname+window.location.search+window.location.hash;
const initial=owner=>({owner,origin:owner.origin,phase:'idle',data:null,datasets:[],failures:[],error:'',progress:null});
const sessionChanged='Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.';
const EMPTY=Object.freeze([]);

// Only explicit AT/K. Both legacy and K hooks are called in a stable order by
// their parent; disabled legacy regions attach no K listeners, timers or fetches.
export default function useRevierKaerntenMapBoundaries({territory,accountKey,origin,enabled,isCurrent,onSessionInvalid,routePath}){
  const revision=useRef(0),[,render]=useState(0),identity=useRef(null),latest=useRef(null),blockedAccount=useRef(null),rawAddress=address();
  if(blockedAccount.current!==null&&blockedAccount.current!==accountKey)blockedAccount.current=null;
  const kEnabled=enabled===true&&territory.country==='AT'&&territory.region==='K';
  const signature=[origin,accountKey,territory.country,territory.region,kEnabled,routePath,rawAddress,KAERNTEN_VERSION,revision.current];
  if(!identity.current||signature.some((value,i)=>!Object.is(value,identity.current.signature[i]))){
    if(identity.current)identity.current.valid=false;
    identity.current={signature,origin,accountKey,enabled:kEnabled,routePath,rawAddress,revision:revision.current,parent:isCurrent,valid:true,mounted:false,signedOut:false,job:null};
  }
  const owner=identity.current;latest.current={owner,isCurrent,onSessionInvalid};
  const [state,setState]=useState(()=>initial(owner));
  const live=()=>{
    if(identity.current!==owner||latest.current.owner!==owner||!owner.valid||!owner.mounted||!owner.enabled||owner.signedOut||blockedAccount.current===accountKey)return false;
    try{if(UUID.test(owner.accountKey||'')&&owner.rawAddress===address()&&(owner.routePath===undefined||owner.routePath===path())&&owner.parent()===true&&latest.current.isCurrent()===true)return true;}catch{}
    // An observed route/parent mismatch retires this owner even after a return.
    owner.valid=false;owner.job?.abort();return false;
  };
  function publish(value){if(!live())return false;setState({...value,owner,origin});return true;}
  function reload(){if(!live()||owner.job)return Promise.resolve(false);owner.valid=false;revision.current++;render(value=>value+1);return Promise.resolve(true);}
  useEffect(()=>{
    if(!owner.enabled){setState(previous=>previous.owner===owner?previous:initial(owner));return;}
    const session={valid:true};owner.session=session;owner.mounted=true;
    const currentSession=()=>live()&&owner.session===session&&session.valid;
    const logout=()=>{if(!currentSession())return;blockedAccount.current=accountKey;owner.signedOut=true;owner.valid=false;owner.job?.abort();owner.job=null;setState({...initial(owner),phase:'blocked',error:sessionChanged});};
    window.addEventListener('jagdlatein-logout',logout);window.addEventListener('jagdlatein-account-deleted',logout);
    let job=null;
    if(currentSession()){
      publish({...initial(owner),phase:'loading'});
      job=startKaerntenPageJob({accountKey,isCurrent:currentSession,onProgress:progress=>{if(currentSession())publish({...initial(owner),phase:'loading',progress});}});owner.job=job;
      job.promise.then(data=>{
        if(!currentSession()||owner.job!==job)return;
        const checked=recognizeKaerntenMapDataset(data,{country:'AT',region:'K',accountKey});
        if(!checked)throw Error('Die Kartenebene konnte nicht vollständig geprüft werden.');
        publish({phase:'ready',data:checked,datasets:[checked],failures:[],error:'',progress:null});
      }).catch(error=>{
        if(!currentSession()||owner.job!==job)return;
        if(error?.code==='K_ACCOUNT_INVALID'){
          publish({...initial(owner),phase:'blocked',error:sessionChanged});blockedAccount.current=accountKey;owner.signedOut=true;owner.valid=false;
          latest.current.onSessionInvalid?.(sessionChanged);
        }else publish({...initial(owner),phase:'error',error:typeof error?.code==='string'&&error.code.startsWith('K_')?error.message:'Die Kartenebene konnte nicht vollständig geladen werden. Bitte erneut versuchen.'});
      }).finally(()=>{if(owner.job===job)owner.job=null;});
    }
    return()=>{session.valid=false;job?.abort();if(owner.session===session){owner.mounted=false;if(owner.job===job)owner.job=null;}window.removeEventListener('jagdlatein-logout',logout);window.removeEventListener('jagdlatein-account-deleted',logout);};
  },[owner]);
  const visible=state.owner===owner?state:initial(owner),data=visible.data&&recognizeKaerntenMapDataset(visible.data,{country:'AT',region:'K',accountKey});
  return{origin,phase:blockedAccount.current===accountKey?'blocked':visible.data&&!data?'idle':visible.phase,data:data||null,datasets:data?visible.datasets:EMPTY,failures:visible.failures,error:blockedAccount.current===accountKey?sessionChanged:visible.error,progress:visible.progress,reload};
}
