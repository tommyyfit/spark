// V39: evidence-informed, optional practices. User-entered notes exist only in RAM while this dialog is open.
(() => {
  const dialog = document.getElementById('sparkToolDialog');
  const content = document.getElementById('sparkToolContent');
  const eyebrow = document.getElementById('sparkToolEyebrow');
  if (!dialog || !content || !eyebrow) return;
  let opener = null, active = '', step = 0, notes = [];
  const exercises = {
    low: {
      label:'LOW ENERGY', title:'One small thing is enough',
      intro:'You can choose to rest. If you feel up to trying something, start here.',
      steps:[
        ['What might matter right now?', 'Choose care, connection or a little enjoyment. Picture one thing you used to like, even if it feels distant today.', 'A direction, if one comes to mind'],
        ['Try the smallest version', 'For care, put a glass of water within reach. For connection, draft “Could we talk?” For enjoyment, look out of a window for a moment. Pick one or make it smaller.', 'A step that feels possible'],
        ['Choose a moment', 'Try it now, or pair it with something familiar like making tea. Notice how it feels. You can stop, change the plan or ask someone to join you.', 'When might it fit?']
      ],
      finish:'There is no need to feel different straight away. If this keeps being hard or gets in the way of daily life, a doctor or mental health professional can help.'
    },
    ground: {
      label:'GROUNDING', title:'Come back to the present', intro:'Move at your own pace. Keep your eyes open, skip a step or stop whenever you want.',
      steps:[
        ['Notice where you are','Look around and name a few things you can see. Notice their shapes or colors.'],
        ['Feel your support','If comfortable, notice your feet on the floor or the chair beneath you. Gently press your feet down.'],
        ['Reconnect with the room','Notice a few sounds around you. Gently move your hands, then look around again.']
      ], finish:'Notice what you need next. It is okay if you feel the same.'
    },
    thought: {
      label:'MAKING ROOM', title:'Notice a difficult thought', intro:'You do not need to push the thought away or convince yourself it is false.',
      steps:[
        ['Name what is happening','Silently notice: “I am having the thought that…” You do not have to write anything.','Optional: which thought is showing up?'],
        ['Make some room','Treat the thought as something the mind is producing. You do not have to solve it right now.'],
        ['Choose your next move','What is one kind or useful action you could take while the thought is here?','Optional: one small next action']
      ], finish:'You can return to your day even if the thought is still present.'
    },
    step: {
      label:'MEANINGFUL ACTION', title:'Choose one small step', intro:'A tiny action toward something meaningful can count, even on a hard day.',
      steps:[
        ['What matters today?','Think of a value: health, connection, rest, learning, kindness or something else.','Optional: what matters to you?'],
        ['Make it manageable','Choose one action small enough for your current energy. Asking for support counts.','Optional: my next small step'],
        ['Make space for it','When and where could you take the step? If it feels too big, make it smaller.','Optional: when and where?']
      ], finish:'You have chosen a direction, not a new obligation. Adjust the step if needed.'
    },
    kind: {
      label:'SELF-COMPASSION', title:'Treat yourself as a friend', intro:'Self-compassion is about making space for difficulty rather than forcing positive thoughts.',
      steps:[
        ['Acknowledge the moment','Without judging yourself, notice: “This is a difficult moment.”'],
        ['Remember common humanity','Everyone faces moments of uncertainty or struggle. You are not required to handle everything perfectly.'],
        ['Offer a kind response','What would you say to a friend in the same situation? Could you offer yourself a few of those words?','Optional: a kind phrase to myself']
      ], finish:'A gentle next step can be rest, connection or simply continuing your day.'
    },
    worry: {
      label:'WORRY PARKING', title:'Put a worry down for now', intro:'This exercise helps separate something actionable from rumination. It does not promise to remove anxiety.',
      steps:[
        ['Name one worry','Choose just one thing that has been looping in your mind. You may keep it to yourself.','Optional: the worry'],
        ['What is in your control?','Is there one practical step you can take, or is this something uncertain that cannot be solved right now?'],
        ['Choose where it belongs','If action is possible, pick a small next step. Otherwise, give yourself permission to revisit this later.','Optional: my step, or when I will revisit it']
      ], finish:'You do not need to settle the worry right now. Return your attention to something present.'
    },
    winddown: {
      label:'EVENING RESET', title:'Leave room for rest', intro:'A brief wind-down for transitions and evenings. You can use it at any time of day.',
      steps:[
        ['Notice the transition','Find a comfortable position. Look at something restful or notice sounds nearby.'],
        ['Let the day be enough','Without grading yourself, notice one thing you handled today. Rest is not something you must earn.','Optional: one thing I handled'],
        ['Make tomorrow easier','What is one tiny thing you could prepare, or choose to leave until tomorrow?','Optional: a gentle next step']
      ], finish:'Let this be a stopping point. There is nothing else to complete here.'
    }
  };
  function el(tag, text='', cls='') { const node=document.createElement(tag); if(text) node.textContent=text; if(cls) node.className=cls; return node; }
  function button(text, handler, cls) { const node=el('button',text,cls); node.type='button'; node.addEventListener('click',handler); return node; }
  function heading(title,text) { const h=el('h2',title); h.id='sparkToolTitle'; h.tabIndex=-1; content.append(h); if(text) content.append(el('p',text,'spark-tool-intro')); }
  function link(label,url) { const a=el('a',label); a.href=url; if(!url.startsWith('tel:')) { a.target='_blank'; a.rel='noopener noreferrer'; } return a; }
  function focusHeading() { content.querySelector('h2')?.focus({preventScroll:true}); }
  function stepHeading(name, ordinal) {
    const h=el('h3',name); h.tabIndex=-1;
    // The accessible heading includes the ordinal exactly once, without a second live-region announcement.
    h.prepend(el('span',ordinal + ': ','sr-only'));
    return h;
  }
  function focusStep() {
    const h=content.querySelector('.spark-tool-step h3');
    if(!h) return;
    h.focus({preventScroll:true});
    // A previous step may have been scrolled to its controls. Reveal the new heading inside the modal.
    h.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
  }
  function stepTo(n) { step=n; render(); focusStep(); }
  function render() {
    content.replaceChildren(); const item=exercises[active]; if(!item) return;
    eyebrow.textContent=item.label; heading(item.title,item.intro);
    if(step < item.steps.length) {
      const [name,explanation,inputLabel]=item.steps[step];
      const ordinal=`Step ${step+1} of ${item.steps.length}`;
      const count=el('div',ordinal.toUpperCase(),'spark-tool-count'); count.setAttribute('aria-hidden','true'); content.append(count);
      const panel=el('section','','spark-tool-step'); panel.append(stepHeading(name,ordinal),el('p',explanation));
      if(inputLabel) {
        const label=el('label',inputLabel); const field=el('textarea'); field.spellcheck=false; field.autocomplete='off'; field.rows=3; field.maxLength=400;
        field.placeholder='Optional · only while this dialog is open'; field.value=notes[step] || '';
        field.addEventListener('input',()=>{ notes[step]=field.value; });
        label.append(field); panel.append(label);
      }
      content.append(panel);
      const actions=el('div','','spark-tool-actions');
      if(step>0) actions.append(button('Back',()=>stepTo(step-1),'spark-tool-secondary'));
      actions.append(button(step===item.steps.length-1?'Finish practice':'Next step',()=>stepTo(step+1),'spark-tool-primary'));
      content.append(actions);
    } else {
      const panel=el('section','','spark-tool-step'); panel.append(stepHeading('Take what is useful','Practice complete'),el('p',item.finish)); content.append(panel);
      const actions=el('div','','spark-tool-actions');
      actions.append(button('Go back',()=>stepTo(item.steps.length-1),'spark-tool-secondary'),button('Done',()=>dialog.close(),'spark-tool-primary'));
      content.append(actions);
      const feedback=el('section','','spark-v41-feedback');feedback.setAttribute('aria-label','Optional practice feedback');
      const prompt=el('p','Was this useful for you?');prompt.append(el('small',' Optional · never saved'));
      const choices=el('div');choices.setAttribute('role','group');choices.setAttribute('aria-label','Was the practice useful?');
      const response=el('p','','spark-v41-response');response.setAttribute('role','status');response.setAttribute('aria-live','polite');
      for(const [label,value] of [['Yes','yes'],['Not really','no'],['Skip','skip']]) {
        choices.append(button(label,()=>{
          response.textContent=value==='no'?'That is okay. Another approach or a break may work better. Nothing was saved.':'Thank you. No response was saved.';
          choices.querySelectorAll('button').forEach(control=>control.disabled=true);
        },'spark-v41-feedback-button'));
      }
      feedback.append(prompt,choices,response);content.append(feedback);
    }
    if(item.steps.some(s=>s[2])) content.append(el('p','Optional writing remains in this dialog as you move between steps. It is never saved or uploaded and is cleared when you close the dialog.','spark-tool-note'));
    const bottom=el('div','','spark-tool-quiet-exit');
    bottom.append(button('End this practice',()=>dialog.close(),'spark-tool-secondary'));
    content.append(bottom);
  }
  function showSources() {
    eyebrow.textContent='ABOUT SPARK';
    heading('Privacy & sources','Your saved notes stay in this browser profile. They are not encrypted here. Someone who uses the same profile may be able to read them.');
    const privacy=el('section','','spark-privacy-summary');
    privacy.append(el('h3','Where your writing goes'));
    const facts=el('dl');
    for (const [label,text] of [
      ['In a practice','Writing in a guided exercise disappears when you close it.'],
      ['In this tab','A journal draft or focus intention can survive a reload.'],
      ['In this browser','Saved entries, mood notes, activity and settings stay here, along with local recovery copies.'],
      ['In a download','A full backup can be protected with a password. Journal and history exports are readable without one.']
    ]) {
      const row=el('div'); row.append(el('dt',label),el('dd',text)); facts.append(row);
    }
    privacy.append(facts); content.append(privacy);
    const notes=el('section','','spark-privacy-block');
    notes.append(el('h3','If you want to erase your data'),
      el('p','Close other SPARK tabs first. In your browser settings, clear all site data for this address, including local storage and IndexedDB. This can affect other apps on the same web address. SPARK will not open offline again until you revisit it online.'),
      el('p','Clearing the browser does not erase downloaded files or copies stored elsewhere. Delete those separately if you want to remove them.'));
    content.append(notes);
    const online=el('section','','spark-privacy-block');
    online.append(el('h3','When you visit a site'),
      el('p','SPARK includes no advertising or analytics. Its host handles technical requests, including IP addresses. External links open another service with its own privacy policy.'));
    const notice=document.querySelector('meta[name="operator-privacy"]')?.content;
    if (notice) online.append(link('Site operator, privacy notice and contact',notice));
    content.append(online);
    const panel=el('section','','spark-privacy-block');
    panel.append(el('h3','What the research says'),
      el('p','SPARK offers general wellbeing exercises, not a diagnosis or treatment. The sources below describe the practices. They are not clinical evidence that this app treats depression or any other condition.'),
      el('p','Some breathing exercises may reduce perceived stress. Research on structured behavioural activation involves much more than a short activity prompt.'),
      el('p','Mindfulness can feel uncomfortable. Stop if you feel worse. Try noticing an object in the room or talking to someone you trust. Speak with a clinician if distress persists.'));
    const list=el('ul'); [
      ['Breathwork and stress · Fincham et al.','https://pubmed.ncbi.nlm.nih.gov/36624160/'],
      ['Behavioural activation · Cochrane review','https://pubmed.ncbi.nlm.nih.gov/32628293/'],
      ['WHO: Doing What Matters in Times of Stress','https://www.who.int/publications/i/item/9789240003927'],
      ['NHS: Mindfulness','https://www.nhs.uk/mental-health/self-help/tips-and-support/mindfulness/'],
      ['NHS: Breathing exercises for stress','https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/'],
      ['NHS: Tackling worries and worry time','https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/self-help-cbt-techniques/tackling-your-worries/']
    ].forEach(([title,url])=>{ const li=el('li'); li.append(link(title,url)); list.append(li); });
    panel.append(list); content.append(panel);
    focusHeading();
  }
  // The shared tool dialog may light-dismiss only in read-only Sources mode.
  sparkEnableLightDismiss(dialog, () => active === 'sources');
  function openTool(trigger, key) {
    if (dialog.open || !(key === 'sources' || Object.hasOwn(exercises, key))) return;
    opener=trigger; active=key; step=0; notes=[]; content.replaceChildren();
    if (active === 'sources') showSources(); else render();
    dialog.showModal(); dialog.scrollTop=0; focusHeading();
  }
  document.querySelectorAll('[data-spark-tool]').forEach(trigger =>
    trigger.addEventListener('click', () => openTool(trigger, trigger.dataset.sparkTool)));
  const suggestion = document.getElementById('sparkPauseGo');
  suggestion?.addEventListener('spark-tool-request', event => openTool(suggestion, event.detail));
  document.getElementById('sparkToolClose')?.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{ if (dialog.open) return; notes=[]; content.replaceChildren(); opener?.focus({preventScroll:true}); opener=null; });
})();
