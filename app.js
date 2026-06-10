/* ================================================================
   app.js — SmartSearch Autocomplete
   
   Modules:
   1.  Trie Data Structure
   2.  Data Loader        (parses .txt files)
   3.  Dataset Config     (cities + movies schemas)
   4.  App State
   5.  DOM References
   6.  Initialiser
   7.  Dataset Switcher
   8.  Category Tabs      (rebuilt dynamically per dataset)
   9.  Quick Chips        (rebuilt dynamically per dataset)
   10. Search Handler
   11. Dropdown Renderer
   12. Trie Visualizer
   13. Selection Manager
   14. History Manager
   15. Toast
   16. Helpers
================================================================ */

'use strict';

/* ================================================================
   1. TRIE DATA STRUCTURE
================================================================ */

class TrieNode {
  constructor() {
    this.children = {};
    this.isEnd    = false;
    this.meta     = null;   // { name, subtitle } — subtitle = state / genre+year
  }
}

class Trie {
  constructor() {
    this.root       = new TrieNode();
    this._nodeCount = 0;
  }

  insert(word, meta) {
    let node = this.root;
    for (const ch of word.toLowerCase()) {
      if (!node.children[ch]) {
        node.children[ch] = new TrieNode();
        this._nodeCount++;
      }
      node = node.children[ch];
    }
    node.isEnd = true;
    node.meta  = meta;
  }

  search(prefix, max = 12) {
    let node = this.root;
    for (const ch of prefix.toLowerCase()) {
      if (!node.children[ch]) return { res: [], node: null };
      node = node.children[ch];
    }
    const results = [];
    const dfs = (n, word) => {
      if (results.length >= max) return;
      if (n.isEnd) results.push({ word, meta: n.meta });
      for (const ch in n.children) dfs(n.children[ch], word + ch);
    };
    dfs(node, prefix.toLowerCase());
    return { res: results, node };
  }

  nodeAt(prefix) {
    let node = this.root;
    for (const ch of prefix.toLowerCase()) {
      if (!node.children[ch]) return null;
      node = node.children[ch];
    }
    return node;
  }

  get nodeCount() { return this._nodeCount; }
}

/* ================================================================
   2. DATA LOADER
   
   File format (same for both datasets):
     # Name
     Subtitle   (state  OR  Genre · Year)
================================================================ */

async function loadDataFile(url) {
  const text = await fetch(url).then(r => r.text());
  const items = [];
  let pendingName = null;

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      pendingName = line.slice(1).trim();
    } else if (pendingName !== null) {
      items.push({ name: pendingName, subtitle: line });
      pendingName = null;
    }
  }
  return items;
}

function buildTrie(items) {
  const trie = new Trie();
  items.forEach(item => trie.insert(item.name, item));
  return trie;
}

/* ================================================================
   3. DATASET CONFIG
   Each entry defines:
     id          — key used in state.activeDataset
     label       — display label
     emoji       — icon for ds-btn
     file        — path to .txt data file
     heroSub     — hero subtitle text
     placeholder — input placeholder
     categories  — array of { label, key, emoji, filterFn(item) }
     chips       — array of { label, query }
     itemIcon    — fn(item) → emoji for dropdown
     itemSub     — fn(item) → subtitle text in dropdown
     extraStat   — { value, label } shown in the 3rd hero pill
================================================================ */

