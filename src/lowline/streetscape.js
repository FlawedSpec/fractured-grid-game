// Building details emitted into the existing material batches, not separate meshes.
import { Frame } from "./geo.js";

const variants = [
  { sign: 0, neon:"dimAmber", stone:"concrete", canopy:"fabricAmber" },
  { sign: 1, neon:"dimCyan", stone:"metal", canopy:"fabricTeal" },
  { sign: 2, neon:"neonPink", stone:"concreteDark", canopy:"fabricViolet" },
  { sign: 3, neon:"dimAmber", stone:"stoneLight", canopy:"fabricRed" },
  { sign: 4, neon:"dimCyan", stone:"concreteDark", canopy:"fabricTeal" },
  { sign: 5, neon:"neonViolet", stone:"metal", canopy:"fabricViolet" },
  { sign: 6, neon:"dimAmber", stone:"concrete", canopy:"fabricAmber" },
  { sign: 7, neon:"dimCyan", stone:"stone", canopy:"fabricTeal" }
];

function cell(i) {
  const x=i%4, y=Math.floor(i/4), n=4, pad=.003;
  return [[x/n+pad,1-(y+1)/n+pad],[(x+1)/n-pad,1-(y+1)/n+pad],
    [(x+1)/n-pad,1-y/n-pad],[x/n+pad,1-y/n-pad]];
}

export function streetFace(B, f, w, d, h) {
  const seed=(Math.imul(Math.round(f.x*6),1009)^Math.imul(Math.round(f.z*9),6961))>>>0;
  const v=variants[seed%variants.length], hd=d/2, hw=w/2;
  const signX=(seed%3-1)*Math.min(1.1,w*.09), signW=Math.min(4.5,w*.55);
  // Stone kickplate, recessed mullions, separate lintel, and a framed sign face.
  B.box(f,-hw+.34,hw-.34,0,.28,hd-.45,hd-.12,v.stone,"unit");
  B.box(f,-hw+.41,hw-.41,2.98,3.15,hd-.41,hd-.18,"metal","unit");
  for(const x of [-hw+.62,-w*.24,0,w*.24,hw-.62]) {
    B.box(f,x-.055,x+.055,.26,2.99,hd-.39,hd-.28,v.stone,"unit");
  }
  B.box(f,signX-signW/2-.08,signX+signW/2+.08,3.26,3.90,hd+.03,hd+.13,"dark","unit");
  B.panel(f,signX-signW/2,signX+signW/2,3.31,3.85,hd+.145,"wayfinding",cell(v.sign));
  for(const s of [-1,1]) {
    const x=s*(hw-.45);
    B.box(f,x-.045,x+.045,.45,3.05,hd+.011,hd+.038,v.neon,"unit");
  }
  // Air-control grille and rainwater duct. Both stay against the existing façade.
  if(seed%3!==1){
    const x=hw*.58, y=Math.min(h-.9,5.7);
    B.box(f,x-.53,x+.53,y,y+.58,hd+.029,hd+.22,"metal","unit");
    for(let j=0;j<4;j++) B.panel(f,x-.43,x+.43,y+.08+j*.12,y+.111+j*.12,hd+.225,"dark");
    B.box(f,-hw+.21,-hw+.30,.20,y+.4,hd+.025,hd+.105,"rust","unit");
  }
  // Upper silhouettes split between framed bow windows and louvered fins.
  // Kept to a few façade modules per block, not one mesh per window.
  const upper=Math.min(h-1.05,8.33);
  if(upper>5.75&&seed%3===1){
    const mid=Math.min(hw*.50,3.4);
    for(const s of [-1,1]){
      const x=s*mid;
      B.box(f,x-.48,x+.48,4.50,upper,hd-.16,hd+.20,v.stone,"unit");
      B.box(f,x-.57,x+.57,upper-.04,upper+.13,hd-.18,hd+.27,"metal","unit");
      B.panel(f,x-.36,x+.36,4.86,upper-.2,hd+.207,"facade2",
        [[.17,.39],[.25,.39],[.25,.52],[.17,.52]]);
      B.box(f,x-.011,x+.011,4.85,upper-.18,hd+.209,hd+.230,"metal","unit");
    }
  }else if(upper>5.75&&seed%3===2){
    const x0=-hw+.54;
    for(let i=0;i<3;i++){
      const x=x0+i*.19;
      B.box(f,x,x+.055,4.30,upper-.23*i,hd-.04,hd+.41,v.stone,"unit");
    }
    B.box(f,x0-.06,x0+.49,4.28,4.34,hd+.35,hd+.43,v.neon,"unit");
  }
  if(seed%4===0){
    // Sloped canvas with shaped leading edge; widths vary by storefront.
    const x0=-hw+.86,x1=hw-.86;
    B.acc(v.canopy).quad(f.p(x0,2.79,hd+.77),f.p(x1,2.79,hd+.77),f.p(x1,3.16,hd-.20),f.p(x0,3.16,hd-.20),f.v(0,.94,.36));
    const n=9;
    for(let i=0;i<n;i++){
      const x=x0+(x1-x0)*i/n,q=x0+(x1-x0)*(i+1)/n;
      B.acc(v.canopy).tri(f.p(x,2.79,hd+.77),f.p(q,2.79,hd+.77),f.p((x+q)/2,2.68,hd+.79),f.v(0,0,-1),[0,1],[1,1],[.5,0]);
    }
  }
}

export function routePost(B, x, z, angle, sign, variant = 0) {
  const f = new Frame(x,z,angle);
  const color = variants[variant%variants.length].neon;
  B.cyl(f,0,0,.20,.13,0,.13,"concrete",10);
  B.box(f,-.055,.055,.1,2.1,-.035,.035,"metal","unit");
  B.box(f,-.50,.50,1.55,2.09,-.08,.08,"dark","unit");
  B.panel(f,-.46,.46,1.59,2.04,.087,"wayfinding",cell(sign),true);
  B.box(f,-.49,.49,2.07,2.10,.06,.088,color,"unit");
}
