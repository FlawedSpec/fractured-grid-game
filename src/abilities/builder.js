/* Session 25 ability builder panel: Look | Abilities tabs inside the creator. Rows are tagged data-row so tests and CSS can find them.
   mountBuilder({preview(draft), onConfirm()}) -> { open(tab, hint), reset() } */
import { SOURCES, FORMS, MODIFIERS, COSTS, budget, label } from "./catalog.js";
import { getState, setBuild } from "./save.js";

const DESC = {
  volt: "Quick shock, bonus vs drones", flame: "Burns for a few seconds", ice: "Slows what it hits", void: "Drags targets toward you", glitch: "Blinds targets briefly", sound: "Extra knockback",
  light: "Targets take +25% damage", shadow: "Blinds targets briefly", gravity: "Heavy slow", nature: "Roots targets in place", life: "Heals you a little per hit", data: "Marks: your next strike hits +20%", plasma: "Burns and hits harder", sand: "Clouds enemy sight",
  projectile: "Bolt that flies forward", dash: "Dash through enemies", shield: "Brief guard, pulses at the end", burst: "Blast around you", decoy: "Distraction enemies chase", buff: "Faster and stronger strikes", heal: "Restore HP over time", trap: "Mine that triggers on contact", beam: "Long piercing line", grab: "Yank the nearest enemy to you",
  none: "No modifier", wide: "Bigger area", focused: "Smaller, harder hit", lingering: "Lasts 50% longer", chain: "Jumps to a nearby enemy", piercing: "Passes through targets", echo: "Fires a second weaker time", swift: "Cooldown 20% shorter",
  hp_drain: "Costs HP per cast (never below 1)", energy_hog: "Costs far more energy and slows regen", overheat: "Heat builds; max heat locks it out", long_cooldown: "Much longer cooldown", self_slow: "You move slower afterwards", exposed: "You take more damage afterwards",
  visual_glitch: "Screen glitches after casting", fewer_charges: "2 charges instead of a cooldown, slow refill", ability_lag: "You are stuck for a moment after casting", backlash: "May alert and enrage a nearby enemy"
};
const blank = () => ({ source: "volt", form: "projectile", modifier: "none", name: "", tint: SOURCES[0].tint, costs: [] });

