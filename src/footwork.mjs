const ARRIVAL = .02;
const ACCELERATION = 2.45;
const BRAKE = 2.75;
const TURN_RATE = 4.8;
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));

export function resetFootwork(npc) {
  npc.footwork ??= { velocity:0, facing:false, turning:false };
  npc.footwork.velocity=0;
  npc.footwork.turning=false;
}

// Measured metres per second of travel for each unmodified model at native clip speed.
export function matchWalkCadence(npc, url) {
  const name=url.split('/').pop()?.split('?')[0];
  const native={ 'thuan.glb':.750, 'elisabeth-temple-r02.glb':.857, 'ruta.glb':.850 }[name];
  if(native)npc.nativeGait=native;
}

export function approachHeading(from,to,dt,rate=TURN_RATE) {
  return from+clamp(wrap(to-from),-rate*dt,rate*dt);
}

export function stepFootwork(npc,dt,dx,dz,dist) {
  const f=npc.footwork??={ velocity:0,facing:false,turning:false };
  const desired=Math.atan2(-dx,dz);
  // First walking leg starts with the same authored initial facing as before.
  if(!f.facing){npc.yawRad=desired;f.facing=true;}
  const headingGap=Math.abs(wrap(desired-npc.yawRad));
  npc.yawRad=approachHeading(npc.yawRad,desired,dt);
  // On a tight bend, shift weight into a step instead of translating sideways.
  f.turning=headingGap>.30;
  if(f.turning){f.velocity=0;return 0;}
  const i=npc.nextIdx, goal=npc.route[i], next=npc.route[(i+1)%npc.route.length];
  const ox=next[0]-goal[0],oz=next[1]-goal[1], len=Math.hypot(ox,oz);
  const alignment=len>.0001?(dx*ox+dz*oz)/(dist*len):0;
  const mustStop=(npc.pauses[i]??0)>0 || alignment<.88;
  const remaining=Math.max(0,dist-ARRIVAL+.00001);
  const want=Math.min(npc.pace,mustStop?Math.sqrt(2*BRAKE*remaining):npc.pace);
  f.velocity=Math.min(want,f.velocity+ACCELERATION*dt);
  return Math.min(dist,f.velocity*dt);
}

export function applyFootworkMixer(npc, dt, distance, walking) {
  const turning=npc.footwork?.turning===true;
  const speed=distance/Math.max(.0001,dt);
  const weight=turning?.44 : walking?clamp(.19+.81*speed/npc.pace,0,1):0;
  npc.walkWeight+=(weight-npc.walkWeight)*(1-Math.exp(-dt*8.6));
  if(!npc.mixer)return;
  // A fallback file may expose only Idle. Do not mix the same action twice.
  if(npc.walkAction && npc.idleAction!==npc.walkAction) {
    const rate=turning?.50 : walking&&npc.nativeGait?clamp(speed/npc.nativeGait,.12,1.35):.0;
    npc.walkAction.setEffectiveTimeScale(rate);
    npc.walkAction.setEffectiveWeight(npc.walkWeight);
    npc.idleAction?.setEffectiveWeight(1-npc.walkWeight);
  }
  npc.mixer.update(dt);
}
