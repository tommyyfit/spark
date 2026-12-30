import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/js/10zzzz-today-pick.js', import.meta.url), 'utf8');
const day = '2026-12-30';

function mount(initial = {}) {
  const events = new Map(), nodes = new Map(), cards = new Map();
  let active;
  function element() {
    const classes = new Set(), listeners = new Map(), attributes = new Map();
    return { hidden:true, textContent:'', attributes, classes, value:'',
      addEventListener(name, callback) { listeners.set(name, callback); },
      fire(name) { listeners.get(name)?.(); },
      focus() { active = this; }, setAttribute(k,v) { attributes.set(k,v); },
      classList:{ add:v => classes.add(v), remove:v => classes.delete(v) }
    };
  }
  for (const id of ['todayPickToggle','todayPickPanel','todayPickText','todayPickFind','sparkNeedEnergy']) nodes.set(id,element());
  const app = {
    state:initial, localDateKey:()=>day, render:()=>17,
    document:{ getElementById:id=>nodes.get(id), querySelector:s=>{
      if (!cards.has(s)) cards.set(s,element()); return cards.get(s);
    } }, window:{addEventListener:(k,fn)=>events.set(k,fn)}
  };
  vm.runInNewContext(source,app);
  return { app, nodes, cards, active:()=>active, pick:(...args)=>app.sparkTodayPick(...args) };
}

test('Today uses only the existing current-day numeric mood, never notes or a previous day', () => {
  const { pick }=mount();
  const entry = Object.freeze({mood:1, get note(){ throw Error('private note read'); }});
  const state = Object.freeze({energy:'high', moodEntries:Object.freeze({[day]:entry, '2026-12-29':{mood:2}})});
  assert.equal(pick(state,day).key,'kind');
  assert.equal(pick(state,'2026-12-31').key,'focus');
  assert.equal(pick({moodEntries:{[day]:{mood:2}}},day).key,'senses');
  assert.equal(pick({moodEntries:{[day]:{mood:3}}},day).key,'body');
  assert.match(pick({moodEntries:{[day]:{mood:5}}},day).text,/feels good/);
});

test('Adaptive off never inspects private signals; default and invalid records stay neutral', () => {
  const { pick }=mount();
  assert.equal(pick({adaptiveEnabled:false, get energy(){throw Error()}, get moodEntries(){throw Error()}},day,'high').key,'senses');
  for(const entry of [undefined,{}, {mood:'5'}, {mood:9}]) {
    assert.match(pick({moodEntries:{[day]:entry}},day).text,/No check-in needed/);
  }
  assert.equal(pick({energy:'high'},day,'low').key,'low');
  assert.equal(pick({energy:'low'},day,'normal').key,'senses');
  assert.equal(pick({energy:'high'},day,'unknown').key,'focus');
});

test('Suggestion is optional, follows rerenders, focuses but never activates a tool, and clears on hide', () => {
  const state={adaptiveEnabled:true, gentleMode:true, energy:'low', moodEntries:{}};
  const {app,nodes,cards,active}=mount(state);
  const toggle=nodes.get('todayPickToggle'), panel=nodes.get('todayPickPanel'), note=nodes.get('todayPickText');
  assert.equal(toggle.hidden,false);
  assert.equal(panel.hidden,true);
  assert.equal(cards.size,0);
  assert.equal(app.render(),17);
  toggle.fire('click');
  assert.equal(toggle.attributes.get('aria-expanded'),'true');
  assert.match(note.textContent,/glass of water/);
  assert.equal(active(),undefined);
  nodes.get('todayPickFind').fire('click');
  const first=active();
  assert(first.classes.has('today-pick-marked'));
  Object.assign(state,{energy:'high'});
  app.render();
  assert(!first.classes.has('today-pick-marked'));
  assert.match(note.textContent,/Focus/);
  nodes.get('sparkNeedEnergy').value='low';
  nodes.get('sparkNeedEnergy').fire('change');
  assert.match(note.textContent,/glass of water/);
  state.adaptiveEnabled=false;
  app.render();
  assert.match(note.textContent,/No check-in needed/);
  toggle.fire('click');
  assert.equal(toggle.attributes.get('aria-expanded'),'false');
  assert.equal(panel.hidden,true);
  assert.equal(note.textContent,'');
  assert([...cards.values()].every(el=>!el.classes.has('today-pick-marked')));
  assert.deepEqual(Object.keys(state).sort(),['adaptiveEnabled','energy','gentleMode','moodEntries']);
});

test('All suggested actions exist as keyboard buttons in the original Today view', () => {
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8').split('id="view-dashboard"')[1].split('class="pause-room-more"')[0];
  const grid=html.split('class="pause-room-grid"')[1], shortcuts=html.split('class="daily-tools"')[1].split('class="pause-room-grid"')[0];
  for (const attr of ['data-pause-practice="kind"', 'data-pause-practice="body"', 'data-pause-practice="senses"', 'data-spark-tool="low"']) {
    assert.match(grid,new RegExp('<button[^>]*'+attr));
  }
  assert.match(shortcuts,/<button[^>]*data-view="focus"/);
});
