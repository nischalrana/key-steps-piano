/* Matches Key Steps progress across devices, using the Family Hub's sign-in and save system.
   Key Steps works the same without it: if the hub can't be loaded, this file does nothing.

   Each device sends only what was done on that device (its "own" part). What a child sees is their own
   part plus everyone else's, so practice minutes are never counted twice. A linked player carries:
     _k  the Family Hub player it is linked to
     _o  what other devices had added the last time things were matched
     _d  the name this device used in the hub then. The hub changes it at sign-out */
const KS = window.KeySteps, HUB = '../family-hub/';
let hub, cloud, chores;
try {
  hub = await import(HUB + 'shared/store.js');
  cloud = await import(HUB + 'shared/cloud.js');
} catch { hub = null; }
// The hub's files open from its saved set, so look for a newer set here too, for a device that only ever opens the piano.
try { navigator.serviceWorker?.getRegistration(new URL(HUB, location.href).href).then(r => r?.update()).catch(() => {}); } catch {}
// The parents' PIN or pattern. Without it, Key Steps keeps its multiplication question.
if (hub && KS) try { const u = await import(HUB + 'shared/unlock.js'); KS.askParent = u.askParent; } catch {}
// Chores first, and games a child does not see. An older hub has the same file.
if (hub && KS) try { chores = await import(HUB + 'chores/logic.js'); } catch {}
if (hub && KS) start();

