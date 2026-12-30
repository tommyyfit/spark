import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const version=fs.readFileSync(new URL('../VERSION',import.meta.url),'utf8').trim();
const source=fs.readFileSync(new URL('../out/sw.js',import.meta.url),'utf8');
function harness(scope = 'https://example.test/app/', stores = new Map(), shellVersion = version){
 const handlers={};const cachesOpened=new Map();const urls=[];const deletes=[];
 const network=[];const modes=[];
 const mkCache=()=>{const entries=new Map();return {
   addAll:async requests=>{for(const req of requests){const path=req.url;urls.push(path);modes.push(req.cache); entries.set(path,{source:'cache',path,text:async()=>'<meta name="application-version" content="'+shellVersion+'" />'})}},
   match:async path=>entries.get(path)
 }};
 const cacheApi={open:async name=>{if(!stores.has(name))stores.set(name,mkCache());cachesOpened.set(name,stores.get(name));return stores.get(name)},
   keys:async()=>Array.from(stores.keys()),
   delete:async name=>{deletes.push(name);return stores.delete(name)},match:async()=>undefined};
 const activation=[];const windows=[];
 const self={registration:{scope}, skipWaiting:async()=>{activation.push('skip')},clients:{claim:async()=>{},matchAll:async()=>windows},addEventListener:(type,cb)=>{handlers[type]=cb}};
 const context={URL,Request,self,caches:cacheApi,addEventListener:(type,cb)=>{handlers[type]=cb},fetch:async req=>{network.push(req.url);return {source:'network'}}};
 vm.runInNewContext(source,context,{timeout:500});
 return {handlers,urls,deletes,stores,network,cachesOpened,modes,activation,windows};
}
test('V42 service worker pre-caches only static, public assets',async()=>{
 const h=harness();let task;
 h.handlers.install({waitUntil:prom=>task=prom});await task;
 assert.ok(h.urls.some(x=>x.endsWith('/app/')));
 assert.ok(h.urls.some(x=>x.endsWith(`/app/dist/app.v${version}.js`)));
 assert.ok(h.urls.every(x=>!x.includes('/api/') && !x.includes('backup') && !x.includes('signin')));
 assert.ok(h.modes.every(mode=>mode==='reload'));
});
test('V42 worker never handles private /api/cloud or cross-origin requests',()=>{
 const h=harness();const respondWith=[];
 const run=(path,method='GET',mode='cors')=>h.handlers.fetch({request:{url:path,method,mode},respondWith:prom=>respondWith.push(prom)});
 run('https://example.test/app/api/cloud');run('https://example.test/app/signin-with-chatgpt');
 run('https://other.test/app/spark.html');run('https://example.test/app/spark.html','PUT','navigate');
 assert.equal(respondWith.length,0);
});
test('V42 worker handles navigation fallback only for shell and cleans stale SPARK cache',async()=>{
 const h=harness();let task;h.handlers.install({waitUntil:prom=>task=prom});await task;
 const current=[...h.cachesOpened.keys()][0];
 const stale=current.replace(/:[^:]+$/,':obsolete');
 for(const key of [stale,'spark-static-v41-old','not-ours'])h.stores.set(key,{});
 h.handlers.activate({waitUntil:prom=>task=prom});await task;
 assert.deepEqual(h.deletes,[stale]);
 let responses=0;h.handlers.fetch({request:{url:'https://example.test/app/spark.html',method:'GET',mode:'navigate'},respondWith:()=>responses++});
 h.handlers.fetch({request:{url:'https://example.test/app/spark',method:'GET',mode:'navigate'},respondWith:()=>responses++});
 assert.equal(responses,2);
});

test('same-version installations keep independent, offline shells and never delete sibling, nested or legacy caches',async()=>{
 const stores=new Map([['spark-static-v41-old',{}],['unrelated-cache',{}]]);
 const scopes=['/app/','/app-preview/','/app/demo/','/'];
 const apps=scopes.map(path=>harness('https://example.test'+path,stores));
 for(const app of apps){
   let task;app.handlers.install({waitUntil:value=>task=value});await task;
 }
 const keys=apps.map(app=>[...app.cachesOpened.keys()][0]);
 assert.equal(new Set(keys).size,apps.length);
 for(const app of apps){
   let task;app.handlers.activate({waitUntil:value=>task=value});await task;
   assert.deepEqual(app.deletes,[]);assert.ok(stores.has('spark-static-v41-old'));
 }
 for(let i=0;i<apps.length;i++){
   for(const suffix of ['', 'index.html?from=shortcut','spark','spark.html']){
     const scope='https://example.test'+scopes[i];let result;
     apps[i].handlers.fetch({request:{url:scope+suffix,method:'GET',mode:'navigate'},respondWith:x=>result=x});
     assert.equal((await result).path,scope);assert.equal(apps[i].network.length,0);
   }
 }
});

test('mismatched cached HTML cannot replace an existing valid offline release',async()=>{
 const stores=new Map([['spark-shell:%2Fapp%2F:v-old',{}],['unrelated-cache',{}]]);
 const h=harness('https://example.test/app/',stores,'0.0.0');
 let task;h.handlers.install({waitUntil:value=>task=value});
 await assert.rejects(task,/release shell does not match/);
 assert.equal(h.deletes.length,1);
 assert.ok(stores.has('spark-shell:%2Fapp%2F:v-old'));
 assert.ok(stores.has('unrelated-cache'));
});

test('update activation is explicit, scoped and blocks other windows',async()=>{
 const h=harness();const replies=[];
 const thisClient={id:'a',url:'https://example.test/app/'};
 const otherClient={id:'b',url:'https://example.test/app/index.html'};
 let task;
 const request=(source,type='SPARK_ACTIVATE_UPDATE')=>{task=undefined;h.handlers.message({source,data:{type},ports:[{postMessage:message=>replies.push(message.type)}],waitUntil:promise=>task=promise});return task};
 assert.equal(request({id:'outside',url:'https://example.test/other/'}),undefined);
 assert.equal(request(thisClient,'unknown'),undefined);
 h.windows.push(thisClient,otherClient);
 await request(thisClient);
 assert.deepEqual(replies,['SPARK_UPDATE_BLOCKED']);
 assert.deepEqual(h.activation,[]);
 h.windows.pop();
 h.windows.push({id:'outside',url:'https://example.test/app/demo/'});
 await request(thisClient);
 assert.deepEqual(h.activation,['skip']);
 assert.deepEqual(replies,['SPARK_UPDATE_BLOCKED','SPARK_UPDATE_ACCEPTED']);
});
