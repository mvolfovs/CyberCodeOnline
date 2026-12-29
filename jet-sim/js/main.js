import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { U } from './glsl.js';
import { height, clamp, smooth } from './noise.js';
import { run } from './jobs.js';
import { Sky } from './sky.js';
import { Terrain } from './terrain.js';
import { Trees } from './trees.js';
import { Ocean } from './ocean.js';
import { Post } from './post.js';
import { buildJet } from './jet.js';
import { Flight } from './physics.js';
import { FX } from './fx.js';
import { Race } from './race.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { runwayTexture, airfield } from './airfield.js';

const $ = s => document.querySelector(s), store = { get(k, d) { try { return JSON.parse(localStorage.getItem('tramontane.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('tramontane.' + k, JSON.stringify(v)); } catch { } } };
const mobile = matchMedia('(pointer:coarse)').matches;
const TIERS = {
  basse: { pr: .8, samples: 0, grid: 32, leaf: 512, shadow: 1024, cascades: 2, cloudSteps: 26, cloudLight: 3, cloudScale: .34, reflSize: 0, blur: false, pom: false, treeR: 2200, treeDensity: .5, nearTrees: 120, treeCap: 120, oceanA: 128, oceanR: 110 },
  moyenne: { pr: 1.1, samples: 2, grid: 32, leaf: 256, shadow: 1024, cascades: 3, cloudSteps: 40, cloudLight: 4, cloudScale: .4, reflSize: 384, blur: true, pom: false, treeR: 3200, treeDensity: .8, nearTrees: 220, treeCap: 320, oceanA: 192, oceanR: 160 },
  haute: { pr: 1.75, samples: 4, grid: 64, leaf: 512, shadow: 2048, cascades: 3, cloudSteps: 64, cloudLight: 5, cloudScale: .5, reflSize: 768, blur: true, pom: true, treeR: 4400, treeDensity: 1, nearTrees: 330, treeCap: 700, oceanA: 288, oceanR: 230 },
};
const TIMES = { matin: { e: 17, a: 168, exp: .74, n: .15, cov: .5 }, midi: { e: 52, a: 135, exp: .56, n: 0, cov: .42 }, soir: { e: 5.5, a: -52, exp: 1.05, n: 1, cov: .56 } };
const set = Object.assign({ q: mobile ? 'moyenne' : 'haute', time: 'matin', assist: true, inv: false }, store.get('set', {})); if (!TIERS[set.q]) set.q = 'moyenne'; if (!TIMES[set.time]) set.time = 'matin';
const test = window.__test || {}; const Q = { ...TIERS[set.q], ...test.Q };

async function boot() {
  const bar = $('#bar i'), say = $('#say'), step = async (p, t) => { bar.style.width = p + '%'; say.textContent = t; await new Promise(r => setTimeout(r, 16)); };
  await step(5, 'Initialisation du rendu'); try { await Promise.race([document.fonts.load('700 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 1500))]); } catch { }
  const canvas = $('#gl'), r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false; r.setPixelRatio(1);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, .9, 90000); cam.layers.enable(1); cam.position.set(14, 20, 1395);
  await step(14, 'Synthèse des textures et des nuages');
  const [t2, t3] = await Promise.all([run('tex2', { R: 512 }), run('tex3', { R: 64 })]);
  const dt = d => { const t = new THREE.DataTexture(d, 512, 512); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  U.uNoise.value = dt(t2.a); U.uDetail.value = dt(t2.b); const n3 = new THREE.Data3DTexture(t3.d, 64, 64, 64); n3.format = THREE.RGFormat; n3.wrapS = n3.wrapT = n3.wrapR = THREE.RepeatWrapping; n3.minFilter = n3.magFilter = THREE.LinearFilter; n3.unpackAlignment = 1; n3.needsUpdate = true; U.uN3.value = n3;
  const sky = new Sky(r, scene); let tod = TIMES[set.time]; sky.set(tod.e, tod.a);
  const csm = new CSM({ parent: scene, camera: cam, cascades: Q.cascades, maxFar: 1100, mode: 'custom', customSplitsCallback: (n, near, far, out) => { (n === 2 ? [.09, 1] : [.05, .24, 1]).forEach(v => out.push(v)); }, shadowMapSize: Q.shadow, lightDirection: U.uSunDir.value.clone().negate(), lightIntensity: 1, lightNear: 1, lightFar: 3500, lightMargin: 500 });
  csm.lights.forEach((l, i) => { l.shadow.bias = -.00012 * (i + 1); l.shadow.normalBias = [.03, .12, .5][i]; });
  const sunLight = () => { const c = U.uSunCol.value, m = Math.max(c.x, c.y, c.z) || 1; csm.lights.forEach(l => { l.color.setRGB(c.x / m, c.y / m, c.z / m); l.intensity = m; }); csm.lightDirection.copy(U.uSunDir.value).negate(); }; sunLight();
  await step(32, 'Assemblage de l’appareil'); const jet = buildJet(csm, 1); jet.matrixAutoUpdate = true; scene.add(jet); const fx = new FX(scene, csm); jet.add(fx.vap);
  await step(46, 'Construction de l’aérodrome'); const air = airfield(scene, csm); air.setNight(tod.n);
  const terrain = new Terrain(scene, Q, csm, runwayTexture()), trees = new Trees(r, scene, Q, csm), ocean = new Ocean(r, scene, Q), post = new Post(r, Q), F = new Flight(), snd = new Sound(), input = new Input(document), hud = new Hud($('#hud'));
  await step(60, 'Tracé du circuit'); const race = new Race(scene, c => buildJet(csm, .34, c), fx);
  const tips = [-1, 1].map(() => { const b = fx.ribbon(90, [1, 1, 1], .1, 1.5); b.step = 5; b.spread = 1.6; return b; });
  ocean.onmap = () => hud.bake(ocean);
  await step(72, 'Génération du relief'); await ocean.updateMap(new THREE.Vector3(3500, 0, -500), true);

  // --- état du jeu
  let mode = 'menu', view = 0, paused = false, mute = false, frame = 0, last = performance.now(), msgT = 0, dead = 0, cut = true, scale = 1, slow = 0, fast = 0, ema = 16, shake = 0, gF = 0, start = 'runway', landed = false, W = 0, H = 0; const prevP = new THREE.Vector3(), cq = new THREE.Quaternion(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), cp = new THREE.Vector3();
  const msg = (t, s = '', d = 2.6) => { $('#msg b').textContent = t; $('#msg span').textContent = s; $('#msg').classList.add('on'); msgT = d; };
  const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
  const resize = () => { W = innerWidth; H = innerHeight; const pr = test.pr || Math.min(devicePixelRatio || 1, Q.pr) * scale, w = Math.max(2, Math.round(W * pr)), h = Math.max(2, Math.round(H * pr)); r.setSize(w, h, false); post.size(w, h); hud.size(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); csm.updateFrustums(); cut = true; };
  addEventListener('resize', resize); resize();
  const ui = m => { mode = m; document.body.dataset.mode = m; input.live = m === 'fly'; input.k.clear(); };
  const spawn = s => { F.reset(s === 'runway' ? 'runway' : 'air', s); fx.clear(); jet.visible = true; dead = 0; cut = true; input.touch.thr = s === 'runway' ? 0 : null; cq.copy(F.q); landed = false; gF = 0; };
  const fly = kind => { snd.start(); paused = false; race.stop(); document.body.classList.toggle('racing', kind === 'race'); start = kind; if (kind === 'race') { spawn(race.start()); msg('3', 'Suivez les portes orange'); } else { spawn('runway'); msg('Vol libre', input.touch && mobile ? 'Gaz à fond, puis tirez le manche vers 150 kt' : 'Z : gaz · Maj : postcombustion · ↓ : cabrer vers 150 kt', 5); } ui('fly'); };
  const menu = () => { race.stop(); fx.clear(); F.reset('runway'); jet.visible = true; dead = 0; paused = false; cut = true; view = 0; ui('menu'); best(); };
  const best = () => { const b = store.get('best', null); $('#best').textContent = b ? `Meilleur temps : ${fmt(b)}` : `Le tour de l’île, ${race.g.length} portes, trois rivaux`; }; best();
  const pause = p => { if (mode !== 'fly' && mode !== 'pause') return; paused = p; ui(p ? 'pause' : 'fly'); };
  Object.assign(input.on, { gear: () => { if (F.ground) return msg('Train verrouillé au sol', '', 1.4); F.gearT = F.gearT ? 0 : 1; snd.burst(1.6, 300, .12); }, flaps: () => { F.flapT = F.flapT ? 0 : 1; }, cam: () => { view = (view + 1) % 4; cut = true; }, reset: () => again(), pause: () => pause(true), mute: () => { mute = !mute; msg(mute ? 'Son coupé' : 'Son activé', '', 1.2); }, assist: () => { set.assist = !set.assist; store.set('set', set); sync(); msg(set.assist ? 'Assistance active' : 'Pilotage direct', '', 1.4); } });
  const again = () => { if (race.on && !race.done) spawn(race.respawn()); else fly(start); };
  addEventListener('keydown', e => { if (mode === 'pause' && !e.repeat && /^(KeyP|Escape)$/.test(e.code) && !input.k.has(e.code)) pause(false); /* k contient la touche si cet appui vient d'ouvrir la pause */  });
  $('#go-race').onclick = () => fly('race'); $('#go-free').onclick = () => fly('free'); $('#resume').onclick = () => pause(false); $('#quit').onclick = menu; $('#end-menu').onclick = menu; $('#end-again').onclick = () => fly('race'); $('#pause-reset').onclick = () => { pause(false); again(); };
  const sync = () => { document.querySelectorAll('[data-set]').forEach(b => { const [k, x] = b.dataset.set.split(':'); b.setAttribute('aria-pressed', String(set[k]) === x); }); input.inv = set.inv; };
  document.querySelectorAll('[data-set]').forEach(b => b.onclick = () => { const [k, x] = b.dataset.set.split(':'); const n = x === 'true' ? true : x === 'false' ? false : x; if (set[k] === n) return; set[k] = n; store.set('set', set); sync(); if (k === 'q') { say.textContent = 'Changement de qualité'; $('#load').classList.remove('off'); setTimeout(() => location.reload(), 60); } if (k === 'time') { tod = TIMES[n]; sky.set(tod.e, tod.a); sunLight(); terrain.rebake(); trees.ver = (trees.ver || 0) + 1; air.setNight(tod.n); cut = true; } }); sync();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'fly') pause(true); snd.set({ mute: true, eng: 0, ias: 0, ab: 0, g: 0 }); } last = performance.now(); });
  const ev = {
    count: n => { if (n > 0 && n < 4) { msg(String(n), '', 1); snd.tone(440, .2, .2); } else if (n === 0) { msg('Partez !', '', 1.2); snd.tone(880, .6, .22); } },
    gate: n => snd.chime(n), miss: () => { msg('Porte manquée', '+3 s de pénalité', 1.8); snd.tone(180, .5, .2, 'sawtooth'); }, lap: n => msg(`Tour ${n}`, fmt(race.time), 2.2),
    finish: (pl, t) => { const b = store.get('best', null), rec = !b || t < b; if (rec) store.set('best', t); $('#end-t').textContent = ['Victoire', 'Deuxième', 'Troisième', 'Quatrième'][pl - 1]; $('#end-s').textContent = `${fmt(t)}${rec ? ', nouveau record' : `, record à ${fmt(b)}`}`; snd.chime(5); setTimeout(() => { if (race.done && mode === 'fly') ui('end'); }, 1800); },
  };

  // --- caméras : poursuite, cockpit, extérieure rapprochée, tour de contrôle
  function camera(dt, t) {
    let fov = 55; const p = F.p;
    if (mode === 'menu') { const a = t * .045 + .55, wide = W / H; v.set(Math.sin(a) * 15.5, 2.3 + Math.sin(t * .11) * .9, -Math.cos(a) * 15.5).multiplyScalar(wide < 1 ? 1.45 : 1).add(p); v.y = Math.max(v.y, 17.6); cam.position.copy(v); cam.up.set(0, 1, 0); v2.copy(p); v2.y += wide < 1 ? -2.2 : .1; cam.lookAt(v2); if (wide > 1.1) cam.rotateY(.2); fov = 46; jet.userData.cock.visible = true; }
    else if (F.crashed) { v.copy(p); v.y = Math.max(v.y, height(p.x, p.z), 0) + 3; cam.position.lerp(v2.copy(cp), 1 - Math.exp(-dt * 2)); cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z) + 5, 5); cam.up.set(0, 1, 0); cam.lookAt(v); }
    else {
      const ck = view === 1; jet.userData.cock.visible = !ck; if (cut) cq.copy(F.q); cq.slerp(F.q, 1 - Math.exp(-dt * (ck ? 60 : 5.2)));
      if (view === 3) { cam.position.set(186, 52, 556); cam.up.set(0, 1, 0); cam.lookAt(p); fov = clamp(2 * Math.atan(26 / cam.position.distanceTo(p)) * 57.3, 4, 60); }
      else if (view === 2) { v.set(6.5, 1.6, -7.5).applyQuaternion(F.q).add(p); cam.position.copy(v); cam.up.set(0, 1, 0).applyQuaternion(cq); cam.lookAt(v2.set(0, .2, 2.5).applyQuaternion(F.q).add(p)); fov = 62; }
      else if (ck) { cam.position.copy(v.set(0, 1.06, -4.3).applyQuaternion(F.q).add(p)); cam.quaternion.copy(F.q); fov = 68; }
      else { const s = smooth(60, 340, F.speed), b = W / H < 1 ? 1.5 : 1; v.set(0, 4.1, (17.5 + s * 3 + F.ab * 1.6) * b).applyQuaternion(cq).add(p); cam.position.copy(v); cam.quaternion.copy(cq); cam.rotateX(-.09); fov = 54 + s * 15 + F.ab * 3; }
      shake = Math.max(shake * Math.exp(-dt * 5), (F.stall || 0) * .5 + smooth(6, 9, F.nz) * .35 + F.ab * .12 + smooth(.93, .99, F.mach) * smooth(1.06, 1, F.mach) * .4 + (F.ground ? smooth(5, 70, F.speed) * .22 : 0));
      const k = shake * (ck ? .006 : .0045); cam.rotateX(Math.sin(t * 71) * k); cam.rotateY(Math.sin(t * 83 + 1) * k); 
      if (view !== 1) { const g = Math.max(height(cam.position.x, cam.position.z), 0) + 1.6; if (cam.position.y < g) cam.position.y = g; }
    }
    if (Math.abs(cam.fov - fov) > .02) { cam.fov = cut ? fov : cam.fov + (fov - cam.fov) * (1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  const local = (x, y, z) => v.set(x, y, z).applyQuaternion(F.q).add(F.p);
  function effects(dt) {
    const hum = smooth(3200, 400, F.p.y), gl = smooth(3.2, 7.5, Math.abs(F.nz)) * smooth(70, 150, F.speed), ts = smooth(.93, .985, F.mach || 0) * smooth(1.05, 1.0, F.mach || 0);
    tips.forEach((b, i) => fx.push(b, local(i ? 5.66 : -5.66, .02, 5), F.crashed ? 0 : clamp(gl * 1.3, 0, .85) * (.4 + .6 * hum)));
    const vu = fx.vap.material.uniforms, I = Math.max(ts * 1.1, gl * hum * .85); fx.vap.visible = I > .02 && !F.crashed; if (fx.vap.visible) { vu.uI.value = I; vu.uCone.value += ((ts > gl * hum ? 1 : 0) - vu.uCone.value) * Math.min(1, dt * 4); fx.vap.updateWorldMatrix(true, false); vu.uInv.value.copy(fx.vap.matrixWorld).invert(); }
    fx.dust.material.uniforms.uV.value.copy(F.v); fx.dust.material.uniforms.uK.value = view === 3 || F.crashed ? 0 : smooth(50, 260, F.speed) * .24;
    if (F.crashed) { if (dead < 6 && F.p.y > .5 && Math.random() < dt * 22) fx.emit({ p: v.copy(F.p), v: v2.set((Math.random() - .5) * 3, 9, (Math.random() - .5) * 3), life: 5, s: 3, gs: 4, c: [.05, .05, .055], a: .45, drag: .1 }); return; }
    const h = height(F.p.x, F.p.z), agl = F.p.y - Math.max(h, 0);
    if (!F.ground && agl < 32 && F.speed > 90) { const n = dt * 90 * (1 - agl / 32); if (Math.random() < n) { local((Math.random() - .5) * 7, 0, 12); v.y = Math.max(h, 0) + .5; fx.emit({ p: v, v: v2.set((Math.random() - .5) * 12, 5 + Math.random() * 7, (Math.random() - .5) * 12), life: 1.3 + Math.random(), s: 1.6, gs: 7, c: h < 0 ? [.85, .9, .95] : [.5, .42, .3], a: .3, drag: 1.2, g: h < 0 ? -5 : 0 }); } }
    if (F.touch) { F.touch = 0; shake = .8; snd.burst(.5, 1600, .5); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) fx.emit({ p: local(s * 1.5, -2, 1.5), v: v2.copy(F.v).multiplyScalar(.25 + Math.random() * .2).add(cp.set(Math.random() - .5, Math.random() * 1.5, Math.random() - .5).multiplyScalar(3)), life: 1 + Math.random(), s: .6, gs: 3.4, c: [.75, .75, .75], a: .35, drag: 1.5 }); if (start === 'free' && !landed && F.sink) { landed = true; msg(F.sink < 1.6 ? 'Atterrissage parfait' : F.sink < 3.5 ? 'Bel atterrissage' : 'Atterrissage dur', `${F.sink.toFixed(1)} m/s à l’impact`, 3); } }
    if (F.ground && (F.slip > 3 || (input.c.brake && F.speed > 25)) && Math.random() < dt * 30) for (const s of [-1, 1]) fx.emit({ p: local(s * 1.5, -2, 1.5), v: v2.set(0, 1, 0), life: 1.2, s: .4, gs: 2.6, c: [.7, .7, .7], a: .2 });
    if (!F.ground && agl > 40) landed = false;
  }
  function tick(now) {
    requestAnimationFrame(tick); let dt = Math.min(.1, (now - last) / 1000); last = now; if (test.dt) dt = test.dt; if (paused) { if (mode === 'pause') snd.set({ mute: true, eng: 0, ias: 0, ab: 0, g: 0 }); return; }
    frame++; if (!test.dt && !document.hidden) { ema += (dt * 1000 - ema) * .04; if (ema > 24) { slow += dt; fast = 0; } else if (ema < 17.6) { fast += dt; slow = 0; } else slow = fast = 0; if (slow > 1.6 && scale > .5) { scale = Math.max(.5, scale * .86); slow = 0; resize(); } else if (fast > 12 && scale < 1) { scale = Math.min(1, scale * 1.1); fast = 0; resize(); } }
    U.uTime.value += dt; U.uCover.value = tod.cov; const t = U.uTime.value, c = input.poll(dt, F); prevP.copy(F.p);
    if (test.ctl) Object.assign(c, test.ctl(F, c) || {});
    if (mode === 'fly' || mode === 'end') {
      if (!F.crashed) {
        const pm = F.mach || 0; if (race.on && race.count > 0) { const s = race.spawn(race.s0 - race.count * 215); F.p.copy(s.p); F.q.copy(s.q); F.v.set(0, 0, -215).applyQuaternion(s.q); F.w.set(0, 0, 0); F.sub(1e-4, { pitch: 0, roll: 0, yaw: 0 }, true); F.crashed = false; for (const x of race.riv) x.s = race.s0 + 90 + x.i * 55 - race.count * 215; }
        else F.step(dt, c, set.assist); if (pm < 1 && F.mach >= 1 && t - (F.boom || -9) > 5) { F.boom = t; shake = 1; snd.burst(1.4, 500, .9); msg('Mach 1', '', 1.6); }
        if (F.crashed) { fx.explode(F.p, F.v, height(F.p.x, F.p.z) < 0); jet.visible = false; snd.burst(3, 1400, 1.3); dead = 0; cp.set(0, 14, 44).applyQuaternion(cq).add(F.p); cp.y = Math.max(cp.y, F.p.y + 9); msg(F.why, race.on ? 'Retour à la dernière porte' : 'Retour en piste', 3); }
      } else { dead += dt; if (dead > 3.4) { spawn(race.on ? race.respawn() : 'runway'); } }
      race.update(dt, F, prevP, ev);
    }
    jet.position.copy(F.p); jet.quaternion.copy(F.q); jet.updateMatrixWorld();
    if (mode === 'menu') { F.gear = 1; }
    jet.userData.set({ pitch: c.pitch, roll: c.roll, yaw: c.yaw, flap: F.flap, brake: F.ground ? 0 : F.brake, gear: F.gear, spin: F.ground ? F.speed * dt / .42 : 0, thr: F.eng, ab: F.ab });
    camera(dt, t); effects(dt); fx.update(dt, cam.position);
    gF += (smooth(6.5, 9.6, F.nz) - gF) * Math.min(1, dt * (F.nz > 7 ? .55 : 1.4));
    U.uCam.value.copy(cam.position); (U.uSunV ||= { value: new THREE.Vector3() }).value.copy(U.uSunDir.value).transformDirection(cam.matrixWorldInverse);
    terrain.update(cam.position); if (terrain.error) throw terrain.error; trees.update(cam.position, frame); ocean.updateMap(cam.position);
    csm.update(); r.info.reset(); ocean.render(cam); const night = tod.exp;
    post.fin.u.uExp.value = night; const alive = jet.visible && mode !== 'end';
    post.render(scene, cam, { jet: jet.matrixWorld, cut, blur: view === 3 || mode === 'menu' ? .25 : .55, heat: jet.visible ? clamp(F.eng * .5 + F.ab * .7, 0, 1) * (view === 1 ? 0 : 1) : 0, g: gF, flare: .8 }); cut = false;
    const agl = F.p.y - Math.max(height(F.p.x, F.p.z), 0) - 2, fall = -F.v.y, pull = !F.ground && !F.crashed && mode === 'fly' && fall > 8 && agl / fall < 3.2 && !(F.gear > .5 && fall < 14) || (!F.ground && ahead() && mode === 'fly' && !F.crashed);
    const warn = F.stall > .5 ? 'Décrochage' : pull ? 'Tirez !' : '';
    hud.draw(F, cam, race, { hide: mode !== 'fly' || F.crashed, cockpit: view === 1, agl, assist: set.assist, warn, desk: document.body.classList.contains('desk'), safe: 0 });
    snd.set({ eng: F.crashed ? 0 : mode === 'menu' ? .12 : F.eng, ab: F.crashed ? 0 : F.ab, ias: F.crashed ? 0 : F.ias || 0, g: F.nz, ground: F.ground, cockpit: view === 1, mute, warn: !!warn && !F.crashed });
    if (msgT > 0 && (msgT -= dt) <= 0) $('#msg').classList.remove('on');
    if (frame % 6 === 0) { if (race.on) { $('#pos').textContent = `${race.place(F.p)}/4`; $('#lap').textContent = `Porte ${Math.min(race.passed, race.g.length)}/${race.g.length}`; $('#time').textContent = fmt(race.time); } const th = $('#thr'); th.style.setProperty('--t', F.thr); th.classList.toggle('hot', F.ab > .2); }
  }
  let ah = false; const ahead = () => { if (frame % 5) return ah; ah = false; if (F.speed < 60 || (F.gear > .5 && Math.abs(F.p.x) < 1200)) return false; for (let i = 1; i < 6; i++) { v.copy(F.p).addScaledVector(F.v, i * .5); if (v.y < height(v.x, v.z, 6)) return ah = true; } return false; };

  // premier affichage : attendre que le relief proche soit construit
  camera(.016, 0); U.uCam.value.copy(cam.position); const t0 = performance.now();
  while (performance.now() - t0 < 25000) { terrain.update(cam.position); if (terrain.error) throw terrain.error; if (terrain.leaves.length > 60 && terrain.leaves.some(n => n.s <= terrain.leaf * 2)) break; bar.style.width = 72 + Math.min(24, terrain.leaves.length / 3) + '%'; await new Promise(r => setTimeout(r, 40)); }
  await step(98, 'Compilation des shaders'); window.game = { F, race, fly, menu, terrain, trees, r, set, cam, input, post, U, view: n => { view = n; cut = true; }, spawn, stats: () => ({ calls: r.info.render.calls, tris: r.info.render.triangles, ...terrain.stats, scale, ema }) };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('Le contexte graphique a été perdu. Rechargez la page.'); });
  requestAnimationFrame(n => { last = n; tick(n); $('#load').classList.add('off'); ui('menu'); });
}
function fail(m) { $('#load').classList.remove('off'); $('#load').classList.add('err'); $('#say').textContent = m; }
boot().catch(e => { console.error(e); fail(/webgl/i.test(e.message) ? 'WebGL 2 est nécessaire pour voler. Activez l’accélération graphique ou essayez un autre navigateur.' : 'Le chargement a échoué : ' + e.message); });
