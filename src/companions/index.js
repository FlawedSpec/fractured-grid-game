import { FORMS, createCompanionArt } from "./art.js";
export { COMPANION_QUEST } from "./nodes.js";
import { COMPANION_QUEST } from "./nodes.js";

const STORAGE_KEY="fractured-grid-companion-v1";
const initial={form:"hound",name:"",coat:"#566784",accent:"#85e3de",following:true};
const hex=(v,preset)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():preset;
export function sanitizeCompanion(value={}){
  const v=value || {};
  return {
    form:Object.hasOwn(FORMS,v.form)?v.form:initial.form,
    name:Array.from(String(v.name||"").replace(/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,"").trim()).slice(0,18).join(""),
    coat:hex(v.coat,initial.coat),
    accent:hex(v.accent,initial.accent),
    following:v.following!==false
  };
}
function drop(){try{localStorage.removeItem(STORAGE_KEY);}catch{}}
function read(){
  try{
    if(new URLSearchParams(location.search).get("story")==="reset"){drop();return null;}
    const v=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");
    if(v?.v===1)return sanitizeCompanion(v);
  }catch{}
  return null;
}

export function mountCompanions({THREE:T,scene,world,quests,player,toonGradient}){
  let saved=read(), art=null, visibleLast=false, unlocked=false, nearby=false, check=0, gait=0, motion=0, fx=0, fz=-1;
  const last=new T.Vector3();last.copy(player.position);
  let tx=0,tz=0,routeCheck=0,wasPlaced=false;
  const button=document.createElement("button");
  button.type="button"; button.className="fg-companion-workshop"; button.textContent="Companion Workshop"; button.hidden=true;
  const panel=document.createElement("dialog");panel.className="fg-companion-dialog";panel.setAttribute("aria-labelledby","fg-companion-title");
  panel.innerHTML=`
    <form>
      <header><div><small>LUMI · NEON PLAZA</small><h2 id="fg-companion-title">Companion Workshop</h2></div><button type="button" data-close aria-label="Close workshop">×</button></header>
      <p>Choose a form and colors. Your companion can travel beside you, but won't fight or change your stats.</p>
      <label>Form <select name="form"></select></label>
      <label>Name <input name="name" placeholder="Name your companion" maxlength="36" autocomplete="off"></label>
      <div class="fg-companion-colors">
        <label>Coat <input name="coat" type="color"></label>
        <label>Eyes and accent <input name="accent" type="color"></label>
      </div>
      <label class="fg-companion-follow"><input type="checkbox" name="following"> Travel alongside me</label>
      <p class="fg-companion-message" aria-live="polite"></p>
      <button type="submit">Save companion</button>
    </form>`;
  const css=document.createElement("style");
  css.textContent=`
    .fg-companion-workshop[hidden]{display:none!important}
    .fg-companion-workshop{position:fixed;left:50%;bottom:max(92px,calc(env(safe-area-inset-bottom) + 76px));transform:translateX(-50%);z-index:14;max-width:calc(100vw - 32px);min-height:44px;padding:8px 14px;white-space:nowrap;color:#e9ffff;border:1px solid #7ab7b8;border-radius:999px;background:#161b32;font:600 14px var(--fg-sans,system-ui);cursor:pointer}
    body:has(.fg-journal:not([hidden])) .fg-companion-workshop,
    body:has(#hud-settings-panel:not([hidden])) .fg-companion-workshop,
    body.story-busy .fg-companion-workshop{visibility:hidden}
    @media(pointer:coarse){.fg-companion-workshop{bottom:max(214px,calc(env(safe-area-inset-bottom) + 195px))}}
    .fg-companion-dialog{color:#f3eefb;background:#181327;border:1px solid #6e87a5;border-radius:14px;width:min(28rem,calc(100vw - 28px));max-height:calc(100dvh - 24px);overflow:auto;padding:17px;box-sizing:border-box;font:500 15px/1.35 var(--fg-sans,system-ui)}
    .fg-companion-dialog::backdrop{background:#080614bb}.fg-companion-dialog form{display:grid;gap:10px}
    .fg-companion-dialog header{display:flex;gap:10px;align-items:center;justify-content:space-between}
    .fg-companion-dialog h2,.fg-companion-dialog p{margin:0}.fg-companion-dialog h2{font:600 clamp(22px,5vw,29px)/1.05 var(--fg-serif,serif)}
    .fg-companion-dialog small{color:#8edbd3;font-size:10px;letter-spacing:.15em}.fg-companion-dialog p{color:#d8cce8}
    .fg-companion-dialog label{display:grid;gap:4px}.fg-companion-dialog .fg-companion-colors{display:grid;grid-template-columns:1fr 1fr;gap:9px}
    .fg-companion-dialog .fg-companion-follow{display:flex;align-items:center;gap:10px;min-height:44px}.fg-companion-follow input{accent-color:#83dfd0;width:20px;height:20px}
    .fg-companion-dialog select,.fg-companion-dialog input:not([type=checkbox]),.fg-companion-dialog button{font:inherit;min-height:44px;border:1px solid #605874;border-radius:8px;padding:5px 9px;color:#fff;background:#24203a;box-sizing:border-box;min-width:0}
    .fg-companion-dialog input[type=color]{width:100%}.fg-companion-dialog [data-close]{min-width:44px;font-size:23px;color:#efe7ff}
    .fg-companion-dialog button[type=submit]{color:#17182e;background:#a9ece5;cursor:pointer;font-weight:700}.fg-companion-dialog :focus-visible,.fg-companion-workshop:focus-visible{outline:2px solid #e5bdff;outline-offset:2px}
    .fg-companion-dialog .fg-companion-message:empty{display:none}
  `;
  document.head.append(css);document.body.append(button,panel);
  const form=panel.querySelector("form"), field=k=>form.elements.namedItem(k);
  const msg=panel.querySelector(".fg-companion-message");
  for(const [id,title] of Object.entries(FORMS)){
    const option=document.createElement("option");option.value=id;option.textContent=title;field("form").append(option);
  }
  function release(){
    if(!art)return;
    art.removeFromParent();
    art.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    art=null;visibleLast=false;wasPlaced=false;
  }
  function actor(){
    if(!art&&saved){
      art=createCompanionArt(T,toonGradient,saved);art.name="Player companion";
      art.userData.companionName=saved.name;scene.add(art);
    }
    return art;
  }
  function open(){
    if(!nearby||!quests.getState().done.includes(COMPANION_QUEST)||panel.open)return;
    const v=saved||initial;
    for(const key of ["form","name","coat","accent"])field(key).value=v[key];
    field("following").checked=v.following;
    msg.textContent="";
    panel.showModal();field("form").focus();
  }
  function dismiss(){ if(panel.open)panel.close(); }
  button.addEventListener("click",open);panel.querySelector("[data-close]").addEventListener("click",dismiss);
  panel.addEventListener("close",()=>{ if(!button.hidden)button.focus({preventScroll:true}); });
  panel.addEventListener("keydown",e=>e.stopPropagation());
  panel.addEventListener("keyup",e=>e.stopPropagation());
  form.addEventListener("submit",e=>{
    e.preventDefault();
    if(!nearby||!quests.getState().done.includes(COMPANION_QUEST)){dismiss();return;}
    const look=sanitizeCompanion(Object.fromEntries(new FormData(form)));
    if(!look.name){msg.textContent="Give your companion a name.";field("name").focus();return;}
    look.following=field("following").checked;
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify({v:1,...look}));}
    catch{msg.textContent="This browser won’t save your companion. Allow site storage and try again.";return;}
    saved=look;release();dismiss();
  });
  function leave(){dismiss();button.hidden=true;nearby=false;wasPlaced=false;visibleLast=false;check=0;if(art)art.visible=false;}
  function clear(){saved=null;unlocked=false;drop();release();leave();}
  function update(dt,time){
    const p=player.position;
    const dx=p.x-last.x,dz=p.z-last.z,d=Math.hypot(dx,dz);last.copy(p);
    if(d>.002&&d<3){fx=dx/d;fz=dz/d;}
    const indoors=!!world.room;
    check-=dt;
    if(check<=0){
      unlocked=quests.getState().done.includes(COMPANION_QUEST);
      const lumi=!indoors&&world.story.npcPositions().find(n=>n.id==="lumi");
      nearby=!!lumi&&Math.hypot(p.x-lumi.x,p.z-lumi.z)<3.05&&Math.abs(p.y-world.heightAt(lumi.x,lumi.z))<1.5;
      check=.2;
    }
    button.hidden=!(nearby&&unlocked&&!indoors&&!world.story.busy());
    if(panel.open&&button.hidden)dismiss();
    if(!unlocked||!saved?.following||indoors){
      if(art)art.visible=false;
      wasPlaced=false;visibleLast=false;return;
    }
    const pet=actor(); if(!pet)return;
    routeCheck-=dt;
    if(routeCheck<=0||!wasPlaced||d>3){
      const choices=[
        [p.x-fx*1.12+fz*.65,p.z-fz*1.12-fx*.65],
        [p.x-fx*1.12-fz*.65,p.z-fz*1.12+fx*.65],
        [p.x-fx*.85,p.z-fz*.85],
      ];
      const candidate=choices.find(([x,z])=>!world.collides(x,z));
      if(!candidate){pet.visible=false;wasPlaced=false;visibleLast=false;return;}
      [tx,tz]=candidate;routeCheck=.12;
    }
    if(!wasPlaced||Math.hypot(pet.position.x-tx,pet.position.z-tz)>4){
      pet.position.set(tx,world.heightAt(tx,tz),tz);wasPlaced=true;motion=0;
    }
    const vx=tx-pet.position.x,vz=tz-pet.position.z,dist=Math.hypot(vx,vz);
    const step=Math.min(dist,dt*Math.min(5.2,1.2+dist*3.3));
    if(dist>.06&&step>0){
      const x=pet.position.x+vx*step/dist,z=pet.position.z+vz*step/dist;
      if(!world.collides(x,z)){
        pet.position.set(x,world.heightAt(x,z),z);
        const yaw=Math.atan2(vx,vz), change=Math.atan2(Math.sin(yaw-pet.rotation.y),Math.cos(yaw-pet.rotation.y));
        pet.rotation.y+=change*Math.min(1,dt*11);
        gait+=dt*(7+3*Math.min(1,dist));
        motion+=(1-motion)*Math.min(1,dt*8);
      }else{motion*=Math.max(0,1-dt*8);if(dist>1.85)wasPlaced=false;}
    } else motion*=Math.max(0,1-dt*9);
    pet.userData.pose(gait,motion);
    pet.visible=true;visibleLast=true;
  }
  return { update,leave,clear,get editing(){ return panel.open; },
    getState:()=>({unlocked:quests.getState().done.includes(COMPANION_QUEST), saved:saved&&{...saved}, visible:visibleLast}),
    dispose(){release();dismiss();panel.remove();button.remove();css.remove();}
  };
}