const DATASETS = {

  cities: {
    id         : 'cities',
    label      : 'Cities',
    emoji      : '🏙️',
    file       : 'data/cities.txt',
    heroSub    : 'Lightning-fast autocomplete over 500+ Indian cities powered by a Trie. Watch every keystroke traverse the tree in real time.',
    placeholder: 'Search a city… try mum, del, shi, koc',
    extraStat  : { value: '29', label: 'states covered' },
    categories : [
      { label: '🌏 All India',   key: 'all',              emoji: '🌏', filterFn: () => true },
      { label: 'Maharashtra',    key: 'maharashtra',       emoji: '🏙️', filterFn: i => i.subtitle.toLowerCase() === 'maharashtra' },
      { label: 'Karnataka',      key: 'karnataka',         emoji: '🌿', filterFn: i => i.subtitle.toLowerCase() === 'karnataka' },
      { label: 'Himachal',       key: 'himachal pradesh',  emoji: '🏔️', filterFn: i => i.subtitle.toLowerCase() === 'himachal pradesh' },
      { label: 'Kerala',         key: 'kerala',            emoji: '🌴', filterFn: i => i.subtitle.toLowerCase() === 'kerala' },
      { label: 'Gujarat',        key: 'gujarat',           emoji: '💎', filterFn: i => i.subtitle.toLowerCase() === 'gujarat' },
    ],
    chips: [
      { label: '🏙️ Mumbai',    query: 'mum' },
      { label: '🏔️ Manali',    query: 'man' },
      { label: '❄️ Shimla',     query: 'shi' },
      { label: '🌊 Kochi',      query: 'koc' },
      { label: '🎡 Jaipur',     query: 'jai' },
      { label: '🕌 Delhi',      query: 'del' },
      { label: '🌿 Dharamsala', query: 'dha' },
      { label: '🏖️ Goa',        query: 'pan' },
    ],
    itemIcon: item => STATE_ICONS[item.subtitle] || '📍',
    itemSub : item => item.subtitle,
  },

  movies: {
    id         : 'movies',
    label      : 'Movies',
    emoji      : '🎬',
    file       : 'data/movies.txt',
    heroSub    : 'Search 250+ movies from Bollywood, Hollywood, and more. Every keystroke runs an O(k) Trie lookup — same speed on 10 or 10,000 titles.',
    placeholder: 'Search a movie… try dark, inc, dan, zin',
    extraStat  : { value: '8', label: 'genres covered' },
    categories : [
      { label: '🎬 All Movies', key: 'all',       emoji: '🎬', filterFn: () => true },
      { label: 'Bollywood',     key: 'bollywood',  emoji: '🇮🇳', filterFn: i => i.subtitle.startsWith('Bollywood') },
      { label: 'Action',        key: 'action',     emoji: '💥', filterFn: i => i.subtitle.startsWith('Action') },
      { label: 'Drama',         key: 'drama',      emoji: '🎭', filterFn: i => i.subtitle.startsWith('Drama') },
      { label: 'Sci-Fi',        key: 'sci-fi',     emoji: '🚀', filterFn: i => i.subtitle.startsWith('Sci-Fi') },
      { label: 'Thriller',      key: 'thriller',   emoji: '🔪', filterFn: i => i.subtitle.startsWith('Thriller') },
      { label: 'Horror',        key: 'horror',     emoji: '👻', filterFn: i => i.subtitle.startsWith('Horror') },
      { label: 'Animation',     key: 'animation',  emoji: '🎨', filterFn: i => i.subtitle.startsWith('Animation') },
      { label: 'Comedy',        key: 'comedy',     emoji: '😂', filterFn: i => i.subtitle.startsWith('Comedy') },
      { label: 'Romance',       key: 'romance',    emoji: '💕', filterFn: i => i.subtitle.startsWith('Romance') },
    ],
    chips: [
      { label: '🦇 Dark Knight',   query: 'dark' },
      { label: '🌀 Inception',     query: 'inc'  },
      { label: '🇮🇳 Dangal',       query: 'dan'  },
      { label: '🌌 Interstellar',  query: 'inte' },
      { label: '🕷️ Spider-Man',    query: 'spid' },
      { label: '🏆 3 Idiots',      query: '3'    },
      { label: '🚀 Star Wars',     query: 'star' },
      { label: '🐟 Finding',       query: 'find' },
    ],
    itemIcon: item => GENRE_ICONS[item.subtitle.split(' · ')[0]] || '🎬',
    itemSub : item => item.subtitle,
  },
};

/* ── State icon map ─────────────────────────────────────────── */
const STATE_ICONS = {
  'Maharashtra':'🏙️','Karnataka':'🌿','Delhi':'🕌','Tamil Nadu':'🎭',
  'Kerala':'🌴','Rajasthan':'🏜️','Goa':'🏖️','Himachal Pradesh':'🏔️',
  'Uttarakhand':'❄️','West Bengal':'🎨','Gujarat':'💎','Punjab':'🌾',
  'Uttar Pradesh':'🕌','Andhra Pradesh':'🌊','Telangana':'🏛️',
  'Madhya Pradesh':'🌳','Chhattisgarh':'🌲','Odisha':'⛪','Bihar':'🏺',
  'Jharkhand':'⛰️','Assam':'🍃','Haryana':'🌻','J&K':'❄️',
  'Meghalaya':'☁️','Manipur':'🌸','Nagaland':'🏞️','Mizoram':'🌄',
  'Tripura':'🌺','Arunachal Pradesh':'🏔️','Sikkim':'🗻','Puducherry':'🏛️',
};

