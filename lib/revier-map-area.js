// Approximate sphere area of the stored RFC7946 coordinate-linear boundary.
// Derived locally from sphere area form/Stokes; not a Google rendering,
// ellipsoid, terrain, cadastral or hunting-rights measurement.
// Sources: rfc-editor.org/rfc/rfc7946#section-3.1.1; arxiv.org/pdf/2303.14555v3 pp3–4.
import { validateRevierGeometry, revierGeometryInfo } from './revier-geometry';

const RADIUS=6371000,DEG=Math.PI/180;
function accumulator(){return{value:0,correction:0};}
function add(target,value){const adjusted=value-target.correction,next=target.value+adjusted;target.correction=(next-target.value)-adjusted;target.value=next;}
function sincMinusOne(value){const squared=value*value;return Math.abs(value)<.01?squared*(-1/6+squared*(1/120+squared*(-1/5040+squared/362880))):Math.sin(value)/value-1;}
function ringSteradians(ring){
  const anchor=ring[0],phi0=anchor[1]*DEG,s0=Math.sin(phi0),c0=Math.cos(phi0),sum=accumulator();let magnitude=0;
  // Extra conservative vertex guard only: positive endpoint dot products
  // do not certify containment of every coordinate-linear edge or the area.
  // Reject chart poles; no longitude unwrap, point insertion or repair.
  for(let i=0;i<ring.length-1;i++){
    const point=ring[i];if(Math.abs(point[1])>=90)return null;
    const dLambda=(point[0]-anchor[0])*DEG,dPhi=(point[1]-anchor[1])*DEG,c=Math.cos(point[1]*DEG),u=Math.cos(dPhi)-c0*c*2*Math.sin(dLambda/2)**2;
    if(!Number.isFinite(u)||u<=0)return null;
  }
  for(let i=0;i<ring.length-1;i++){
    const a=ring[i],b=ring[i+1],rawLongitudeDelta=b[0]-a[0];if(Math.abs(rawLongitudeDelta)>=180)return null;
    const dLambda=rawLongitudeDelta*DEG,relativeMid=((a[1]-anchor[1])+(b[1]-anchor[1]))*DEG/2,halfDelta=(b[1]-a[1])*DEG/2;
    // Integral average(sin(phi))-sin(phi_anchor), evaluated without a
    // subtraction of nearly equal absolute sine values. The removed constant
    // integrates to zero on this closed, non-antimeridian coordinate ring.
    const difference=2*Math.cos(phi0+relativeMid/2)*Math.sin(relativeMid/2),mean=difference+Math.sin(phi0+relativeMid)*sincMinusOne(halfDelta),term=-dLambda*mean;
    if(!Number.isFinite(term))return null;add(sum,term);magnitude+=Math.abs(term);
  }
  const result=Math.abs(sum.value);return Number.isFinite(result)&&result>magnitude*Number.EPSILON*128&&result<2*Math.PI?result:null;
}
function createAreaHelpers({validateRevierGeometry,revierGeometryInfo}){
  const cache=new WeakMap();
  function getRevierMapArea(value){
    try{
      const shape=validateRevierGeometry(value);if(cache.has(shape))return cache.get(shape);
      const info=revierGeometryInfo(shape),total=accumulator();let magnitude=0,result=null;
      // Raw GeoJSON longitude interpolation, never shortest-path wrapping.
      // The unchanged validator already rejects spans>180; this chart is
      // strictly narrower and rejects the180-degree boundary as unsupported.
      if(info.bounds.east-info.bounds.west>=180||info.bounds.south<=-90||info.bounds.north>=90){cache.set(shape,null);return null;}
      for(const polygon of info.polygons){const net=accumulator();let outer=0,holes=0;
        for(let r=0;r<polygon.length;r++){const area=ringSteradians(polygon[r]);if(area===null){cache.set(shape,null);return null;}if(r===0){outer=area;add(net,area);}else{holes+=area;add(net,-area);}}
        if(net.value<=Math.max(outer+holes,Number.MIN_VALUE)*Number.EPSILON*128){cache.set(shape,null);return null;}magnitude+=outer+holes;add(total,net.value);
      }
      const squareMetres=total.value*RADIUS*RADIUS;if(Number.isFinite(squareMetres)&&total.value>magnitude*Number.EPSILON*128&&total.value<2*Math.PI)result=squareMetres;cache.set(shape,result);return result;
    }catch{return null;}
  }
  function formatRevierMapArea(squareMetres){if(!Number.isFinite(squareMetres)||squareMetres<=0||squareMetres>=2*Math.PI*RADIUS*RADIUS)return null;if(squareMetres<1000)return'ca. < 0.1 ha';return'ca. '+new Intl.NumberFormat('de-CH',{maximumFractionDigits:1}).format(squareMetres/10000)+' ha';}
  return{getRevierMapArea,formatRevierMapArea};
}

export const { getRevierMapArea, formatRevierMapArea } = createAreaHelpers({ validateRevierGeometry, revierGeometryInfo });
