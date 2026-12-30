// Journal entries live in the existing primary state and backup envelope.
// Drafts use sessionStorage only; they are not uploaded or included in backups.
const sparkJournalModel = (() => {
  const moods = new Set(['', 'calm', 'okay', 'tired', 'stressed', 'other']);
  function read(value) {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > 500 || !value.every(e => e && typeof e.id === 'string' && e.id.length <= 100 && typeof e.text === 'string' && e.text.length <= 2000 && Number.isFinite(e.at) && e.at > 0 && e.at <= 8640000000000000 && typeof e.mood === 'string' && moods.has(e.mood))) throw new Error('Journal data is invalid. Export a backup before attempting recovery.');
    return value;
  }
  function change(value, operation) {
    const entries = read(value).map(entry => ({...entry}));
    const index = entries.findIndex(entry => entry.id === operation.id);
    if (operation.type === 'delete') { if (index < 0) throw new Error('This entry no longer exists.'); entries.splice(index,1); return entries; }
    const text = String(operation.text || '').trim(), mood = String(operation.mood || '');
    if (!text || text.length > 2000 || !moods.has(mood)) throw new Error('Enter a note of up to 2,000 characters.');
    if (operation.type === 'edit') { if (index < 0) throw new Error('This entry no longer exists.'); entries[index] = {...entries[index], text, mood}; return entries; }
    if (operation.type !== 'create' || index !== -1 || typeof operation.id !== 'string' || !operation.id || operation.id.length > 100 || !Number.isFinite(operation.at) || operation.at <= 0) throw new Error('Unable to create this entry.');
    if (entries.length >= 500) throw new Error('Journal is full. Export your entries before removing any.');
    entries.push({id:operation.id, at:operation.at, text, mood});
    return entries;
  }
  return {read, change};
})();

(() => {
  const dialog = document.getElementById('sparkJournal');
  if (!dialog) return;
  const field = document.getElementById('journalText'), mood = document.getElementById('journalMood');
  const status = document.getElementById('journalStatus'), list = document.getElementById('journalList');
  const empty = document.getElementById('journalEmpty'), cancel = document.getElementById('journalCancel');
  const draftKey = 'spark-journal-tab-draft-v1';
  let editing = null;
  function saveDraft() {
    try { sessionStorage.setItem(draftKey,JSON.stringify({text:field.value,mood:mood.value,editing})); }
    catch { status.textContent = 'Draft could not be stored in this tab. Save your entry before leaving.'; }
  }
  function clearDraft() { try { sessionStorage.removeItem(draftKey); } catch {} }
  function resetForm() { editing=null; field.value=''; mood.value=''; cancel.hidden=true; document.getElementById('journalSave').textContent='Save entry'; clearDraft(); }
  function render() {
    list.replaceChildren();
    let entries;
    try { entries=sparkJournalModel.read(state.journalEntries); }
    catch(error) { empty.hidden=true; status.textContent=error.message; return; }
    empty.hidden=entries.length>0;
    [...entries].sort((a,b)=>b.at-a.at).forEach(entry=>{
      const li=document.createElement('li'), date=document.createElement('time'), content=document.createElement('p'), controls=document.createElement('div');
      date.dateTime=new Date(entry.at).toISOString(); date.textContent=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(entry.at));
      content.textContent=entry.text; li.append(date,content);
      if(entry.mood) { const label=document.createElement('p'); label.textContent=`Feeling: ${entry.mood}`; li.append(label); }
      const edit=document.createElement('button'); edit.type='button'; edit.textContent='Edit'; edit.addEventListener('click',()=>{ if(field.value.trim() && (editing !== entry.id || field.value !== entry.text || mood.value !== entry.mood) && !confirm('Replace the current draft with this entry? The draft will be lost.')) return; editing=entry.id; field.value=entry.text; mood.value=entry.mood; cancel.hidden=false; document.getElementById('journalSave').textContent='Save changes'; status.textContent='Editing entry. Save to keep your changes.'; saveDraft(); field.focus(); });
      const del=document.createElement('button'); del.type='button'; del.textContent='Delete'; del.setAttribute('aria-label',`Delete entry from ${date.textContent}`); del.addEventListener('click',()=>{ if(!confirm('Remove this entry from the journal? Local recovery copies and exports may still contain it.')) return; try { const next=sparkJournalModel.change(state.journalEntries,{type:'delete',id:entry.id}); const result=commitStateMutation('journal-delete',()=>{state.journalEntries=next;}); if(!result.ok) throw new Error('Could not save deletion. Your entry was kept.'); if(editing===entry.id) resetForm(); status.textContent='Entry removed. Recovery copies and exports may still contain it.'; render(); } catch(error) {status.textContent=error.message;} });
      controls.className='journal-actions'; controls.append(edit,del); li.append(controls); list.append(li);
    });
  }
  document.querySelectorAll('[data-journal-open]').forEach(button=>button.addEventListener('click',()=>{
    try { const saved=JSON.parse(sessionStorage.getItem(draftKey) || 'null'); if(saved && typeof saved.text==='string' && saved.text.length<=2000) {field.value=saved.text; mood.value=saved.mood || ''; editing=typeof saved.editing==='string'?saved.editing:null; cancel.hidden=!editing; document.getElementById('journalSave').textContent=editing?'Save changes':'Save entry';} } catch {}
    render(); dialog.showModal(); document.getElementById('sparkJournalTitle').focus();
  }));
  document.getElementById('journalClose').addEventListener('click',()=>dialog.close());
  document.getElementById('journalDiscard').addEventListener('click', () => {
    if (field.value && !confirm('Clear this draft? Saved entries will stay in your journal.')) return;
    resetForm();
    status.textContent = 'Draft cleared.';
  });
  field.addEventListener('input',saveDraft); mood.addEventListener('change',saveDraft);
  cancel.addEventListener('click',()=>{resetForm(); status.textContent='Editing cancelled.';});
  document.getElementById('journalForm').addEventListener('submit',event=>{
    event.preventDefault();
    try {
      const id=editing || (globalThis.crypto?.randomUUID?.() || `j-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      const next=sparkJournalModel.change(state.journalEntries,{type:editing?'edit':'create',id,at:Date.now(),text:field.value,mood:mood.value});
      const result=commitStateMutation('journal-save',()=>{state.journalEntries=next;});
      if(!result.ok) throw new Error('Could not save. Your draft remains in this tab.');
      resetForm(); status.textContent='Entry saved in this browser.'; render();
    } catch(error) {status.textContent=error.message;}
  });
  document.getElementById('journalExport').addEventListener('click',()=>{
    if (!confirm('Download an unencrypted file containing every saved journal entry? Keep this file private.')) return;
    try { const entries=sparkJournalModel.read(state.journalEntries); const blob=new Blob([JSON.stringify({format:'SPARK_JOURNAL',version:1,entries},null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='spark-journal.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); status.textContent='Journal export prepared. Use Data & Backup for a restorable full backup.'; }
    catch(error) {status.textContent=error.message;}
  });
})();

// A focus intention is optional and kept separate from saved history and backups.
(() => {
  const input = document.getElementById('focusIntention');
  if (!input) return;
  const key = 'spark-focus-tab-intention-v1';
  try { input.value = (sessionStorage.getItem(key) || '').slice(0,120); } catch {}
  input.addEventListener('input', () => {
    try { sessionStorage.setItem(key,input.value); }
    catch { document.getElementById('focusIntentionNote').textContent = 'Could not keep this intention after a reload.'; }
  });
})();
