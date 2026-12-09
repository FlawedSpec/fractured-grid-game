// Measure submitted draw work (not just the last fullscreen pass). Compact
// mode drops art-only detail first; collision, quests and AI never read this.
export const PHONE_BUDGET = Object.freeze({ calls:180, triangles:350000 });

function primitiveCount(geometry, material, group) {
  if (!geometry?.attributes.position) return 0;
  const scale=material.wireframe?2:1;
  const max=scale*(geometry.index?.count??geometry.attributes.position.count);
  const start=Math.max(0,geometry.drawRange.start*scale,group?group.start*scale:0);
  const end=Math.min(max, (geometry.drawRange.start+geometry.drawRange.count)*scale,
    group?(group.start+group.count)*scale:Infinity);
  return Math.max(0,end-start);
}

export function createRenderBudget(T, renderer, scene, camera) {
  const frustum=new T.Frustum(), clip=new T.Matrix4(), p=new T.Vector3();
  const hidden=[], muted=[];
  let trimmed=0,guarded=0,protectedSkipped=0;
  const outlines=new Set(), candidates=[], records=[], protectedDraws=new Set();
  const drawCalls=(o,m)=>m.transparent && m.side===T.DoubleSide && !m.forceSinglePass?2:1;
  const tris=(o,m,g,r)=>o.isMesh&&!m.wireframe?Math.floor(primitiveCount(g,m,r)/3)*(o.isInstancedMesh?o.count:1):o.isSprite?2:0;

  function gather(o, parentDomain, actor, level) {
    if(!o.visible) return;
    let domain=parentDomain;
    if(o.name==="Lowline") domain="world";
    if(o.name==="Story NPCs") domain="npcs";
    if(o.name==="combat") domain="combat";
    if(o.name==="quest-markers") domain="quest";
    if(o===window.__characterRoot) domain="player";
    if(o.parent?.name==="Story NPCs") actor=o;
    if(o.userData.fgBudgetDetail!=null) level=o.userData.fgBudgetDetail;
    if(o.layers.test(camera.layers)&&(o.isMesh||o.isSprite||o.isPoints||o.isLine)) {
      let hit=!o.frustumCulled||o.isSprite||frustum.intersectsObject(o);
      if(o.isSprite && o.frustumCulled) hit=frustum.intersectsSprite(o);
      if(hit){
        const g=o.geometry, group=m=>records.push(m);
        const put=(m,range)=>{
          if(!m?.visible||primitiveCount(g,m,range)===0&& !o.isSprite) return;
          group({o,m,domain,actor,level,c:drawCalls(o,m),t:drawCalls(o,m)*tris(o,m,g,range)});
          if (m.isOutline===true || m.isMeshBasicMaterial&&m.side===T.BackSide&&o.parent?.isMesh) outlines.add(m);
        };
        if(Array.isArray(o.material)){for(const j of g.groups)put(o.material[j.materialIndex],j);}else put(o.material,null);
      }
    }
    for(const child of o.children)gather(child,domain,actor,level);
  }

  function preflight() {
    scene.updateMatrixWorld();
    camera.updateWorldMatrix(true,false);
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip);
    records.length=candidates.length=0;outlines.clear();trimmed=guarded=protectedSkipped=0;
    gather(scene,null,null,null);
    let calls=2,triangles=2;
    for(const m of records){calls+=m.c;triangles+=m.t;}
    const targetCalls=170,targetTris=330000;
    const over=()=>calls>targetCalls || triangles>targetTris;
    if(!over())return;
    // Skip silhouette duplication before removing a complete visual actor.
    for(const mat of outlines){mat.visible=false;muted.push(mat);}
    for(const r of records)if(!r.m.visible){calls-=r.c;triangles-=r.t;}
    if(!over())return;
    const byNode=new Map(), focus=window.__characterRoot?.position||camera.position;
    for(const record of records){
      if(!record.m.visible)continue;
      if(!record.actor&&record.level==null)continue;
      const o=record.actor||record.o;
      if(byNode.has(o)){const q=byNode.get(o);q.c+=record.c;q.t+=record.t;continue;}
      o.getWorldPosition(p);
      const distance=Math.hypot(p.x-focus.x,p.z-focus.z);
      // Positions of material batches are not object positions: only explicitly
      // tagged batches and distant NPC holders can be omitted at this stage.
      let priority=record.level==null?null:800+record.level;
      if(record.actor&&distance>7.25)priority=distance>17?950+distance:200+distance;
      if(priority==null)continue;
      const q={o,priority,c:record.c,t:record.t};byNode.set(o,q);candidates.push(q);
    }
    candidates.sort((a,b)=>b.priority-a.priority);
    for(const q of candidates){
      if(!over())break;
      q.o.visible=false;hidden.push(q.o);calls-=q.c;triangles-=q.t;trimmed++;
    }
  }

  function restore() {
    for(const o of hidden)o.visible=true;
    for(const m of muted)m.visible=true;
    hidden.length=muted.length=0;
  }

  function draw(render) {
    const orig=renderer.renderBufferDirect;
    try {
      preflight();
      protectedDraws.clear();
      let reserveCalls=0,reserveTriangles=0;
      const focus=window.__characterRoot?.position||camera.position;
      for(const r of records){
        if(!r.m.visible||r.actor&&!r.actor.visible)continue;
        let protectedObject=r.domain==="player"||r.domain==="quest"||r.domain==="combat"&&r.level==null||r.o.userData.fgBudgetCritical===true;
        if(r.actor){r.actor.getWorldPosition(p);protectedObject=Math.hypot(p.x-focus.x,p.z-focus.z)<4.5;}
        if(!protectedObject)continue;
        protectedDraws.add(r.o);reserveCalls+=r.c;reserveTriangles+=r.t;
      }
      // This final guard uses renderer counts (including both side passes and
      // material groups), so an unexpectedly dense composition cannot overflow.
      renderer.renderBufferDirect=function(cam,sc,g,m,o,group){
        const now=renderer.info.render;
        const finalPass=cam!==camera; // composer uses its own orthographic camera
        const protectedObject=!finalPass&&protectedDraws.has(o);
        const triangles=tris(o,m,g,group);
        if(protectedObject){reserveCalls=Math.max(0,reserveCalls-1);reserveTriangles=Math.max(0,reserveTriangles-triangles);}
        const leave=finalPass?0:2;
        // Architectural draws cannot crowd out the player, active enemies,
        // ability effects, near dialogue targets or quest marker geometry.
        const reservedCalls=!finalPass&&!protectedObject?reserveCalls:0;
        const reservedTriangles=!finalPass&&!protectedObject?reserveTriangles:0;
        if(now.calls+1>PHONE_BUDGET.calls-leave-reservedCalls || now.triangles+triangles>PHONE_BUDGET.triangles-leave-reservedTriangles){
          guarded++; if(protectedObject)protectedSkipped++;return;
        }
        return orig.call(this,cam,sc,g,m,o,group);
      };
      render();
      return {trimmed,guarded,protectedSkipped};
    } finally {
      renderer.renderBufferDirect=orig;
      restore();
    }
  }
  return { draw };
}