export function mountBuilder({ preview, onConfirm }) {
  const body = document.querySelector("#editor-body"), look = document.createElement("div");
  while (body.firstChild) look.append(body.firstChild);
  body.append(look);
  const panel = document.createElement("div"); panel.className = "ability-panel"; body.append(panel);
  const tabs = document.createElement("div"); tabs.className = "ability-tabs"; tabs.style.cssText = "display:flex;gap:6px";
  document.querySelector(".editor-header").prepend(tabs);
  let draft = blank(), tab = "Look", hintText = "", toastTimer = 0;

  function button(parent, text, fn, cls = "") {
    const b = document.createElement("button"); b.type = "button"; b.className = ("choice-button " + cls).trim(); b.textContent = text; b.style.minHeight = "44px"; b.onclick = fn; parent.append(b); return b;
  }
  const tabButtons = { Look: button(tabs, "Look", () => open("Look")), Abilities: button(tabs, "Abilities", () => open("Abilities")) };
  tabButtons.Look.dataset.tab = "look"; tabButtons.Abilities.dataset.tab = "abilities";

  function open(t = "Abilities", hint = "") {
    tab = t; hintText = hint;
    look.hidden = t !== "Look"; panel.hidden = t === "Look";
    for (const k in tabButtons) tabButtons[k].setAttribute("aria-pressed", String(k === t));
    if (t !== "Look") render();
  }

  function row(key, title, items, selected, pick, text = (x) => label(x.id), desc = null) {
    const wrap = document.createElement("div"); wrap.dataset.row = key; wrap.style.cssText = "margin:8px 0 2px";
    const h = document.createElement("div"); h.className = "control-label"; h.textContent = title; wrap.append(h);
    const r = document.createElement("div"); r.className = "choices"; r.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;padding:4px 0"; wrap.append(r);
    for (const item of items) {
      const b = button(r, text(item), () => { pick(item); render(); });
      b.dataset.id = item.id; b.style.minHeight = "44px"; b.setAttribute("aria-pressed", String(selected(item)));
    }
    const chosen = items.find(selected);
    if (desc && chosen) { const d = document.createElement("div"); d.className = "ability-desc"; d.style.cssText = "font-size:11px;opacity:.7;padding:0 2px 2px"; d.textContent = desc(chosen); wrap.append(d); }
    panel.append(wrap);
  }
  function previewButton(parent, value) {
    const group = document.createElement("div");
    group.style.cssText = "display:flex;align-items:center;gap:9px;margin:2px 0 8px";
    const result = document.createElement("span");
    result.setAttribute("role", "status");
    result.style.cssText = "font-size:11px;line-height:1.2;color:#a9eceb";
    result.textContent = "Plays on the character stage";
    const b = button(group, "Preview", () => {
      const a = value();
      preview(a);
      clearTimeout(toastTimer);
      result.textContent = "Playing " + label(a.form) + "…";
      toastTimer = setTimeout(() => { result.textContent = "Preview again anytime"; }, 1850);
    });
    b.dataset.act = "preview";
    group.append(result);
    parent.append(group);
  }
  const line = (txt, cls = "", tag = "p") => { const p = document.createElement(tag); p.className = cls; p.style.cssText = "margin:6px 0;font-size:12px;line-height:1.35"; p.textContent = txt; panel.append(p); return p; };

  function render() {
    const keep = body.scrollTop; panel.replaceChildren();
    const state = getState();
    line("A1 · Starting ability     🔒 A2     🔒 A3", "ability-slots").style.fontWeight = "700";
    if (state.created) {
      const a = state.abilities.a1;
      line(`${a.name} · Tier ${state.tiers.a1 === 2 ? "II" : "I"} · ${label(a.source)} / ${label(a.form)}${a.modifier !== "none" ? " / " + label(a.modifier) : ""}`, "ability-summary");
      line("Costs: " + a.costs.map((c) => label(c.id) + " L" + c.level + (state.eased.a1.includes(c.id) ? " (eased)" : "")).join(", "), "ability-costs");
      previewButton(panel, () => a);
      body.scrollTop = keep; return;
    }
    if (hintText) { const h = line(hintText, "ability-hint"); h.style.cssText += ";color:#ffd27f;font-weight:700"; }
    previewButton(panel, () => draft);
    const form = FORMS.find((f) => f.id === draft.form);
    row("source", "Source", SOURCES, (x) => draft.source === x.id, (x) => { draft.source = x.id; draft.tint = x.tint; }, (x) => `${label(x.id)} ·${x.pts}`, (x) => DESC[x.id]);
    row("form", "Form", FORMS, (x) => draft.form === x.id, (x) => { draft.form = x.id; if (!x.allows.includes(draft.modifier)) draft.modifier = "none"; }, (x) => `${label(x.id)} ·${x.pts}`, (x) => DESC[x.id]);
    row("modifier", "Modifier", MODIFIERS.filter((m) => form.allows.includes(m.id)), (x) => draft.modifier === x.id, (x) => { draft.modifier = x.id; }, (x) => (x.pts ? `${label(x.id)} ·${x.pts}` : "None"), (x) => DESC[x.id]);
    for (const level of [1, 2]) {
      row("cost" + level, `Costs · level ${level} (pick 1–2 total)`, COSTS, (x) => draft.costs.some((c) => c.id === x.id && c.level === level),
        (x) => { const old = draft.costs.find((c) => c.id === x.id); draft.costs = draft.costs.filter((c) => c.id !== x.id); if (old?.level !== level && draft.costs.length < 2) draft.costs.push({ id: x.id, level }); },
        (x) => `${label(x.id)} +${x.pts[level - 1]}`, level === 1 ? (x) => DESC[x.id] : null);
    }
    const nameWrap = document.createElement("div"); nameWrap.dataset.row = "name"; nameWrap.style.margin = "8px 0";
    const nl = document.createElement("div"); nl.className = "control-label"; nl.textContent = "Name"; nameWrap.append(nl);
    const name = document.createElement("input"); name.className = "text-input"; name.maxLength = 16; name.placeholder = `${label(draft.source)} ${label(draft.form)}`; name.value = draft.name;
    name.oninput = () => { const c = name.value.replace(/[<>\x00-\x1f\x7f]/g, ""); if (c !== name.value) name.value = c; draft.name = c; }; nameWrap.append(name); panel.append(nameWrap);
    const tint = document.createElement("div"); tint.dataset.row = "tint"; tint.style.margin = "8px 0";
    const tl = document.createElement("div"); tl.className = "control-label"; tl.textContent = "Tint"; tint.append(tl);
    const sw = document.createElement("div"); sw.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;padding:6px 0;align-items:center"; tint.append(sw);
    const color = document.createElement("input");
    for (const x of SOURCES) {
      const b = document.createElement("button"); b.type = "button"; b.className = "ability-swatch"; b.dataset.id = x.tint; b.title = label(x.id); b.setAttribute("aria-label", "Tint " + label(x.id));
      b.style.cssText = `width:44px;height:44px;border-radius:50%;background:${x.tint};border:2px solid ${draft.tint.toLowerCase() === x.tint.toLowerCase() ? "#fff" : "rgba(255,255,255,.2)"};padding:0;cursor:pointer`;
      b.onclick = () => { draft.tint = x.tint; color.value = x.tint; render(); }; sw.append(b);
    }
    color.type = "color"; color.value = draft.tint; color.setAttribute("aria-label", "Custom tint"); color.style.cssText = "width:44px;height:44px;border:0;background:none;padding:0";
    color.oninput = () => { draft.tint = color.value; }; color.onchange = () => render(); sw.append(color); panel.append(tint);

    const b = budget(draft);
    const note = line(`Power ${"▮".repeat(b.power)} ${b.power} · cost points ${b.cost} / ${b.needed} needed ${b.valid ? "✓ ready" : draft.costs.length ? "· pick a heavier cost" : "· pick a cost"}`, "ability-budget");
    note.dataset.valid = String(b.valid);
    const act = document.createElement("div"); act.style.cssText = "display:flex;gap:8px;flex-wrap:wrap"; panel.append(act);
    const ok = button(act, "Confirm starting ability", () => { if (setBuild(draft)) { onConfirm(); render(); } }); ok.dataset.act = "confirm"; ok.disabled = !b.valid;
    body.scrollTop = keep;
  }
  open("Look");
  return { open, reset() { draft = blank(); open("Look"); } };
}
