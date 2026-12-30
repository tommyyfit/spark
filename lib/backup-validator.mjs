/** Boundary validation for SPARK_BACKUP v1 JSON. Avoid executing or interpreting imported text. */
export function validateBackupStateTree(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return { ok:false, error:'Invalid backup state.' };
  let inspected = 0;
  const stack = [{value:candidate,depth:0}];
  while (stack.length) {
    const {value,depth} = stack.pop();
    if (++inspected > 60000) return {ok:false,error:'Backup has too many values.'};
    if (value===null || typeof value==='boolean') continue;
    if (typeof value==='string') { if(value.length>200000) return {ok:false,error:'Backup has an oversized text value.'};continue; }
    if (typeof value==='number') { if(!Number.isFinite(value)) return {ok:false,error:'Invalid backup number.'};continue; }
    if (typeof value!=='object' || depth>=18) return {ok:false,error:'Backup is too deeply nested or has unsupported data.'};
    if (Array.isArray(value)) {
      if(value.length>10000)return {ok:false,error:'Backup has an oversized list.'};
      for(const item of value)stack.push({value:item,depth:depth+1});
    } else {
      if(Object.getPrototypeOf(value)!==Object.prototype && Object.getPrototypeOf(value)!==null)return {ok:false,error:'Backup has an invalid object.'};
      const entries=Object.entries(value);
      if(entries.length>4000)return {ok:false,error:'Backup has an oversized object.'};
      for(const [key,item] of entries){
        if(key.length>150 || ['__proto__','prototype','constructor'].includes(key))return {ok:false,error:'Backup contains an unsafe object key.'};
        stack.push({value:item,depth:depth+1});
      }
    }
  }
  for(const field of ['xp','coins','wins','focusMinutes','focusSessions','resetSeconds','moodCheckins']){
    if(Object.hasOwn(candidate,field) && (typeof candidate[field]!=='number'|| !Number.isFinite(candidate[field])||candidate[field]<0||candidate[field]>1e12))return {ok:false,error:`Invalid ${field} field.`};
  }
  for(const field of ['activityHistory','tinyActions','activeDays','ownedItems','customQuickWins','dashboardLayout','dashboardHidden']){
    if(Object.hasOwn(candidate,field)&&!Array.isArray(candidate[field]))return {ok:false,error:`Invalid ${field} list.`};
  }
  for(const field of ['moodEntries','dailyXp','dailyStats','missionClaims','dailyBonuses','achievementUnlocks','goals','equipped']){
    if(Object.hasOwn(candidate,field)&&(!candidate[field]||typeof candidate[field]!=='object'||Array.isArray(candidate[field])))return {ok:false,error:`Invalid ${field} object.`};
  }
  return {ok:true};
}
