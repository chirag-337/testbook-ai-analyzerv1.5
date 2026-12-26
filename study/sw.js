const id='study-100'
self.oninstall=e=>e.waitUntil(caches.open(id).then(c=>c.addAll(['/','/style.css','/app.js','/analytics.js','/learning.js','/insights.js','/rpc.js'])).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==id).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{
 if(new URL(e.request.url).origin===location.origin&&e.request.method==='GET')
 e.respondWith(fetch(e.request).catch(()=>caches.match(e.request.mode==='navigate'?'/':e.request)))
}
