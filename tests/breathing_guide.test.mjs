import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const full = fs.readFileSync(new URL('../src/js/04-action-flows.js', import.meta.url), 'utf8');
const src = full.slice(full.indexOf('let breathPausedMs'), full.indexOf('// ---------------- Mood'));
function setup(sound = true) {
  let now = 0, tick = null, cues = 0, saves = 0;
  const nodes = new Map(), document = {hidden:false};
  function el(id) {
    if (!nodes.has(id)) nodes.set(id, {
      dataset:{}, style:{setProperty(){},removeProperty(){}}, classList:{toggle(){},add(){},remove(){}},
      setAttribute(k,v){this[k]=v;}, addEventListener(k,f){this[k]=f;}, focus(){this.focused=true;}
    });
    return nodes.get(id);
  }
  const dur = [30,60,120,300].map(n=>{const btn=el('d'+n);btn.dataset.seconds=String(n);return btn;});
  const ctx=vm.createContext({
    $:el,$$:()=>dur,document,state:{sound,resetSeconds:0},Date:{now:()=>now},
    setInterval:(fn)=>{tick=fn; return 1;},clearInterval:()=>{tick=null;},
    tone:()=>{cues++;},commitMeaningfulActionV22:({mutate})=>{saves++;mutate();return {ok:true};},
    recordDaily(){},toast(){}, commitStateMutation:(_,mutate)=>{mutate();return {ok:true};}
  });
  vm.runInContext('let breathRemaining=30,breathSeconds=30,breathTimerId=null,breathDeadline=null;\n'+src,ctx);
  return {el,dur,ctx,document,get cues(){return cues;},get saves(){return saves;},
    run:s=>vm.runInContext(s,ctx),advance:ms=>{now+=ms;tick?.();}};
}
test('reset pauses with its partial second intact; only a completed reset writes once',()=>{
  const h=setup(),start=h.el('#startBreathing');
  start.click();h.advance(5300);
  assert.equal(h.el('#breathPhase').textContent,'Breathe out');
  start.click(); h.advance(90000);
  assert.equal(h.el('#breathPhase').textContent,'Paused');assert.equal(h.saves,0);
  assert.ok(h.dur.every(b=>b.disabled));
  start.click();h.advance(24699);assert.equal(h.saves,0);
  h.advance(1);h.advance(90000);assert.equal(h.saves,1);
  assert.equal(h.ctx.state.resetSeconds,30);assert.equal(h.cues,0);assert.ok(h.dur.every(b=>!b.disabled));
});
test('stop, cancel after pause and a hidden tab never write an unfinished session',()=>{
  const h=setup(),start=h.el('#startBreathing'),stop=h.el('#endBreathing');
  start.click();h.advance(1200);stop.click();assert.equal(h.saves,0);assert.ok(start.focused);
  start.click();h.document.hidden=true;h.advance(60000);assert.equal(h.el('#breathPhase').textContent,'Paused');
  assert.equal(h.run('cancelBreathForNavigation()'),true);assert.equal(h.run('breathInProgress()'),false);
  assert.equal(h.saves,0);assert.ok(stop.hidden);
});
test('phase cues require opt-in and app sound; toggling off silences subsequent phases',()=>{
  const h=setup(),start=h.el('#startBreathing'),btn=h.el('#breathCues');
  start.click();h.advance(5000);assert.equal(h.cues,0);
  btn.click();assert.equal(h.cues,1);h.advance(5000);assert.equal(h.cues,2);
  btn.click();h.advance(5000);assert.equal(h.cues,2);
  h.ctx.state.sound=false;h.run('syncBreathCues()');assert.ok(btn.disabled);
  btn.click();h.advance(5000);assert.equal(h.cues,2);
});
