const C='keysteps-v31';
const FILES=['./','./index.html','./sync.js','./manifest.json','./icon.svg','./icon-192.png','./icon-512.png','./fonts/fredoka-latin.woff2','./fonts/fredoka-latin-ext.woff2'];
// Shared with the Family Hub. Nice to have offline, but Key Steps installs fine without them.
const HUB=['store.js','paid.js','games.js','screen.js', 'fit.js', 'fit.css','nozoom.js','cloud.js','config.js','firebase-bundle.js','lock.js','lock.css','unlock.js'].map(f=>'../family-hub/shared/'+f).concat('../family-hub/chores/logic.js');
// Some hosts send index.html on to the folder's own address. A browser refuses a saved copy that was sent on, so keep a plain one.
const plain=r=>r.redirected?new Response(r.body,{status:r.status,headers:r.headers}):r;
const get=async(c,f)=>{const r=await fetch(new Request(f,{cache:'reload'}));if(!r.ok)throw Error(f);await c.put(f,plain(r))};
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.all(FILES.map(f=>get(c,f))).then(()=>Promise.allSettled(HUB.map(f=>c.add(f))))));self.skipWaiting()});
// Only old Key Steps files are cleared. Other apps at this web address keep theirs.
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('keysteps-')&&k!==C).map(k=>caches.delete(k)))));self.clients.claim()});
const keep=(req,res)=>{if(res.ok||res.type==='opaque'){const cp=plain(res.clone());caches.open(C).then(c=>c.put(req,cp))}return res};
// The hub's files come from the hub's own saved set, which changes over in one go. The first set is the one in use, a later one may
// still be filling. Without the hub's set, the copy saved here opens at once and is renewed in the background for next time.
const hubFile=async e=>{const sets=(await caches.keys()).filter(k=>k.startsWith('familyhub-'));
 const r=sets.length&&await caches.match(e.request,{cacheName:sets[0],ignoreSearch:true});if(r)return r;
 const own=await caches.match(e.request,{cacheName:C}),net=fetch(e.request,{cache:'no-cache'}).then(x=>keep(e.request,x));
 if(!own)return net.catch(()=>Response.error());
 e.waitUntil(net.catch(()=>{}));return own};
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 // Database traffic goes straight through. Only this site's files are kept.
 if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(e.request.url.includes('/family-hub/')){e.respondWith(hubFile(e));return}
 e.respondWith(caches.open(C).then(c=>c.match(e.request)).then(r=>r||fetch(e.request).then(x=>keep(e.request,x)).catch(()=>caches.match('./index.html'))))});
