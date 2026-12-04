/* Shared HUD helpers for the quest and combat modules: one stylesheet and one action-button cluster.
   Layout contract (phone 412x915, all fixed):
     top-left      existing #world-hud, quest tracker sits directly under it
     top-right     existing Back button, then the HP / energy bars under it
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
.fg-toast{width:100%;padding:11px 16px;text-align:center;animation:fg-toast-in .35s ease-out both}
.fg-toast.out{animation:fg-toast-out .5s ease-in both}
.fg-toast .k{display:block;font-size:10px;letter-spacing:.2em;color:#48e8ec;text-transform:uppercase}
.fg-toast .m{display:block;font-size:15px;color:#fff;margin-top:2px}
.fg-toast.big{border-color:rgba(184,76,255,.7);box-shadow:0 0 30px rgba(184,76,255,.35)}
@keyframes fg-toast-in{from{opacity:0;transform:translateY(-10px) scale(.96)}to{opacity:1;transform:none}}
@keyframes fg-toast-out{to{opacity:0;transform:translateY(-8px)}}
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
.fg-dmg.me{color:#ff7bb5}
@media(min-width:700px) and (min-height:600px){.fg-tracker{top:104px}.fg-bars{top:84px}}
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
journalStyle.textContent=`.fg-journal{position:fixed;inset:0;z-index:30;background:#10091cbb;display:grid;place-items:center;pointer-events:auto;padding:16px;box-sizing:border-box}.fg-journal[hidden]{display:none!important}.fg-journal-panel{position:relative;width:min(620px,100%);max-height:85dvh;overflow:auto;padding:16px;box-sizing:border-box}.fg-journal-panel h2{font-size:16px;color:#48e8ec}.fg-journal-panel button,.fg-log{min-height:44px;color:#fff;background:#35234d;border:1px solid #9470c0;border-radius:8px;padding:8px;cursor:pointer;pointer-events:auto}.fg-journal-row{display:block;width:100%;text-align:left;margin:6px 0}.fg-journal-row:disabled{opacity:.8;cursor:default}.fg-log{align-self:flex-start;min-width:44px;position:relative;z-index:8;pointer-events:auto}.fg-tracker{pointer-events:auto}.story-busy .fg-log{visibility:hidden}`;
document.head.append(journalStyle);
