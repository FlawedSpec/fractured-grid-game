import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const FORMS = Object.freeze({ hound: "Hound", cat: "Cat", hare: "Hare" });

// Smooth original geometry, not a texture or a downloaded asset. The pieces are
// merged once: one material, one draw call, no lights or shadow pass per pet.
export function createCompanionArt(T, gradient, look) {
  const root = new T.Group();
  const pieces = [];
  const coat = new T.Color(look.coat);
  const chest = coat.clone().lerp(new T.Color("#e2d9ee"), .58);
  const dark = coat.clone().lerp(new T.Color("#141326"), .62);
  const accent = new T.Color(look.accent);
  const nose = new T.Color("#1c132c"), catchlight = new T.Color("#eaffff");
  const cat = look.form === "cat", hare = look.form === "hare", wolf = !!look.wolf;
  const neckZ = hare ? .19 : cat ? .24 : wolf ? .31 : .29;
  function oval(mat, x, y, z, w, h, d, segment = 12, latitudes = 8, pitch = 0, roll = 0, stride = 0) {
    const g = new T.SphereGeometry(1, segment, latitudes);
    g.scale(w,h,d);
    if (pitch) g.rotateX(pitch);
    if (roll) g.rotateZ(roll);
    g.translate(x,y,z);
    const n = g.attributes.position.count, colors = new Float32Array(3*n), weights = new Float32Array(n);
    for(let i=0;i<n;i++){mat.toArray(colors,i*3);weights[i]=stride;}
    g.setAttribute("color",new T.BufferAttribute(colors,3));
    g.setAttribute("fgStride",new T.BufferAttribute(weights,1));
    pieces.push(g);
  }
  oval(coat,0,.33,-.064,hare?.177:.167,hare?.221:.156,hare?.232:cat?.318:.311);
  oval(chest,0,.34,.154,.113,.131,.134);
  oval(coat,0,.47,neckZ,.139,.132,.149);
  const mz = neckZ + (hare ? .1 : cat ? .117 : .142);
  oval(chest,0,.424,mz,.091,.064,cat?.066:.095);
  oval(nose,0,.447,mz+(cat?.055:.081),.038,.023,.022,10,7);
  for(const s of [-1,1]){
    const eyex = s*.072;
    oval(dark,eyex,.488,neckZ+.118,.035,.04,.024,10,7);
    oval(accent,eyex,.489,neckZ+.133,.024,.027,.017,10,7);
    oval(nose,eyex,.489,neckZ+.146,.009,.02,.008,8,6);
    oval(catchlight,eyex-.006,.500,neckZ+.152,.006,.007,.004,8,6);
    const ey = hare?.697:cat?.59:wolf?.636:.58, ex = s*(hare?.075:cat?.087:wolf?.097:.113);
    const eh = hare?.186:cat?.13:wolf?.145:.104, ew = hare?.039:cat?.053:.055;
    oval(dark,ex,ey,neckZ-.025,ew,eh,.046,10,8,-.12,-s*(hare?.27:.31));
    oval(chest,ex+s*.005,ey+.009,neckZ+.005,ew*.61,eh*.78,.019,10,8,-.12,-s*(hare?.27:.31));
    for(const front of [true,false]){
      const pz=front?.175:-.224, x=s*(front?.10:.114), gait=s*(front?1:-1);
      oval(coat,x,.185,pz,hare&&!front?.086:.065,.127,.068,10,7,front?-.1:.12,0,gait*.48);
      oval(chest,x,.068,pz+.024,.061,.049,hare&&!front?.104:.079,10,7,0,0,gait);
    }
  }
  if(hare)oval(chest,0,.334,-.295,.096,.088,.088,12,8);
  else {
    const x=cat?-.076:0;
    oval(coat,x,.365,-.327,.056,cat?.194:.181,.063,10,8,-.63,cat?.3:.19);
    oval(chest,x-.05,.489,-.421,.043,cat?.151:.112,.046,10,8,-.39,.41);
  }
  oval(accent,0,.327,.275,.032,.04,.024,10,7);
  const geometry=mergeGeometries(pieces,false);
  for(const g of pieces)g.dispose();
  geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.15;
  const shaderTime={value:0}, shaderRun={value:0};
  const material = new T.MeshToonMaterial({color:"#ffffff",vertexColors:true,gradientMap:gradient,emissive:"#281b37",emissiveIntensity:.32});
  material.onBeforeCompile = shader => {
    shader.uniforms.fgCompanionTime=shaderTime;
    shader.uniforms.fgCompanionRun=shaderRun;
    shader.vertexShader=`attribute float fgStride; uniform float fgCompanionTime; uniform float fgCompanionRun;\n` + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nfloat wave = sin(fgCompanionTime) * fgStride; transformed.z += wave * fgCompanionRun * .09; transformed.y += max(0.0, wave) * fgCompanionRun * .048;"
    );
  };
  material.customProgramCacheKey=()=>"fg-companion-stride";
  const mesh=new T.Mesh(geometry,material);
  root.add(mesh);
  root.userData.pose=(time,moving,hopping=hare)=>{
    shaderTime.value=time;
    shaderRun.value=moving;
    mesh.position.y=moving*(hopping?.075:.025)*Math.pow(Math.sin(time),2);
    mesh.rotation.z=.028*moving*Math.sin(time);
  };
  return root;
}
