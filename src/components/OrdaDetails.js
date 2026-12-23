import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake small details into a single draw per model. The same geometry is reused across a crowd.
function sculpture() {
  const pieces = [];
  function add(shape, color, x,y,z, tilt=0) {
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(shape.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3) rgb.toArray(colors,i);
    shape.setAttribute('color',new THREE.BufferAttribute(colors,3));
    pieces.push(shape.rotateZ(tilt).translate(x,y,z));
  }
  return {
    box:(color,x,y,z,w,h,d,tilt)=>add(new THREE.BoxGeometry(w,h,d),color,x,y,z,tilt),
    oval:(color,x,y,z,w,h,d)=>add(new THREE.SphereGeometry(1,10,7).scale(w,h,d),color,x,y,z),
    band:(color,y,r,h)=>add(new THREE.CylinderGeometry(r,r,h,16),color,0,y,0),
    finish:()=>mergeGeometries(pieces)
  };
}

export function portrait() {
  const {oval,box,band,finish}=sculpture();
  const leather=0x472b22, brass=0xcb9345;
  for(const s of [-1,1]){
    oval(0xc18965,s*.051,.428,0,.009,.013,.007);
    oval(0x302021,s*.019,.431,.050,.006,.003,.003);
    box(0x442d22,s*.019,.439,.050,.017,.003,.004,s*.12);
  }
  oval(0xc18a6d,0,.422,.052,.006,.009,.006);
  box(0x874936,0,.408,.050,.016,.002,.003);
  band(leather,.456,.061,.014);
  band(brass,.465,.061,.004);
  band(leather,.264,.083,.023);
  band(brass,.270,.084,.003);
  box(brass,0,.264,.084,.026,.016,.006);
  box(0xe4bd7d,.003,.331,.074,.009,.112,.006,-.59);
  band(0xbd8b52,.163,.091,.009);
  return finish();
}

export function facade() {
  const {box,finish}=sculpture();
  const beam=0x503225, trim=0x98623b, tile=0x266463;
  for(const s of [-1,1]){
    const x=s*.48;
    box(0x241d19,x,.465,.667,.223,.275,.023);
    for(let i=-1;i<=1;i++) box(trim,x+i*.055,.465,.685,.013,.275,.019);
    for(let i=-1;i<=1;i++) box(beam,x,.465+i*.135,.69,.25,.021,.036);
    box(beam,x,.304,.70,.29,.037,.10);
    box(beam,s*.262,.324,.68,.052,.648,.067);
    box(trim,s*.26,.088,.68,.075,.176,.085);
    box(0xdbc29a,s*.718,1.016,0,.09,.16,1.39);
  }
  box(beam,0,.727,.714,.69,.095,.12);
  box(tile,0,.73,.778,.62,.06,.012);
  for(let i=-4;i<=4;i++) box(0xe3bc74,i*.066,.73,.787,.032,.032,.01,Math.PI/4);
  for(let i=-4;i<=4;i++) box(beam,i*.157,.817,.72,.061,.065,.16);
  box(0xd0a47b,0,1.016,-.68,1.5,.16,.09);
  box(0xd0a47b,0,1.016,.68,1.5,.16,.09);
  box(0xb79270,0,.035,.757,.59,.07,.19);
  return finish();
}
