import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/js/10i-v26-premium-plus.js', import.meta.url), 'utf8');
const story = source.slice(source.indexOf('function v26HistoryForLastDays('), source.indexOf('function v26RenderStoryPanel('));
const review = source.slice(source.indexOf('function v26BuildWeeklyReview('), source.indexOf('function v26OpenWeeklyReview('));

test('empty history and empty weekly totals do not produce an invented strongest category', () => {
  const context = {
    state: { activityHistory: [] },
    v25WeeklyMomentum: () => ({ score: 0, dimensions: { wins: 0, focus: 0, reset: 0, mood: 0 }, stats: {} })
  };
  vm.runInNewContext(story + review, context);
  const result = context.v26ProgressStoryData();
  assert.equal(result.strongest, 'No activity yet');
  assert.match(result.cards[0].body, /no activity/i);
  const weekly = context.v26BuildWeeklyReview();
  assert.equal(weekly.strongest, 'No activity yet');
  assert.equal(weekly.suggestedPlan, '');
});

test('a recorded weekly score is not described as an empty history', () => {
  const context = {
    state: { activityHistory: [] },
    v25WeeklyMomentum: () => ({ score: 25, dimensions: { wins: 1, focus: 0, reset: 0, mood: 0 }, stats: {} })
  };
  vm.runInNewContext(story + review, context);
  assert.notEqual(context.v26ProgressStoryData().strongest, 'No activity yet');
});

test('Gentle review uses recorded counts, no marks, rankings or automatically suggested plan',()=> {
 const ctx={state:{gentleMode:true},weeklyStats:()=>({wins:0,focusSessions:0,resetSeconds:0,moodCheckins:1}),v25WeeklyMomentum:()=>{throw Error('Gentle mode should not calculate scores')}};
 vm.runInNewContext(review,ctx);
 const r=ctx.v26BuildWeeklyReview();
 assert.equal(r.score,null);assert.equal(r.strongest,null);assert.equal(r.suggestedPlan,'');assert.match(r.highlights.join(' '),/1 mood check-in/);assert.doesNotMatch(r.highlights.join(' '),/%|strongest|biggest upside/i);
});
