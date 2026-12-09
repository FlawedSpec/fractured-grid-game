/* Session 24: asynchronous VRoid enemy bodies. Procedural art remains the spawn/loading fallback. */
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from "@pixiv/three-vrm-animation";
import { attachArmor } from "./armor_ref.js";

const BASES = {
  /* Session 24b: enemies use the male CC0 base (Sakurada Fumiriya, pants + coat) instead of the dress-wearing female bodies. */
  trooper: ["./assets/vrm/saku_crowd.vrm"],
  enforcer: ["./assets/vrm/saku_crowd.vrm"],
  scout: ["./assets/vrm/saku_crowd.vrm"],
  redactor: ["./assets/vrm/saku_crowd.vrm"]
};
const CLIPS = {
  idle: "./assets/char/Idle_Loop.vrma", patrol: "./assets/char/Walk_Loop.vrma",
  chase: "./assets/char/Jog_Fwd_Loop.vrma", strike: "./assets/char/Melee_Hook.vrma",
  enforcerStrike: "./assets/char/Sword_Regular_C.vrma", stunned: "./assets/char/Hit_Chest.vrma",
  dying: "./assets/char/Death01.vrma", windup: "./assets/char/Punch_Jab.vrma"
};
const isOff = () => new URLSearchParams(location.search).get("enemyvrm") === "off";

