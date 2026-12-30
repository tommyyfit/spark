import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const version=fs.readFileSync(new URL('../VERSION',import.meta.url),'utf8').trim();
const source=fs.readFileSync(new URL('../out/sw.js',import.meta.url),'utf8');
function harness(){
 const handlers={};const cachesOpened=new Map();const urls=[];const deletes=[];
 const cache={addAll: async paths=>urls.push(...paths), match:async()=>undefined};
 const cacheApi={open:async name=>{cachesOpened.set(name,cache);return cache},
   keys:async()=>['spark-static-v41-old','not-ours'],
   delete:async name=>{deletes.push(name);return true},match:async()=>undefined};
 const self={registration:{scope:'https://example.test/app/'}, skipWaiting:async()=>{},clients:{claim:async()=>{}},addEventListener:(type,cb)=>{handlers[type]=cb}};
 const context={URL,self,caches:cacheApi,addEventListener:(type,cb)=>{handlers[type]=cb},fetch:async()=>({ok:true})};
 vm.runInNewContext(source,context,{timeout:500});
 return {handlers,urls,deletes};
}
test('V42 service worker pre-caches only static, public assets',async()=>{
 const h=harness();let task;
 h.handlers.install({waitUntil:prom=>task=prom});await task;
 assert.ok(h.urls.some(x=>x.endsWith('/app/')));
 assert.ok(h.urls.some(x=>x.endsWith(`/app/dist/app.v${version}.js`)));
 assert.ok(h.urls.every(x=>!x.includes('/api/') && !x.includes('backup') && !x.includes('signin')));
});
test('V42 worker never handles private /api/cloud or cross-origin requests',()=>{
 const h=harness();const respondWith=[];
 const run=(path,method='GET',mode='cors')=>h.handlers.fetch({request:{url:path,method,mode},respondWith:prom=>respondWith.push(prom)});
 run('https://example.test/app/api/cloud');run('https://example.test/app/signin-with-chatgpt');
 run('https://other.test/app/spark.html');run('https://example.test/app/spark.html','PUT','navigate');
 assert.equal(respondWith.length,0);
});
test('V42 worker handles navigation fallback only for shell and cleans stale SPARK cache',async()=>{
 const h=harness();let task;h.handlers.activate({waitUntil:prom=>task=prom});await task;
 assert.deepEqual(h.deletes,['spark-static-v41-old']);
 let responses=0;h.handlers.fetch({request:{url:'https://example.test/app/spark.html',method:'GET',mode:'navigate'},respondWith:()=>responses++});
 h.handlers.fetch({request:{url:'https://example.test/app/spark',method:'GET',mode:'navigate'},respondWith:()=>responses++});
 assert.equal(responses,2);
});
