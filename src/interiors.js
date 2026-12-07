import { dressRoom, dressFacade } from './interior_art.js';
import { locationName } from './lowline/layout.js';
/* Authored room swaps; all coordinates remain in district space. */
export function createInteriors({THREE,group,region,characterRoot,camera,controls,story}) {
  const shell=new THREE.Group(); group.add(shell);
  /* Session 21 perf fix: the scene's light set is now CONSTANT. three.js recompiles every lit material whenever the number of visible lights changes,
     and hiding region.root (9 point lights + moon + warm key) inside rooms did exactly that on every enter/exit (+34 shader programs on first entry = multi-second freeze).
     So: move the region lights to an always-visible rig, add a fixed pool of room lights (1 hemisphere + 2 point), and just change intensities. */
  const rig=new THREE.Group(); rig.name='Light rig'; group.add(rig);
  const regionLights=[]; region.root.traverse(o=>{if(o.isLight)regionLights.push(o);});
  for(const l of regionLights)rig.add(l);
  const savedI=new Map(); let regionDimmed=false;
  const roomHemi=new THREE.HemisphereLight('#ffe0c4','#554080',0); rig.add(roomHemi);
  const roomPts=[0,1].map(()=>{const l=new THREE.PointLight('#ffffff',0,7,2);rig.add(l);return l;});
  function setRoomLights(room){
    if(room&&!regionDimmed){for(const l of regionLights){savedI.set(l,l.intensity);l.intensity=0;}regionDimmed=true;}
    else if(!room&&regionDimmed){for(const l of regionLights)l.intensity=savedI.get(l)??l.intensity;regionDimmed=false;}
    const sp=room?.prop?.lightSpec;
    roomHemi.intensity=room?0.85:0;
    roomPts.forEach((l,i)=>{if(sp){l.color.set(sp.color);l.position.set(...sp.pts[i]);l.intensity=.3;}else l.intensity=0;});
  }
  const rooms={}; let current=null, pending=null, elapsed=0, candidate=null;
  const button=document.createElement('button'); button.id='fg-enter'; button.hidden=true;
  const fade=document.createElement('div'); fade.id='fg-room-fade'; fade.hidden=true;
  document.body.append(button,fade);
  const css=document.createElement('style'); css.textContent=`#fg-enter{position:fixed;left:50%;bottom:calc(155px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:30;min-height:44px;min-width:44px;padding:8px 18px;background:var(--fg-glass,#21152e);color:var(--fg-ink,#fff);border:1px solid var(--fg-line,#9977bb);border-radius:12px;font-family:var(--fg-sans,sans-serif)}#fg-room-fade{position:fixed;inset:0;background:#10091d;z-index:9999;pointer-events:auto}@media(pointer:coarse){#fg-enter kbd{display:none}#fg-enter{bottom:calc(236px + env(safe-area-inset-bottom))}}`; document.head.append(css);
  function box(parent,x,y,z,w,h,d,color,glow=false){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshToonMaterial({color,emissive:glow?color:0,emissiveIntensity:glow?0.25:0}));m.position.set(x,y,z);parent.add(m);return m;}
  function build(id,label,x,z,dir,w,d){
    const root=new THREE.Group();group.add(root);root.visible=false;
    const center=z-dir*d/2, walls=[];
    const wall=(a,b,ww,dd)=>{box(root,a,1.25,b,ww,2.5,dd,'#30233e');walls.push({x:a,z:b,hx:ww/2,hz:dd/2});};
    box(root,x,-.12,center,w,.24,d,'#47374f');
    wall(x-w/2,center,.22,d);wall(x+w/2,center,.22,d);wall(x,center-d/2,w,.22);wall(x,center+d/2,w,.22);
    const door=(parent,zz)=>{box(parent,x,1.15,zz,1.5,2.3,.12,'#65536f',false);box(parent,x,2.4,zz,1.9,.14,.22,'#ffce8a',true);};
    door(root,z-dir*.15);
    if(id!=='shelter')dressFacade(THREE,shell,region.colliders,id,x,z,dir,w,d);
    const prop=dressRoom(THREE,root,walls,id,x,z,dir,w,d);
    rooms[id]={id,label,x,z,dir,d,w,root,walls,prop};
  }
  build('shelter','Shelter',12,34.5,-1,6,7);
  build('safehouse','Cipher’s Safehouse',-5,-22,1,6,8);
  build('tea','Tea House',-16,13,-1,6,6);
  build('relay','Relay Annex',60,-8,1,6,8);
  build('transit','Transit Annex',30,50,1,6,8);
  /* Hide the door prompt while the journal or the settings panel is open. */
  function uiBlocked(){const j=document.querySelector('.fg-journal');if(j&&!j.hidden)return true;const sp=document.querySelector('#hud-settings-panel');return !!sp&&!sp.hidden;}
  function label(){const el=document.querySelector('#world-hud strong');if(el){const name=(current?(current.id==='safehouse'?'Cipher’s Safehouse':current.label):locationName(characterRoot.position.x,characterRoot.position.z))+' · Fractured Grid';if(el.textContent!==name)el.textContent=name;}}
  function swap(room){const old=current;current=room;region.root.visible=!room;shell.visible=!room;setRoomLights(room);for(const r of Object.values(rooms))r.root.visible=r===room;story.setLocation(room?.id||null);label();const r=room||old;if(!r)return;/* Session 19 fix: spawn a little deeper inside; follow camera sits between the player and the door, looking into the room. */
    const inside=2.4; /* ~2.4 m inside the door: still within the "Enter the Shelter/Safehouse" goto radii (1.5) */
    const z=room?r.z-r.dir*inside:r.z+r.dir*1.3;
    characterRoot.position.set(r.x,.2,z);label();
    if(room)characterRoot.rotation.y=Math.atan2(0,-r.dir);
    controls.target.set(r.x,room?1.5:1.6,z);
    if(room)camera.position.set(r.x,3.05,r.z-r.dir*0.55);
    else camera.position.set(r.x,3.0,z+r.dir*6.2);
    controls.minDistance=room?1.6:4.3;controls.maxDistance=room?4.2:10;controls.update();}
  function trigger(){if(!candidate||pending||story.busy()||uiBlocked())return;if(candidate.node){story.inspect(candidate.node);button.hidden=true;return;}pending={room:current?null:candidate};elapsed=0;button.hidden=true;fade.hidden=false;fade.style.opacity='0';document.body.classList.add('fg-transition','story-busy');}
  button.onclick=trigger;window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='e'&&!e.repeat&&!e.target?.matches?.('input,textarea,select'))trigger();});
  function update(dt){if(pending){elapsed+=dt;fade.style.opacity=String(Math.min(1,elapsed/.22,(.44-elapsed)/.22));if(elapsed>=.22&&!pending.swapped){swap(pending.room);pending.swapped=true;}if(elapsed>=.44){pending=null;fade.hidden=true;document.body.classList.remove('fg-transition','story-busy');}return;}
    label();candidate=null;const p=characterRoot.position;const near=(x,z,r)=>Math.hypot(p.x-x,p.z-z)<r;
    if(!story.busy()&&document.querySelector('.sb-interact')?.dataset.open!=='true'&&!uiBlocked()){
      if(current){if(near(current.x,current.z,2))candidate=current;else if(near(current.prop.x,current.prop.z,1.8))candidate=current.prop;}
      else for(const r of Object.values(rooms))if(near(r.x,r.z,2.1))candidate=r;
    }button.hidden=!candidate; if(candidate)button.innerHTML='<kbd>E</kbd> '+(candidate.node?'Inspect':current?'Leave':'Enter '+candidate.label);
  }
  function reset(){pending=null;candidate=null;current=null;fade.hidden=true;button.hidden=true;document.body.classList.remove('fg-transition','story-busy');region.root.visible=true;shell.visible=true;setRoomLights(null);for(const r of Object.values(rooms))r.root.visible=false;story.setLocation(null);label();}
  /* Session 19 fix: keep the follow camera inside the room so it never ends up inside / behind the door wall. */
  function clampCamera(){if(!current||pending)return;const r=current,m=0.35;const cx=r.x,cz=r.z-r.dir*r.d/2;
    camera.position.x=Math.max(cx-r.w/2+m,Math.min(cx+r.w/2-m,camera.position.x));
    const za=r.z-r.dir*m, zb=r.z-r.dir*(r.d-m);camera.position.z=Math.max(Math.min(za,zb),Math.min(Math.max(za,zb),camera.position.z));}
  /* Pre-link every room's shader programs while the player is still outside, one room per tick, so the first door never stalls.
     compile(scene) must target the same render state as the real frame (postfx.precompile does). */
  function warm(compile){let i=0;const ids=Object.keys(rooms);const step=()=>{if(i>=ids.length||current||pending)return;const r=rooms[ids[i++]];r.root.visible=true;try{compile();}catch(e){}r.root.visible=false;setTimeout(step,350);};setTimeout(step,1500);}
  return {update,reset,clampCamera,warm,get current(){return current},get transitioning(){return !!pending},get colliders(){return current?.walls||[]}};
}
