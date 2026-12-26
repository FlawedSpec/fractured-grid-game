/* Shared HUD helpers for the quest and combat modules: one stylesheet and one action-button cluster.
   Layout contract (phone 412x915, all fixed):
     top-left      existing #world-hud, quest tracker sits directly under it
     top-right     Settings gear, then the HP / energy bars under it
     bottom-left   existing joystick (124px)
     bottom-right  action cluster: Strike (72), Dodge (56), Aegis / special (56), Talk (56)
     centre        toasts (26% down), key hints (desktop only, bottom centre) */
const STYLE_ID = "fg-hudkit-style";
const CSS = `
:root{--fg-edge:max(16px,env(safe-area-inset-left));--fg-bottom:max(20px,env(safe-area-inset-bottom))}
.fg-hud{position:fixed;z-index:7;color:#f1e6ff;font:600 12px/1.25 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.04em;pointer-events:none;user-select:none;-webkit-user-select:none}
.fg-hud[hidden]{display:none!important}
.fg-panel{border:1px solid rgba(221,201,255,.24);border-radius:14px;background:rgba(13,8,21,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 0 22px rgba(130,60,200,.14)}
.fg-tracker{left:var(--fg-edge);top:96px;width:min(250px,calc(100vw - 2*var(--fg-edge) - 170px));padding:10px 12px;display:flex;flex-direction:column;gap:5px}
.fg-tracker .t-kick{font-size:10px;letter-spacing:.14em;color:#48e8ec;text-transform:uppercase}
.fg-tracker .t-title{font-size:13px;color:#fff}
.fg-tracker .t-obj{display:flex;gap:7px;align-items:flex-start;font-weight:500;color:#e2d3f7}
.fg-tracker .t-obj i{flex:0 0 9px;height:9px;margin-top:3px;border-radius:2px;border:1.5px solid #b84cff;transform:rotate(45deg)}
.fg-tracker .t-obj.done{opacity:.55;text-decoration:line-through}
.fg-tracker .t-obj.done i{background:#48e8ec;border-color:#48e8ec}
.fg-tracker .t-obj.now{color:#fff}.fg-tracker .t-obj.now i{background:#b84cff;box-shadow:0 0 8px #b84cff}
.fg-toast-wrap{left:50%;top:26vh;transform:translateX(-50%);width:min(86vw,340px);display:flex;flex-direction:column;align-items:center;gap:8px}
.fg-toast{width:100%;padding:11px 16px;text-align:center;opacity:1;animation:none}
.fg-toast.out{animation:fg-toast-out .5s ease-in both}
.fg-toast .k{display:block;font-size:10px;letter-spacing:.2em;color:#48e8ec;text-transform:uppercase}
.fg-toast .m{display:block;font-size:15px;color:#fff;margin-top:2px}
.fg-toast.big{border-color:rgba(184,76,255,.7);box-shadow:0 0 30px rgba(184,76,255,.35)}
@keyframes fg-toast-in{from{opacity:0;transform:translateY(-10px) scale(.96)}to{opacity:1;transform:none}}
@keyframes fg-toast-out{to{opacity:0;transform:translateY(-8px)}}
.fg-boss{left:50%;top:74px;transform:translateX(-50%);width:min(300px,72vw);padding:8px 12px;text-align:center;z-index:8}.fg-boss b{display:block;font-size:10px;letter-spacing:.16em;color:#fff;margin-bottom:5px}.fg-boss span{display:block;height:8px;border-radius:8px;background:rgba(255,255,255,.14);overflow:hidden}.fg-boss i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#e7f3ff,#8ecfff);box-shadow:0 0 10px #b9eaff}
.fg-bars{right:max(16px,env(safe-area-inset-right));top:76px;width:min(168px,calc(100vw - 2*var(--fg-edge) - 226px));padding:8px 10px;display:flex;flex-direction:column;gap:6px}
.fg-bar{position:relative;height:12px;border-radius:7px;background:rgba(255,255,255,.1);overflow:hidden;border:1px solid rgba(255,255,255,.14)}
.fg-bar b{position:absolute;inset:0 auto 0 0;width:100%;border-radius:6px;transition:width .12s linear}
.fg-bar.hp b{background:linear-gradient(90deg,#ff3f8e,#ff7bb5)}
.fg-bar.hp .lag{background:rgba(255,255,255,.55);transition:width .6s ease .25s}
.fg-bar.en b{background:linear-gradient(90deg,#17b4d4,#48e8ec)}
.fg-bar span{position:absolute;left:6px;top:-1px;font-size:9px;line-height:12px;letter-spacing:.1em;color:#fff;text-shadow:0 1px 2px #000;z-index:2}
.fg-actions{right:max(18px,env(safe-area-inset-right));bottom:var(--fg-bottom);width:176px;height:166px;pointer-events:none;display:none}
.fg-actions.on{display:block}
.fg-btn{position:absolute;display:grid;place-items:center;border-radius:50%;border:1.5px solid rgba(221,201,255,.5);background:rgba(24,14,37,.66);color:#fff;font:700 10px/1 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent;cursor:pointer;padding:0;overflow:hidden}
.fg-btn:active,.fg-btn.press{background:rgba(147,68,208,.8);transform:scale(.94)}
.fg-btn svg{width:46%;height:46%;display:block;margin:0 auto 3px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.fg-btn .lbl{display:block;text-align:center}
.fg-btn.atk{width:72px;height:72px;right:0;bottom:0;border-color:#ff7bb5;box-shadow:0 0 18px rgba(255,63,142,.3)}
.fg-btn.dodge{width:56px;height:56px;right:82px;bottom:0}
.fg-btn.special{width:56px;height:56px;right:6px;bottom:82px;border-color:#b84cff;box-shadow:0 0 18px rgba(184,76,255,.35)}
.fg-btn.talk{width:56px;height:56px;right:88px;bottom:66px;border-color:#48e8ec;box-shadow:0 0 18px rgba(72,232,236,.35)}
.fg-btn.talk[hidden]{display:none}
.fg-btn .cd{position:absolute;inset:0;background:rgba(5,2,10,.7);transform-origin:bottom;transform:scaleY(0);pointer-events:none}
.fg-btn.off{opacity:.5}
.fg-keys{left:50%;bottom:16px;transform:translateX(-50%);padding:7px 14px;border-radius:999px;font-weight:500;font-size:12px;white-space:nowrap;color:rgba(247,243,255,.8)}
.fg-keys kbd{font:700 11px system-ui;padding:1px 6px;border-radius:5px;border:1px solid rgba(221,201,255,.4);background:rgba(255,255,255,.08);color:#fff;margin-right:4px}
.fg-keys span{margin:0 8px}
.fg-talk-prompt{left:50%;bottom:62px;transform:translateX(-50%);padding:8px 14px;border-radius:999px;color:#fff;white-space:nowrap}
.fg-talk-prompt kbd{font:700 11px system-ui;padding:1px 6px;border-radius:5px;border:1px solid #48e8ec;margin-right:6px;color:#48e8ec}
.fg-vignette{inset:0;background:radial-gradient(ellipse at center,transparent 45%,rgba(255,40,110,.55));opacity:0;transition:opacity .35s ease}
.fg-vignette.hit{opacity:1;transition:none}
.fg-down{inset:0;display:none;place-items:center;background:rgba(10,3,16,.62);text-align:center}
.fg-down.on{display:grid}
.fg-down b{display:block;font-size:20px;letter-spacing:.24em;color:#ff7bb5}
.fg-down span{font-weight:500;font-size:12px;opacity:.8}
.fg-dmg{left:0;top:0;font:800 16px system-ui,sans-serif;color:#fff;text-shadow:0 0 6px #b84cff,0 2px 0 #3a1260;will-change:transform,opacity}
.fg-dmg.me{color:#ff7bb5;font-size:22px;text-shadow:0 0 8px #ff2448,0 2px #451024}
.fg-dmg.heavy{font-size:24px;color:#fff2a8;text-shadow:0 0 8px #ff9b39,0 2px #452010}
@media(min-width:700px) and (min-height:600px){.fg-tracker{top:104px}.fg-bars{top:84px}}
/* Night-glass HUD: retain the existing fixed layout and all fill hooks. */
.fg-hud{font:500 13px/1.3 var(--fg-sans);letter-spacing:.025em;color:var(--fg-ink)}
.fg-panel{border:1px solid var(--fg-line);border-radius:8px;background:var(--fg-glass);box-shadow:none;backdrop-filter:blur(7px)}
.fg-tracker{width:min(250px,calc(100vw - 190px));padding:8px 10px;gap:4px;border-left:1px solid var(--fg-accent);max-height:32dvh;overflow:auto}
.fg-tracker .t-kick{color:var(--fg-accent);font-size:10px;letter-spacing:.16em}
.fg-tracker .t-title{font-size:15px;font-weight:600}
.fg-tracker .t-obj{font-size:12px;gap:8px}.fg-tracker .t-obj i{flex-basis:6px;height:6px;border-width:1px;margin-top:5px}.fg-tracker .t-obj.now i{box-shadow:none;background:var(--fg-accent);border-color:var(--fg-accent)}
.fg-bars{top:calc(max(16px,env(safe-area-inset-top)) + 54px);width:min(150px,calc(100vw - 2*var(--fg-edge) - 226px));padding:6px 8px;gap:8px;background:transparent;border:0;backdrop-filter:none}
.fg-bar{height:9px;border-radius:2px;overflow:visible;margin-top:10px;background:rgba(15,10,25,.45)}.fg-bar b{border-radius:1px}.fg-bar span{top:-14px;left:0;font-size:10px;line-height:12px;letter-spacing:.12em}.fg-bar.hp b{background:#d98eae}.fg-bar.en b{background:#8ddddd}
.fg-btn{background:rgba(24,14,37,.35);border-width:1px;font:600 10px var(--fg-sans);box-shadow:none!important}.fg-btn svg{stroke-width:1.4}.fg-btn:active,.fg-btn.press{background:rgba(147,68,208,.45)}
.fg-keys{background:transparent;border:0;backdrop-filter:none;border-radius:0;padding:5px 10px;text-shadow:0 1px 4px #000}.fg-keys kbd{font:600 11px var(--fg-sans);border-radius:3px;background:rgba(13,10,24,.35)}
.fg-toast-wrap{top:42vh;z-index:12;width:min(78vw,320px)}
.fg-toast{border:0;border-radius:0;background:rgba(10,8,18,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-block:1px solid rgba(169,236,235,.45);padding:12px 18px;text-shadow:0 1px 8px #000}
.fg-toast.big{box-shadow:none;border-color:rgba(169,236,235,.65)}
.fg-toast .k{color:var(--fg-accent)}
.fg-toast .m{font:600 24px/1.15 var(--fg-serif);color:#fff}
.fg-vignette{background:radial-gradient(ellipse at center,transparent 55%,rgba(255,40,110,.35))}.fg-down{background:rgba(10,3,16,.45)}.fg-down b{font:600 32px var(--fg-serif)}
@media(pointer:coarse){.fg-keys{display:none!important}}
body:has(.fg-journal:not([hidden])) .fg-bars,
body:has(.fg-journal:not([hidden])) .fg-keys,
body:has(.fg-journal:not([hidden])) .fg-tracker,
body:has(.fg-journal:not([hidden])) #world-hud,
body:has(.fg-journal:not([hidden])) #hud-settings-wrap,
body:has(.fg-journal:not([hidden])) .sb-interact,
body:has(.fg-journal:not([hidden])) #fg-actions,
body:has(.fg-journal:not([hidden])) #joystick{visibility:hidden!important}


`;
export function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}
export function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html != null) node.innerHTML = html;
  return node;
}
export function isTouchDevice() {
  return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
}
/* Single shared cluster so quest "Talk" and combat buttons never collide. */
export function getActionCluster() {
  let node = document.getElementById("fg-actions");
  if (!node) {
    node = el("div", "fg-hud fg-actions");
    node.id = "fg-actions";
    document.body.appendChild(node);
  }
  return node;
}
export const ICONS = {
  strike: '<svg viewBox="0 0 24 24"><path d="M4 18C9 18 15 13 19 5"/><path d="M8 20c5 0 10-4 13-11" opacity=".6"/></svg>',
  dodge: '<svg viewBox="0 0 24 24"><path d="M5 12h12"/><path d="M12 6l6 6-6 6"/><path d="M3 7v10" opacity=".6"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M12 8v8M8.5 10.5v3" opacity=".6"/></svg>',
  glitch: '<svg viewBox="0 0 24 24"><path d="M4 8h9M8 12h12M4 16h9"/><path d="M17 6l3 3-3 3" opacity=".6"/></svg>',
  talk: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H11l-4 4v-4H4z"/></svg>'
};
/* Pointer-safe press button (works with multi-touch next to the joystick). */
export function makeButton(parent, { cls, label, icon, onPress, ariaLabel }) {
  const btn = el("button", "fg-btn " + cls, (icon ? ICONS[icon] || "" : "") + `<span class="lbl">${label}</span><span class="cd"></span>`);
  btn.type = "button";
  btn.setAttribute("aria-label", ariaLabel || label);
  const down = (event) => {
    event.preventDefault();
    event.stopPropagation();
    btn.classList.add("press");
    onPress();
  };
  const up = () => btn.classList.remove("press");
  btn.addEventListener("pointerdown", down);
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointercancel", up);
  btn.addEventListener("pointerleave", up);
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  parent.appendChild(btn);
  return btn;
}

