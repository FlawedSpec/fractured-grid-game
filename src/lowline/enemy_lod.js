import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/* Fallback pieces share a material but normally each issue a draw. On a phone
   keep animated blades/tails separate, but combine static pieces within each
   of their local groups. Collisions, hit flash and orientation are unchanged. */
export function batchPhoneEnemy(T, art) {
  const groups = new Set([art.parts.core,art.parts.eye,art.parts.bladeL,art.parts.bladeR,art.parts.halo,...art.tails]);
  const batched = [];
  for(const parent of groups){
    const buckets=new Map();
    for(const child of parent.children){
      if(!child.isMesh || child.isSkinnedMesh || Array.isArray(child.material)) continue;
      if(!buckets.has(child.material)) buckets.set(child.material,[]);
      buckets.get(child.material).push(child);
    }
    for(const [mat,pieces] of buckets){
      if(pieces.length<2) continue;
      const copies=pieces.map(mesh=>{
        mesh.updateMatrix();
        const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
        return geometry.applyMatrix4(mesh.matrix);
      });
      const combined=mergeGeometries(copies);
      copies.forEach(g=>g.dispose());
      if(!combined)continue;
      const joined=new T.Mesh(combined,mat);
      joined.onBeforeRender=pieces[0].onBeforeRender;
      joined.name="Phone enemy fallback batch";
      parent.remove(...pieces);parent.add(joined);batched.push(combined);
    }
  }
  const dispose=art.dispose;
  art.dispose=()=>{dispose?.();batched.forEach(geometry=>geometry.dispose());};
}