export function createEnemyArt(T, own, gradient) {
  const sphere=own(new T.SphereGeometry(1,12,8)), capsule=own(new T.CapsuleGeometry(.5,1,4,10));
  const lathe=(p)=>own(new T.LatheGeometry(p.map(([x,y])=>new T.Vector2(x,y)),16));
  const torso=lathe([[0,-.35],[.17,-.35],[.20,-.22],[.29,.16],[.27,.29],[.12,.36],[0,.36]]);
  const coat=lathe([[0,-.85],[.42,-.85],[.39,-.72],[.22,-.25],[.18,.05],[.26,.30],[0,.34]]);
  const facet=own(new T.BoxGeometry(1,1,1));
  const ring=own(new T.TorusGeometry(1,.045,6,32));
  const materials=new Map();
  function material(color,emissive,intensity){
    const key=[color,emissive,intensity].join(); if(materials.has(key))return materials.get(key);
    const m=own(new T.MeshToonMaterial({color,gradientMap:gradient,emissive,emissiveIntensity:intensity}));
    m.onBeforeCompile=s=>{
      s.uniforms.fgFlash={value:0};s.uniforms.fgDissolve={value:0};s.uniforms.fgTint={value:new T.Color()};s.uniforms.fgGlow={value:0};m.userData.shader=s;
      s.vertexShader='varying vec3 fgLocal;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfgLocal=position;');
      s.fragmentShader='varying vec3 fgLocal; uniform float fgFlash,fgDissolve,fgGlow; uniform vec3 fgTint;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`float n=fract(sin(dot(floor(fgLocal*45.0),vec3(12.9898,78.233,39.425)))*43758.5453); if(n<fgDissolve)discard; outgoingLight=mix(outgoingLight,vec3(1.5),fgFlash); outgoingLight+=fgTint*fgGlow; if(fgDissolve>0.0 && n<fgDissolve+.09)outgoingLight+=vec3(.3,1.2,1.8);\n#include <opaque_fragment>`);
    };materials.set(key,m);return m;
  }
  const outline=own(new T.MeshBasicMaterial({color:0x10121d,side:T.BackSide}));
  function build(def,kind){
    const body3d=new T.Group(), core=new T.Group();body3d.add(core);
    const white=kind==='redactor'||kind==='scout'||kind==='erasure';
    const body=material(def.colors.body,white?'#829db8':'#354969',.22), accent=material(white?'#c6dff0':'#53677f',def.colors.accent,.25), eyeMat=material('#ffffff',def.colors.eye,.85), haloMat=accent;
    const visual={flash:0,dissolve:0,glow:0,tint:new T.Color('#ffffff')}, outlines=[], tails=[];
    function mesh(geo,mat,x,y,z,sx,sy,sz,parent=core,edge=true){const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);o.onBeforeRender=()=>{const u=mat.userData.shader?.uniforms;if(u){u.fgFlash.value=visual.flash;u.fgDissolve.value=visual.dissolve;u.fgGlow.value=visual.glow;u.fgTint.value.copy(visual.tint);}};if(edge){const h=new T.Mesh(geo,outline);h.scale.setScalar(1.045);o.add(h);outlines.push(h);}return o;}
    const bladeL=new T.Group(),bladeR=new T.Group(),halo=new T.Group(),eye=new T.Group();body3d.add(bladeL,bladeR,halo,eye);
    if(kind==='trooper'||kind==='enforcer'||kind==='redactor'){
      const heavy=kind==='enforcer', boss=kind==='redactor';
      mesh(torso,body,0,.12,0,1,1,.65);mesh(sphere,body,0,.66,0,.135,.18,.145);
      if(!boss){mesh(sphere,eyeMat,0,.69,.105,.125,.047,.065,core,false);mesh(sphere,accent,0,.22,.18,.105,.055,.025,core,false);mesh(sphere,eyeMat,0,.22,.205,.042,.042,.018,core,false);}
      else mesh(coat,body,0,-.02,0,1,1,.7);
      if(heavy){
        for(const s of [-1,1]) mesh(facet,accent,s*.323,.375,.027,.28,.175,.28,core,false).rotation.z=-s*.19;
        mesh(facet,eyeMat,0,.688,.168,.198,.025,.023,core,false);
      }
      if(boss){
        for(const s of [-1,1]){
          mesh(facet,accent,s*.053,.667,.124,.085,.175,.07,core,false).rotation.z=s*.16;
          mesh(facet,eyeMat,s*.049,.706,.164,.062,.01,.018,core,false).rotation.z=s*.16;
        }
        mesh(ring,accent,0,.77,-.085,.188,.188,.188,core,false);
      }
      for(const side of [-1,1]){
        const x=side*(heavy?.32:.27);mesh(sphere,body,x,.32,0,heavy?.19:.13,.15,.15);
        const arm=mesh(capsule,body,x*1.14,.03,0,.13,.25,.13);arm.rotation.z=side*.17;
        mesh(capsule,heavy?accent:body,x*1.27,-.24,.025,heavy?.19:.12,.22,.13);
        mesh(sphere,body,x*1.29,-.43,.04,.075,.10,.075);
        if(!boss){mesh(capsule,body,side*.135,-.39,0,.15,.27,.16);mesh(capsule,body,side*.14,-.72,0,.12,.25,.13);mesh(sphere,accent,side*.14,-.53,.075,.08,.10,.055);mesh(sphere,body,side*.14,-.94,.055,.09,.075,.16);}
        if(boss||heavy){const tail=new T.Group();tail.position.set(side*.16,-.15,-.09);core.add(tail);mesh(sphere,body,0,-.34,0,.16,.48,.08,tail);mesh(sphere,accent,side*.10,-.38,.03,.022,.38,.035,tail,false);tails.push(tail);}
      }
      if(heavy)body3d.scale.set(1.25,1.3,1.2);if(boss)body3d.scale.set(1.25,1.55,1.25);
    }else{
      mesh(sphere,body,0,0,0,kind==='scout'?.23:.35,kind==='scout'?.48:.32,.30);
      if(!white){mesh(sphere,accent,0,.04,.25,.19,.15,.10);mesh(sphere,eyeMat,0,.04,.32,.12,.09,.045,core,false);}
      else mesh(sphere,accent,0,-.12,.24,.15,.025,.04,core,false);
      for(const [s,p] of [[-1,bladeL],[1,bladeR]])mesh(sphere,body,s*.40,0,0,.29,.045,.15,p);
      mesh(ring,accent,0,0,0,.49,.49,.49,halo,false).rotation.x=Math.PI/2;halo.position.y=-.22;
    }
    const art={hoverY:def.hover||0,body3d,mats:{body,accent,eyeMat,haloMat},parts:{core,eye,bladeL,bladeR,halo},visual,outlines,tails,baseScale:body3d.scale.clone(),vrm:null,mixer:null,actions:{},armor:null,mode:"procedural"};
    return art;
  }
  const builders={glitch_drone:d=>build(d,'survey'),dominion_guard:d=>build(d,'trooper'),dominion_patrol:d=>build(d,'trooper'),dominion_response:d=>build(d,'trooper'),dominion_enforcer:d=>build(d,'enforcer'),erasure_drone:d=>build(d,'erasure'),erasure_scout:d=>build(d,'scout'),the_redactor:d=>build(d,'redactor')};
  const loader=new GLTFLoader(); loader.register(p=>new VRMLoaderPlugin(p)); loader.register(p=>new VRMAnimationLoaderPlugin(p));
  const bases=new Map(), clips=new Map(), live=new Set(), loaded=[], failed=[];
  let spawnIndex=0;
  function loadBase(url){
    if(!bases.has(url)) bases.set(url,loader.loadAsync(url).then(g=>{
      const vrm=g.userData.vrm;if(!vrm)throw new Error("VRM missing");
      try{VRMUtils.removeUnnecessaryVertices(g.scene);}catch{}
      if(vrm.meta?.metaVersion==="0")VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse(o=>{if(o.isMesh||o.isSkinnedMesh)o.frustumCulled=false;});
      loaded.push(url);return vrm;
    }).catch(e=>{failed.push(url);bases.delete(url);throw e;}));
    return bases.get(url);
  }
  function loadClip(name){
    if(!clips.has(name)) clips.set(name,loader.loadAsync(CLIPS[name]).then(g=>g.userData.vrmAnimations?.[0]).catch(e=>{console.warn("Enemy VRMA unavailable",name,e);return null;}));
    return clips.get(name);
  }
  function setShaderHooks(mat,art){
    if(!mat?.isMaterial)return;
    const prior=mat.onBeforeCompile;
    mat.onBeforeCompile=(shader,renderer)=>{
      prior?.call(mat,shader,renderer);
      shader.uniforms.fgFlash={value:0};shader.uniforms.fgDissolve={value:0};shader.uniforms.fgTint={value:new T.Color()};shader.uniforms.fgGlow={value:0};
      mat.userData.fgShader=shader;
      /* MToon ends with `gl_FragColor = vec4(col, a); postCorrection();` (tone mapping + colour space), so flash / dissolve go after postCorrection(). */
      const snip=`\nfloat fgN=fract(sin(dot(floor(gl_FragCoord.xy*.5),vec2(12.9898,78.233)))*43758.5453); if(fgN<fgDissolve)discard; gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.0),fgFlash); gl_FragColor.rgb+=fgTint*fgGlow; if(fgDissolve>0.0&&fgN<fgDissolve+.09)gl_FragColor.rgb+=vec3(.3,1.2,1.8);\n`;
      let fs=shader.fragmentShader;
      if(fs.includes("postCorrection();"))fs=fs.split("postCorrection();").join("postCorrection();"+snip);
      else fs=fs.replace("#include <opaque_fragment>","#include <opaque_fragment>"+snip);
      shader.fragmentShader='uniform float fgFlash,fgDissolve,fgGlow; uniform vec3 fgTint;\n'+fs;
    };
    const prevKey=mat.customProgramCacheKey?.bind(mat);mat.customProgramCacheKey=()=>(prevKey?prevKey():"")+"|fg-enemy-vrm-v24";
  }
  const tintCache=new Map();
  function tintedTexture(src,mode){
    const key=src.uuid+mode;if(tintCache.has(key))return tintCache.get(key);
    const w=src.image.width||512,h=src.image.height||512,c=document.createElement("canvas");c.width=w;c.height=h;
    const g=c.getContext("2d",{willReadFrequently:true});g.drawImage(src.image,0,0,w,h);
    const id=g.getImageData(0,0,w,h),d=id.data;
    for(let i=0;i<d.length;i+=4){
      const l=(d[i]*.3+d[i+1]*.59+d[i+2]*.11)/255;
      const v=mode==="dark"?(24+l*64):mode==="redactor"?(24+l*41):(33+l*47);
      const tr=mode==="redactor"?.89:.95,tb=mode==="redactor"?1.24:1.12;
      d[i]=Math.min(255,v*tr);d[i+1]=Math.min(255,v);d[i+2]=Math.min(255,v*tb);
    }
    g.putImageData(id,0,0);
    const t=new T.CanvasTexture(c);t.colorSpace=src.colorSpace;t.flipY=src.flipY;t.wrapS=src.wrapS;t.wrapT=src.wrapT;t.channel=src.channel;t.anisotropy=src.anisotropy;
    tintCache.set(key,t);return t;
  }
  function cloneForEnemy(art,kind,url){
    return loadBase(url).then(async base=>{
      if(!live.has(art)||art.mode!=="procedural")return;
      const scene=skeletonClone(base.scene), root=new T.Group(); root.add(scene);
      { const drop=[]; scene.traverse(o=>{if(o.colliderMatrix||/collider/i.test(o.name||""))drop.push(o);}); drop.forEach(o=>o.removeFromParent()); } /* clones lose collider shapes; spring bones are not simulated on enemies */
      const mats=[],outlineMats=[];
      scene.traverse(o=>{
        if(!(o.isMesh||o.isSkinnedMesh))return;
        o.frustumCulled=false;o.castShadow=false;o.receiveShadow=false;
        const original=[].concat(o.material), cloned=original.map(src=>{
          const m=src.clone();m.userData.fgOwned=true;mats.push(m);if(m.isOutline||src.isOutline)outlineMats.push(m);
          const n=(src.name||"")+" "+(o.name||"");
          /* Keep the VRoid texture detail (folds, seams, shading) but push it to a black-glass / porcelain-white value range; flat colours looked like mannequins. */
          if(kind==="trooper"||kind==="enforcer"||kind==="scout"||kind==="redactor"){
            const mode=kind==="redactor"?"redactor":kind==="enforcer"?"enforcer":"dark";
            if(/hair|face|eye|brow|lash|mouth/i.test(n)){m.color?.set("#1a1d2c");}
            else{
              m.color?.set("#ffffff");
              if(m.map?.image)m.map=tintedTexture(m.map,mode);else m.color?.set(mode==="redactor"?"#303651":"#3d4666");
              if(m.shadeMultiplyTexture?.image)m.shadeMultiplyTexture=tintedTexture(m.shadeMultiplyTexture,mode);
              if(m.shadeColorFactor)m.shadeColorFactor.set(mode==="redactor"?"#8998bf":"#9aa3c4");
            }
          }
          if(/hair|face/i.test(n)&&(kind!=="civilian"))o.visible=false;
          setShaderHooks(m,art);return m;
        });
        o.material=Array.isArray(o.material)?cloned:cloned[0];
      });
      const height=kind==="redactor"?1.68:kind==="enforcer"?1.8:1.8;
      const box=new T.Box3().setFromObject(scene), h=Math.max(.1,box.max.y-box.min.y), scale=height/h;
      scene.scale.setScalar(scale);scene.position.y=-box.min.y*scale;
      const armorKind=kind==="trooper"||kind==="enforcer"||kind==="scout"||kind==="redactor"?kind:null;
      const clipNames=["idle","patrol","chase","strike","enforcerStrike","stunned","dying","windup"];
      const loadedClips=await Promise.all(clipNames.map(loadClip));
      if(!live.has(art)) { mats.forEach(m=>m.dispose());return; }
      const norm=new Map();scene.traverse(o=>{if(/^Normalized_/.test(o.name))norm.set(o.name,o);});
      const proxy={scene,humanoid:{getNormalizedBoneNode:n=>{const b=base.humanoid.getNormalizedBoneNode(n);return b?norm.get(b.name):null;},normalizedRestPose:base.humanoid.normalizedRestPose},meta:base.meta};
      let armor=null;
      if(armorKind)try{armor=attachArmor(T,proxy,armorKind,scale,art.visual);}catch(e){console.warn("Armor attachment failed",e);}
      const rawNodes=new Map();scene.traverse(o=>{if(!/^Normalized_/.test(o.name))rawNodes.set(o.name,o);});
      /* three-vrm keeps a separate normalized skeleton; vrm.update() copies it onto the raw skeleton. Clones have no VRM instance, so copy by hand (same as npcvrm.js pose()). */
      const pairs=[];for(const [name,nn] of norm){const r=rawNodes.get(name.replace("Normalized_",""));if(r&&r!==nn)pairs.push([nn,r,name==="Normalized_J_Bip_C_Hips"]);}
      const mixer=new T.AnimationMixer(scene), actions={};
      art.applyPose=()=>{for(const [nn,r,hips] of pairs){r.quaternion.copy(nn.quaternion);if(hips)r.position.copy(nn.position);}};
      for(let i=0;i<clipNames.length;i++){
        const anim=loadedClips[i];if(!anim)continue;
        const clip=createVRMAnimationClip(anim,proxy);
        clip.tracks=clip.tracks.filter(track=>!/Normalized_J_Bip_C_Hips\.position/.test(track.name));
        actions[clipNames[i]]=mixer.clipAction(clip);
      }
      /* 24b: combat floats the enemy group at def.hover (procedural bodies are centred on it). A VRM body stands on its feet, so drop it to the ground. */
      root.position.y=-(art.hoverY||0)/(art.body3d.scale.y||1);
      art.body3d.add(root);art.parts.core.visible=false;art.vrm={scene,root,base,mats,outlineMats};art.mats.eyeMat=armor?.eyeMat||art.mats.eyeMat;art.mixer=mixer;art.actions=actions;art.armor=armor;art.mode="vrm";
      art.setState?.(art.animationState || "idle");mixer.update(0);art.applyPose();
      /* Keep the body root free of animation root motion; logical x/z stays authoritative. */
    }).catch(e=>{console.warn("Enemy VRM clone failed",url,e);if(!failed.includes(url))failed.push(url);});
  }
  function make(id,def){
    const kind=id==="dominion_enforcer"?"enforcer":id==="the_redactor"?"redactor":id==="erasure_scout"?"scout":id.startsWith("dominion_")?"trooper":null;
    const art=(builders[id]||(d=>build(d,d.humanoid?"trooper":"survey")))(def);
    art.setState=(state)=>{
      art.animationState=state;
      if(!art.mixer)return;
      const name=state==="windup"?"windup":state==="strike"?(kind==="enforcer"?"enforcerStrike":"strike"):state==="stunned"?"stunned":state==="dying"?"dying":state==="chase"?"chase":state==="patrol"?"patrol":"idle";
      const next=art.actions[name];if(!next)return;
      if(art.currentAction===next)return;
      for(const a of Object.values(art.actions))if(a!==next)a.fadeOut(.12);
      next.reset().fadeIn(.12).play();art.currentAction=next;
      if(state==="windup"){next.timeScale=.45;next.paused=true;next.time=Math.min(next.getClip().duration*.38,next.getClip().duration);}
      else {next.paused=false;next.timeScale=1;}
    };
    art.update=(dt,dist,allowed=true)=>{
      const q=window.__postfx||{}, limit=q.minimal?30:45;
      const hiq=q.quality!=="low"&&!q.minimal;art.armor?.setQuality?.(hiq);
      /* MToon outline passes double the triangles: High tier on a fine pointer only */
      if(art.vrm?.outlineMats){const on=hiq&&!matchMedia("(pointer:coarse)").matches;for(const m of art.vrm.outlineMats)if(m.visible!==on)m.visible=on;}
      if(art.vrm?.root){const on=dist<limit&&allowed;art.vrm.root.visible=on;art.parts.core.visible=!on;if(kind==="scout"){art.parts.bladeL.visible=art.parts.bladeR.visible=art.parts.halo.visible=!on;}}
      if(art.mixer&&dist<limit&&allowed){
        art.armor?.tick?.(dt,hiq,art.animationState);
        const q=window.__postfx||{},step=dist>25?2:q.quality==="low"?2:1;
        art._tick=(art._tick||0)+1;if(art._tick%step===0){art.mixer.update(dt*step);art.applyPose?.();}
      }
      if(art.vrm?.mats)for(const m of art.vrm.mats){const s=m.userData.fgShader;if(s){s.uniforms.fgFlash.value=art.visual.flash;s.uniforms.fgDissolve.value=art.visual.dissolve;s.uniforms.fgTint.value.copy(art.visual.tint);s.uniforms.fgGlow.value=art.visual.glow;}}
    };
    art.dispose=()=>{art.mixer?.stopAllAction();art.armor?.dispose?.();art.vrm?.mats?.forEach(m=>m.dispose());art.vrm?.root?.removeFromParent();live.delete(art);};
    if(kind&&!isOff()){
      const list=BASES[kind],url=kind==="trooper"?list[(spawnIndex++)%list.length]:list[0];
      live.add(art);cloneForEnemy(art,kind,url);
    }
    return art;
  }
  make.preload=()=>{if(isOff())return;const urls=[...new Set(Object.values(BASES).flat())];urls.forEach(url=>loadBase(url).catch(()=>{}));};
  make.stats=()=>({loaded:[...loaded],failed:[...new Set(failed)],vrmEnemies:[...live].filter(a=>a.mode==="vrm").length,mode:isOff()?"procedural":[...live].some(a=>a.mode==="vrm")?"vrm":"procedural"});
  return make;
}
