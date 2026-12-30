import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=f=>fs.readFileSync(new URL('../src/js/'+f,import.meta.url),'utf8');
const calendar=read('10f-v24-apple-glass.js');
const chart=read('10g-v25-science-intelligence.js');
const dayLabel=calendar.slice(calendar.indexOf('function sparkDayDisplayStatus('),calendar.indexOf('function v24CalendarScore('));
const renderer=chart.slice(chart.indexOf('renderChart = function() {'),chart.indexOf('function v25RenderScienceLayer()'));
const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today=key(new Date());
function setup(state) {
  const panel={hidden:false},group={hidden:false},labels={'#progressChartTitle':{},'#chartTotal':{}};
  const bars=[];
  const root={closest:name=>name==='.chart-panel'?panel:group,replaceChildren:()=>bars.splice(0),appendChild:node=>bars.push(node)};
  const ctx={state,localDateKey:key,Date,$:id=>id==='#barChart'?root:labels[id],v25DailyMomentum:()=>0,document:{createElement(){return {attrs:{},setAttribute(k,v){this.attrs[k]=v}};}}};
  vm.runInNewContext(dayLabel+renderer,ctx);
  return {ctx,panel,group,labels,bars};
}
test('Empty and zero scaffold do not fabricate data; private journal and note contents are untouched',()=>{
 const {ctx}=setup({});
 const status=s=>JSON.parse(JSON.stringify(ctx.sparkDayDisplayStatus(s,today)));
 assert.deepEqual(status({}),{recorded:false,scored:false});
 assert.deepEqual(status({dailyStats:{[today]:{wins:0,focusSessions:0,resetSeconds:0,moodCheckins:0,xp:0}}}),{recorded:false,scored:false});
 assert.deepEqual(status({moodEntries:{[today]:{mood:3,get note(){throw Error('private note read')}}},get journalEntries(){throw Error('private journal read')}}),{recorded:true,scored:false});
 assert.deepEqual(status({dailyXp:{[today]:10}}),{recorded:true,scored:false});
 assert.deepEqual(status({dailyStats:{[today]:{resetSeconds:1}}}),{recorded:true,scored:true});
});
test('Gentle default never fabricates a zero score and provides meaningful labels only when data exists',()=>{
 const state={gentleMode:true,dailyStats:{}};const f=setup(state);
 f.ctx.renderChart();
 assert.equal(f.panel.hidden,true);assert.equal(f.group.hidden,true);assert.equal(f.bars.length,0);
 assert.equal(f.labels['#chartTotal'].textContent,'');
 state.dailyStats[today]={moodCheckins:1};f.ctx.renderChart();
 assert.equal(f.panel.hidden,false);assert.equal(f.group.hidden,false);assert.equal(f.bars.length,7);
 assert.equal(f.labels['#progressChartTitle'].textContent,'Days with recorded activity');assert.equal(f.labels['#chartTotal'].textContent,'1 of 7 days');
 assert.equal(f.bars.filter(b=>b.attrs['aria-label'].includes('Activity recorded')).length,1);
 assert.equal(f.bars.filter(b=>b.attrs['aria-label'].includes('No entry')).length,6);
 state.gentleMode=false;f.ctx.renderChart();
 assert.equal(f.labels['#chartTotal'].textContent,'0% avg · 1 scored day'); // Actual recorded day with real calculated score zero.
 assert.equal(f.bars.filter(b=>b.attrs['aria-label'].includes('No entry')).length,6);
 assert.equal(f.bars.filter(b=>b.attrs['aria-label'].includes('0% momentum')).length,1);
});
