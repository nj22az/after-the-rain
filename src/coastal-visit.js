import * as THREE from 'three';

// Three.js world coordinates use positive X west; player coordinates mirror X.
export const WALK = Object.freeze([
  { name: 'Look back at Minato Shōten', x: 8.0, z: -1.05, r: 4.2 },
  { name: 'Follow Main Street toward R-WASH', x: -40.5, z: -1.15, r: 5.2 },
  { name: 'Cross into the quay', x: -57.7, z: -1.0, r: 3.8 },
  { name: 'Read the delivery board', x: -76.2, z: 15.9, r: 3.4, trigger:'delivery' },
  { name: 'Take the seawall path around the waiting house', x: -80.15, z: 15.8, r: .75 },
  { name: 'Follow the seawall past the waiting house', x: -80.15, z: 26.3, r: .85 },
  { name: 'Find the electrical workshop', x: -75.0, z: 33.9, r: 3.2, trigger:'repair' },
]);
export const QUAY_BUILDINGS = Object.freeze([
  { key: 'warehouse', x: 70.0, z: 27.1, w: 6.14, d: 8.2, eave: 4.2, ridge: 5.7 },
  { key: 'workshop', x: 75.0, z: 39.0, w: 8.8, d: 7.4, eave: 3.28, ridge: 3.55 },
]);
export const QUAY_BOARDS = Object.freeze({
  quay_delivery_board: { x: -76.0, y: 1.47, z: 16.65, title: 'Quay Delivery Board', sub: 'Morning freight · 仕入伝票', action: 'Read Delivery Board' },
  quay_workshop_board: { x: -75.0, y: 1.47, z: 35.20, title: 'Electrical Workshop Job Board', sub: 'Dock Electrical & Repairs', action: 'Read Workshop Board' },
});
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TAU = Math.PI * 2;
const reduced = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const seeded = (start) => () => {
  start = (1664525 * start + 1013904223) >>> 0;
  return start / 4294967296;
};

// The shipped village batches each plant finish across the whole port. Crop only
// triangles that cross the two reserved building pads, without touching path/paving.
export function clearQuayPads(villageRoot) {
  if(!villageRoot)return 0;
  const pads=QUAY_BUILDINGS.map(b=>new THREE.Box3(
    new THREE.Vector3(b.x-b.w/2-.23,.157,b.z-b.d/2-.24),
    new THREE.Vector3(b.x+b.w/2+.23,9.0,b.z+b.d/2+.24)
  ));
  const triangle=new THREE.Triangle();
  let trimmed=0;
  villageRoot.updateMatrixWorld(true);
  villageRoot.traverse(node=>{
    if(!node.isMesh||!/^PortQuay_/i.test(node.name)||
       !/PortQuay_Port\s+\|\s+(grass|bark|pine|leaf|sage|straw)\b/i.test(node.material?.name||''))return;
    const geo=node.geometry, p=geo.attributes.position, ix=geo.index;
    if(!p)return;
    const len=ix?.count??p.count, keep=[];
    let removed=0;
    for(let i=0;i<len;i+=3){
      const ids=ix?[ix.getX(i),ix.getX(i+1),ix.getX(i+2)]:[i,i+1,i+2];
      triangle.a.fromBufferAttribute(p,ids[0]).applyMatrix4(node.matrixWorld);
      triangle.b.fromBufferAttribute(p,ids[1]).applyMatrix4(node.matrixWorld);
      triangle.c.fromBufferAttribute(p,ids[2]).applyMatrix4(node.matrixWorld);
      if(pads.some(pad=>pad.intersectsTriangle(triangle))){removed++;continue;}
      keep.push(...ids);
    }
    if(removed){
      const closedPad=geo.clone();
      closedPad.setIndex(keep);node.geometry=closedPad;
      trimmed+=removed;
    }
  });
  return trimmed;
}

