/* Shared combat and creator ability art. No new textures or models.
   Every effect uses shared geometry; all motes share one streaming draw call. */
const TINT = "#7fd8ff", WHITE = "#eaf9ff";
const mobile = () => globalThis.matchMedia?.("(pointer: coarse)")?.matches || false;
const reducedMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;
const fadeOut = (k, start = 0) => Math.max(0, (1 - k) / (1 - start));

export function createVfx({ THREE: T, scene }) {
  const low = mobile();
  const G = {
    core: new T.SphereGeometry(1, 10, 7), bubble: new T.SphereGeometry(1, 18, 12),
    rim: new T.RingGeometry(.91, 1, 36), sigil: new T.RingGeometry(.82, 1, 6),
    torus: new T.TorusGeometry(1, .039, 5, 28), helix: new T.TorusGeometry(1, .028, 4, 22, Math.PI * 1.38),
    silhouette: new T.CapsuleGeometry(.25, .86, 3, 8),
    spear: new T.ConeGeometry(1, 1, 8), cylinder: new T.CylinderGeometry(1, 1, 1, 8),
    wall: new T.CylinderGeometry(1, 1, 1, 28, 1, true), crystal: new T.OctahedronGeometry(1),
  };
  const items = [], v = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  let demoing = false;
  const mat = (color, opacity = .8) => new T.MeshBasicMaterial({
    color, opacity, transparent: true, depthWrite: false, toneMapped: false,
    blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
  });
  const mesh = (geom, color, opacity) => new T.Mesh(geom, mat(color, opacity));
  const alpha = (obj, value) => { obj.material.opacity = obj.userData.alpha * Math.max(0, value); };
  const face = (fx, fz) => Math.atan2(fx, fz);

  function createParticles() {
    const limit = low ? 72 : 144, data = new Array(limit), geo = new T.BufferGeometry();
    const attr = (name, n) => {
      const b = new T.BufferAttribute(new Float32Array(limit * n), n).setUsage(T.DynamicDrawUsage);
      geo.setAttribute(name, b); return b;
    };
    const pos = attr("position", 3), tint = attr("tint", 3), shape = attr("shape", 3);
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
      vertexShader: `
        attribute vec3 tint, shape;
        varying vec3 vTint; varying float vAlpha, vAngle;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(shape.x * 6. / max(.4, -view.z), 1., 18.);
          vTint = tint; vAlpha = shape.y; vAngle = shape.z;
        }`,
      fragmentShader: `
        varying vec3 vTint; varying float vAlpha, vAngle;
        void main() {
          vec2 p = gl_PointCoord * 2. - 1.;
          p = mat2(cos(vAngle), -sin(vAngle), sin(vAngle), cos(vAngle)) * p;
          float diamond = abs(p.x) * 1.75 + abs(p.y) * .72;
          float glow = 1. - smoothstep(.15, .93, length(p));
          float shard = 1. - smoothstep(.34, .9, diamond);
          gl_FragColor = vec4(mix(vTint, vec3(1.), shard * .55), max(shard * .86, glow * .27) * vAlpha);
          #include <colorspace_fragment>
        }`,
    });
    const batch = new T.Points(geo, material); batch.name = "Ability sparks"; batch.frustumCulled = false;
    batch.visible = false; batch.renderOrder = 3; scene.add(batch);
    const color = new T.Color();
    let count = 0, head = 0, seed = 8021;
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    function emit(x, y, z, tint, n, mode = "impact", fx = 0, fz = 1, scale = 1) {
      color.set(tint);
      const total = low ? Math.ceil(n * .57) : n;
      for (let i = 0; i < total; i++) {
        const p = data[head] ||= {};
        head = (head + 1) % limit;
        count = Math.min(limit, count + 1);
        const a = rand() * 6.2832, speed = (.3 + rand() * 2.2) * scale;
        Object.assign(p, {
          x, y, z, r: color.r, g: color.g, b: color.b,
          time: 0, life: (mode === "trail" ? .27 : .43) + rand() * .20,
          size: (mode === "trail" ? 7 : 9) + rand() * 7,
          dx: Math.cos(a) * speed - (mode === "trail" ? fx * 1.65 : 0),
          dz: Math.sin(a) * speed - (mode === "trail" ? fz * 1.65 : 0),
          dy: mode === "up" ? .8 + rand() * 1.35 : (mode === "trail" ? rand() * .5 - .1 : .6 + rand() * 2.5),
          gravity: mode === "up" ? -0.3 : mode === "trail" ? 1.8 : 5.2, angle: rand() * 6.2832,
        });
      }
    }
    function tick(dt) {
      let alive = 0;
      for (let i = 0; i < count; i++) {
        const p = data[i], t = p.time += dt;
        if (t >= p.life) continue;
        const left = 1 - t / p.life;
        pos.setXYZ(alive, p.x + p.dx * t, p.y + p.dy * t - .5 * p.gravity * t * t, p.z + p.dz * t);
        tint.setXYZ(alive, p.r, p.g, p.b);
        shape.setXYZ(alive++, p.size * (.35 + left * .65), left * left, p.angle + t * 1.8);
      }
      geo.setDrawRange(0, alive);
      if (alive) pos.needsUpdate = tint.needsUpdate = shape.needsUpdate = true;
      else count = head = 0;
      batch.visible = !!alive;
    }
    return { emit, tick, clear() { count = head = 0; batch.visible = false; }, dispose() { scene.remove(batch); geo.dispose(); material.dispose(); } };
  }
  const sparks = createParticles();

  // Low carries at most five mesh draws and one particle draw per VFX scene.
  // When several effects overlap, the newest take priority over old trails.
  function applyBudget() {
    let budget = low || globalThis.__postfx?.quality === "low" ? 5 : 9;
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (!it.draws) continue;
      it.obj.visible = it.draws <= budget;
      if (it.obj.visible) budget -= it.draws;
    }
  }
  function add(obj, lifetime, update, done) {
    let draws = 0;
    obj.traverse(o => { if (o.isMesh) { draws++; o.userData.alpha = o.material.opacity; o.renderOrder = 2; } });
    scene.add(obj);
    const it = { obj, draws, age: 0, life: lifetime ?? Infinity, update, done };
    items.push(it);
    applyBudget();
    return it;
  }
  function remove(it) {
    scene.remove(it.obj);
    it.obj.traverse(m => m.material?.dispose?.());
  }
  function handle(it) {
    return { end(d = .0001) { it.life = Math.min(it.life, it.age + d); }, it };
  }
  function ring(x, y, z, c, from, to, life, opacity = .77, geom = G.rim) {
    const m = mesh(geom, c, opacity);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y + .035, z); m.scale.setScalar(from);
    return add(m, life, (it,k) => {
      m.scale.setScalar(from + (to - from) * Math.sin(k * Math.PI / 2));
      alpha(m, (1 - k) ** 1.4);
    });
  }
  function stretch(m, x1,y1,z1,x2,y2,z2,width) {
    v.set(x2-x1, y2-y1, z2-z1);
    const l = Math.max(.001, v.length());
    m.position.set((x1+x2)/2,(y1+y2)/2,(z1+z2)/2);
    m.scale.set(width,l,width);
    if (l > .001) m.quaternion.setFromUnitVectors(up, v.divideScalar(l));
  }
  let impactCooldown = 0;
  function impact(o = {}, strong = false) {
    const { x=0, y=1, z=0, tint=TINT, r=1 } = o;
    if (!strong && impactCooldown > 0) return;
    impactCooldown = .065;
    sparks.emit(x,y,z,tint,strong ? 22 : 11,"impact",0,1,r);
    if (!strong) return; // crowded hits stay one shared draw call
    const flash = mesh(G.crystal,WHITE,.79);
    flash.position.set(x,y,z); flash.scale.setScalar(.12);
    add(flash,.18,(i,k) => { flash.scale.setScalar((.16 + k * .43) * r); flash.rotation.y += .14; alpha(flash, fadeOut(k)); });
  }

  function play(form, o = {}) {
    const { x=0, z=0, fx=0, fz=1, tint:c=TINT, r=1, y=0, follow } = o;
    const at = y + 1;
    const upSparks = (n = 12, scale = .46) => sparks.emit(x,y+.13,z,c,n,"up",0,1,scale);
    switch (form) {
      case "projectile": {
        const group = new T.Group(), core = mesh(G.core,WHITE,.95);
        const flare = mesh(G.crystal,c,.69), trail = mesh(G.spear,c,.64);
        core.scale.setScalar(.14); flare.scale.set(.30,.24,.30);
        group.add(core,flare); group.position.set(x,at,z);
        const shell = new T.Group(); shell.add(group,trail);
        stretch(trail,x,at,z,x+fx*.01,at,z+fz*.01,.115);
        const h = handle(add(shell, o.life, (i,k,dt) => {
          flare.rotation.y += dt * 10; flare.rotation.x += dt * 4;
        }));
        let lx=x, lz=z, tx=x, tz=z, emission=0;
        h.move = (nx,nz) => {
          const dx=nx-lx, dz=nz-lz, len=Math.hypot(dx,dz);
          group.position.set(nx,at,nz);
          if (len > 0) {
            tx += dx*.43; tz += dz*.43;
            const back=Math.hypot(nx-tx,nz-tz);
            if (back > 1.35) { tx=nx+(tx-nx)*1.35/back; tz=nz+(tz-nz)*1.35/back; }
            stretch(trail,tx,at,tz,nx,at,nz,.135);
            emission += len;
            if (emission > .34) { sparks.emit(nx,at,nz,c,5,"trail",dx/len,dz/len,.35); emission %= .34; }
            lx=nx; lz=nz;
          }
        };
        h.pop = () => { impact({ x:lx,y:at,z:lz,tint:c,r:.8 }, true); h.end(); };
        return h;
      }
      case "beam": {
        const g = new T.Group(), core = mesh(G.cylinder,WHITE,.96), glow = mesh(G.cylinder,c,.58);
        g.add(core,glow); let length=.08;
        function shape(age) {
          const k = .5 + .5 * Math.sin(age * 36);
          stretch(core,x,at,z,x+fx*length,at,z+fz*length,.065 + k*.022);
          stretch(glow,x,at,z,x+fx*length,at,z+fz*length,.173 + k*.062);
        }
        const h = handle(add(g, o.life, (i) => {
          shape(i.age);
          const f = Math.min(1,(i.life-i.age)/.22);
          alpha(glow,f); alpha(core,f);
        }));
        h.len = l => { length = Math.max(.04,l); shape(h.it.age); };
        h.pop = () => { impact({x:x+fx*length,y:at,z:z+fz*length,tint:c,r:.81},true); h.end(.22); };
        h.len(length); return h;
      }
      case "burst": {
        if (o.preview) {
          /* Creator preview only: bigger, brighter, and held long enough to read. */
          const hold = (k, h = .55) => k < h ? 1 : Math.max(0, (1 - k) / (1 - h));
          const life = 1.55, R = r * 1.22;
          const dome = mesh(G.bubble, c, .34); dome.position.set(x, y + .05, z); dome.scale.set(.3, .3, .3);
          add(dome, life, (it, k) => { const s = .3 + (R - .3) * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2); dome.scale.set(s, s * .82, s); alpha(dome, hold(k, .5)); });
          const w = mesh(G.wall, c, .5); w.position.set(x, y + .55, z); w.scale.set(.3, 1.1, .3);
          add(w, life * .9, (it, k) => { const s = .3 + (R * .92 - .3) * Math.sin(k * Math.PI / 2); w.scale.set(s, 1.05 + k * .5, s); alpha(w, hold(k, .45)); });
          const pr = (col, from, to, lf, op, yy, geom) => { const m = mesh(geom, col, op); m.rotation.x = -Math.PI / 2; m.position.set(x, y + yy, z); m.scale.setScalar(from);
            add(m, lf, (it, k) => { m.scale.setScalar(from + (to - from) * Math.sin(k * Math.PI / 2)); alpha(m, hold(k, .6)); }); };
          pr(c, .27, R * 1.25, life, .98, .035, G.rim);
          pr(WHITE, .22, R * .95, life * .9, .8, .06, G.rim);
          pr(c, .2, R * .8, life, .9, .085, G.sigil);
          sparks.emit(x, y + .5, z, c, 44, "impact", 0, 1, Math.min(1.8, R * .62));
          break;
        }
        const w = mesh(G.wall,c,.48); w.position.set(x,y+.32,z); w.scale.set(.30,.62,.30);
        add(w,.38,(it,k) => { const s=.30+(r-.30)*Math.sin(k*Math.PI/2); w.scale.set(s,.55+k*.36,s); alpha(w,(1-k)**2); });
        ring(x,y,z,c,.27,r,.54); ring(x,y+.026,z,WHITE,.22,r*.78,.32,.64);
        sparks.emit(x,y+.34,z,c,28,"impact",0,1,Math.min(1.25,r*.51));
        break;
      }
      case "shield": {
        const group = new T.Group(), bubble = mesh(G.bubble,c,.115), rim = mesh(G.helix,WHITE,.9);
        const arc = mesh(G.helix,c,.74);
        rim.rotation.set(Math.PI/4,0,.45); arc.rotation.set(-Math.PI/4,0,-.45);
        group.add(bubble,rim,arc); group.position.set(x,y+.95,z); group.scale.setScalar(r);
        const it = add(group,o.life ?? 2.5,(i,k,dt) => {
          const p=follow?.(); if(p) group.position.set(p.x,y+.95,p.z);
          rim.rotation.y += dt*1.6; arc.rotation.y -= dt*1.1;
          group.scale.setScalar(r*(.94+Math.sin(i.age*5)*.045));
          for (const obj of group.children) alpha(obj,Math.min(1,k*13)*Math.min(1,fadeOut(k,.84)));
        });
        upSparks(15); return handle(it);
      }
      case "buff":
      case "heal": {
        const group = new T.Group(), a=mesh(G.helix,c,.87), b=mesh(G.helix,WHITE,.74);
        a.rotation.x=b.rotation.x=Math.PI/2; group.add(a,b);
        group.position.set(x,y,z); upSparks(form==="heal"?21:14);
        const pace=form==="heal"?1.55:1.18;
        let last = -1;
        add(group,o.life ?? (form==="heal"?1.5:6),(i,k) => {
          const p=follow?.(); if(p) group.position.set(p.x,y,p.z);
          const phase=i.age*pace;
          [a,b].forEach((m,n)=>{
            const h=(phase+n*.53)%1;
            m.position.y=.12+h*1.82; m.scale.setScalar(.68-h*.25);
            m.rotation.z = (n?1:-1)*i.age*2.5;
            alpha(m,Math.sin(h*Math.PI) * Math.min(1,fadeOut(k,.8)));
          });
          const next=Math.floor(i.age*4);
          if(next!==last) { last=next; sparks.emit(group.position.x,y+.19,group.position.z,c,5,"up",0,1,.43); }
        });
        ring(x,y,z,c,.22,1.08,.55,.68,G.sigil);
        break;
      }
      case "decoy": {
        const g=new T.Group(), body=mesh(G.silhouette,c,.43), crest=mesh(G.crystal,WHITE,.74), scan=mesh(G.helix,c,.83);
        body.position.y=.82; crest.position.y=1.38; crest.scale.set(.13,.17,.13);
        scan.rotation.x=Math.PI/2; scan.scale.setScalar(.54);
        g.position.set(x,y,z); g.rotation.y=face(fx,fz); g.add(body,crest,scan);
        add(g,o.life ?? 3,(i,k) => {
          const a=Math.min(1,fadeOut(k,.73));
          alpha(body,a*(.75+Math.sin(i.age*12)*.15)); alpha(crest,a); alpha(scan,a*.82);
          scan.position.y=.2+(i.age*1.1%1)*1.2; scan.rotation.z=i.age*5;
          body.scale.x=1+Math.sin(i.age*11)*.036;
        });
        ring(x,y,z,c,.15,.97,.56,.61,G.sigil); upSparks(12); break;
      }
      case "trap": {
        const g=new T.Group(), a=mesh(G.sigil,c,.73), b=mesh(G.sigil,WHITE,.65), crystal=mesh(G.crystal,c,.82);
        a.rotation.x=b.rotation.x=-Math.PI/2; a.scale.setScalar(r); b.scale.setScalar(r*.68);
        crystal.position.y=.16; crystal.scale.set(.084,.19,.084); g.add(a,b,crystal); g.position.set(x,y+.07,z);
        const h=handle(add(g,o.life ?? 12,(i,k) => {
          b.rotation.z=i.age*1.7; crystal.rotation.y=i.age*2.8;
          for(const obj of g.children) alpha(obj,(.85+Math.sin(i.age*5)*.15)*Math.min(1,fadeOut(k,.89)));
        }));
        h.pop=()=>{ h.end(); ring(x,y,z,c,r,r*1.75,.39); impact({x,y:y+.24,z,tint:c,r:Math.min(1.3,r)},true); };
        upSparks(12); return h;
      }
      case "grab": {
        const tx=o.tx ?? x+fx, tz=o.tz ?? z+fz;
        const g=new T.Group(), tether=mesh(G.cylinder,c,.73), edge=mesh(G.cylinder,WHITE,.76);
        g.add(tether,edge);
        add(g,.46,(i,k) => {
          const head=.98-k*.63, span=.65*Math.min(1,k*9);
          stretch(tether,x,at,z,x+(tx-x)*head,at,z+(tz-z)*head,.095*(1-k*.65));
          stretch(edge,x+(tx-x)*Math.max(0,head-span),at,z+(tz-z)*Math.max(0,head-span),x+(tx-x)*head,at,z+(tz-z)*head,.042);
          alpha(tether,fadeOut(k,.12)); alpha(edge,fadeOut(k,.12));
        });
        ring(tx,y,tz,c,.26,.82,.35,.65,G.sigil); impact({x:tx,y:at,z:tz,tint:c,r:.62},true); break;
      }
      case "dash": {
        const blade=mesh(G.spear,c,.55);
        stretch(blade,x-fx*.9,at-.22,z-fz*.9,x+fx*.92,at-.08,z+fz*.92,.22);
        add(blade,.28,(i,k) => { blade.scale.x=blade.scale.z=.18*(1-k*.65); alpha(blade,fadeOut(k)); });
        sparks.emit(x,at-.24,z,c,8,"trail",fx,fz,.36);
        break;
      }
      default: ring(x,y,z,c,.3,r,.4);
    }
    return null;
  }

  /* Stage directional demonstrations across the unobscured creator view, not
     down camera depth or behind the phone options sheet. No gameplay cast. */
  function studio(o) {
    const camera=globalThis.__cam;
    const out={...o, y:.22, distance:1.58};
    if(!camera?.isCamera) return out;
    camera.updateMatrixWorld();
    const dir=new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0);
    dir.y=0; dir.normalize();
    if(dir.lengthSq()<.01) dir.set(1,0,0);
    // Use the side with the most usable width after the editor offsets camera projection.
    const free=globalThis.__creatorFraming?.debug?.()?.free;
    if(free) {
      const p=new T.Vector3(out.x??0,1.22,out.z??0), xInView=w=>(w.project(camera).x+1)*free.W*.5;
      const center=xInView(p.clone());
      const side=free.right-center >= center-free.left ? 1 : -1;
      out.distance=1.62;
      const maxX=side>0?free.right-18:free.left+18;
      for(const dist of [1.62,1.34,1.12,.94,.76]) {
        const sx=xInView(p.clone().addScaledVector(dir,dist*side));
        out.distance=dist;
        if(side>0 ? sx<=maxX : sx>=maxX) break;
      }
      dir.multiplyScalar(side);
    }
    out.fx=dir.x; out.fz=dir.z;
    return out;
  }
  function demo(form, raw = {}) {
    clear();
    demoing = true;
    const o=studio(raw), {x=0,z=0,fx=1,fz=0,y,tint=TINT}=o;
    const len=o.distance, target=(m=1)=>({x:x+fx*len*m,z:z+fz*len*m});
    const pace=reducedMotion()?1.25:1;
    const drv=(life,fn,done)=>add(new T.Object3D(),life*pace,(i,k)=>fn(k),done);
    switch(form) {
      case "projectile": {
        const h=play(form,o);
        drv(.62,k=>{const p=target(k);h.move(p.x,p.z);},()=>{
          const p=target(); h.move(p.x,p.z); h.pop();
        }); break;
      }
      case "beam": {
        const h=play(form,o);
        drv(.49,k=>h.len(len*Math.min(1,k*3.3)),()=>h.pop()); break;
      }
      case "trap": {
        const h=play(form,{...o,...target(.63),life:2.4,r:.57});
        drv(1.05,()=>{},()=>h.pop()); break;
      }
      case "grab": { const p=target(); play(form,{...o,tx:p.x,tz:p.z}); break; }
      case "dash": {
        let step=-1; play(form,{...o,y:y-.05});
        drv(.43,k=>{const n=Math.floor(k*4); if(n!==step){step=n; play(form,{...o,...target(k),y:y-.05});}},()=>{const p=target();impact({...p,y:y+.75,tint,r:.48},true);}); break;
      }
      case "burst": play(form,{...o,r:1.38,preview:true}); break;
      case "decoy": play(form,{...o,...target(.66),life:1.38}); break;
      case "shield": {
        play(form,{...o,r:.91,life:1.3*pace});
        drv(1.28,()=>{},()=>play("burst",{...o,r:1.18})); break;
      }
      default: play(form,{...o,life:1.55*pace});
    }
  }
  function tick(dt) {
    if (demoing && globalThis.document?.body?.classList.contains("world-mode")) { clear(); return; }
    impactCooldown=Math.max(0,impactCooldown-dt);
    for(let i=items.length-1;i>=0;i--){
      const it=items[i];it.age+=dt;
      if(it.age>=it.life){remove(it);items.splice(i,1);it.done?.();continue;}
      it.update?.(it,Number.isFinite(it.life)?it.age/it.life:0,dt);
    }
    applyBudget(); sparks.tick(dt);
  }
  function clear() { for(const it of items) remove(it); items.length=0; sparks.clear(); impactCooldown=0; demoing=false; }
  function dispose() { clear(); sparks.dispose(); for(const g of Object.values(G)) g.dispose(); }
  return {play,demo,impact,tick,clear,dispose};
}
