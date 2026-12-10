'use strict';

const $ = selector => document.querySelector(selector);
const root = document.documentElement;
const mobile = matchMedia('(max-width: 880px)');
const drawer = $('#sidebar');
const shade = $('#shade');
const menuToggles = [...document.querySelectorAll('[data-menu]')];
const groups = [...document.querySelectorAll('.nav-group')];
const chapters = [...document.querySelectorAll('.chapter')];
const headings = chapters.map(chapter => [...chapter.querySelectorAll('h2.entry,h3.entry')]);
const currentTitle = $('#current-tab');
const theme = $('#theme');
const toast = $('#toast');
const dialog = $('#search-dialog');
const input = $('#query');
const results = $('#results');
const entries = [...document.querySelectorAll('main [data-text]')].map(node => ({
  node,
  id: node.id || node.closest('[id]').id,
  chapter: node.closest('.chapter').dataset.title,
  text: node.textContent
}));
let toastTimer;
let queued = false;
let selectedChapter = -1;
let selectedHeading = '';
let previousQuery = '';
let highlighted = [];

function notify(message) {
  toast.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.textContent = ''; }, 2000);
}

function setMenu(open) {
  root.classList.toggle('drawer-open', mobile.matches && open);
  root.classList.toggle('rail-closed', !mobile.matches && !open);
  shade.hidden = !mobile.matches || !open;
  drawer.inert = !open;
  document.querySelector('.workspace').inert = mobile.matches && open;
  menuToggles.forEach(button => {
    button.setAttribute('aria-controls', 'sidebar');
    button.setAttribute('aria-expanded', String(open));
  });
  if (mobile.matches && open) drawer.querySelector('button').focus();
}

function closeMobileMenu(returnFocus = false) {
  if (!mobile.matches || !root.classList.contains('drawer-open')) return;
  setMenu(false);
  if (returnFocus) $('.menu-toggle').focus();
}

function syncLayout() { setMenu(!mobile.matches); }
syncLayout();
mobile.addEventListener('change', syncLayout);
menuToggles.forEach(button => button.addEventListener('click', () => {
  const opening = drawer.inert;
  setMenu(opening);
  if (!opening) $('.menu-toggle').focus();
}));
shade.addEventListener('click', () => closeMobileMenu(true));
drawer.addEventListener('click', event => {
  if (event.target.closest('a')) closeMobileMenu();
});
document.addEventListener('keydown', event => {
  if (!root.classList.contains('drawer-open')) return;
  if (event.key === 'Escape') closeMobileMenu(true);
  if (event.key !== 'Tab') return;
  const items = [...drawer.querySelectorAll('a,button')].filter(el => el.getClientRects().length);
  if (event.shiftKey && document.activeElement === items[0]) {
    event.preventDefault(); items.at(-1).focus();
  } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
    event.preventDefault(); items[0].focus();
  }
});

function themeLabel() {
  const label = root.dataset.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';
  theme.setAttribute('aria-label', label);
  theme.title = label;
}
themeLabel();
theme.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem('efb-theme', root.dataset.theme); } catch {}
  themeLabel();
});

function positionIndex(nodes, top) {
  let index = -1;
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].getBoundingClientRect().top > top) break;
    index = i;
  }
  return index;
}

