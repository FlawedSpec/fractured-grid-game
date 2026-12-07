/* Distinct court silhouettes; solid props sit outside the authored paths. */
import { art } from '../interior_art.js';
export function buildDistricts(T,root,colliders){
 const {box:B,cyl:C,sign:S,lamp:L,finish}=art(T,root,colliders);
 const stone='#40394d',metal='#62566f',dark='#302b40',teal='#79c6be',blue='#8bb9d8';
 B(60,-.025,-4,12,.06,10,stone);B(30,-.025,54,12,.06,10,stone);
 for(const x of [55,65]){
   B(x,.025,-4,.09,.035,9,teal,false,true);
   for(const z of [-7.3,1.2]){B(x,.22,z,1.35,.44,1.35,metal,true);C(x,.55,z,.48,.22,dark);C(x,.8,z,.28,.3,metal);C(x,1.02,z,.48,.14,teal,true);}
   B(x,1.4,-2,.18,2.8,.18,metal,true);B(x,2.8,-2,.28,.18,5,metal);for(const z of [-4,-2,0])L(x,z,2.42,teal);
 }
 for(let z=-7;z<=1;z+=1)B(60,.012,z,2.2,.015,.035,metal);
 B(64,1,3,.25,2,1.4,metal,true);S(64,1.65,3.74,1.3,.48,'SIGNAL YARD',teal,1);
 for(const x of [25,35]){
   B(x,.035,55,.85,.07,7,metal);B(x+(x===25?.5:-.5),.045,55,.08,.025,7,blue,false,true);
   B(x,.48,55,.65,.18,2,metal,true);B(x+(x===25?-.3:.3),.78,55,.12,.5,2,dark);for(const z of [54.3,55.7])B(x,.22,z,.5,.44,.12,dark);
   B(x,1.45,57.8,.18,2.9,.18,metal,true);B(x,2.85,57.8,1.6,.18,1.8,metal);L(x,57.8,2.48,blue);
 }
 for(let x=26;x<=34;x+=1)B(x,.014,58.2,.65,.018,.12,blue);
 B(35,1.1,51,.4,2.2,.8,dark,true);S(35,1.65,51.43,1.1,.5,'TRANSIT',blue,1);
 finish();
}
