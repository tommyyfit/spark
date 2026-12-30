import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../src/js/00b-dialog-dismissal.js',import.meta.url),'utf8')+'\n'+fs.readFileSync(new URL('../src/js/10n-v32-toolkit.js',import.meta.url),'utf8');

function mount() {
  let focused;
  const focuses=[];
  class Element {
    constructor(tag) { this.tag=tag; this.children=[]; this.listeners=new Map(); this.attributes=new Map(); this.dataset={}; this.className=''; this.open=false; }
    set textContent(value) { this.children=[String(value)]; }
    get textContent() { return this.children.map(node=>typeof node==='string'?node:node.textContent).join(''); }
    append(...nodes) { this.children.push(...nodes); }
    prepend(node) { this.children.unshift(node); }
    replaceChildren(...nodes) { this.children=nodes; }
    addEventListener(name,callback) { this.listeners.set(name,callback); }
    fire(name,event={}) { this.listeners.get(name)?.(event); }
    getBoundingClientRect() { return {left:100,right:500,top:50,bottom:400}; }
    click() { this.fire('click'); }
    focus(options) { focused=this; focuses.push(this); this.focusOptions=options; }
    scrollIntoView(options) { this.scrollOptions=options; }
    setAttribute(name,value) { this.attributes.set(name,value); }
    querySelectorAll(selector) {
      const match=(node,s)=>s.startsWith('.')?node.className.split(' ').includes(s.slice(1)):node.tag===s;
      if(selector.includes(' ')) {const [parent,...rest]=selector.split(' '); return this.querySelectorAll(parent).flatMap(node=>node.querySelectorAll(rest.join(' ')));}
      const result=[];
      for(const node of this.children) if(typeof node!=='string') {
        if(match(node,selector)) result.push(node);
        result.push(...node.querySelectorAll(selector));
      }
      return result;
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0]; }
    showModal() { this.open=true; }
    close() { this.open=false; this.fire('close'); }
  }
  const get=id=>nodes.get(id);
  const nodes=new Map(['sparkToolDialog','sparkToolContent','sparkToolEyebrow','sparkToolClose'].map(id=>[id,new Element('div')]));
  const triggers=['low','ground','sources'].map(name=>{const el=new Element('button'); el.dataset.sparkTool=name; return el;});
  const document={getElementById:get,createElement:tag=>new Element(tag),querySelectorAll:()=>triggers,querySelector:()=>null};
  vm.runInNewContext(source,{document});
  return {dialog:get('sparkToolDialog'),content:get('sparkToolContent'),close:get('sparkToolClose'),triggers,focuses,focused:()=>focused};
}

test('A step change focuses the current heading with a single accessible ordinal',()=>{
  const {dialog,content,triggers,focused,focuses}=mount();
  triggers[1].click();
  assert.equal(dialog.open,true);
  assert.equal(focused().textContent,'Come back to the present');
  const ordinal=content.querySelector('.spark-tool-count');
  assert.equal(ordinal.textContent,'STEP 1 OF 3');
  assert.equal(ordinal.attributes.get('aria-hidden'),'true');
  assert.equal(content.querySelector('.spark-tool-step h3').textContent,'Step 1 of 3: Notice where you are');
  const prior=focuses.length;
  content.querySelector('.spark-tool-primary').click();
  assert.equal(focuses.length,prior+1);
  assert.equal(focused().tag,'h3');
  assert.equal(focused().tabIndex,-1);
  assert.equal(focused().textContent,'Step 2 of 3: Feel your support');
  assert.equal(focused().children[0].className,'sr-only');
  assert.equal(focused().scrollOptions.block,'nearest');
  content.querySelector('.spark-tool-secondary').click();
  assert.equal(focused().textContent,'Step 1 of 3: Notice where you are');
  for(let n=0;n<3;n++) content.querySelector('.spark-tool-primary').click();
  assert.equal(focused().textContent,'Practice complete: Take what is useful');
  content.querySelector('.spark-tool-secondary').click();
  assert.equal(focused().textContent,'Step 3 of 3: Reconnect with the room');
  content.querySelector('.spark-tool-primary').click();
  content.querySelector('.spark-tool-primary').click();
  assert.equal(dialog.open,false);
  assert.equal(focused(),triggers[1]);
  assert.equal(content.children.length,0);
});

test('Optional writing is preserved while stepping but cleared on close; original launcher regains focus',()=>{
  const {dialog,content,triggers,focused}=mount();
  triggers[0].click();
  const field=content.querySelector('textarea');
  field.value='temporary note';
  field.fire('input');
  content.querySelector('.spark-tool-primary').click();
  content.querySelector('.spark-tool-secondary').click();
  assert.equal(content.querySelector('textarea').value,'temporary note');
  dialog.close();
  assert.equal(focused(),triggers[0]);
  assert.equal(content.children.length,0);
  triggers[0].click();
  assert.equal(content.querySelector('textarea').value,'');
});

