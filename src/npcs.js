/* Toon figures, using the district's existing gradient. */
export function buildFigure(THREE, def, gradient) {
  const g=new THREE.Group(), tags={};
  const hull=new THREE.MeshBasicMaterial({color:'#160d22',side:THREE.BackSide});
  const mat=c=>new THREE.MeshToonMaterial({color:c,gradientMap:gradient});
  const coat=mat(def.tint), accent=mat(def.accent||'#48e8ec'), skin=mat('#b88d76'), dark=mat('#252333');
  function part(geo,m,x,y,z){const a=new THREE.Mesh(geo,m), b=new THREE.Mesh(geo,hull);b.scale.setScalar(1.065);a.add(b);a.position.set(x,y,z);g.add(a);return a;}
  const box=(w,h,d,m,x,y,z)=>part(new THREE.BoxGeometry(w,h,d),m,x,y,z);
  const ball=(r,m,x,y,z)=>part(new THREE.SphereGeometry(r,12,10),m,x,y,z);
  part(new THREE.CylinderGeometry(.29,.22,.55,6),coat,0,1.12,0);
  part(new THREE.CylinderGeometry(.22,.32,.34,6),coat,0,.72,0);
  for(const sign of [-1,1]){box(.17,.48,.19,dark,sign*.13,.38,0);box(.21,.18,.32,dark,sign*.13,.12,.06);const arm=box(.17,.48,.19,coat,sign*.34,1.07,0);arm.rotation.z=sign*.12;ball(.09,skin,sign*.37,.79,0);}
  tags.head=ball(.21,skin,0,1.62,0);const hair=ball(.22,dark,0,1.70,-.035);hair.scale.set(1, .72,1);
  box(.38,.085,.12,accent,0,1.65,.16);box(.45,.08,.29,accent,0,.91,0);
  if(def.id==='repair_vendor'||def.id==='tea_vendor')box(.38,.57,.055,accent,0,.83,.20);
  if(def.id==='courier'||def.id==='signal_tinker'||def.id==='porter')box(.31,.32,.19,accent,.32,.72,.16);
  if(def.id==='roof_runner'){box(.43,.12,.34,accent,0,1.39,0);box(.13,.42,.05,accent,.23,1.16,-.18);}
  if(def.id==='wall_keeper')for(const sign of [-1,1])box(.17,.15,.18,accent,sign*.37,.79,0);
  if(def.id==='watcher'||def.id==='shelter_keeper')box(.18,.25,.17,accent,.37,.79,.18);
  if(def.id==='kaizen'){const blade=box(.065,.9,.08,accent,.39,.75,-.17);blade.rotation.z=-.3;}
  if(def.id==='cipher'){tags.book=box(.34,.05,.26,accent,0,1.12,.38);tags.owl=ball(.12,dark,.28,1.55,0);for(const sign of [-1,1]){const eye=ball(.035,accent,.28+sign*.05,1.58,.10);tags.owl.attach(eye);}}
  return {g,tags};
}
export function questMark(THREE){
  const g=new THREE.Group();
  for(const char of ['!','?']){
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d');
    ctx.font='bold 105px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=12;ctx.strokeStyle='#160d22';ctx.strokeText(char,64,68);
    ctx.fillStyle=char==='!'?'#ffd166':'#48e8ec';ctx.fillText(char,64,68);
    const tex=new THREE.CanvasTexture(c);tex.needsUpdate=true;
    if(THREE.SRGBColorSpace) tex.colorSpace=THREE.SRGBColorSpace;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
      map:tex, depthTest:false, depthWrite:false, fog:false, toneMapped:false, transparent:true
    }));
    sprite.center.set(0.5, 0);
    sprite.scale.set(.72,.72,1);
    sprite.renderOrder=20;
    sprite.frustumCulled=false;
    sprite.name=char;
    g.add(sprite);
  }
  return g;
}