/* ── Genre icon map ─────────────────────────────────────────── */
const GENRE_ICONS = {
  'Bollywood':'🇮🇳','Action':'💥','Drama':'🎭','Sci-Fi':'🚀',
  'Thriller':'🔪','Horror':'👻','Animation':'🎨','Comedy':'😂',
  'Romance':'💕',
};

/* ================================================================
   4. APP STATE
================================================================ */

const state = {
  allData        : {},      // { cities: [...], movies: [...] }
  tries          : {},      // { cities: Trie, movies: Trie }
  activeDataset  : 'cities',
  activeCategoryKey: 'all',
  activeTrie     : null,
  selected       : [],
  history        : [],
  lastResults    : [],
  highlightIdx   : -1,
};

/* ================================================================
   5. DOM REFERENCES
================================================================ */

const dom = {
  mainInput    : document.getElementById('main-input'),
  clearBtn     : document.getElementById('clear-btn'),
  dropdown     : document.getElementById('dropdown'),
  chips        : document.getElementById('chips'),
  catTabs      : document.getElementById('cat-tabs'),
  selectedWrap : document.getElementById('selected-wrap'),
  selectedArea : document.getElementById('selected-area'),
  historyList  : document.getElementById('history-list'),
  clearHistBtn : document.getElementById('clear-hist-btn'),
  clearAllBtn  : document.getElementById('clear-all-btn'),
  triePath     : document.getElementById('trie-path'),
  children     : document.getElementById('children'),
  chLabel      : document.getElementById('ch-label'),
  kLabel       : document.getElementById('k-label'),
  toast        : document.getElementById('toast'),
  heroSub      : document.getElementById('hero-sub'),

  // Hero stats
  hCities       : document.getElementById('h-cities'),
  hNodes        : document.getElementById('h-nodes'),
  hLabelItems   : document.getElementById('h-label-items'),
  hLabelExtra   : document.getElementById('h-label-extra'),
  hLabelExtraTxt: document.getElementById('h-label-extra-text'),

  // Metric boxes
  sTime        : document.getElementById('s-time'),
  sResults     : document.getElementById('s-results'),
  sTotal       : document.getElementById('s-total'),
  sNodes       : document.getElementById('s-nodes'),
  sLabelTotal  : document.getElementById('s-label-total'),

  // Dataset switcher buttons
  dsBtns       : document.querySelectorAll('.ds-btn'),
  dsCntCities  : document.getElementById('ds-cnt-cities'),
  dsCntMovies  : document.getElementById('ds-cnt-movies'),
};

/* ================================================================
   6. INITIALISER
================================================================ */

async function init() {
  // Load both datasets in parallel
  const [cities, movies] = await Promise.allSettled([
    loadDataFile('data/cities.txt'),
    loadDataFile('data/movies.txt'),
  ]);

  state.allData.cities = cities.status === 'fulfilled' ? cities.value : FALLBACK_CITIES;
  state.allData.movies = movies.status === 'fulfilled' ? movies.value : FALLBACK_MOVIES;

  // Build tries
  state.tries.cities = buildTrie(state.allData.cities);
  state.tries.movies = buildTrie(state.allData.movies);

  // Dataset switcher counts
  dom.dsCntCities.textContent = state.allData.cities.length;
  dom.dsCntMovies.textContent = state.allData.movies.length;

  // Boot with cities
  applyDataset('cities');

  // Wire up event listeners
  initDatasetSwitcher();
  initSearchListeners();
  initSelectionListeners();
  initHistoryListeners();
}

/* ================================================================
   7. DATASET SWITCHER
================================================================ */

function initDatasetSwitcher() {
  dom.dsBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const ds = btn.dataset.ds;
      if (ds === state.activeDataset) return;
      applyDataset(ds);
    });
  });
}