test('Sources dialog retains its own heading and returns focus to its launcher',()=>{
  const {dialog,content,triggers,focused}=mount();
  triggers[2].click();
  assert.equal(focused().textContent,'What these practices are based on');
  assert.equal(content.querySelector('.spark-tool-count'),undefined);
  dialog.close();
  assert.equal(focused(),triggers[2]);
});

test('Short touch layout and reduced motion are isolated from normal desktop/portrait styles',()=>{
  const css=fs.readFileSync(new URL('../src/css/zzzz-052-mobile-accessibility.css',import.meta.url),'utf8');
  assert.match(css,/@media \(min-width:821px\) and \(max-height:520px\) and \(orientation:landscape\) and \(pointer:coarse\)/);
  assert.match(css,/min-height:44px!important/);
  assert.match(css,/max-height:calc\(100dvh - max\(8px,env\(safe-area-inset-top,0px\)\) - max\(8px,env\(safe-area-inset-bottom,0px\)\)\)!important/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)[\s\S]*dialog\[open\]::backdrop[\s\S]*animation:none!important; transition:none!important/);
});


function pointer(dialog, overrides={}) {
  return { target:dialog,clientX:10,clientY:100,button:0,isPrimary:true,pointerId:1,detail:1,
    preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;},...overrides };
}
function backdropClick(dialog, overrides={}) {
  const event=pointer(dialog,overrides);
  dialog.fire('pointerdown',event);dialog.fire('pointerup',event);dialog.fire('click',event);
  return event;
}

test('Privacy & Sources dismisses on a genuine backdrop click and restores its opener',()=>{
  const {dialog,triggers,focused}=mount();
  triggers[2].click();
  const event=pointer(dialog);
  dialog.fire('pointerdown',event);dialog.fire('pointerup',event);
  assert.equal(dialog.open,true,'do not close on pointerup before click');
  dialog.fire('click',event);
  assert.equal(dialog.open,false);
  assert.equal(event.prevented,true);
  assert.equal(event.stopped,true);
  assert.equal(focused(),triggers[2]);
});

test('Inside clicks, drags, secondary pointers, cancellation and synthetic click never dismiss Sources',()=>{
  const {dialog,content,triggers}=mount();
  triggers[2].click();
  backdropClick(dialog,{clientX:200}); // dialog padding, target is the dialog
  assert.equal(dialog.open,true);
  backdropClick(dialog,{target:content}); // child content
  assert.equal(dialog.open,true);
  dialog.fire('pointerdown',pointer(dialog,{clientX:200}));
  dialog.fire('pointerup',pointer(dialog));
  dialog.fire('click',pointer(dialog)); // inside to outside
  assert.equal(dialog.open,true);
  dialog.fire('pointerdown',pointer(dialog));
  dialog.fire('pointerup',pointer(dialog,{clientX:200}));
  dialog.fire('click',pointer(dialog,{clientX:200})); // outside to inside
  assert.equal(dialog.open,true);
  dialog.fire('pointerdown',pointer(dialog));
  dialog.fire('pointermove',pointer(dialog,{clientY:160}));
  dialog.fire('pointerup',pointer(dialog));
  dialog.fire('click',pointer(dialog)); // dragged and came back
  assert.equal(dialog.open,true);
  backdropClick(dialog,{button:2});
  assert.equal(dialog.open,true);
  backdropClick(dialog,{isPrimary:false});
  assert.equal(dialog.open,true);
  dialog.fire('pointerdown',pointer(dialog));
  dialog.fire('pointerup',pointer(dialog,{pointerId:2}));
  dialog.fire('click',pointer(dialog));
  assert.equal(dialog.open,true);
  dialog.fire('pointerdown',pointer(dialog));dialog.fire('pointercancel',pointer(dialog));
  dialog.fire('pointerup',pointer(dialog));dialog.fire('click',pointer(dialog));
  assert.equal(dialog.open,true);
  dialog.fire('click',pointer(dialog,{detail:0}));
  assert.equal(dialog.open,true);
  backdropClick(dialog);
  assert.equal(dialog.open,false);
});

test('Backdrop clicks cannot discard guided-practice notes, even after Sources was opened',()=>{
  const {dialog,content,triggers,focused}=mount();
  triggers[2].click();
  dialog.fire('pointerdown',pointer(dialog));dialog.fire('pointerup',pointer(dialog));
  dialog.close();
  triggers[0].click();
  const field=content.querySelector('textarea');field.value='unsaved private note';field.fire('input');
  backdropClick(dialog);
  assert.equal(dialog.open,true);
  assert.equal(content.querySelector('textarea').value,'unsaved private note');
  dialog.close();
  assert.equal(focused(),triggers[0]);
});
