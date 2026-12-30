import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../src/js/10zzzzz-052-navigation.js', import.meta.url), 'utf8');
function mount(hash = '', gentleMode = true) {
  const listeners = new Map(), writes = [], views = [];
  let skipHandler, focused = false, dismissed = 0;
  const location = {hash};
  const history = Object.fromEntries(['pushState','replaceState'].map(method => [method, (data, _, next) => {
    assert.equal(data,null); writes.push([method,next]); location.hash = next;
  }]));
  const app = {
    currentView:'home', state:{gentleMode},
    sparkKeepDialogOnHistory:()=>false, sparkFocusDestination:()=>{}, lastInputWasKeyboard:false,
    showView(name) { if (['dashboard','explore','progress','focus','reset','insights','settings','home','achievements','rewards','store'].includes(name)) {app.currentView = name; views.push(name);}},
    window:{location,history,addEventListener:(key,handler)=>listeners.set(key,handler)},
    document:{addEventListener:()=>{},querySelectorAll:s=>s.startsWith('dialog[open]') ? [{close(){dismissed++;}}] : [],querySelector:s=>s==='.skip-link' ? {addEventListener:(_,handler)=>{skipHandler=handler;}}:null,getElementById:id=>id==='appMain' ? {focus(){focused=true;}}:null}
  };
  vm.runInNewContext(source, app);
  function go(hash) { location.hash = hash; listeners.get('popstate')(); listeners.get('hashchange')(); }
  return {app,location,writes,views,go,dismissed:()=>dismissed,skip(){let prevented=false;skipHandler({preventDefault(){prevented=true;}});return prevented && focused;}};
}
test('Cold boot restores only a safe, fixed view and replaces invalid private fragments',()=>{
  const x = mount('#/progress'); x.app.sparkBootNavigation(); assert.equal(x.app.currentView,'progress'); assert.deepEqual(x.writes,[]);
  const y = mount('#/journal/private-note'); y.app.sparkBootNavigation(); assert.equal(y.app.currentView,'dashboard'); assert.deepEqual(y.writes,[['replaceState','#/today']]);
});
test('Forward/back restore destinations without duplicate history or duplicate modal cleanup',()=>{
  const x = mount(); x.app.sparkBootNavigation(); x.app.showView('explore'); x.app.showView('explore'); x.app.showView('focus'); x.app.showView('unknown');
  assert.deepEqual(x.writes,[['replaceState','#/today'],['pushState','#/explore'],['pushState','#/focus']]);
  x.go('#/explore'); x.go('#/focus'); assert.deepEqual(x.views,['dashboard','explore','explore','focus','explore','focus']); assert.equal(x.dismissed(),2); assert.equal(x.writes.length,3);
});
test('Skip link focuses the main landmark and leaves the route intact',()=>{
  const x=mount('#/explore'); x.app.sparkBootNavigation(); assert.equal(x.skip(),true); assert.equal(x.app.currentView,'explore'); assert.equal(x.location.hash,'#/explore'); assert.deepEqual(x.writes,[]);
});
test('Optional reward deep-links respect Gentle Mode while still supporting the enabled preference',()=>{
  for(const path of ['#/achievements','#/challenges','#/store']) {const x=mount(path);x.app.sparkBootNavigation();assert.equal(x.app.currentView,'dashboard');assert.equal(x.location.hash,'#/today');}
  const y=mount('#/store',false);y.app.sparkBootNavigation();assert.equal(y.app.currentView,'store');assert.equal(y.location.hash,'#/store');
});