function trackReading() {
  queued = false;
  const limit = document.documentElement.scrollHeight - innerHeight;
  const percent = limit > 0 ? Math.min(100, Math.max(0, Math.round(scrollY / limit * 100))) : 100;
  const top = $('.toolbar').offsetHeight + 24;
  const index = limit > 0 && scrollY >= limit - 2 ? chapters.length - 1 : Math.max(0, positionIndex(chapters, top));
  if (selectedChapter !== index) {
    groups.forEach((g, i) => {
      g.classList.toggle('active', i === index);
      const a = g.querySelector('.nav-tab');
      if (i === index) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
    currentTitle.textContent = chapters[index].dataset.title;
    selectedChapter = index;
  }
  const heading = headings[index][positionIndex(headings[index], top)]?.id || '';
  if (selectedHeading !== heading) {
    document.querySelectorAll('.subnav a[aria-current]').forEach(a => a.removeAttribute('aria-current'));
    if (heading) drawer.querySelector('a[href="#'+CSS.escape(heading)+'"]')?.setAttribute('aria-current','location');
    selectedHeading = heading;
  }
  $('#percentage').textContent = percent + '%';
  $('#progress').value = percent;
  root.style.setProperty('--progress', percent + '%');
  $('#up').hidden = scrollY < 350;
}
function queueReading() {
  if (!queued) { queued = true; requestAnimationFrame(trackReading); }
}
addEventListener('scroll', queueReading, {passive:true});
addEventListener('resize', queueReading);
addEventListener('load', queueReading);
new ResizeObserver(queueReading).observe($('#reader'));
trackReading();
$('#up').addEventListener('click', () => {
  history.replaceState(null, '', location.pathname + location.search + '#title');
  scrollTo({top:0});
  $('#reader').focus({preventScroll:true});
});

function reveal(id) {
  const target = document.getElementById(id);
  if (!target) return;
  const details = target.closest('details');
  if (details) details.open = true;
  if (location.hash !== '#' + id) location.hash = id;
  else target.scrollIntoView();
}
function revealFragment() {
  let id;
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
  const details = document.getElementById(id)?.closest('details');
  if (details && !details.open) { details.open = true; document.getElementById(id).scrollIntoView(); }
}
addEventListener('hashchange', revealFragment);
revealFragment();

$('#reader').addEventListener('click', async event => {
  const button = event.target.closest('.copy');
  if (!button) return;
  const href = new URL(location.href);
  href.hash = button.closest('[id]').id;
  try {
    await navigator.clipboard.writeText(href.href);
    notify('Ссылка скопирована');
  } catch {
    const field = document.createElement('textarea');
    field.value = href.href;
    field.style.position = 'fixed';
    field.style.top = '0';
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    button.focus({preventScroll:true});
    if (copied) notify('Ссылка скопирована');
    else window.prompt('Скопируйте ссылку на пункт', href.href);
  }
});

function clearMarks() {
  for (const mark of highlighted) {
    const parent = mark.parentNode;
    mark.replaceWith(document.createTextNode(mark.textContent));
    parent.normalize();
  }
  highlighted = [];
}

// Match offsets refer to the unbroken paragraph, including text split by inline emphasis.
function highlight(entry, ranges) {
  const walker = document.createTreeWalker(entry.node, NodeFilter.SHOW_TEXT);
  const chunks = [];
  let pos = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    chunks.push({node, start:pos, end:pos + node.length});
    pos += node.length;
  }
  for (const {node,start,end} of chunks) {
    const overlaps = ranges.filter(r => r.start < end && r.end > start);
    if (!overlaps.length) continue;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const r of overlaps) {
      const first = Math.max(start,r.start)-start;
      const after = Math.min(end,r.end)-start;
      frag.append(node.data.slice(last,first));
      const mark = document.createElement('mark');
      mark.textContent = node.data.slice(first,after);
      frag.append(mark); highlighted.push(mark); last = after;
    }
    frag.append(node.data.slice(last));
    node.replaceWith(frag);
  }
}

function showResults() {
  const query = input.value.trim();
  if (query === previousQuery && query) return;
  previousQuery = query;
  clearMarks();
  results.replaceChildren();
  if (!query) { $('#search-summary').textContent = 'Введите слово, фразу или номер пункта'; return; }
  const parts = query.split(/\s+/u).map(part => [...part].map(ch => /[\w\u0400-\u04ff]/u.test(ch)
    ? ch : '\\u{' + ch.codePointAt(0).toString(16) + '}').join(''));
  const pattern = new RegExp(parts.join('\\s+'), 'giu');
  let total = 0;
  const frag = document.createDocumentFragment();
  for (const entry of entries) {
    const matches = [...entry.text.matchAll(pattern)];
    if (!matches.length) continue;
    total += matches.length;
    const ranges = matches.map(m => ({start:m.index,end:m.index+m[0].length}));
    highlight(entry,ranges);
    const first = ranges[0], left = Math.max(0,first.start-44), right = Math.min(entry.text.length,first.end+72);
    const btn = document.createElement('button');
    btn.type='button'; btn.className='result'; btn.dataset.target=entry.id;
    const section = document.createElement('small'); section.textContent=entry.chapter;
    const hit = document.createElement('mark'); hit.textContent=entry.text.slice(first.start,first.end);
    btn.append(section,(left?'…':'')+entry.text.slice(left,first.start),hit,entry.text.slice(first.end,right)+(right<entry.text.length?'…':''));
    frag.append(btn);
  }
  results.append(frag);
  $('#search-summary').textContent = total ? 'Совпадений: ' + total : 'Совпадений нет';
}
function openSearch() {
  closeMobileMenu();
  if (!dialog.open) dialog.showModal();
  showResults(); input.focus(); input.select();
}
$('#open-search').addEventListener('click',openSearch);
$('#close-search').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{
  if(event.target!==dialog) return;
  const box=dialog.getBoundingClientRect();
  if(event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dialog.close();
});
results.addEventListener('click',event=>{
  const btn=event.target.closest('[data-target]');
  if(btn){dialog.close();reveal(btn.dataset.target);}
});
input.addEventListener('input',showResults);
dialog.addEventListener('keydown',event=>{
  const buttons=[...results.querySelectorAll('button')];
  if(!buttons.length)return;
  const i=buttons.indexOf(document.activeElement);
  if(event.key==='ArrowDown' || event.key==='ArrowUp'){
    event.preventDefault();
    buttons[event.key==='ArrowDown'?(i+1)%buttons.length:(i<1?buttons.length-1:i-1)].focus();
  } else if(event.key==='Enter' && document.activeElement===input){event.preventDefault();buttons[0].click();}
});
addEventListener('keydown',event=>{
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();openSearch();}
});
