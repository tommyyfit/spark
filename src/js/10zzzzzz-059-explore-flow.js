// A direct route to the second Explore section when the workspace stacks.
// Do not change the router hash, record activity, or duplicate the tools.
(() => {
  const view = document.getElementById('view-explore');
  const top = view?.querySelector(':scope > .page-top');
  const heading = view?.querySelector('#sparkOtherToolsTitle');
  if (!top || !heading || top.querySelector('.explore-tools-jump')) return;

  const jump = document.createElement('button');
  jump.type = 'button';
  jump.className = 'explore-tools-jump';
  jump.textContent = 'Everyday tools';
  jump.setAttribute('aria-label', 'Jump to everyday tools');
  jump.setAttribute('aria-controls', heading.id);
  const ns = 'http://www.w3.org/2000/svg';
  const arrow = document.createElementNS(ns, 'svg');
  arrow.setAttribute('class', 'spark-icon');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.setAttribute('focusable', 'false');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#spark-icon-right');
  arrow.append(use);
  jump.append(arrow);
  if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
  jump.addEventListener('click', () => {
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: 'start', behavior: 'instant'});
  });
  top.append(jump);
})();
