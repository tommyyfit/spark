import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/js/10o-v33-mindfulness.js', import.meta.url), 'utf8');

function practiceHarness() {
  let now = 0;
  let scheduled;
  const lifecycle = {};
  class Element {
    listeners = new Map();
    attributes = new Map();
    dataset = {};
    style = {};
    isConnected = true;
    open = false;
    addEventListener(name, listener) { this.listeners.set(name, listener); }
    setAttribute(name, value) { this.attributes.set(name, value); }
    hasAttribute(name) { return this.attributes.has(name); }
    getClientRects() { return [1]; }
    click() { this.listeners.get('click')?.(); }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; this.listeners.get('close')?.(); }
  }

  const nodes = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, new Element());
    return nodes.get(id);
  };
  for (const [id, values] of [['mindfulModes', ['senses', 'breath', 'body', 'kind', 'sounds', 'open', 'silent']], ['mindfulDurations', ['60', '180', '300', '600', '900']]]) {
    const choices = values.map(value => ({ value, set checked(on) { if (on) selected = choices.find(choice => choice.value === value); } }));
    let selected = choices[0];
    get(id).querySelector = selector => selector === 'input:checked' ? selected : choices.find(choice => selector === `input[value="${choice.value}"]`);
  }
  const hero = get('pauseRoomStart');
  hero.dataset.pausePractice = 'senses';
  hero.setAttribute('data-start-now', '');
  const kind = new Element();
  kind.dataset.pausePractice = 'kind';
  const reflection = new Element();
  reflection.dataset.mindfulFeedback = 'same';
  get('mindfulFeedback').querySelectorAll = () => [reflection];
  const document = {
    getElementById: get,
    querySelectorAll: () => [hero, kind],
    body: { classList: { contains: () => false } },
    addEventListener(name, listener) { this[name] = listener; },
    hidden: false
  };
  vm.runInNewContext(source, {
    document, HTMLElement: Element, performance: { now: () => now },
    setInterval(callback) { scheduled = callback; return 1; },
    clearInterval() { scheduled = undefined; },
    addEventListener(name, listener) { lifecycle[name] = listener; }
  });
  return {
    get, hero, kind, reflection, document, lifecycle,
    advance(ms) { now += ms; scheduled?.(); }
  };
}

test('one-tap pause finishes and clears private reflection on close', () => {
  const { get, hero, reflection, document, advance } = practiceHarness();
  hero.click();
  assert.equal(get('mindfulDialog').dataset.session, 'running');
  assert.equal(get('mindfulTime').textContent, '01:00');
  advance(60000);
  assert.equal(get('mindfulFeedback').hidden, false);
  reflection.click();
  assert.equal(reflection.attributes.get('aria-pressed'), 'true');
  assert.match(get('mindfulFeedbackResponse').textContent, /feel the same/);
  get('mindfulStart').click();
  assert.equal(get('mindfulDialog').open, false);
  assert.equal(get('mindfulFeedbackResponse').textContent, '');
  assert.equal(reflection.attributes.get('aria-pressed'), 'false');
  assert.equal(document.activeElement, hero);
});

test('a preset waits for Start and a hidden tab never finishes the practice', () => {
  const { get, kind, document, advance } = practiceHarness();
  kind.click();
  assert.match(get('mindfulPromptTitle').textContent, /Self-kindness/);
  assert.equal(get('mindfulDialog').dataset.session, 'ready');
  get('mindfulStart').click();
  document.hidden = true;
  advance(70000);
  assert.equal(get('mindfulDialog').dataset.session, 'paused');
  assert.equal(get('mindfulFeedback').hidden, true);
  document.hidden = false;
  get('mindfulStart').click();
  advance(1000);
  assert.equal(get('mindfulDialog').dataset.session, 'finished');
});

test('Stop returns to setup and cancels completion', () => {
  const { get, hero, advance } = practiceHarness();
  hero.click();
  get('mindfulReset').click();
  advance(60000);
  assert.equal(get('mindfulDialog').dataset.session, 'ready');
  assert.equal(get('mindfulFeedback').hidden, true);
  assert.equal(get('mindfulTime').textContent, '01:00');
});


test('15 minute practice and distinct modes are selectable', () => {
  const { get, kind, advance } = practiceHarness();
  kind.click();
  const modes = get('mindfulModes');
  const durations = get('mindfulDurations');
  durations.querySelector('input[value="900"]').checked = true;
  durations.listeners.get('change')();
  assert.equal(get('mindfulTime').textContent, '15:00');
  for (const [mode, text] of [['sounds', /Sounds/], ['open', /Open awareness/], ['silent', /Self-guided/]]) {
    modes.querySelector(`input[value="${mode}"]`).checked = true;
    modes.listeners.get('change')();
    assert.match(get('mindfulPromptTitle').textContent, text);
  }
  get('mindfulStart').click();
  advance(900000);
  assert.equal(get('mindfulDialog').dataset.session, 'finished');
});

test('page suspension pauses practice rather than recording completion', () => {
  const { get, hero, lifecycle, advance } = practiceHarness();
  hero.click();
  advance(10000);
  lifecycle.pagehide();
  advance(100000);
  assert.equal(get('mindfulDialog').dataset.session, 'paused');
  assert.equal(get('mindfulFeedback').hidden, true);
  assert.equal(get('mindfulTime').textContent, '00:50');
  get('mindfulStart').click();
  advance(50000);
  assert.equal(get('mindfulDialog').dataset.session, 'finished');
});
