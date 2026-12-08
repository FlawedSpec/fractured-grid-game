/* Shared smooth geometry; per-instance shader uniforms are supplied at draw time. */
export function createEnemyArt(T, own, gradient) {
  const sphere=own(new T.SphereGeometry(1,12,8));
  const capsule=own(new T.CapsuleGeometry(.5,1,4,10));
  const lathe=(p)=>own(new T.LatheGeometry(p.map(([x,y])=>new T.Vector2(x,y)),16));
  const torso=lathe([[0,-.35],[.17,-.35],[.20,-.22],[.29,.16],[.27,.29],[.12,.36],[0,.36]]);
  const coat=lathe([[0,-.85],[.42,-.85],[.39,-.72],[.22,-.25],[.18,.05],[.26,.30],[0,.34]]);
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
    return {body3d,mats:{body,accent,eyeMat,haloMat},parts:{core,eye,bladeL,bladeR,halo},visual,outlines,tails,baseScale:body3d.scale.clone()};
  }
  const builders={glitch_drone:d=>build(d,'survey'),dominion_guard:d=>build(d,'trooper'),dominion_patrol:d=>build(d,'trooper'),dominion_response:d=>build(d,'trooper'),dominion_enforcer:d=>build(d,'enforcer'),erasure_drone:d=>build(d,'erasure'),erasure_scout:d=>build(d,'scout'),the_redactor:d=>build(d,'redactor')};
  return (id,def)=>(builders[id]|| (d=>build(d,d.humanoid?'trooper':'survey')))(def);
}
