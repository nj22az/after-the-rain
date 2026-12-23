import * as THREE from 'three';

export const SHELVES = Object.freeze([.241,.761,1.281,1.801]);
const CENTERS = [-8.80,-9.37,-9.94,-10.51,-11.08];
const RACKS = [
  { key:'west',face:1,bodyX:.447,stock:[.185,.754],shelf:[.169,.772] },
  { key:'east',face:-1,bodyX:4.372,stock:[4.080,4.650],shelf:[4.058,4.661] },
];
// Positions in the r02 deployed shop.glb; each row is hand authored rather than random fill.
const PLAN = [
  [
    ['tea','paper','openTea',null,'return'],
    ['openDry',null,'tea','low',null],
    [null,'return',null,'openTea','tea'],
    ['low',null,'paper','return',null],
  ],
  [
    ['tea','return',null,'paper','openDry'],
    [null,'openTea','low',null,'tea'],
    ['paper',null,'return','openDry',null],
    [null,'tea',null,'low','paper'],
  ],
];
const CASE_MATS=/^(?:M0004 Worn enamel|M0010 Linen label|M002[0-4] Print [•·] case[0-4]|M0629 R47 Corrugated edge|M0630 R47 Gummed paper)$/;
const WEST_NODES=/^Back0_(?:00449|00452|0045[5-9]|00483|00484)$/;
const EAST_NODES=/^Back1_(?:00521|00524|005(?:28|29|3[0-2])|00769|00770)$/;
const DECKS=['Back0_00448','Back1_00520'];
const POST_NODES=['Back0_00446','Back1_00518'];
const MATERIAL_MEASURES = Object.freeze({
  Back0_00449:672,Back0_00452:2496,Back0_00455:16,Back0_00456:40,Back0_00457:16,Back0_00458:32,Back0_00459:24,Back0_00483:3856,Back0_00484:480,
  Back1_00521:1056,Back1_00524:4078,Back1_00528:28,Back1_00529:12,Back1_00530:20,Back1_00531:24,Back1_00532:12,Back1_00769:3530,Back1_00770:480,
  Back0_00448:2200,Back1_00520:3556,Back0_00446:2873,Back1_00518:2731
});
const EDGE=.00075;
const ZMIN=-11.394,ZMAX=-8.490;
const INNER_Z=[-11.572,-8.428];
const LOWER=.196,UPPER=2.241;
const ownRand=(n)=>()=>{n=(Math.imul(1664525,n)+1013904223)|0;return(n>>>0)/4294967296;};
function all(box, positions, ids) {
  return ids.every(i=>positions.getX(i)>=box[0]&&positions.getX(i)<=box[1]
    &&positions.getY(i)>=box[2]&&positions.getY(i)<=box[3]
    &&positions.getZ(i)>=box[4]&&positions.getZ(i)<=box[5]);
}
function splitTriangles(node,predicate) {
  const pos=node.geometry.attributes.position, idx=node.geometry.index;
  const keep=[],take=[];
  for(let i=0,n=idx?.count??pos.count;i<n;i+=3){
    const triangle=idx?[idx.getX(i),idx.getX(i+1),idx.getX(i+2)]:[i,i+1,i+2];
    (predicate(pos,triangle)?take:keep).push(...triangle);
  }
  return {keep,take,pos};
}
function sourceMeshMap(root){
  const found=new Map();
  root.traverse(n=>{
    if(n.isMesh&&Object.hasOwn(MATERIAL_MEASURES,n.name))found.set(n.name,n);
  });
  return found;
}
function exactManifest(nodes){
  return Object.entries(MATERIAL_MEASURES).every(([name,count])=>{
    const mesh=nodes.get(name);
    if(!mesh||mesh.geometry.attributes.position.count!==count||Array.isArray(mesh.material))return false;
    if(WEST_NODES.test(name)||EAST_NODES.test(name))return CASE_MATS.test(mesh.material.name);
    if(DECKS.includes(name))return /Oiled walnut/.test(mesh.material.name);
    if(POST_NODES.includes(name))return /Smoked cedar/.test(mesh.material.name);
    return false;
  });
}
function roomAtlas(){
  const c=document.createElement('canvas');c.width=1024;c.height=1024;
  const a=c.getContext('2d',{alpha:false}), s=256;
  const sans='"Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", "Yu Gothic", sans-serif';
  const base=['#b89563','#ae8660','#c8ae7c','#998166','#d1b987','#bc965f','#ae916d','#b39974',
              '#705a45','#987d54','#75604b','#80684a','#7f6a4b','#767367','#49573f','#546356'];
  for(let idx=0;idx<16;idx++){
    const r=ownRand(19960724+idx*7907), x=idx%4*s, y=(idx>>2)*s;
    a.save();a.beginPath();a.rect(x,y,s,s);a.clip();a.translate(x,y);
    a.fillStyle=base[idx];a.fillRect(0,0,s,s);
    const damp=a.createLinearGradient(0,0,17,256);
    damp.addColorStop(0,'rgba(255,230,177,0.07)');damp.addColorStop(.79,'rgba(55,40,25,0)');
    damp.addColorStop(1,'rgba(55,40,25,0.28)');a.fillStyle=damp;a.fillRect(0,0,s,s);
    for(let i=0;i<1750;i++){
      a.globalAlpha=.026+r()*.115;a.fillStyle=r()<.48?'#65482d':'#fff0c1';
      a.fillRect(r()*s,r()*s,.4+r()*2.2,i%5===0?2+r()*13:.4+r()*1.7);
    }
    a.globalAlpha=1;
    for(let i=0;i<12;i++){
      const v=r()*256;a.strokeStyle=i%2?'rgba(246,219,173,.14)':'rgba(72,49,32,.14)';
      a.beginPath();a.moveTo(v,249+r()*6);a.quadraticCurveTo(v+(r()-.5)*8,233-r()*6,v+(r()-.5)*13,227-r()*16);a.stroke();
    }
    if(idx===0){
      a.fillStyle='#455a35';a.font='bold 80px '+sans;a.fillText('冷茶',18,106);
      a.font='bold 17px sans-serif';a.fillText('NAGI  •  GREEN TEA',20,139);
      a.fillText('500 mL × 24  /  L0724',21,169);
      a.fillRect(17,183,165,3);
    }else if(idx===1) {
      a.fillStyle='#623d34';a.font='bold 53px '+sans;a.fillText('包装資材',15,109);
      a.font='bold 18px sans-serif';a.fillText('MINATO SHŌTEN',18,141);
      a.fillText('R-18  •  07/24',18,165);
    }else if(idx===2){
      a.save();a.translate(28,66);a.rotate(-.07);
      a.fillStyle='#d5c9a6';a.fillRect(0,0,133,64);
      a.fillStyle='#3e4031';a.font='bold 26px '+sans;a.fillText('返却箱',9,34);
      a.font='bold 14px sans-serif';a.fillText('12  /  R-WASH',11,53);a.restore();
      a.fillStyle='#74533e';a.globalAlpha=.62;a.fillRect(167,20,45,104);a.globalAlpha=1;
    }else if(idx===3){
      a.save();a.translate(173,57);a.rotate(.10);
      a.fillStyle='#cbb998';a.fillRect(-28,0,73,53);a.fillStyle='#713b2b';a.font='bold 21px '+sans;
      a.fillText('乾物',-14,31);a.font='13px monospace';a.fillText('C-14',-12,45);a.restore();
    }else if(idx===4){
      a.fillStyle='#8c6b44';a.fillRect(0,113,256,33);
      a.fillStyle='rgba(233,203,149,0.60)';a.fillRect(27,111,183,37);
      a.fillRect(9,115,13,28);a.fillRect(217,118,22,25);
      a.strokeStyle='rgba(60,39,20,.47)';a.beginPath();a.moveTo(0,130);a.lineTo(256,132);a.stroke();
      a.fillStyle='#674a30';a.font='bold 20px monospace';a.fillText('L0724',182,171);
    }else if(idx===5){
      a.fillStyle='#755a3c';a.fillRect(0,126,256,3);
      a.fillStyle='rgba(201,170,114,.62)';a.fillRect(70,107,132,43);
      a.save();a.translate(56,88);a.rotate(.1);a.fillStyle='#7b3b34';a.font='bold 21px '+sans;a.fillText('取扱注意',0,0);a.restore();
    }else if(idx===7){
      a.save();a.translate(74,114);a.rotate(-.13);a.fillStyle='#5e503f';a.font='bold 30px monospace';a.fillText('7 / 24',0,0);a.restore();
    }else if(idx===8){
      for(let j=0;j<82;j++){const v=j*3.1;a.fillStyle=j%3===0?'#ab8f62':'#604631';a.fillRect(v,0,1.5,s);}
    }else if(idx===12||idx===13){
      for(let j=0;j<180;j++){
        const w=2+r()*81, h=.4+r()*2;
        a.fillStyle=idx===12?(j%2?'rgba(193,163,105,.27)':'rgba(72,55,33,.25)'):(j%2?'rgba(220,207,167,.19)':'rgba(65,62,54,.31)');
        a.fillRect(r()*256,r()*256,w,h);
      }
    }else if(idx===14||idx===15) {
      a.fillStyle=idx===14?'#dfd0a2':'#cec394';a.fillRect(0,59,s,137);
      a.fillStyle='#34412f';a.font='bold 64px '+sans;a.fillText(idx===14?'冷茶':'茶',43,155);
      a.font='bold 17px sans-serif';a.fillText('NAGI',62,182);
    }
    a.restore();
  }
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  // Inset UVs and anisotropic mip sampling keep the little lot marks stable in motion.
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  return tex;
}
function texuv(tile,u,v){
  const q=(tile%4)*256, r=(tile>>2)*256;
  return [(q+4+u*248)/1024,1-(r+4+(1-v)*248)/1024];
}
function builder(){
  const v=[],uv=[],colors=[],ix=[];
  const point=(p,tex,shade)=>{
    const i=v.length/3;v.push(...p);uv.push(...tex);colors.push(shade,shade,shade);return i;
  };
  return {
    quad(c,t,shade=1,uvSeq=[[0,0],[1,0],[1,1],[0,1]]){
      const ids=c.map((p,i)=>point(p,texuv(t,...uvSeq[i]),typeof shade==='number'?shade:shade[i]));
      ix.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);
    },
    triangle(c,tex,sh){
      const ids=c.map((p,i)=>point(p,tex[i],sh[i]));
      ix.push(...ids);
    },
    make(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingBox();return g;},
  };
}
const CASES={
  tea:{w:.488,d:.415,h:.346,t:0,cap:4},
  paper:{w:.474,d:.361,h:.299,t:1,cap:5},
  return:{w:.471,d:.423,h:.255,t:2,cap:5},
  low:{w:.407,d:.347,h:.187,t:7,cap:4},
  openTea:{w:.491,d:.345,h:.177,t:0,cap:8,open:1},
  openDry:{w:.450,d:.343,h:.145,t:3,cap:8,open:2},
};
function stockPlan(r){
 const rack=RACKS[r];
 return PLAN[r].map((row,level)=>row.map((id,slot)=>{
  if(id===null)return null;
  const seed=(r+1)*751+level*237+slot*47,rand=ownRand(seed), C=CASES[id];
  const w=C.w*(.925+.10*rand()),d=C.d*(.94+.08*rand()),h=C.h*(.92+.11*rand());
  const cx=C.open?(r===0?.465:4.369)+(rand()-.5)*.006:rack.bodyX+(rand()-.5)*.084, cz=CENTERS[slot]+(rand()-.5)*.034;
  const turn=(rand()-.5)*(C.open?.047:.103),y=SHELVES[level]+EDGE;
  return {id,r,slot,level,seed,cx,cz,y,w,d,h,turn,dir:rack.face,open:C.open||0,t:C.t,cap:C.cap};
 }));
}
export function getStockPlan(){return RACKS.flatMap((_,r)=>stockPlan(r).flat()).filter(Boolean);}
function transform(rec,x,y,z){
  const c=Math.cos(rec.turn),s=Math.sin(rec.turn);
  return [rec.cx+x*c+z*s,rec.y+y,rec.cz-x*s+z*c];
}
function sides(rec,b){
 const r=ownRand(rec.seed+71),t=rec.open===2?.013:.011, x=rec.d/2,z=rec.w/2,h=rec.h;
 const p=(a,y,c)=>transform(rec,a,y,c);
 const q=(corners,tile,col)=>b.quad(corners.map(c=>p(...c)),tile,col);
 const kraft = rec.id==='return'?3:(rec.id==='low'?7:6);
 const sh=.83+r()*.1, dw=.005+(.007*r());
 // Faces form one shell. Brown handling marks are in material pixels, not a second plane.
 const faces=[
  {normal:1,coords:[[x,0,z],[x,0,-z],[x,h-dw,-z],[x,h,z]],uvFace:rec.dir===1?rec.t:kraft},
  {normal:-1,coords:[[-x,0,-z],[-x,0,z],[-x,h-dw,z],[-x,h,-z]],uvFace:rec.dir===-1?rec.t:kraft},
  {normal:2,coords:[[-x,0,z],[x,0,z],[x,h,z],[-x,h-dw,z]],uvFace:kraft},
  {normal:-2,coords:[[x,0,-z],[-x,0,-z],[-x,h,-z],[x,h-dw,-z]],uvFace:kraft},
 ];
 for(const f of faces)q(f.coords,f.uvFace,[sh*.66,sh*.72,sh,sh*.965]);
 q([[-x,0,-z],[x,0,-z],[x,0,z],[-x,0,z]],9,.61);
 if(!rec.open){
   q([[-x,h,-z],[-x,h-dw,z],[x,h,z],[x,h-dw,-z]],rec.cap,sh*.97);
   return;
 }
 // Real inner faces, edge thickness and an inset bottom. Face normals point into the carton.
 for(const f of faces) {
   const inner=f.coords.map(([a,y,c])=>[a*(x-t)/x,Math.max(t,y),c*(z-t)/z]);
   const limit=inner.map((v,i)=>[v[0],f.coords[i][1],v[2]]);
   q([...inner].reverse(),9,[.64,.58,.40,.44]);
   q([f.coords[2],f.coords[3],limit[3],limit[2]],8,.76);
 }
 q([[-x+t,t,-z+t],[-x+t,t,z-t],[x-t,t,z-t],[x-t,t,-z+t]],9,.50);
 // Two cut-open flaps: one tucked outward modestly, one lifted toward the back.
 for(const sx of [-1,1]){
   const flatter=sx===rec.dir;
   const hingeH=flatter?h+.001:h+.004;
   const extent=flatter?.035:.051, lift=flatter?.022:.069;
   const L=z-.025;
   const f0=[sx*(x+.001),hingeH,-L],f1=[sx*(x+.001),hingeH,L];
   const f2=[sx*(x+extent),hingeH+lift,L-.011],f3=[sx*(x+extent),hingeH+lift,-L+.009];
   const above=sx>0?[f0,f1,f2,f3]:[f1,f0,f3,f2];
   const below=above.map(([a,y,c])=>[a,y-.005,c]);
   q(above,rec.cap,.83);
   q([...below].reverse(),9,.63);
   for(let j=0;j<4;j++)q([above[(j+1)%4],above[j],below[j],below[(j+1)%4]],8,.67);

 }
 if(rec.open===2){
   // Paper divider insert, below the top, physical folds rather than a texture card.
   for(const loc of [-.077,.042]){
     const z0=loc-.003,z1=loc+.003, x0=-x+t+.009,x1=x-t-.010,y0=t+.001,y1=h-.018;
     q([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],9,.76);
     q([[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],9,.64);
     q([[x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0]],8,.79);
   }
 }else{
   // A few reused tea bottles in source-compatible fictional packaging; the empty half stays visible.
   const bottles=rec.slot%2?2:3;
   for(let j=0;j<bottles;j++){
     const px=-x*.32+(j%2)*.074, pz=-z*.58+Math.floor(j/2)*.087;
     const rings=[[t+.001,.028,kraft],[.045,.031,14],[.105,.031,j%2===0?14:15],[.157,.024,kraft],[.183,.014,14],[.205,.013,15]];
     const N=10;
     for(let k=1;k<rings.length;k++)for(let m=0;m<N;m++){
       const a0=m/N*Math.PI*2,a1=(m+1)/N*Math.PI*2, A=rings[k-1],B=rings[k];
       q([[px+A[1]*Math.cos(a0),A[0],pz+A[1]*Math.sin(a0)],[px+A[1]*Math.cos(a1),A[0],pz+A[1]*Math.sin(a1)],
          [px+B[1]*Math.cos(a1),B[0],pz+B[1]*Math.sin(a1)],[px+B[1]*Math.cos(a0),B[0],pz+B[1]*Math.sin(a0)]].reverse(),B[2],.70+r()*.16);
     }
     for(let m=0;m<N;m++){
       const a0=m/N*Math.PI*2,a1=(m+1)/N*Math.PI*2;
       const v0=p(px,.205,pz),v1=p(px+.013*Math.cos(a1),.205,pz+.013*Math.sin(a1)),v2=p(px+.013*Math.cos(a0),.205,pz+.013*Math.sin(a0));
       b.triangle([v0,v1,v2],[texuv(15,.5,.5),texuv(15,.18,.3),texuv(15,.7,.5)],[.9,.86,.84]);
     }
   }
 }
}
function rackWear(node,taken,panels,level,dir){
 const p=node.geometry.attributes.position;
 const colors=[.64,.71,.83,.88], pos=new THREE.Vector3(), a=new THREE.Vector3(),b=new THREE.Vector3(), c=new THREE.Vector3();
 for(let i=0;i<taken.length;i+=3){
   const ids=taken.slice(i,i+3);
   a.fromBufferAttribute(p,ids[0]);b.fromBufferAttribute(p,ids[1]);c.fromBufferAttribute(p,ids[2]);
   const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
   const xyz=ids.map(k=>pos.fromBufferAttribute(p,k).toArray());
   const tex=xyz.map(([x,y,z])=>texuv(level===0?12:13,Math.abs(n.y)>.58?(x-(dir>0?.16:4.04))/.68:Math.max(0,Math.min(1,(z+11.58)/3.17)),Math.abs(n.y)>.58?Math.max(0,Math.min(1,(z+11.58)/3.17)):Math.min(1,Math.max(0,y/2.34))));
   const sh=xyz.map(([x,y,z])=>Math.min(.92,Math.max(.49,colors[Math.abs(Math.round(z*1041+y*353))%4]+(Math.abs(n.y)>.58?.04:-.08))));
   panels.triangle(xyz,tex,sh);
 }
}

export function fitReceivingStockroom(shopRoot) {
  const nodes=sourceMeshMap(shopRoot);
  if(!exactManifest(nodes))return {applied:false,reason:'Stockroom layout fingerprint did not match'};
  const plans=getStockPlan(), cartonBuilder=builder(), rackBuilder=builder();
  for(const plan of plans)sides(plan,cartonBuilder);
  const patches=[];
  let old=0,newRack=0;
  for(const [name,node] of nodes){
    const left=WEST_NODES.test(name);
    if(left||EAST_NODES.test(name)){
      const range=RACKS[left?0:1].stock;
      const selection=splitTriangles(node,(p,ids)=>all([range[0],range[1],LOWER,UPPER,ZMIN,ZMAX],p,ids));
      if(selection.take.length){patches.push([node,selection.keep]);old+=selection.take.length/3;}
    }else if(DECKS.includes(name)||POST_NODES.includes(name)){
      const r=DECKS.includes(name)?DECKS.indexOf(name):POST_NODES.indexOf(name);
      const isDeck=DECKS.includes(name),rack=RACKS[r];
      const selection=splitTriangles(node,(p,ids)=>isDeck?
        SHELVES.some(top=>all([rack.shelf[0]-.002,rack.shelf[1]+.002,top-.044,top+.001,...INNER_Z],p,ids)):
        [-8.455,-10.0,-11.557].some(z=>all([rack.shelf[0]-.015,rack.shelf[1]+.015,-.004,2.34,z-.029,z+.030],p,ids)));
      if(selection.take.length){patches.push([node,selection.keep]);rackWear(node,selection.take,rackBuilder,isDeck?0:1,rack.face);newRack+=selection.take.length/3;}
    }
  }
  if(old<6000||old>35000||newRack<200)return {applied:false,reason:'Measured rack selection did not match',removed:old,rackTriangles:newRack};
  const atlas=roomAtlas();
  const carton=new THREE.Mesh(cartonBuilder.make(),new THREE.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.87}));
  const rack=new THREE.Mesh(rackBuilder.make(),new THREE.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.78,metalness:.06}));
  carton.name='ATR receiving cartons · varied and partly opened';
  rack.name='ATR original rack geometry · refinished at source faces';
  carton.receiveShadow=rack.receiveShadow=true;
  carton.castShadow=true;
  for(const [node,keep] of patches){
    if(keep.length===0)node.visible=false;
    else {const g=node.geometry.clone();g.setIndex(keep);node.geometry=g;}
  }
  shopRoot.add(carton,rack);
  return {applied:true,cartons:plans.length,openCases:plans.filter(p=>p.open).length,
    gaps:40-plans.length,removedTriangles:old,rackTriangles:newRack,
    addedCartonTriangles:carton.geometry.index.count/3};
}