function applyDataset(dsKey) {
  const ds = DATASETS[dsKey];
  state.activeDataset     = dsKey;
  state.activeCategoryKey = 'all';
  state.activeTrie        = state.tries[dsKey];

  // Dataset button active state
  dom.dsBtns.forEach(b => b.classList.toggle('active', b.dataset.ds === dsKey));

  // Hero text
  dom.heroSub.textContent          = ds.heroSub;
  dom.hLabelItems.textContent      = ds.label.toLowerCase() + 's';
  dom.hLabelExtra.textContent      = ds.extraStat.value;
  dom.hLabelExtraTxt.textContent   = ds.extraStat.label;
  dom.hCities.textContent          = state.allData[dsKey].length;
  dom.hNodes.textContent           = state.tries[dsKey].nodeCount.toLocaleString();

  // Metric boxes
  dom.sTotal.textContent           = state.allData[dsKey].length;
  dom.sNodes.textContent           = state.tries[dsKey].nodeCount.toLocaleString();
  dom.sLabelTotal.textContent      = ds.label + 's indexed';
  dom.sTime.textContent            = '—';
  dom.sResults.textContent         = '—';

  // Placeholder
  dom.mainInput.placeholder        = ds.placeholder;

  // Rebuild category tabs
  buildCategoryTabs(ds);

  // Rebuild chips
  buildChips(ds);

  // Clear search
  dom.mainInput.value = '';
  dom.clearBtn.classList.remove('visible');
  dom.dropdown.classList.remove('open');
  renderTrieViz('');
}

/* ================================================================
   8. CATEGORY TABS  (rebuilt per dataset)
================================================================ */

