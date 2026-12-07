/* Authored room swaps; all coordinates remain in district space. */
export function createInteriors({THREE,group,region,characterRoot,camera,controls,story}) {
  const shell=new THREE.Group(); group.add(shell);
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
    const door=(parent,zz)=>{box(parent,x,1.15,zz,1.5,2.3,.12,'#8f65c7',true);box(parent,x,2.4,zz,1.9,.14,.22,'#ffce8a',true);};
    door(root,z-dir*.15);
    if(id!=='shelter'){box(shell,x,1.6,center,w,3.2,d,'#41334f');for(const dx of [-2,2]){box(shell,x+dx,1.65,z+dir*.06,1.25,1.15,.12,'#c19a72',true);box(shell,x+dx,1.65,z+dir*.14,.08,1.2,.12,'#49354e');box(shell,x+dx,1.65,z+dir*.14,1.3,.08,.12,'#49354e');}box(shell,x,2.75,z+dir*.32,w,.18,.8,'#70516e');door(shell,z+dir*.08);region.colliders.push({x,z:center,hx:w/2,hz:d/2,t:id});}
    const light=new THREE.HemisphereLight('#ffe0c4','#554080',.85);root.add(light);
    for(const dx of [-1.8,1.8]){const lamp=new THREE.PointLight('#ffc18a',.3,7,2);lamp.position.set(x+dx*.55,2.3,center);root.add(lamp);box(root,x+dx*.55,2.3,center,.22,.32,.22,'#c99a6e',false);}
    const furniture=(a,b,ww,dd)=>{box(root,a,.42,b,ww,.84,dd,'#78516a');walls.push({x:a,z:b,hx:ww/2,hz:dd/2});};
    for(const dx of [-2.35,2.35]){furniture(x+dx,center+dir*1.1,.65,1.4);box(root,x+dx,.9,center+dir*1.1,.62,.12,1.35,'#b28a87');for(let i=0;i<3;i++){box(root,x+dx,1.1+i*.23,center+dir*1.1,.5,.12,.24,'#a57c69');}box(root,x+dx,1.55,center-dir*1.2,.55,.12,1.4,'#87647b');for(let i=0;i<3;i++)box(root,x+dx,1.72,center-dir*1.7+i*.45,.22,.25,.22,'#bc957a');}
    box(root,x,.015,center,2.2,.03,2.4,'#694b82');
    if(id==='shelter'||id==='relay'||id==='transit')wall(x-w/2+.6,center+dir*.3,1.2,.15);
    const prop={x:x,z:id==='safehouse'?center:center-dir*(d/2-.65),node:id+'_inspect'};box(root,prop.x,.55,prop.z,1,.95,.65,'#a66cc5',true);walls.push({x:prop.x,z:prop.z,hx:.5,hz:.325});
    rooms[id]={id,label,x,z,dir,d,w,root,walls,prop};
  }
  build('shelter','Shelter',12,34.5,-1,6,7);
  build('safehouse','Cipher’s Safehouse',-5,-22,1,6,8);
  build('tea','Tea House',-16,13,-1,6,6);
  build('relay','Relay Annex',60,-8,1,6,8);
  build('transit','Transit Annex',30,50,1,6,8);
  /* Hide the door prompt while the journal or the settings panel is open. */
  function uiBlocked(){const j=document.querySelector('.fg-journal');if(j&&!j.hidden)return true;const sp=document.querySelector('#hud-settings-panel');return !!sp&&!sp.hidden;}
  function label(){const el=document.querySelector('#world-hud strong');if(el)el.textContent=(current?(current.id==='safehouse'?'Cipher’s Safehouse':current.label):'Neon Plaza')+' · Fractured Grid';}
  function swap(room){const old=current;current=room;region.root.visible=!room;shell.visible=!room;for(const r of Object.values(rooms))r.root.visible=r===room;story.setLocation(room?.id||null);label();const r=room||old;if(!r)return;/* Session 19 fix: spawn a little deeper inside; follow camera sits between the player and the door, looking into the room. */
    const inside=2.4; /* ~2.4 m inside the door: still within the "Enter the Shelter/Safehouse" goto radii (1.5) */
    const z=room?r.z-r.dir*inside:r.z+r.dir*1.3;
    characterRoot.position.set(r.x,.2,z);
    if(room)characterRoot.rotation.y=Math.atan2(0,-r.dir);
    controls.target.set(r.x,room?1.5:1.6,z);
    if(room)camera.position.set(r.x,3.05,r.z-r.dir*0.55);
    else camera.position.set(r.x,3.0,z+r.dir*6.2);
    controls.minDistance=room?1.6:4.3;controls.maxDistance=room?4.2:10;controls.update();}
  function trigger(){if(!candidate||pending||story.busy()||uiBlocked())return;if(candidate.node){story.inspect(candidate.node);button.hidden=true;return;}pending={room:current?null:candidate};elapsed=0;button.hidden=true;fade.hidden=false;fade.style.opacity='0';document.body.classList.add('fg-transition','story-busy');}
  button.onclick=trigger;window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='e'&&!e.repeat&&!e.target?.matches?.('input,textarea,select'))trigger();});
  function update(dt){if(pending){elapsed+=dt;fade.style.opacity=String(Math.min(1,elapsed/.22,(.44-elapsed)/.22));if(elapsed>=.22&&!pending.swapped){swap(pending.room);pending.swapped=true;}if(elapsed>=.44){pending=null;fade.hidden=true;document.body.classList.remove('fg-transition','story-busy');}return;}
    candidate=null;const p=characterRoot.position;const near=(x,z,r)=>Math.hypot(p.x-x,p.z-z)<r;
    if(!story.busy()&&document.querySelector('.sb-interact')?.dataset.open!=='true'&&!uiBlocked()){
      if(current){if(near(current.x,current.z,2))candidate=current;else if(near(current.prop.x,current.prop.z,1.8))candidate=current.prop;}
      else for(const r of Object.values(rooms))if(near(r.x,r.z,2.1))candidate=r;
    }button.hidden=!candidate; if(candidate)button.innerHTML='<kbd>E</kbd> '+(candidate.node?'Inspect':current?'Leave':'Enter '+candidate.label);
  }
  function reset(){pending=null;candidate=null;current=null;fade.hidden=true;button.hidden=true;document.body.classList.remove('fg-transition','story-busy');region.root.visible=true;shell.visible=true;for(const r of Object.values(rooms))r.root.visible=false;story.setLocation(null);label();}
  /* Session 19 fix: keep the follow camera inside the room so it never ends up inside / behind the door wall. */
  function clampCamera(){if(!current||pending)return;const r=current,m=0.35;const cx=r.x,cz=r.z-r.dir*r.d/2;
    camera.position.x=Math.max(cx-r.w/2+m,Math.min(cx+r.w/2-m,camera.position.x));
    const za=r.z-r.dir*m, zb=r.z-r.dir*(r.d-m);camera.position.z=Math.max(Math.min(za,zb),Math.min(Math.max(za,zb),camera.position.z));}
  return {update,reset,clampCamera,get current(){return current},get transitioning(){return !!pending},get colliders(){return current?.walls||[]}};
}
