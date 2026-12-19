/* Canvas-generated textures for Lowline (no image files): facade windows, shopfronts, shutters,
   neon sign atlas (abstract icons only, never words or logos), chalk marks, rune circle, soft glow. */
let seed = 9137;
export const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
export const reseed = (s) => { seed = s; };
const cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
function tex(THREE, c, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
/* Facade: 8x8 window cells (one cell ~ 2.4 m wide x 3.2 m tall). Returns color map + emissive map. */
export function facadeTextures(THREE, { base = "#1a1530", panel = "#231c3d", lit = ["#ffb35c", "#7fd8ff", "#ff6fc8", "#ffd9a0"], litChance = 0.38, s = 1 } = {}) {
  reseed(4000 + s * 97);
  const N = 8, NX = 16, S = 512, cs = S / N, cx = S / NX;
  const [c, g] = cv(S, S), [e, ge] = cv(S, S);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  ge.fillStyle = "#000"; ge.fillRect(0, 0, S, S);
  for (let y = 0; y < N; y++) {
    // floor slab line
    g.fillStyle = "#0d0a18"; g.fillRect(0, y * cs + cs - 6, S, 6);
    g.fillStyle = "rgba(255,255,255,0.05)"; g.fillRect(0, y * cs + cs - 7, S, 1);
    const rowLit = rand() < 0.5 ? litChance * 1.6 : litChance * 0.5;
    for (let x = 0; x < NX; x++) {
      const x0 = x * cx, y0 = y * cs;
      g.fillStyle = panel; g.fillRect(x0 + 1, y0 + 4, cx - 2, cs - 12);
      const wx = x0 + 4, wy = y0 + 14, ww = cx - 8, wh = cs - 32;
      const r = rand();
      if (r < rowLit) {
        const col = lit[Math.floor(rand() * lit.length)];
        const gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, col); gr.addColorStop(1, "#3a2240");
        g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
        const k = 0.35 + rand() * 0.55;
        ge.globalAlpha = k; ge.fillStyle = col; ge.fillRect(wx, wy, ww, wh); ge.globalAlpha = 1;
        // blinds / silhouettes
        if (rand() < 0.5) { ge.fillStyle = "rgba(0,0,0,0.45)"; for (let b = 0; b < 5; b++) ge.fillRect(wx, wy + b * wh / 5, ww, 2); g.fillStyle = "rgba(0,0,0,0.3)"; for (let b = 0; b < 5; b++) g.fillRect(wx, wy + b * wh / 5, ww, 2); }
        if (rand() < 0.25) { ge.fillStyle = "rgba(0,0,0,0.7)"; ge.fillRect(wx + ww * 0.6, wy + wh * 0.35, ww * 0.16, wh * 0.65); }
      } else {
        const gr = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gr.addColorStop(0, "#2b3560"); gr.addColorStop(0.5, "#121731"); gr.addColorStop(1, "#1c2246");
        g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
        g.fillStyle = "rgba(160,190,255,0.10)"; g.beginPath(); g.moveTo(wx, wy + wh); g.lineTo(wx + ww * 0.4, wy); g.lineTo(wx + ww * 0.55, wy); g.lineTo(wx + ww * 0.15, wy + wh); g.fill();
      }
      g.strokeStyle = "#0a0814"; g.lineWidth = 3; g.strokeRect(wx, wy, ww, wh);
    }
  }
  return { map: tex(THREE, c), emissive: tex(THREE, e) };
}
/* Shopfront band: 4 modules across (each ~4 m): lit glass shop, warm noodle bar, closed shutter, vending nook. */
export function shopTextures(THREE) {
  reseed(77);
  const S = 512, H = 256, cw = S / 4;
  const [c, g] = cv(S, H), [e, ge] = cv(S, H);
  g.fillStyle = "#141020"; g.fillRect(0, 0, S, H); ge.fillStyle = "#000"; ge.fillRect(0, 0, S, H);
  const kinds = ["glassCool", "warm", "shutter", "glassPink"];
  kinds.forEach((k, i) => {
    const x0 = i * cw + 6, y0 = 40, w = cw - 12, h = H - 52;
    g.fillStyle = "#0c0a14"; g.fillRect(i * cw, 0, cw, 34);
    if (k === "shutter") {
      g.fillStyle = "#3a3846"; g.fillRect(x0, y0, w, h);
      for (let y = y0; y < y0 + h; y += 7) { g.fillStyle = "#2a2834"; g.fillRect(x0, y, w, 3); g.fillStyle = "#4a4858"; g.fillRect(x0, y + 3, w, 1); }
      g.fillStyle = "#f2b33d"; g.fillRect(x0, y0 + h - 10, w, 5); ge.fillStyle = "rgba(242,179,61,0.35)"; ge.fillRect(x0, y0 + h - 10, w, 5);
    } else {
      const col = k === "warm" ? "#ffb56b" : k === "glassPink" ? "#ff7ad9" : "#7fe6ff";
      const gr = g.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, col); gr.addColorStop(1, "#2a1838");
      g.fillStyle = gr; g.fillRect(x0, y0, w, h);
      ge.globalAlpha = 0.85; ge.fillStyle = gr; ge.fillRect(x0, y0, w, h); ge.globalAlpha = 1;
      // shelves / counters / hanging lamps silhouettes
      g.fillStyle = ge.fillStyle = "rgba(10,6,18,0.75)";
      for (let s = 0; s < 3; s++) { const yy = y0 + 30 + s * 45; g.fillRect(x0 + 8, yy, w - 16, 5); ge.fillRect(x0 + 8, yy, w - 16, 5); }
      g.fillRect(x0, y0 + h - 40, w, 40); ge.fillRect(x0, y0 + h - 40, w, 40);
      g.fillStyle = "#0a0814"; g.fillRect(x0 + w / 2 - 2, y0, 4, h);
      // Product silhouettes and reflected highlights baked into the shop glass.
      for(let shelf=0;shelf<3;shelf++) for(let j=0;j<6;j++){
        const yy=y0+30+shelf*45, xx=x0+9+j*(w-18)/6, ph=7+((i*5+shelf*7+j*3)%11);
        g.fillStyle=j%3===0?"#372535":"#182138"; g.fillRect(xx,yy-ph,6,ph);
        g.fillStyle=j%2===0?"rgba(255,232,188,.55)":"rgba(206,238,255,.47)";
        g.fillRect(xx+1,yy-ph+2,4,2);
      }
      g.fillStyle="rgba(204,229,255,.18)";
      g.beginPath();g.moveTo(x0+2,y0+9);g.lineTo(x0+21,y0+3);g.lineTo(x0+w-5,y0+h-25);
      g.lineTo(x0+w-11,y0+h-24);g.closePath();g.fill();
      g.fillStyle="#181422";g.fillRect(x0+2,y0+h-31,w-4,28);
      g.fillStyle="#3c3850";g.fillRect(x0+2,y0+h-33,w-4,2);
      // sign strip above
      g.fillStyle = col; g.fillRect(i * cw + 14, 10, cw - 28, 14); ge.fillStyle = col; ge.fillRect(i * cw + 14, 10, cw - 28, 14);
      ge.fillStyle = g.fillStyle = "#0c0a14"; for (let d = 0; d < 6; d++) { g.fillRect(i * cw + 22 + d * 16, 14, 8, 6); ge.fillRect(i * cw + 22 + d * 16, 14, 8, 6); }
    }
    g.strokeStyle = "#07050c"; g.lineWidth = 4; g.strokeRect(x0, y0, w, h);
  });
  return { map: tex(THREE, c), emissive: tex(THREE, e) };
}
/* Neon sign atlas, 4x4 cells of abstract glowing icons. */
export function signAtlas(THREE) {
  const S = 1024, n = 4, cs = S / n;
  const [c, g] = cv(S, S);
  g.fillStyle = "#06040b"; g.fillRect(0, 0, S, S);
  const cols = ["#ff4fbf", "#3fe8ff", "#ffd166", "#b46bff", "#7dff9a", "#ff7a4f"];
  for (let i = 0; i < n * n; i++) {
    const x0 = (i % n) * cs, y0 = Math.floor(i / n) * cs, col = cols[i % cols.length], col2 = cols[(i + 2) % cols.length];
    g.save(); g.translate(x0, y0);
    g.fillStyle = "#0e0a18"; g.fillRect(8, 8, cs - 16, cs - 16);
    g.shadowColor = col; g.shadowBlur = 18; g.strokeStyle = col; g.lineWidth = 9; g.lineCap = "round";
    g.strokeRect(22, 22, cs - 44, cs - 44);
    g.lineWidth = 12;
    const k = i % 8, m = cs / 2;
    g.beginPath();
    if (k === 0) { g.arc(m, m, 60, 0, Math.PI * 2); g.moveTo(m - 30, m); g.lineTo(m + 30, m); }
    else if (k === 1) { for (let j = 0; j < 4; j++) { g.moveTo(60, 70 + j * 36); g.lineTo(cs - 60, 70 + j * 36); } }
    else if (k === 2) { g.moveTo(60, m + 40); g.lineTo(m, 60); g.lineTo(cs - 60, m + 40); g.moveTo(m, 60); g.lineTo(m, cs - 60); }
    else if (k === 3) { for (let j = 0; j < 3; j++) { g.moveTo(60, 80 + j * 50); g.quadraticCurveTo(m, 40 + j * 50, cs - 60, 80 + j * 50); } }
    else if (k === 4) { g.arc(m, m, 70, 0.3, Math.PI * 1.7); g.moveTo(m, m - 40); g.lineTo(m, m + 40); }
    else if (k === 5) { g.rect(70, 70, 50, 50); g.rect(cs - 120, 70, 50, 50); g.rect(70, cs - 120, 50, 50); g.rect(cs - 120, cs - 120, 50, 50); }
    else if (k === 6) { g.moveTo(m, 50); g.lineTo(cs - 60, m); g.lineTo(m, cs - 50); g.lineTo(60, m); g.closePath(); }
    else { g.moveTo(60, cs - 70); g.lineTo(100, 70); g.lineTo(140, cs - 100); g.lineTo(180, 90); g.lineTo(cs - 50, cs - 80); }
    g.stroke();
    g.shadowColor = col2; g.strokeStyle = col2; g.lineWidth = 6; g.beginPath(); g.moveTo(40, cs - 40); g.lineTo(cs - 40, cs - 40); g.stroke();
    g.restore();
  }
  return tex(THREE, c, true, false);
}
export function glowTexture(THREE, inner = "rgba(255,255,255,1)") {
  const [c, g] = cv(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.25, "rgba(255,255,255,0.55)"); gr.addColorStop(0.6, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(THREE, c, true, false);
}
export function runeCircle(THREE) {
  const S = 1024; const [c, g] = cv(S, S); const m = S / 2;
  g.strokeStyle = "#ffffff"; g.shadowColor = "#c28bff"; g.shadowBlur = 12;
  for (const [r, w] of [[490, 6], [450, 3], [330, 5], [300, 2], [180, 4]]) { g.lineWidth = w; g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.stroke(); }
  g.lineWidth = 4;
  for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; const r0 = 345, r1 = i % 3 ? 395 : 435; g.beginPath(); g.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0); g.lineTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1); g.stroke(); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.moveTo(m + Math.cos(a) * 180, m + Math.sin(a) * 180); g.lineTo(m + Math.cos(a + Math.PI * 2 / 3) * 180, m + Math.sin(a + Math.PI * 2 / 3) * 180); g.stroke();
    g.beginPath(); g.arc(m + Math.cos(a) * 240, m + Math.sin(a) * 240, 22, 0, Math.PI * 2); g.stroke(); }
  return tex(THREE, c, true, false);
}
export function chalkTexture(THREE) {
  reseed(555);
  const W = 1024, H = 512; const [c, g] = cv(W, H);
  g.fillStyle = "#2a2433"; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rand() < 0.5 ? "255,255,255" : "0,0,0"},${rand() * 0.06})`; g.fillRect(rand() * W, rand() * H, 3, 3); }
  for (let y = 0; y < H; y += 64) { g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, y, W, 2); }
  g.strokeStyle = "rgba(240,236,255,0.85)"; g.lineCap = "round";
  for (let i = 0; i < 150; i++) {
    const x = 20 + rand() * (W - 40), y = 30 + rand() * (H - 60); g.lineWidth = 2 + rand() * 2; g.beginPath();
    const k = rand();
    if (k < 0.35) { for (let j = 0; j < 4; j++) { g.moveTo(x + j * 7, y); g.lineTo(x + j * 7 + 2, y + 22); } g.moveTo(x - 3, y + 14); g.lineTo(x + 28, y + 6); }
    else if (k < 0.55) { g.arc(x, y, 8 + rand() * 10, 0, Math.PI * 2); }
    else if (k < 0.8) { let px = x, py = y; g.moveTo(px, py); for (let j = 0; j < 5; j++) { px += 6 + rand() * 8; py += (rand() - 0.5) * 14; g.lineTo(px, py); } }
    else { g.moveTo(x, y); g.lineTo(x + 10, y - 12); g.lineTo(x + 20, y); g.moveTo(x + 10, y - 12); g.lineTo(x + 10, y + 14); }
    g.stroke();
  }
  return tex(THREE, c);
}
export { cv, tex };

/* Generated sign lettering, original abstract icons and luminous borders.
   Designed as 4x4 cells; sampled only by the single wayfinding batch. */
export function wayfindingTexture(THREE) {
  const [c,g]=cv(1024,384), w=256,h=96;
  const labels=["NOODLES","REPAIRS","EXCHANGE","TEA HOUSE","TRANSIT","NIGHT SHIFT","PROVISIONS","WAYPOINT",
    "COIL MARKET","MEMORY WALL","SKYRAIL STEPS","GLASSWATCH LN","LANTERN COURT","RELAY GALLERIES","TRANSIT COURT","LOWLINE"];
  const colors=["#ffcb8d","#a9eefa","#f6a6d1","#ffd6a9","#a2f3dd","#cabbff","#ffe0a2","#abedf6"];
  labels.forEach((label,i)=>{
    const x=i%4*w, y=Math.floor(i/4)*h, tint=colors[i%8];
    const bg=g.createLinearGradient(x,y,x,y+h);
    bg.addColorStop(0,"#213046");bg.addColorStop(.5,"#101527");bg.addColorStop(1,"#251b33");
    g.fillStyle=bg;g.fillRect(x,y,w,h);
    g.strokeStyle=tint;g.lineWidth=2;g.strokeRect(x+7,y+7,w-14,h-14);
    g.fillStyle=tint;
    g.beginPath();
    if(i<8){g.moveTo(x+31,y+29);g.lineTo(x+48,y+48);g.lineTo(x+31,y+67);g.lineTo(x+14,y+48);g.closePath();}
    else {g.moveTo(x+13,y+39);g.lineTo(x+32,y+39);g.lineTo(x+32,y+28);g.lineTo(x+53,y+48);g.lineTo(x+32,y+68);g.lineTo(x+32,y+57);g.lineTo(x+13,y+57);g.closePath();}
    g.stroke();
    g.font="bold "+(label.length>11?20:27)+"px sans-serif";g.textBaseline="middle";
    g.fillText(label,x+61,y+43,w-75);
    g.globalAlpha=.54;g.fillRect(x+62,y+61,Math.min(148,label.length*12),2);
    g.font="bold 11px sans-serif";g.fillText(i<8?"LOWLINE  /  SERVICE":"LOWLINE  /  DISTRICT",x+62,y+73,w-75);g.globalAlpha=1;
  });
  return tex(THREE,c,true,false);
}

/* Session 39: Cel-shaded glazed anime roof tiles (ribbed ceramic tile bands for sweeping eaves). */
export function roofTileTexture(THREE, { base = "#26254a", rib = "#15142d", hi = "#4d5fa3" } = {}) {
  const [c, g] = cv(256, 256);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  // Horizontal overlapping tile courses
  for (let y = 0; y < 256; y += 32) {
    g.fillStyle = rib;
    g.fillRect(0, y, 256, 5);
    g.fillStyle = hi;
    g.globalAlpha = 0.28;
    g.fillRect(0, y + 5, 256, 4);
    g.globalAlpha = 1;
  }
  // Vertical semicircular ridge ribs
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = rib;
    g.fillRect(x, 0, 6, 256);
    g.fillStyle = hi;
    g.globalAlpha = 0.42;
    g.fillRect(x + 6, 0, 5, 256);
    g.globalAlpha = 1;
  }
  return tex(THREE, c);
}

/* Session 39: 4-column vertical neon-ink holo-banner atlas (abstract anime talisman/cyber motifs). */
export function holoBannerTexture(THREE) {
  const [c, g] = cv(512, 512);
  const cols = [
    { bg0: "#101b38", bg1: "#183358", ink: "#35e3ff", hi: "#e8fbff" }, // Cyan
    { bg0: "#280f30", bg1: "#4a1746", ink: "#ff52b8", hi: "#ffe6f6" }, // Magenta
    { bg0: "#2c1b12", bg1: "#4f2d14", ink: "#ffb84d", hi: "#fff4d6" }, // Amber
    { bg0: "#0d2926", bg1: "#14493e", ink: "#34e89e", hi: "#e2fff4" }, // Emerald
  ];
  cols.forEach((p, idx) => {
    const x0 = idx * 128;
    const gr = g.createLinearGradient(x0, 0, x0, 512);
    gr.addColorStop(0, p.bg0);
    gr.addColorStop(0.5, p.bg1);
    gr.addColorStop(1, p.bg0);
    g.fillStyle = gr;
    g.fillRect(x0, 0, 128, 512);

    // Outer double border
    g.strokeStyle = p.ink;
    g.lineWidth = 4;
    g.strokeRect(x0 + 8, 12, 112, 488);
    g.strokeStyle = p.hi;
    g.globalAlpha = 0.45;
    g.lineWidth = 1.5;
    g.strokeRect(x0 + 16, 22, 96, 468);
    g.globalAlpha = 1;

    // Top geometric crest diamond
    const cx = x0 + 64;
    g.fillStyle = p.ink;
    g.beginPath();
    g.moveTo(cx, 38); g.lineTo(cx + 24, 64); g.lineTo(cx, 90); g.lineTo(cx - 24, 64); g.closePath();
    g.fill();
    g.fillStyle = p.hi;
    g.beginPath();
    g.moveTo(cx, 48); g.lineTo(cx + 12, 64); g.lineTo(cx, 80); g.lineTo(cx - 12, 64); g.closePath();
    g.fill();

    // Stylized vertical neon-ink calligraphy-like abstract glyph bars
    g.strokeStyle = p.hi;
    g.lineWidth = 5;
    g.lineCap = "round";
    for (let k = 0; k < 5; k++) {
      const gy = 132 + k * 66;
      g.beginPath();
      g.moveTo(cx - 26, gy);
      g.lineTo(cx + 26, gy - 6);
      g.moveTo(cx, gy - 14);
      g.lineTo(cx, gy + 26);
      if ((k + idx) % 2 === 0) {
        g.moveTo(cx - 18, gy + 16);
        g.lineTo(cx + 20, gy + 14);
      } else {
        g.moveTo(cx - 22, gy + 22);
        g.lineTo(cx, gy + 6);
        g.lineTo(cx + 22, gy + 22);
      }
      g.stroke();
    }

    // Bottom energy seal bars
    g.fillStyle = p.ink;
    g.fillRect(x0 + 26, 452, 76, 8);
    g.fillRect(x0 + 38, 468, 52, 6);
  });
  return tex(THREE, c, true, false);
}