function buildCategoryTabs(ds) {
  dom.catTabs.innerHTML = '';

  ds.categories.forEach((cat, idx) => {
    const count = cat.key === 'all'
      ? state.allData[state.activeDataset].length
      : state.allData[state.activeDataset].filter(cat.filterFn).length;

    const btn = document.createElement('button');
    btn.className     = 'cat-tab' + (idx === 0 ? ' active' : '');
    btn.dataset.catKey = cat.key;
    btn.innerHTML     = `${cat.label} <span class="count">${count}</span>`;

    btn.addEventListener('click', () => {
      dom.catTabs.querySelectorAll('.cat-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeCategoryKey = cat.key;

      // Rebuild filtered trie
      if (cat.key === 'all') {
        state.activeTrie = state.tries[state.activeDataset];
      } else {
        const filtered = state.allData[state.activeDataset].filter(cat.filterFn);
        state.activeTrie = buildTrie(filtered);
      }

      handleInput(dom.mainInput.value.trim());
    });

    dom.catTabs.appendChild(btn);
  });
}

/* ================================================================
   9. QUICK CHIPS  (rebuilt per dataset)
================================================================ */

function buildChips(ds) {
  dom.chips.innerHTML = '';
  ds.chips.forEach(({ label, query }) => {
    const btn = document.createElement('button');
    btn.className   = 'chip';
    btn.textContent = label;
    btn.addEventListener('click', () => {
      dom.mainInput.value = query;
      dom.clearBtn.classList.add('visible');
      handleInput(query);
      dom.mainInput.focus();
    });
    dom.chips.appendChild(btn);
  });
}

/* ================================================================
   10. SEARCH HANDLER
================================================================ */

function initSearchListeners() {
  dom.mainInput.addEventListener('input', () => {
    const q = dom.mainInput.value.trim();
    dom.clearBtn.classList.toggle('visible', q.length > 0);
    handleInput(q);
  });

  dom.clearBtn.addEventListener('click', () => {
    dom.mainInput.value = '';
    dom.clearBtn.classList.remove('visible');
    handleInput('');
    dom.mainInput.focus();
  });

  dom.mainInput.addEventListener('keydown', e => {
    const items = dom.dropdown.querySelectorAll('.dd-item');
    switch (e.key) {
      case 'ArrowDown':
        state.highlightIdx = Math.min(state.highlightIdx + 1, items.length - 1);
        applyHighlight(items); e.preventDefault(); break;
      case 'ArrowUp':
        state.highlightIdx = Math.max(state.highlightIdx - 1, 0);
        applyHighlight(items); e.preventDefault(); break;
      case 'Enter':
        if (state.highlightIdx >= 0 && state.lastResults[state.highlightIdx])
          pick(state.lastResults[state.highlightIdx]);
        break;
      case 'Escape':
        dom.dropdown.classList.remove('open'); dom.mainInput.blur(); break;
    }
  });

  document.addEventListener('click', e => {
    const inCard = document.getElementById('search-card').contains(e.target);
    if (!inCard && !dom.dropdown.contains(e.target))
      dom.dropdown.classList.remove('open');
  });
}

function applyHighlight(items) {
  items.forEach((el, i) => el.classList.toggle('hi', i === state.highlightIdx));
  if (state.highlightIdx >= 0 && items[state.highlightIdx])
    items[state.highlightIdx].scrollIntoView({ block: 'nearest' });
}

function handleInput(query) {
  state.highlightIdx   = -1;
  dom.dropdown.innerHTML = '';
  dom.sTime.textContent    = '—';
  dom.sResults.textContent = '—';

  renderTrieViz(query);

  if (!query) { dom.dropdown.classList.remove('open'); return; }

  const t0 = performance.now();
  const { res } = state.activeTrie.search(query, 12);
  const t1 = performance.now();

  state.lastResults = res;
  const us = Math.round((t1 - t0) * 1000);
  dom.sTime.textContent    = us < 1 ? '<1μs' : us + 'μs';
  dom.sResults.textContent = res.length;

  renderDropdown(query, res);
}

/* ================================================================
   11. DROPDOWN RENDERER
================================================================ */

function renderDropdown(query, results) {
  const ds = DATASETS[state.activeDataset];

  if (!results.length) {
    dom.dropdown.innerHTML = `
      <div class="dd-empty">
        <div class="dd-empty-icon">🔍</div>
        No ${ds.label.toLowerCase()}s match "<strong>${escHtml(query)}</strong>"
        <br/>
        <small style="font-size:.75rem;color:var(--text-muted)">
          Try a different spelling or switch category
        </small>
      </div>`;
    dom.dropdown.classList.add('open');
    return;
  }

  const header = document.createElement('div');
  header.className   = 'dd-section-head';
  header.textContent = `${results.length} result${results.length !== 1 ? 's' : ''} · O(${query.length}) lookup`;
  dom.dropdown.appendChild(header);

  results.forEach((result, index) => {
    const name     = capitalize(result.word);
    const nameHtml = highlightMatch(name, query);
    const icon     = ds.itemIcon(result.meta);
    const sub      = ds.itemSub(result.meta);

    const item = document.createElement('div');
    item.className = 'dd-item';
    item.innerHTML = `
      <div class="dd-city-icon">${icon}</div>
      <div class="dd-text">
        <div class="dd-name">${nameHtml}</div>
        <div class="dd-state">${escHtml(sub)}</div>
      </div>
      <div class="dd-rank">#${index + 1}</div>`;

    item.addEventListener('mousedown', e => { e.preventDefault(); pick(result); });
    dom.dropdown.appendChild(item);
  });

  dom.dropdown.classList.add('open');
}

function highlightMatch(name, query) {
  const idx = name.toLowerCase().indexOf(query.toLowerCase());
  if (idx < 0) return escHtml(name);
  return (
    escHtml(name.slice(0, idx)) +
    `<mark>${escHtml(name.slice(idx, idx + query.length))}</mark>` +
    escHtml(name.slice(idx + query.length))
  );
}

/* ================================================================
   12. TRIE VISUALIZER
================================================================ */

function renderTrieViz(query) {
  dom.kLabel.textContent = query ? query.length : 'k';

  if (!query) {
    dom.triePath.innerHTML  = '<span class="trie-empty-msg">Start typing to watch the traversal…</span>';
    dom.children.innerHTML  = '';
    dom.chLabel.textContent = 'Children at current node:';
    return;
  }

  dom.triePath.innerHTML = '<span class="t-root">root</span>';
  let pathValid = true;

  for (let i = 0; i < query.length; i++) {
    const node   = state.tries[state.activeDataset].nodeAt(query.slice(0, i + 1));
    const isLast = i === query.length - 1;

    const arrow = document.createElement('span');
    arrow.className   = 't-arrow';
    arrow.textContent = '→';
    dom.triePath.appendChild(arrow);

    const nodeEl  = document.createElement('span');
    const classes = ['t-node'];
    if (!node)                    { classes.push('dead'); pathValid = false; }
    else if (isLast && node.isEnd)  classes.push('active', 'end-node');
    else if (isLast)               classes.push('active');
    nodeEl.className   = classes.join(' ');
    nodeEl.textContent = query[i].toUpperCase();
    dom.triePath.appendChild(nodeEl);

    if (!pathValid) break;
  }

  if (!pathValid) {
    dom.chLabel.textContent = 'Traversal stopped — prefix not in trie';
    dom.children.innerHTML  = '<span class="child-tag" style="color:var(--text-muted)">no match</span>';
    return;
  }

  const finalNode = state.tries[state.activeDataset].nodeAt(query);
  if (!finalNode) { dom.chLabel.textContent = 'No node found'; dom.children.innerHTML = ''; return; }

  if (finalNode.isEnd) {
    const endTag = document.createElement('span');
    endTag.className   = 'end-tag';
    endTag.textContent = '✓ end';
    dom.triePath.appendChild(endTag);
  }

  const childKeys = Object.keys(finalNode.children).sort();
  if (!childKeys.length) {
    dom.chLabel.textContent = `Leaf node — "${query}" is a complete entry`;
    dom.children.innerHTML  = '';
    return;
  }

  const MAX_SHOW = 16;
  dom.chLabel.textContent =
    `${childKeys.length} branch${childKeys.length > 1 ? 'es' : ''} from "${query.toLowerCase()}"` +
    (childKeys.length > MAX_SHOW ? `, showing ${MAX_SHOW}:` : ':');

  dom.children.innerHTML = '';
  childKeys.slice(0, MAX_SHOW).forEach(ch => {
    const tag = document.createElement('span');
    tag.className   = 'child-tag hi';
    tag.textContent = (query + ch).toLowerCase();
    dom.children.appendChild(tag);
  });
  if (childKeys.length > MAX_SHOW) {
    const more = document.createElement('span');
    more.className   = 'child-tag';
    more.textContent = `+${childKeys.length - MAX_SHOW} more`;
    dom.children.appendChild(more);
  }
}

/* ================================================================
   13. SELECTION MANAGER
================================================================ */

function initSelectionListeners() {
  dom.clearAllBtn.addEventListener('click', () => { state.selected = []; renderSelected(); });
}

function pick(result) {
  dom.mainInput.value = '';
  dom.clearBtn.classList.remove('visible');
  dom.dropdown.classList.remove('open');
  renderTrieViz('');
  dom.sTime.textContent    = '—';
  dom.sResults.textContent = '—';

  const key = state.activeDataset + ':' + result.word;
  if (!state.selected.find(s => s._key === result._key || (s.dataset === state.activeDataset && s.word === result.word))) {
    state.selected.push({ ...result, dataset: state.activeDataset });
    renderSelected();
  }

  addToHistory(result);
  showToast(`✓ ${capitalize(result.word)} added`);
}

function renderSelected() {
  if (!state.selected.length) { dom.selectedWrap.classList.add('hidden'); return; }
  dom.selectedWrap.classList.remove('hidden');
  dom.selectedArea.innerHTML = '';

  state.selected.forEach((result, index) => {
    const name = capitalize(result.word);
    const ds   = DATASETS[result.dataset];
    const icon = ds ? ds.itemIcon(result.meta) : '📍';
    const sub  = ds ? ds.itemSub(result.meta) : '';

    const tag = document.createElement('div');
    tag.className = 'sel-tag';
    tag.innerHTML = `${icon} ${escHtml(name)}
      <span style="font-size:.72rem;opacity:.7;font-weight:400">${escHtml(sub)}</span>
      <button class="sel-tag-remove" title="Remove">×</button>`;

    tag.querySelector('.sel-tag-remove').addEventListener('click', () => {
      state.selected.splice(index, 1);
      renderSelected();
    });

    dom.selectedArea.appendChild(tag);
  });
}

/* ================================================================
   14. HISTORY MANAGER
================================================================ */

function initHistoryListeners() {
  dom.clearHistBtn.addEventListener('click', () => { state.history = []; renderHistory(); });
}

function addToHistory(result) {
  const entry = { ...result, dataset: state.activeDataset };
  state.history = [entry, ...state.history.filter(h => !(h.word === result.word && h.dataset === state.activeDataset))].slice(0, 8);
  renderHistory();
}

function renderHistory() {
  if (!state.history.length) {
    dom.historyList.innerHTML = '<div class="hist-empty">No searches yet</div>';
    return;
  }
  dom.historyList.innerHTML = '';

  state.history.forEach((result, index) => {
    const name = capitalize(result.word);
    const ds   = DATASETS[result.dataset];
    const sub  = ds ? ds.itemSub(result.meta) : '';
    const dsLabel = result.dataset === 'movies' ? '🎬' : '🏙️';

    const item = document.createElement('div');
    item.className = 'hist-item';
    item.innerHTML = `
      <span class="hist-icon">🕐</span>
      <span class="hist-item-text">${escHtml(name)}</span>
      <span class="hist-state">${dsLabel} ${escHtml(sub)}</span>
      <button class="hist-del" title="Remove">✕</button>`;

    item.addEventListener('click', e => {
      if (e.target.classList.contains('hist-del')) {
        state.history.splice(index, 1); renderHistory(); return;
      }
      // Switch to correct dataset before re-searching
      if (result.dataset !== state.activeDataset) applyDataset(result.dataset);
      dom.mainInput.value = name;
      dom.clearBtn.classList.add('visible');
      handleInput(name);
      dom.mainInput.focus();
    });

    dom.historyList.appendChild(item);
  });
}

/* ================================================================
   15. TOAST
================================================================ */

let toastTimer = null;
function showToast(msg) {
  dom.toast.textContent = msg;
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 2200);
}

