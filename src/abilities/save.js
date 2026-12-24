import {budget,label,PROGRESSION,SOURCES} from './catalog.js';
export const KEY='fractured-grid-abilities-v1';
const blank=()=>({v:1,created:false,abilities:{},slots:[null,null,null],tiers:{},eased:{},unlockedNodes:[],slotsUnlocked:1,shrines:[],mastery:0});
function normalize(s){
  if(!s||typeof s!=='object')return blank();
  s.shrines=Array.isArray(s.shrines)?[...new Set(s.shrines)]:[];
  s.mastery=Number.isFinite(s.mastery)?Math.max(0,Math.min(2,s.mastery)):Math.min(2,s.shrines.length);
  s.slots=Array.isArray(s.slots)?[s.slots[0]||null,s.slots[1]||null,s.slots[2]||null]:['a1',null,null];
  s.slotsUnlocked=Math.max(1,s.slotsUnlocked||1,s.slots.filter(Boolean).length);
  s.tiers=s.tiers||{a1:1};
  s.eased=s.eased||{a1:[]};
  s.unlockedNodes=Array.isArray(s.unlockedNodes)?s.unlockedNodes:['n_start'];
  return s;
}
let state=blank();try{if(new URLSearchParams(location.search).get('story')==='reset')localStorage.removeItem(KEY);else {const s=JSON.parse(localStorage.getItem(KEY));if(s?.v===1&&s.created&&budget(s.abilities?.a1).valid)state=normalize(s);}}catch{}
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}};
export const getState=()=>structuredClone(state);
export function clear(){state=blank();try{localStorage.removeItem(KEY);}catch{}}
export function setBuild(b){if(state.created||!budget(b).valid)return false;const name=String(b.name||'').replace(/[<>\x00-\x1f\x7f]/g,'').trim().slice(0,16)||`${label(b.source)} ${label(b.form)}`.slice(0,16);state={...blank(),created:true,abilities:{a1:{...structuredClone(b),id:'a1',name,tint:/^#[0-9a-f]{6}$/i.test(b.tint)?b.tint:SOURCES.find(s=>s.id===b.source).tint}},slots:['a1',null,null],tiers:{a1:1},eased:{a1:[]},unlockedNodes:['n_start'],slotsUnlocked:1,shrines:[],mastery:0};persist();return true;}

function deriveComplementBuild(a1, slotNum, a2){
  const usedForms = new Set([a1?.form, a2?.form].filter(Boolean));
  if (slotNum === 2) {
    // Relay Resonance Shrine (amber/gold-teal): agile/close complement to A1
    const form = !usedForms.has('burst') ? 'burst' : !usedForms.has('dash') ? 'dash' : 'projectile';
    const source = a1?.source === 'volt' ? 'light' : a1?.source === 'light' ? 'volt' : 'volt';
    const modifier = form === 'projectile' ? 'swift' : 'wide';
    const candidate = {
      id: 'a2',
      name: form === 'burst' ? 'Relay Surge' : form === 'dash' ? 'Relay Flash' : 'Relay Bolt',
      source,
      form,
      modifier,
      tint: '#ffb84d',
      costs: [{ id: 'long_cooldown', level: 2 }]
    };
    return budget(candidate).valid ? candidate : { id: 'a2', name: 'Relay Surge', source: 'volt', form: 'burst', modifier: 'none', tint: '#ffb84d', costs: [{ id: 'energy_hog', level: 1 }] };
  }
  // Transit Resonance Shrine (emerald/cyan): third distinct ability
  const form = !usedForms.has('beam') ? 'beam' : !usedForms.has('shield') ? 'shield' : !usedForms.has('burst') ? 'burst' : 'dash';
  const source = a1?.source === 'data' ? 'ice' : 'data';
  const modifier = form === 'beam' ? 'piercing' : form === 'shield' ? 'lingering' : 'swift';
  const candidate = {
    id: 'a3',
    name: form === 'beam' ? 'Transit Beam' : form === 'shield' ? 'Transit Aegis' : 'Transit Nova',
    source,
    form,
    modifier,
    tint: '#34e89e',
    costs: [{ id: 'energy_hog', level: 2 }]
  };
  return budget(candidate).valid ? candidate : { id: 'a3', name: 'Transit Beam', source: 'data', form: 'beam', modifier: 'none', tint: '#34e89e', costs: [{ id: 'long_cooldown', level: 1 }] };
}

export function attuneShrine(shrineId){
  if(!state.created) return { ok:false, reason:'no_ability' };
  const already = state.shrines.includes(shrineId);
  if(shrineId === 'relay_shrine'){
    if(!already) state.shrines.push(shrineId);
    if(!state.abilities.a2){
      state.abilities.a2 = deriveComplementBuild(state.abilities.a1, 2);
      state.tiers.a2 = 1;
      state.eased.a2 = [];
    }
    state.slots[1] = 'a2';
    state.slotsUnlocked = Math.max(state.slotsUnlocked, 2);
    state.mastery = Math.min(2, Math.max(state.mastery, state.shrines.length));
    persist();
    return { ok:true, already, unlockedSlot:2, ability:structuredClone(state.abilities.a2), mastery:state.mastery };
  }
  if(shrineId === 'transit_shrine'){
    if(!already) state.shrines.push(shrineId);
    if(!state.abilities.a3){
      state.abilities.a3 = deriveComplementBuild(state.abilities.a1, 3, state.abilities.a2);
      state.tiers.a3 = 1;
      state.eased.a3 = [];
    }
    state.slots[2] = 'a3';
    state.slotsUnlocked = Math.max(state.slotsUnlocked, 3);
    state.mastery = Math.min(2, Math.max(state.mastery, state.shrines.length));
    persist();
    return { ok:true, already, unlockedSlot:3, ability:structuredClone(state.abilities.a3), mastery:state.mastery };
  }
  return { ok:false, reason:'unknown_shrine' };
}

export function evaluate(done=[],notify=()=>{},choose){if(!state.created)return;const old=state.unlockedNodes;state.unlockedNodes=[];state.tiers.a1=1;const prior=state.eased.a1||[];state.eased.a1=[];for(const n of PROGRESSION){if(!n.requires.every(r=>r.quest?done.includes(r.quest):state.unlockedNodes.includes(r.node)))continue;state.unlockedNodes.push(n.id);if(n.type==='tier'){state.tiers.a1=n.tier;if(!old.includes(n.id))notify(`Ability upgraded: ${state.abilities.a1.name} · Tier ${n.tier===3?'III':'II'}`);}if(n.type==='ease'){const costs=state.abilities.a1.costs;const id=costs.find(c=>c.id===prior[0])?.id||choose?.(costs)||costs[0].id;state.eased.a1=[id];if(!old.includes(n.id))notify(`Cost eased: ${label(id)}`);}}persist();}
