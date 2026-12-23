export function waterShape(feature,x,z){
  const radius=feature.radius??4;
  return Math.hypot((x-feature.x)/radius,(z-feature.z)/(radius*.72));
}
export function surveyedHeight(x,z,base,features,originalHeight){
  let y=base;
  for(const feature of features??[]){
    const d=waterShape(feature,x,z);
    if(d>=1.25)continue;
    const level=originalHeight(feature.x,feature.z)-.12;
    if(d<1)y=Math.min(y,level-.35*(1-d*d));
    else y=Math.min(y,level+(base-level)*Math.min(1,(d-1)/.25));
  }
  return y;
}