/* ================================================================
   16. HELPERS
================================================================ */

function capitalize(w) { return w.charAt(0).toUpperCase() + w.slice(1); }

function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

/* ================================================================
   FALLBACK DATA (if fetch blocked on file:// protocol)
================================================================ */
const FALLBACK_CITIES = [
  {name:"Mumbai",subtitle:"Maharashtra"},{name:"Delhi",subtitle:"Delhi"},
  {name:"Bengaluru",subtitle:"Karnataka"},{name:"Hyderabad",subtitle:"Telangana"},
  {name:"Ahmedabad",subtitle:"Gujarat"},{name:"Chennai",subtitle:"Tamil Nadu"},
  {name:"Kolkata",subtitle:"West Bengal"},{name:"Pune",subtitle:"Maharashtra"},
  {name:"Jaipur",subtitle:"Rajasthan"},{name:"Kochi",subtitle:"Kerala"},
  {name:"Shimla",subtitle:"Himachal Pradesh"},{name:"Manali",subtitle:"Himachal Pradesh"},
  {name:"Dharamsala",subtitle:"Himachal Pradesh"},{name:"Mandi",subtitle:"Himachal Pradesh"},
  {name:"Goa",subtitle:"Goa"},{name:"Panaji",subtitle:"Goa"},
];

const FALLBACK_MOVIES = [
  {name:"The Dark Knight",subtitle:"Action · 2008"},
  {name:"Inception",subtitle:"Sci-Fi · 2010"},
  {name:"Interstellar",subtitle:"Sci-Fi · 2014"},
  {name:"3 Idiots",subtitle:"Bollywood · 2009"},
  {name:"Dangal",subtitle:"Bollywood · 2016"},
  {name:"Avengers Endgame",subtitle:"Action · 2019"},
  {name:"The Godfather",subtitle:"Drama · 1972"},
  {name:"Toy Story",subtitle:"Animation · 1995"},
  {name:"Parasite",subtitle:"Thriller · 2019"},
  {name:"Spirited Away",subtitle:"Animation · 2001"},
  {name:"The Shining",subtitle:"Horror · 1980"},
  {name:"La La Land",subtitle:"Romance · 2016"},
];

/* ================================================================
   BOOT
================================================================ */
document.addEventListener('DOMContentLoaded', init);
