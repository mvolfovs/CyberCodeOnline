// Clavier (positions physiques : AZERTY et QWERTY), manette, tactile. +tangage = cabrer, +roulis = droite.
export class Input {
  constructor(el) {
    this.k = new Set(); this.c = { pitch: 0, roll: 0, yaw: 0, ab: false, brake: false, dt: 0 }; this.on = {}; this.touch = { x: 0, y: 0, thr: null, ab: false, brake: false }; this.s = { p: 0, r: 0, y: 0 }; this.inv = false; this.live = false;
    const map = { KeyG: 'gear', KeyF: 'flaps', KeyC: 'cam', KeyR: 'reset', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyT: 'assist' };
    addEventListener('keydown', e => { if (!this.live || e.ctrlKey && e.code !== 'ControlLeft' || e.metaKey) return; if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); if (!e.repeat && map[e.code]) this.on[map[e.code]]?.(); this.k.add(e.code); });
    addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
    if (!matchMedia('(pointer:coarse)').matches && !('ontouchstart' in window)) { document.body.classList.add('desk'); }
    const st = el.querySelector('#stick'), kn = st.firstElementChild, zone = el.querySelector('#zone'); let id = null, ox = 0, oy = 0;
    zone.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id); const r = zone.getBoundingClientRect(); ox = e.clientX; oy = e.clientY; st.style.left = ox - r.left + 'px'; st.style.top = oy - r.top + 'px'; st.classList.add('on'); e.preventDefault(); });
    zone.addEventListener('pointermove', e => { if (e.pointerId !== id) return; let x = (e.clientX - ox) / 62, y = (e.clientY - oy) / 62; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.touch.x = x; this.touch.y = y; kn.style.transform = `translate(${x * 46}px,${y * 46}px)`; });
    const end = e => { if (e.pointerId !== id) return; id = null; this.touch.x = this.touch.y = 0; kn.style.transform = ''; st.classList.remove('on'); st.style.left = st.style.top = ''; }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    const th = el.querySelector('#thr'), set = e => { const r = th.getBoundingClientRect(); this.touch.thr = Math.min(1, Math.max(0, 1 - (e.clientY - r.top - 14) / (r.height - 28))); }; th.addEventListener('pointerdown', e => { th.setPointerCapture(e.pointerId); set(e); e.preventDefault(); }); th.addEventListener('pointermove', e => { if (th.hasPointerCapture(e.pointerId)) set(e); });
    el.querySelectorAll('[data-hold]').forEach(b => { const n = b.dataset.hold; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); this.touch[n] = true; b.classList.add('on'); e.preventDefault(); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { this.touch[n] = false; b.classList.remove('on'); }); });
    el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => { this.on[b.dataset.act]?.(); b.blur(); }));
    this.pb = [];
  }
  poll(dt, F) {
    const k = this.k, ax = (a, b) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0), t = this.touch; let p = ax('ArrowDown', 'ArrowUp'), r = ax('ArrowRight', 'ArrowLeft'), y = ax('KeyD', 'KeyA'), th = ax('KeyW', 'KeyS'), ab = k.has('ShiftLeft') || k.has('ShiftRight') || t.ab, br = k.has('Space') || t.brake;
    const cv = v => Math.sign(v) * Math.abs(v) ** 1.6; let ap = cv(t.y), ar = cv(t.x), ay = 0;
    const g = [...(navigator.getGamepads?.() || [])].find(q => q?.connected && q.axes.length > 1);
    if (g) { const d = v => Math.abs(v) < .1 ? 0 : cv(v), b = i => g.buttons[i]?.value || 0; ar += d(g.axes[0]); ap += d(g.axes[1]); ay += b(5) - b(4); th += b(7) - b(6); ab ||= b(0) > .5; br ||= b(1) > .5; [['cam', 3], ['gear', 2], ['flaps', 12], ['pause', 9], ['reset', 8]].forEach(([n, i]) => { if (b(i) > .5 && !this.pb[i] && this.live) this.on[n]?.(); this.pb[i] = b(i) > .5; }); }
    const S = this.s, e = (a, b, q) => a + (b - a) * Math.min(1, dt * (b === 0 ? 9 : q)); S.p = e(S.p, p, 4.5); S.r = e(S.r, r, 5.5); S.y = e(S.y, y, 5);
    const cl = v => Math.max(-1, Math.min(1, v)), c = this.c; c.pitch = cl(S.p + ap) * (this.inv ? -1 : 1); c.roll = cl(S.r + ar); c.yaw = cl(S.y + ay); c.ab = ab; c.brake = br;
    if (th) { F.thr = Math.max(0, Math.min(1, F.thr + th * dt * .65)); t.thr = null; } else if (t.thr !== null) F.thr = t.thr; if (ab && F.thr < 1) { F.thr = Math.min(1, F.thr + dt * 1.2); t.thr = null; }
    return c;
  }
}