function start() {
  const {store, kids, local} = hub, LINK = 'fam:piano';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const links = () => { try { return JSON.parse(local.get(LINK) || '{}'); } catch { return {}; } };
  const setLink = (kid, v) => { const l = links(); if (v) l[kid] = v; else delete l[kid]; local.set(LINK, JSON.stringify(l)); };
  const id = (kid, d = hub.device) => `prog.piano.${kid}.${d}`;
  const slices = kid => store.all('prog').filter(s => s.game === 'piano' && s.kid === kid);
  const real = s => !!s.les;                         // slices from before this version only hold star totals
  const profile = pid => KS.S.profiles.find(p => p.id === pid);
  const linkedIds = () => Object.values(links());

  /* Adds slices together. */
  function combine(list) {
    const o = {les: {}, days: {}, miss: {}, badges: [], log: []};
    for (const s of list) { if (!real(s)) continue;
      for (const l in s.les) { const a = s.les[l], t = o.les[l] ||= {stars: 0, best: 0, plays: 0, last: ''}; t.stars = Math.max(t.stars, a.stars || 0); t.best = Math.max(t.best, a.best || 0); t.plays += a.plays || 0; if ((a.last || '') > t.last) t.last = a.last; }
      for (const d in s.days) o.days[d] = (o.days[d] || 0) + (s.days[d].s || 0);
      for (const n in s.miss) o.miss[n] = (o.miss[n] || 0) + s.miss[n];
      for (const b of s.bdg || []) if (!o.badges.includes(b)) o.badges.push(b);
      o.log.push(...(s.log || [])); }
    return o;
  }
  /* This device's part: everything on screen, minus what other devices added. */
  function ownPart(p, was) {
    const o = p._o || {les: {}, days: {}, miss: {}, badges: []}, me = {les: {}, days: {}, miss: {}}, less = (a, b) => Math.max(0, (a || 0) - (b || 0));
    for (const l in p.prog) { const a = p.prog[l], b = o.les[l] || {}, w = was?.les?.[l] || {}, e = {stars: Math.max(w.stars || 0, a.stars > (b.stars || 0) ? a.stars : 0), best: Math.max(w.best || 0, a.best > (b.best || 0) ? a.best : 0), plays: less(a.plays, b.plays)}; e.last = e.plays > (w.plays || 0) ? a.last || '' : w.last || ''; if (e.stars || e.plays) me.les[l] = e; }
    for (const d in p.days) { const s = less(p.days[d], o.days[d]); if (s) me.days[d] = {s}; }
    for (const n in p.miss) { const s = less(p.miss[n], o.miss[n]); if (s) me.miss[n] = s; }
    me.bdg = p.badges.filter(b => !o.badges.includes(b) || was?.bdg?.includes(b));
    me.log = p.log.filter(r => !r.o);
    return me;
  }
  /* First link of a player to a child this device already has saved work for: keep the larger of each. */
  function larger(a, b) {
    if (!b || !real(b)) return a;
    for (const l in b.les) { const x = a.les[l] ||= {stars: 0, best: 0, plays: 0, last: ''}, y = b.les[l]; for (const k of ['stars', 'best', 'plays', 'last']) if ((y[k] || 0) > (x[k] || 0)) x[k] = y[k]; }
    for (const d in b.days) if ((b.days[d].s || 0) > (a.days[d]?.s || 0)) a.days[d] = {s: b.days[d].s};
    for (const n in b.miss) a.miss[n] = Math.max(a.miss[n] || 0, b.miss[n]);
    a.bdg = [...new Set([...a.bdg, ...(b.bdg || [])])]; if (!a.log.length) a.log = b.log || []; return a;
  }
  /* Writes combined progress into the player on this device. The object stays the same one, so a lesson in progress is safe. */
  function fill(p, all, others) {
    p.prog = Object.fromEntries(Object.entries(all.les).map(([l, x]) => [l, {...x}]));
    p.days = all.days; p.miss = all.miss; p.badges = all.badges;
    p.stickers = KS.STK.slice(0, Math.max(Math.min(p.stickers.length, KS.STK.length), Object.values(all.les).filter(x => x.stars >= 3).length));
    p.log = all.log.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0).slice(0, 60);
    if (others) p._o = {les: others.les, days: others.days, miss: others.miss, badges: others.badges}; else { delete p._o; delete p._k; delete p._d; }
  }
  const pack = (kid, p, me) => { const stars = Object.values(p.prog).reduce((a, x) => a + (x.stars || 0), 0); return {kid, game: 'piano', c: {}, skills: {}, badges: {}, cr: {}, map: {}, hats: {}, best: {stars, badges: p.badges.length}, look: {avatar: p.avatar, color: p.color}, ...me}; };

  /* The hub gives this device a new name at sign-out. A player saved under one of its earlier names is finished there first.
     That part then counts as another device's, and anything already saved under the new name stays as it is. */
  function moved(kid, p) {
    let names; try { names = JSON.parse(local.get('fam:device.was')) || []; } catch { names = []; }
    const old = p._d || names[0]; if (p._k !== kid || old === hub.device || !names.includes(old)) return;
    const was = store.get(id(kid, old)), next = pack(kid, p, ownPart(p, was)); if (JSON.stringify(next) !== JSON.stringify(was)) store.set(id(kid, old), 'prog', next);
    const mine = slices(kid).filter(s => s.id === id(kid)), rest = combine(slices(kid).filter(s => s.id !== id(kid))), all = combine(slices(kid));
    all.log = [...combine(mine).log, ...rest.log.map(r => ({...r, o: 1}))]; fill(p, all, rest);
  }
  function match(kid, p) {
    moved(kid, p);
    const was = store.get(id(kid)); let me = ownPart(p, p._k === kid ? was : null); if (p._k !== kid) me = larger(me, was);
    const others = combine(slices(kid).filter(s => s.id !== id(kid))), otherLog = others.log.map(r => ({...r, o: 1}));
    const all = combine([...slices(kid).filter(s => s.id !== id(kid)), me]);
    all.log = [...me.log, ...otherLog]; p._k = kid; p._d = hub.device; fill(p, all, others);
    const next = pack(kid, p, me); if (JSON.stringify(next) !== JSON.stringify(was)) store.set(id(kid), 'prog', next);
  }
  /* Takes a player off a child, leaving it with only what was done on this device. */
  function unlink(kid, forget) {
    const p = profile(links()[kid]), s = store.get(id(kid));
    if (p && p._k === kid && s && real(s)) { const own = combine([s]); p.stickers = []; fill(p, own, null); if (forget) store.del(id(kid)); }
    setLink(kid, '');
  }
  function create(kid) { const look = slices(kid).find(s => s.look)?.look || {}, n = KS.S.profiles.length, p = KS.fix({id: hub.newId(), name: kids().find(k => k.id === kid).name.slice(0, 20), avatar: KS.AVS.includes(look.avatar) ? look.avatar : KS.AVS[n % KS.AVS.length], color: KS.PCOL.includes(look.color) ? look.color : KS.PCOL[n % KS.PCOL.length], created: hub.today()}); KS.S.profiles.push(p); setLink(kid, p.id); return p; }

  // Screen time for the hub's Parents tab: every screen while a linked player is picked, also when a real piano is played.
  import(HUB + 'shared/screen.js').then(({track}) => track('piano', () => {
    if (!KS.player || ['profiles', 'grownups'].includes(KS.view)) return [];
    return kids().filter(k => links()[k.id] === KS.player).map(k => k.id);
  }, () => KS.played), () => {}); // an older hub does not have it
  KS.limit = () => hub.settings().limitPiano || 0;
  KS.gate = pid => { const k = kids().find(k => links()[k.id] === pid); return k && chores ? chores.games(k.id, 'piano') : {open: true}; };
  KS.guarded = () => !!KS.limit() || !!chores && kids().some(k => { const s = chores.setOf(k.id); return s.games !== 'show' || s.off.includes('piano'); });

  let busy = false;
  function matchAll() {
    if (busy || !KS.ours()) return; busy = true;   // never mix two families' players
    try { KS.fresh?.(); // what another tab saved comes first
      for (const k of kids()) { let l = links()[k.id]; if (l === '-') continue; let p = profile(l);
        if (!p) p = KS.S.profiles.find(x => !linkedIds().includes(x.id) && x.name.trim().toLowerCase() === k.name.trim().toLowerCase());
        // A new device with no players of its own gets the family's piano players by itself.
        if (!p && slices(k.id).some(real) && !KS.S.profiles.some(x => !linkedIds().includes(x.id))) p = create(k.id);
        if (p) { if (l !== p.id) setLink(k.id, p.id); match(k.id, p); } }
      KS.store();
    } finally { busy = false; }
  }
  const calm = () => ['profiles', 'home', 'stickers'].includes(KS.view) && !KS.overlay();
  let last = 0, timer;
  // Practice time is saved every 10 seconds; the family copy is updated about 3 times a minute, and right away after a lesson.
  KS.onSave = now => { clearTimeout(timer); if (busy) return; const go = () => { last = Date.now(); matchAll(); }; if (now || document.hidden || Date.now() - last > 20000) go(); else timer = setTimeout(go, 20000); };
  store.on(why => { if (why === 'local' || busy) return; matchAll(); if (calm()) KS.render(); });

  const free = () => KS.S.profiles.filter(p => !linkedIds().includes(p.id)), openKids = () => kids().filter(k => !links()[k.id]);
  KS.banner = () => (local.get('fam:uid') && free().length && openKids().length) ? '<button class="banner" data-act="nav" data-v="grownups"><b>Match your players.</b> Grown-ups: open this, then scroll to FridgeFort.</button>' : '';
  const STATE = {demo: hub.demo?.guest ? 'Guest play is on. What guests do is not saved online, and is erased when guest play ends.' : hub.demo?.word === 'hub' ? 'Saved in this browser with the rest of your hub.' : hub.demo?.word === 'trial' ? 'This is a trial. Everything stays in this browser.' : 'This is a demo family. Nothing here is real or saved online.', off: 'The FridgeFort database is not set up yet.', 'signed-out': 'Not signed in on this device.', live: 'In sync with your other devices.', syncing: 'Syncing now.', starting: 'Connecting.', offline: 'Offline. Changes will be sent later.', error: 'There is a sync problem. Open FridgeFort for details.'};
  KS.panel = () => `<section class="panel" id="fampanel"><h2>FridgeFort</h2><p>${STATE[cloud.cloud.state]}</p><p class="soft">Choose who each FridgeFort player is on this device.</p>${kids().map(k => { const l = links()[k.id], p = profile(l); return `<label class="tog"><span>${esc(k.name)}</span><select id="fam-${esc(k.id)}" data-fam="${esc(k.id)}" style="max-width:60%"><option value="-">Not on this device</option>${KS.S.profiles.map(x => `<option value="${esc(x.id)}" ${p === x ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}<option value="+">Add as a new player</option></select></label>`; }).join('')}<div class="acts"><a class="btn" style="display:inline-flex;align-items:center;text-decoration:none;color:inherit;margin-top:12px" href="${HUB}">Open FridgeFort</a></div></section>`;
  document.addEventListener('change', e => { const kid = e.target.dataset?.fam; if (!kid) return; const v = e.target.value, old = links()[kid]; if (v === old) return;
    for (const k of kids()) if (k.id !== kid && links()[k.id] === v) unlink(k.id, true);          // moved from another child: undo the mix-up
    if (profile(old)) unlink(kid, v !== '-');
    if (v === '-') setLink(kid, '-'); else if (v === '+') create(kid); else setLink(kid, v);
    matchAll(); KS.render(); });
  // Deleting a player here only takes it off this device.
  KS.onDelete = pid => { for (const [k, v] of Object.entries(links())) if (v === pid) setLink(k, '-'); };

  matchAll(); if (calm() || (KS.view === 'grownups' && !KS.open)) KS.render();
  let shown = ''; cloud.cloud.on(c => { if (KS.follow()) return; if (c.state !== shown) { shown = c.state; if (KS.view === 'grownups' && !KS.overlay() && document.getElementById('fampanel') && !document.getElementById('fampanel').contains(document.activeElement)) document.getElementById('fampanel').outerHTML = KS.panel(); } });
  cloud.startCloud();
}
