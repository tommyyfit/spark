import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBackupStateTree } from '../lib/backup-validator.mjs';

test('V42 server refuses malformed supported array fields before cloud persistence', () => {
 for (const key of ['activityHistory','tinyActions','activeDays','ownedItems','customQuickWins','dashboardLayout','dashboardHidden']) {
   assert.equal(validateBackupStateTree({[key]: { unexpected:true }}).ok, false, key);
 }
});
test('V42 server refuses malformed supported maps before cloud persistence', () => {
 for (const key of ['moodEntries','dailyXp','dailyStats','missionClaims','dailyBonuses','achievementUnlocks','goals','equipped']) {
   assert.equal(validateBackupStateTree({[key]: []}).ok, false, key);
 }
});
test('V42 validates representative legacy and V41 states without erasing unknown safe keys', () => {
 const fixture={xp:48,wins:2,moodEntries:{'2026-11-03':{mood:3,note:'private'}},customQuickWins:['stretch'],dashboardLayout:['smart','plan'],dashboardHidden:[],legacySafeKey:{custom:true}};
 assert.equal(validateBackupStateTree(fixture).ok, true);
 assert.equal(fixture.legacySafeKey.custom,true);
});