export function attachCoastalVisit(scene, villageRoot, physics, lights) {
  const rand = seeded(235711);
  const group = new THREE.Group();
  group.name = 'ATR coastal visitor slice r01';
  scene.add(group);

  function standard(color, roughness = .86, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  }
  const greyStone = standard(0x747670), darkStone = standard(0x4c5b55), dirt = standard(0x5b594a);
  const leaves = standard(0x526540,.97), leavesShade = standard(0x3e5546,.97), blades = standard(0x7d8554,.92);
  const trunk = standard(0x5e4d3e), grit = standard(0x8e8773), drainMetal = standard(0x3b4142,.67,{metalness:.48});
  const wet = standard(0x405253,.37,{metalness:.12});
  const concrete = standard(0xa6a090), white = standard(0xc3b89c), charcoal = standard(0x394244);
  const shutters = standard(0x748086,.76,{metalness:.26}), trim = standard(0x344953,.76,{metalness:.22});
  const yellow = standard(0xab8546), wood = standard(0x846749), rubber = standard(0x363738);
  // Wall weathering is painted into its material map, not laid over the wall.
  function metal(colorA, colorB) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const c = canvas.getContext('2d');
    c.fillStyle = colorA;
    c.fillRect(0,0,256,256);
    for(let i=0;i<38;i++) {
      const x = rand()*256, w = 1+rand()*2.2;
      const grad=c.createLinearGradient(0,0,0,210);
      grad.addColorStop(0,'rgba(118,77,49,0.50)');
      grad.addColorStop(.43,'rgba(94,57,38,0.12)');
      grad.addColorStop(1,'rgba(94,57,38,0)');
      c.fillStyle=grad;c.fillRect(x,0,w,30+rand()*220);
    }
    for(let i=0;i<1350;i++){
      c.globalAlpha = .025+rand()*.10;
      c.fillStyle = i%2 ? colorB : '#d4c7a6';
      c.fillRect(rand()*256,rand()*256,.4+rand()*2.1,.4+rand()*3);
    }
    c.globalAlpha=1;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace=THREE.SRGBColorSpace;
    return standard(0xffffff,.78,{map,metalness:.17});
  }
  const warehouseSteel=metal('#78929a','#364f61'), workshopSteel=metal('#b1b8ae','#646d63'), roof=metal('#526a70','#2e444b');
  const boxGeom=new THREE.BoxGeometry(1,1,1), stoneGeom=new THREE.IcosahedronGeometry(1,0), canopyGeom=new THREE.IcosahedronGeometry(1,1);
  const branchGeom=new THREE.CylinderGeometry(.60,1,1,7,1);
  const buckets=new Map(), dummy=new THREE.Object3D();
  function add(geo,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){
    dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(rx,ry,rz);
    dummy.updateMatrix();
    const id=geo.uuid+mat.uuid;
    if(!buckets.has(id))buckets.set(id,{geo,mat,matrices:[]});
    buckets.get(id).matrices.push(dummy.matrix.clone());
  }
  const box=(mat,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>add(boxGeom,mat,x,y,z,w,h,d,rx,ry,rz);
  function putCollider(id,x,z,w,d,y0=.15,y1=2.3){
    physics.walkBoxes.push({id,x0:-x-w/2,x1:-x+w/2,z0:z-d/2,z1:z+d/2,y0,y1,enabled:true});
  }
  function textPlate(a,b,w,h,x,y,z,kind) {
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=192;
    const c=canvas.getContext('2d');
    c.fillStyle=kind==='warehouse'?'#3e5b6c':'#294b60';c.fillRect(0,0,768,192);
    c.strokeStyle='#cdbea0'; c.lineWidth=3; c.strokeRect(12,12,744,168);
    c.fillStyle='#fff0cc';c.textAlign='center';c.font='bold 54px sans-serif';
    c.fillText(a,384,82,690);c.font='30px sans-serif';c.fillText(b,384,139,675);
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=4;
    const label=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));
    label.name=kind; label.rotation.y=Math.PI; label.position.set(x,y,z); group.add(label);
  }

  // Existing outdoors geometry is preserved. Planting sits alongside, never on the walk.
  // Two asymmetric small plots suggest deliberate rain drainage and individual growth.
  for (const [px,pz,l] of [[17.1,1.30,5.1],[27.6,1.55,5.7]]) {
    for(let i=0;i<20;i++) {
      const x=px+(rand()-.5)*l,z=pz+(rand()-.5)*.55;
      const s=.075+rand()*.11;
      add(stoneGeom,i%3===0?darkStone:greyStone,x,.195+s*.23,z,s*1.52,s*.50,s,.13,rand()*TAU,.18);
    }
    for(let i=0;i<18;i++) {
      const x=px+(rand()-.5)*l,z=pz+(rand()-.5)*.58;
      for(let j=0;j<7;j++){
        const h=.14+rand()*.45,spread=.14+rand()*.30;
        add(canopyGeom,j%3?leavesShade:blades,x+(rand()-.5)*.21,.15+h*.42,z+(rand()-.5)*.20,.021,h*.55,.034,spread,rand()*TAU,spread);
      }
    }
  }
  // Existing or planned tree character preserved; a single wind-trained verge tree is added.
  const tx=24.35,tz=2.18;
  add(branchGeom,trunk,tx,1.16,tz,.19,2.1,.21,.08,0,-.17);
  add(branchGeom,trunk,tx-.53,2.09,tz-.08,.09,1.41,.10,.08,0,.7);
  add(branchGeom,trunk,tx+.29,2.18,tz+.19,.09,1.31,.10,.2,0,-.6);
  for(const [x,y,z,s] of [[-.67,2.74,-.16,.83],[-.2,3.38,.29,1.08],[.64,2.96,.28,.96],[.82,3.35,-.52,.83],[-.61,3.27,-.63,.65]]) {
    for(let i=0;i<10;i++){
      const a=i/10*TAU,r=.20+rand()*.47;
      add(canopyGeom,i%3?leaves:leavesShade,tx+x+Math.cos(a)*r,y+(rand()-.5)*.56,tz+z+Math.sin(a)*r,s*(.42+.4*rand()),.34+rand()*.31,s*(.46+.33*rand()),.32,rand()*TAU,.11);
    }
  }
  putCollider('coast_verge_tree',tx,tz,.57,.60);
  // Drain and distinct free-standing stones to the side of walking surface; no duplicate plane.
  box(dirt,21.8,.177,.62,3.0,.045,.36);
  box(drainMetal,21.8,.207,.61,2.9,.027,.29);
  for(let i=0;i<18;i++)box(charcoal,20.47+i*.157,.228,.61,.038,.024,.22);
  for(const [x,z,r] of [[20.1,.51,.26],[22.5,.57,.18],[23.25,.78,.22]])add(stoneGeom,wet,x,.166,z,r,.018,r*.36,0,.35,0);

  // The forms are small, source-informed reimplementations of the production shapes.
  // Warehouse: nj22az/johansson-town/src/world/warehouse.js, active buildWarehouseShell.
  // Workshop: src/world/dock-workshop.js and dock-workshop-layout.js. No old third-party warehouse model.
  for (const b of QUAY_BUILDINGS) {
    const isWarehouse=b.key==='warehouse',x=b.x,z=b.z,w=b.w,d=b.d;
    const wall=isWarehouse?warehouseSteel:workshopSteel, front=z-d/2;
    const base=.21, height=b.eave-base;
    const facadeTop=isWarehouse?4.05:3.26;
    box(concrete,x,.191,z,w+.14,.077,d+.14);
    box(wall,x,base+height/2,z+.045,w,height,d-.09);
    box(trim,x,.43,front-.062,w+.02,.38,.095);
    for(let i=0;i<=Math.floor(w/.25);i++){
      const px=x-w/2+.065+i*.25;
      // Build physical corrugations only outside shutter and pedestrian-door bays.
      if(Math.abs(px-x)<(isWarehouse?1.39:1.75)||isWarehouse&&px>x+1.60&&px<x+2.74)continue;
      box(wall,px,base+height/2,front-.035,.039,height-.15,.065);
    }
    const sw=isWarehouse?2.54:3.26, sh=isWarehouse?2.72:2.45;
    box(trim,x,.25+sh/2,front-.095,sw+.20,sh+.11,.12);
    box(shutters,x,.25+sh/2,front-.180,sw,sh,.067);
    for(let i=0;i<Math.floor(sh/.105);i++)box(trim,x,.28+i*.105,front-.219,sw-.08,.017,.024);
    for(const side of [-1,1])box(trim,x+side*(sw/2+.10),.28+sh/2,front-.178,.105,sh+.07,.11);
    if(isWarehouse) {
      box(trim,x+2.19,1.30,front-.098,.91,2.17,.145);
      box(warehouseSteel,x+2.19,1.30,front-.182,.78,2.02,.051);
      box(yellow,x+2.45,1.27,front-.218,.11,.041,.045);
      const ridge=b.ridge-b.eave, half=w/2+.25;
      for(const side of [-1,1]){
        const theta=Math.atan2(ridge,half);
        box(roof,x+side*half/2,b.eave+ridge/2,z,Math.hypot(half,ridge),.11,d+.40,0,0,-side*theta);
        for(let i=0;i<Math.floor(d/.51);i++){
          box(trim,x+side*half/2,b.eave+ridge/2+.076,z-d/2+.18+i*.51,Math.hypot(half,ridge)-.03,.026,.037,0,0,-side*theta);
        }
      }
      const g=new THREE.Shape();g.moveTo(-w/2,0);g.lineTo(w/2,0);g.lineTo(0,ridge);g.closePath();
      const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(g,{depth:d+.02,bevelEnabled:false}),wall);
      mesh.position.set(x,b.eave,front-.01);mesh.receiveShadow=true;group.add(mesh);
      textPlate('HARBOUR WAREHOUSE','港倉庫   ·   FREIGHT & STORES',3.95,.92,x,3.52,front-.105,'warehouse');
    } else {
      box(roof,x,b.ridge,z,w+.34,.15,d+.38,0,0,.035);
      for(const side of [-1,1]){
        box(trim,x+side*2.88,1.93,front-.072,1.24,.82,.078);
        box(charcoal,x+side*2.88,1.93,front-.126,1.02,.65,.051);
        box(white,x+side*2.88,1.93,front-.159,.032,.65,.033);
      }
      textPlate('DOCK ELECTRICAL & REPAIRS','CHIN & TETSUO   ·   INSTRUMENTS & REPAIRS',5.9,.82,x,facadeTop-.27,front-.143,'workshop');
    }
    putCollider('coast_'+b.key,x,z,w,d,.18,b.ridge+.10);
    // One loading pallet and two bollards, wholly off the crossing path.
    for(let i=0;i<5;i++)box(wood,x-(w/2-.55),.265,front-.55+i*.155,1.03,.09,.11);
    for(const side of [-1,1])add(branchGeom,yellow,x+side*(sw/2+.39),.45,front-.62,.087,.55,.087);
  }

  // Physical boards, ray targets and collision-safe body placement.
  for (const [id,b] of Object.entries(QUAY_BOARDS)) {
    const x=-b.x,z=b.z;
    for(const side of [-1,1])box(wood,x+.50*side,.80,z+.055,.087,1.30,.09);
    box(wood,x,1.47,z+.025,1.22,.65,.13);
    textPlate(id==='quay_delivery_board'?'MORNING FREIGHT':'WORKSHOP JOB BOARD',
      id==='quay_delivery_board'?'SHOP DELIVERIES  ·  荷受':'BENCH REPAIRS  ·  修理',1.09,.51,x,1.47,z-.053,id);
    putCollider('coast_'+id,x,z,1.22,.19,.15,1.79);
    physics.lookTargets.push({
      title:b.title, subtitle:b.sub, hotspotId:id, actionLabel:b.action, itemId:'',coolerBay:-1,
      cx:b.x,cy:b.y,cz:z-.030,ex:.62,ey:.36,ez:.095,vol:.17,isLiveClock:false,
      isCoolerDoor:false,isStorefrontDoor:false,companionIndex:-1,
    });
  }

  // Working quay details: two bollards, low coils and rubber fenders on tested deck edge.
  const fairlead = new THREE.TorusGeometry(1,.22,6,14);
  const ropeMaterial=standard(0x958263);
  for (const [x,z] of [[81.13,13.3],[81.24,26.75],[81.27,36.56]]) {
    add(branchGeom,drainMetal,x,.43,z,.16,.55,.16);
    putCollider('coast_bollard_'+z,x,z,.32,.32,.16,.73);
    box(drainMetal,x,.19,z,.39,.07,.39);
    box(rubber,x+.39,.34,z+.23,.18,.38,.79);
    const rope=ropeMaterial;
    for(let i=0;i<3;i++)add(fairlead,rope,x-.49,.167+.025*i,z+.63,.29-.04*i,.29-.04*i,.08,Math.PI/2,0,.1*i);
  }

  for (const {geo,mat,matrices} of buckets.values()){
    const mesh=new THREE.InstancedMesh(geo,mat,matrices.length);
    matrices.forEach((v,i)=>mesh.setMatrixAt(i,v));
    mesh.instanceMatrix.needsUpdate=true;
    mesh.castShadow=geo===branchGeom||geo===canopyGeom||mat===warehouseSteel||mat===workshopSteel;
    mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
  }

  // Remove the finite old tide plane before adding its contiguous replacement. No coplanar water.
  const clearedPadTriangles=clearQuayPads(villageRoot);
  let replacedWater=0;
  if(villageRoot) villageRoot.traverse((node)=>{
    if(node.isMesh && /\bPortQuay_Port\s+\|\s+tide\b/i.test(node.material?.name||'')){
      node.visible=false;replacedWater++;
    }
  });
  const seaUniforms={elapsed:{value:0}, storm:{value:0}, night:{value:0}};
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(125,215),new THREE.ShaderMaterial({
    uniforms:seaUniforms,
    vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`
    varying vec3 wp;uniform float elapsed,storm,night;
    void main(){
      vec2 p=wp.xz;
      float w=sin(p.x*3.2+p.y*.63+elapsed*1.58)*.5+sin(p.y*1.68-p.x*1.1-elapsed*1.32)*.32;
      float sw=sin(p.y*.35+p.x*.47+elapsed*.73);
      float nearBank=1.-smoothstep(82.65,94.0,p.x);
      float wash=exp(-abs(p.x-(82.62+.23*sin(p.y*.72-elapsed*.69)))*4.3)
        *(.28+.55*smoothstep(-.45,.4,sin(p.y*2.9+2.*w)));
      vec3 deep=mix(vec3(.085,.20,.25),vec3(.024,.043,.075),night);
      vec3 shoal=mix(vec3(.16,.29,.27),vec3(.054,.09,.102),night);
      vec3 col=mix(deep,shoal,nearBank*.78);
      col+=vec3(.071,.098,.105)*max(0.,w+.25*sw)*(1.-night*.68)*(1.+storm*.40);
      col=mix(col,vec3(.475,.55,.515),wash*(.23+storm*.29)*(1.-night*.45));
      float dist=length(wp-cameraPosition);
      col=mix(col,mix(vec3(.47,.59,.65),vec3(.085,.123,.192),night),smoothstep(38.,195.,dist)*.94);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  sea.name='Continuous tide and seawall wash';
  sea.rotation.x=-Math.PI/2;sea.position.set(144.5,-.949,23.5);group.add(sea);

  // Rain and lightning are opt-in. The first impression stays readable and calm.
  const N=151,rainPos=new Float32Array(N*3),rainSeed=seeded(709144);
  for(let i=0;i<N;i++){rainPos[i*3]=(rainSeed()-.5)*13;rainPos[i*3+1]=rainSeed()*9;rainPos[i*3+2]=(rainSeed()-.5)*17;}
  const rainGeo=new THREE.BufferGeometry();rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
  const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xb8cdda,size:.028,transparent:true,opacity:.35,depthWrite:false}));
  rain.visible=false;rain.frustumCulled=false;group.add(rain);
  const stormLight=new THREE.DirectionalLight(0xcfe0ff,0);stormLight.position.set(85,28,-10);scene.add(stormLight);
  let mode=0, flashOptIn=false, clock=0, skyUpdate=0, nextBolt=9+rand()*10, flashEnd=-1;
  const weatherName=()=>['After rain','Light shower','Offshore storm'][mode];
  const setWeather=(n)=>{mode=n%3;nextBolt=clock+14+rand()*9;flashEnd=-1;stormLight.intensity=0;};
  return {
    nextWeather(){setWeather(mode+1);return weatherName();},
    weatherName,
    toggleLightning(){flashOptIn=!flashOptIn;return flashOptIn;},
    diagnostics(){return {drawBatches:buckets.size,replacedWater,clearedPadTriangles,triangles:[...buckets.values()].reduce((acc,b)=>acc+(b.geo.index?.count??b.geo.attributes.position.count)/3*b.matrices.length,0),weather:weatherName(),lightning:flashOptIn,
      footprints:QUAY_BUILDINGS.map(b=>[b.key,b.x-b.w/2,b.x+b.w/2,b.z-b.d/2,b.z+b.d/2])};},
    tick(dt,camera,isEvening) {
      clock+=dt;skyUpdate+=dt;
      seaUniforms.elapsed.value=reduced()?0:clock;
      seaUniforms.storm.value=mode===2?1:mode===1?.4:0;
      seaUniforms.night.value=isEvening?1:0;
      rain.visible=mode>0&&!reduced();
      if(rain.visible){
        rain.position.set(camera.position.x,camera.position.y-2.7,camera.position.z);
        for(let i=0;i<N;i++){
          const n=i*3;rainPos[n+1]-=(mode===2?8.2:5.7)*dt;rainPos[n]+=.8*dt;
          if(rainPos[n+1]<0)rainPos[n+1]+=9;if(rainPos[n]>6.5)rainPos[n]-=13;
        }
        rainGeo.attributes.position.needsUpdate=true;
      }
      if(mode===2&&flashOptIn&&!reduced()&&clock>=nextBolt){flashEnd=clock+.31;nextBolt=clock+19+rand()*15;}
      stormLight.intensity=mode===2&&flashOptIn&&!reduced()&&clock<flashEnd? .82 * clamp((flashEnd-clock)/.31,0,1):0;
      if(skyUpdate>.27&&lights){
        skyUpdate=0;
        const arc=(Math.sin(clock*.009-.24)+1)*.5, shade=mode===2?.71:mode===1?.86:1;
        lights.sun.intensity=(isEvening?.59:2.05)*shade*(.92+.10*arc);
        lights.hemi.intensity=(isEvening?.91:1.38)*(mode===2?.82:mode===1?.94:1);
        lights.sun.position.x=-18+12*arc;lights.sun.position.y=25+10*arc;
        scene.fog.density=mode===2?.011:mode===1?.0069:.0045;
      }
    },
  };
}