/* Quest journal: injected without modifying the document shell. */
const journalStyle=document.createElement('style');
journalStyle.textContent=`
.fg-journal{position:fixed;inset:0;z-index:30;background:rgba(8,6,17,.55);backdrop-filter:blur(12px);display:grid;place-items:center;pointer-events:auto;padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));box-sizing:border-box}
.fg-journal[hidden]{display:none!important}.fg-journal-panel{width:min(100%,1000px);max-height:100%;overflow:auto;padding:clamp(16px,4vw,40px);background:rgba(13,10,24,.48);border-radius:8px;box-sizing:border-box}
.fg-journal-head{display:flex;justify-content:space-between;align-items:center;gap:12px}.fg-journal-head h2{font:600 40px/1 var(--fg-serif);margin:0;color:var(--fg-ink)}
.fg-journal-panel button,.fg-log{min-height:44px;min-width:44px;color:var(--fg-ink);background:transparent;border:1px solid var(--fg-line);border-radius:6px;padding:8px 12px;cursor:pointer;pointer-events:auto;font:500 14px var(--fg-sans)}
.fg-journal-tabs{display:flex;gap:6px;margin:20px 0;border-bottom:1px solid var(--fg-line);padding-bottom:8px}.fg-journal-tabs button{flex:1;border-color:transparent}.fg-journal-tabs button[aria-selected=true]{border-bottom-color:var(--fg-accent);color:var(--fg-accent)}
.fg-journal-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.65fr);gap:24px}.fg-journal-row{display:block;width:100%;text-align:left;margin:0 0 6px}.fg-journal-row:hover,.fg-journal-row:focus-visible,.fg-journal-row[aria-current=true]{border-color:var(--fg-accent);background:rgba(169,236,235,.08)}.fg-journal-row small{display:block;color:#c5b9d9}.fg-journal-detail{border-left:1px solid var(--fg-line);padding-left:24px;font-size:15px;line-height:1.5}.fg-journal-detail h3{font:600 30px/1.1 var(--fg-serif);margin:0 0 12px}.fg-journal-detail li{margin:8px 0}.fg-journal-detail .done{color:#a9eceb}.fg-journal-detail .now{color:#fff}.fg-journal-detail h4{color:var(--fg-accent);font-weight:500;letter-spacing:.12em;text-transform:uppercase}
.fg-log{align-self:flex-start;position:relative;z-index:8;font-size:12px;border-color:transparent;border-bottom-color:var(--fg-line);padding:0 10px}.fg-log:hover{color:var(--fg-accent)}.fg-tracker{pointer-events:auto}.story-busy .fg-log{visibility:hidden}
@media(max-width:699px){
.fg-journal-body{grid-template-columns:1fr;gap:14px}.fg-journal-detail{border-left:0;border-top:1px solid var(--fg-line);padding:16px 0 0}.fg-journal-head h2{font-size:32px}.fg-journal-tabs{margin:12px 0}.fg-journal-list{max-height:30dvh;overflow:auto;padding-bottom:4px;-webkit-mask-image:linear-gradient(#000 85%,transparent)}
.fg-bars{top:calc(max(10px,env(safe-area-inset-top)) + 44px);right:max(10px,env(safe-area-inset-right));width:min(116px,calc(100vw - 220px));padding:2px 4px;gap:3px;}.fg-bar{height:7px;margin-top:8px;}.fg-bar span{top:-12px;font-size:9px;}.fg-tracker{top:calc(max(10px,env(safe-area-inset-top)) + 62px);left:max(10px,env(safe-area-inset-left));width:min(196px,calc(100vw - 150px));padding:6px 8px;gap:2px;}.fg-tracker .t-title{font-size:12.5px;line-height:1.2;}.fg-tracker .t-obj{font-size:11px;line-height:1.2;}.fg-tracker .fg-log{font-size:11px;padding:0 8px;}
}
`;
document.head.append(journalStyle);

const abilityStyle=document.createElement('style');abilityStyle.textContent=`.fg-actions .ability-lock{position:absolute;width:48px;height:48px;opacity:.62;pointer-events:auto;cursor:pointer}.fg-actions .ability-slot{position:absolute;width:48px;height:48px;opacity:1;pointer-events:auto;cursor:pointer}.fg-actions .a2{right:0;bottom:166px}.fg-actions .a3{right:54px;bottom:151px}.ability-glitch{display:none;position:fixed;inset:0;pointer-events:none;z-index:19;background:repeating-linear-gradient(0deg,transparent 0 5px,#a000ff22 6px 8px);box-shadow:inset 5px 0 #ff004455,inset -5px 0 #00ffff55}.ability-glitch.on{display:block}.fg-btn .ab-badge{position:absolute;left:50%;top:-16px;transform:translateX(-50%);font:700 11px monospace;color:#fff;background:rgba(5,2,10,.8);border-radius:8px;padding:1px 6px;white-space:nowrap;pointer-events:none}`;document.head.append(abilityStyle);
