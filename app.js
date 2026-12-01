'use strict';
const $ = (id) => document.getElementById(id);
const state = { examples: [], task: 'msp', mode: 'recorded', connection: null, result: null, busy: false };
const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const pretty = (value) => String(value).replace(/\d/g, (digit) => SUBS[Number(digit)]);
const normalize = (value) => String(value).trim().replace(/[₀-₉]/g, (digit) => String(SUBS.indexOf(digit))).replace(/\s+/g, '');
const capitalize = (value) => String(value).charAt(0).toUpperCase() + String(value).slice(1);
const element = (tag, text, className) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; };
const exampleFor = (formula) => state.examples.find((example) => normalize(example.formula) === normalize(formula));
const precursorSet = (items) => [...new Set(items.map(normalize))].sort().join('|');
const sopCandidates = (example) => example.sop_candidates || example.predictions || [];
const validFormula = (value) => value.length > 0 && value.length <= 120 && /^[A-Z\[(][A-Za-z0-9().\[\]·]*$/.test(value);
// Periodic-table data for the composition tiles.
const SYMBOLS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const BLOCK_NAMES = { s: 's-block metal', d: 'transition metal', f: 'lanthanide / actinide', p: 'p-block metal or metalloid', nm: 'nonmetal' };
const S_BLOCK = [3, 11, 19, 37, 55, 87, 4, 12, 20, 38, 56, 88];
const NONMETALS = [1, 2, 6, 7, 8, 9, 10, 15, 16, 17, 18, 34, 35, 36, 53, 54, 85, 86, 117, 118];
function blockOf(z) {
  if (S_BLOCK.includes(z)) return 's';
  if ((z >= 57 && z <= 71) || (z >= 89 && z <= 103)) return 'f';
  if ((z >= 21 && z <= 30) || (z >= 39 && z <= 48) || (z >= 72 && z <= 80) || (z >= 104 && z <= 112)) return 'd';
  return NONMETALS.includes(z) ? 'nm' : 'p';
}
const amount = (value) => Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
// Returns [[symbol, amount], ...] in order of first appearance, or null if the formula cannot be read.
function parseFormula(formula) {
  const parts = String(formula).split('·'); const total = new Map();
  for (let index = 0; index < parts.length; index++) {
    let part = parts[index], factor = 1, i = 0;
    const lead = index > 0 && part.match(/^\d+(?:\.\d+)?/); if (lead) { factor = parseFloat(lead[0]); part = part.slice(lead[0].length); }
    const number = () => { const m = part.slice(i).match(/^\d+(?:\.\d+)?/); if (!m) return 1; i += m[0].length; return parseFloat(m[0]); };
    const group = () => {
      const counts = new Map();
      while (i < part.length) {
        const ch = part[i];
        if (ch === '(' || ch === '[') { i++; const inner = group(); if (part[i] !== ')' && part[i] !== ']') throw new Error('bracket'); i++; const n = number(); inner.forEach((v, k) => counts.set(k, (counts.get(k) || 0) + v * n)); }
        else if (ch === ')' || ch === ']') return counts;
        else {
          let symbol = part.slice(i, i + 2); if (!/^[A-Z][a-z]$/.test(symbol) || !SYMBOLS.includes(symbol)) symbol = part[i];
          if (!SYMBOLS.includes(symbol)) throw new Error('symbol'); i += symbol.length; const n = number(); counts.set(symbol, (counts.get(symbol) || 0) + n);
        }
      }
      return counts;
    };
    try { const counts = group(); if (i !== part.length) return null; counts.forEach((v, k) => total.set(k, (total.get(k) || 0) + v * factor)); } catch { return null; }
  }
  return total.size ? [...total] : null;
}
function compositionTiles(formula) {
  const parsed = parseFormula(formula); if (!parsed) return null;
  const wrap = element('div', undefined, 'composition'); const row = element('div', undefined, 'elements'); row.setAttribute('role', 'list'); row.setAttribute('aria-label', `Elements in ${formula}`);
  const blocks = new Set();
  parsed.forEach(([symbol, value]) => {
    const z = SYMBOLS.indexOf(symbol) + 1, block = blockOf(z); blocks.add(block);
    const tile = element('span', undefined, `el el-${block}`); tile.setAttribute('role', 'listitem'); tile.title = `${symbol}, Z = ${z}, ${BLOCK_NAMES[block]}, ${amount(value)} per formula unit`;
    tile.append(element('small', String(z)), element('b', symbol), element('i', amount(value))); row.append(tile);
  });
  const legend = element('div', undefined, 'el-legend');
  ['s', 'd', 'f', 'p', 'nm'].filter((b) => blocks.has(b)).forEach((b) => { const item = element('span'); item.append(element('i', undefined, `el-${b}`), document.createTextNode(BLOCK_NAMES[b])); legend.append(item); });
  wrap.append(row, legend); return wrap;
}
function status(message = '', error = false, id = 'form-status') { $(id).textContent = message; $(id).classList.toggle('error', error); }
function toast(message) { $('toast').textContent = message; $('toast').classList.add('visible'); clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').classList.remove('visible'), 2700); }
function hideResult() { $('results').hidden = true; $('empty-state').hidden = false; }
function updateInputPreview() {
  const raw = $('formula').value;
  const formatted = normalize(raw);
  $('normalized-formula').textContent = formatted || '—';
  const precursorRaw = $('precursor-input').value;
  const precursors = precursorRaw.split(',').map(normalize).filter(Boolean);
  $('normalized-precursors-wrap').hidden = state.task !== 'sop';
  $('normalized-precursors').textContent = precursors.join(', ') || '—';
  const changed = formatted !== raw || (state.task === 'sop' && precursorRaw.split(',').some((value) => normalize(value) !== value.trim()));
  $('normalization-note').textContent = changed ? 'Spaces and subscript digits are cleaned up. Element order and stoichiometry stay as entered.' : 'Element order, parentheses, and stoichiometry stay as entered.';
}
function updateMode() {
  const live = state.mode === 'live';
  for (const [id, active] of [['recorded-mode', !live], ['live-mode', live]]) { $(id).classList.toggle('active', active); $(id).setAttribute('aria-pressed', String(active)); }
  $('input-helper').textContent = live ? 'Runs on your connected GPU server.' : 'Saved predictions for the examples below. Connect your GPU to plan a new composition.';
  const labels = live ? { pp: 'Predict precursors', sop: 'Predict operations', msp: 'Plan synthesis' } : { pp: 'View precursors', sop: 'View operations', msp: 'View plan' };
  $('predict-button').replaceChildren(document.createTextNode(state.busy ? 'Generating…' : labels[state.task]), element('span', state.busy ? '◌' : '→'));
  $('predict-button').disabled = state.busy;
  $('formula').disabled = state.busy; $('precursor-input').disabled = state.busy;
  $('connection-button').disabled = state.busy; $('live-mode').disabled = state.busy; $('recorded-mode').disabled = state.busy;
  $('input-task-label').textContent = state.task === 'sop' ? 'plus a precursor set below' : '';
  updateInputPreview();
}
function setTask(task, focus = false) {
  if (state.busy) return;
  state.task = task;
  document.querySelectorAll('[data-task]').forEach((tab) => { const active = tab.dataset.task === task; tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1; if (active && focus) tab.focus(); });
  $('task-panel').setAttribute('aria-labelledby', `tab-${task}`);
  $('precursor-field').hidden = task !== 'sop';
  const example = exampleFor($('formula').value);
  if (task === 'sop' && example) $('precursor-input').value = example.pp_candidates[0].precursors.join(', ');
  status(); updateMode();
  if (state.result && state.mode === 'recorded' && example) { try { recorded(example); } catch (error) { status(error.message, true); hideResult(); } } else hideResult();
}
function setMode(mode) { if (state.busy) return; state.mode = mode; updateMode(); status(); hideResult(); if (mode === 'live' && !state.connection) openConnection(); }
function fillExample(example, run = true) {
  $('formula').value = example.formula; $('precursor-input').value = example.pp_candidates[0].precursors.join(', ');
  document.querySelectorAll('.example-chips button').forEach((button) => button.classList.toggle('active', button.dataset.formula === example.formula));
  updateInputPreview(); status(); if (run && state.mode === 'recorded') recorded(example); else hideResult();
}
function operations(values, numbered = false) {
  const flow = element('div', undefined, 'operation-flow');
  values.forEach((operation, index) => {
    if (index) flow.append(element('i', '→', 'flow-arrow'));
    const item = element('span', undefined, 'operation');
    if (numbered) item.append(element('span', String(index + 1).padStart(2, '0'), 'operation-number'));
    item.append(document.createTextNode(capitalize(operation))); flow.append(item);
  }); return flow;
}
function precursorPanel(candidates, full) {
  const panel = element('section', undefined, 'result-panel');
  const heading = element('div', undefined, 'result-panel-label'); heading.append(element('span', 'PP', 'stage-label'), element('h4', 'Precursor prediction')); panel.append(heading);
  const tags = element('div', undefined, 'precursor-tags'); candidates[0].precursors.forEach((formula) => tags.append(element('span', pretty(formula), 'precursor-tag'))); panel.append(tags);
  const group = element('p', undefined, 'group-label'); group.append(document.createTextNode('Material class · '), element('strong', capitalize(candidates[0].material_group || 'not returned'))); panel.append(group);
  panel.append(element('p', full ? 'Top-1 set used as input to SOP.' : `Beam rank ${candidates[0].rank || 1} · first available candidate.`, 'sequence-label'));
  if (candidates.length > 1) {
    const details = element('details', undefined, 'ranked-details'); details.append(element('summary', `All ${candidates.length} precursor candidates`));
    const tableHead = element('div', undefined, 'candidate-header'); tableHead.append(element('span', 'Rank'), element('span', 'Precursor set')); details.append(tableHead);
    const list = element('ol', undefined, 'candidate-list');
    candidates.forEach((candidate, index) => { const row = element('li'); row.append(element('span', String(candidate.rank || index + 1).padStart(2, '0'), 'candidate-rank')); const body = element('div', undefined, 'candidate-body'); candidate.precursors.forEach((formula, precursorIndex) => { if (precursorIndex) body.append(element('span', ' + ', 'precursor-separator')); body.append(element('span', pretty(formula), 'precursor-tag')); }); row.append(body); if (!index && full) row.append(element('span', 'SOP input', 'chosen')); list.append(row); }); details.append(list); panel.append(details);
  } return panel;
}
function operationPanel(candidates, full) {
  const panel = element('section', undefined, 'result-panel'); const heading = element('div', undefined, 'result-panel-label'); heading.append(element('span', 'SOP', 'stage-label'), element('h4', 'Synthesis operations')); panel.append(heading);
  panel.append(operations(candidates[0].operations)); panel.append(element('p', `Beam rank ${candidates[0].rank || 1} · ${candidates[0].operations.length} operations`, 'sequence-label'));
  if (candidates.length > 1) {
    const details = element('details', undefined, 'ranked-details'); details.append(element('summary', `All ${candidates.length} operation sequences`)); const tableHead = element('div', undefined, 'candidate-header'); tableHead.append(element('span', 'Rank'), element('span', 'Operation sequence')); details.append(tableHead); const list = element('ol', undefined, 'candidate-list');
    candidates.forEach((candidate, index) => { const row = element('li'); row.append(element('span', String(candidate.rank || index + 1).padStart(2, '0'), 'candidate-rank')); const body = element('div', undefined, 'candidate-body'); body.append(...operations(candidate.operations).childNodes); row.append(body); list.append(row); }); details.append(list); panel.append(details);
  } return panel;
}
function validateResult(result) {
  const pp = result.pp_candidates || [], sop = result.predictions || [];
  const validPP = pp.every((candidate) => Array.isArray(candidate.precursors) && candidate.precursors.length && candidate.precursors.every((p) => typeof p === 'string' && p.length < 200));
  const validSOP = state.task === 'pp' || sop.every((candidate) => Array.isArray(candidate.operations) && candidate.operations.length && candidate.operations.every((p) => typeof p === 'string' && p.length < 100));
  if (typeof result.formula !== 'string' || !validPP || !validSOP || (state.task !== 'sop' && !pp.length) || (state.task !== 'pp' && !sop.length)) throw new Error('The server returned an incomplete prediction. Check its model configuration.');
}
function render(result) {
  validateResult(result); state.result = result;
  $('result-title').textContent = `${pretty(result.formula)} · ${state.task === 'msp' ? 'synthesis plan' : state.task === 'pp' ? 'precursor candidates' : 'operation sequences'}`;
  $('source-badge').textContent = result.source === 'live' ? 'Live result from your GPU' : 'Saved model output'; const content = $('result-content'); content.replaceChildren();
  const tiles = compositionTiles(result.formula); if (tiles) content.append(tiles);
  if (state.task === 'msp') { const grid = element('div', undefined, 'result-grid'); grid.append(precursorPanel(result.pp_candidates, true), operationPanel(result.predictions, true)); content.append(grid); }
  else if (state.task === 'pp') content.append(precursorPanel(result.pp_candidates, false));
  else { const precursors = element('p', 'Provided precursors: ' + (result.conditioning_precursors || result.input_precursors || result.predictions[0].precursors || []).map(pretty).join(' + '), 'sequence-label'); precursors.style.margin = '0 0 13px'; content.append(precursors, operationPanel(result.predictions, false)); }
  const elapsed = result.source === 'live' && typeof result.elapsed_ms === 'number' ? ` · ${(result.elapsed_ms / 1000).toFixed(1)} s` : '';
  $('result-footnote').textContent = result.source === 'live' ? `Live result from your server · no synthesis context${elapsed}. Candidate order is preserved; rank does not imply a calibrated confidence.` : 'Saved output of the LLaMA-3.1-8B models (Split 2, seed 42, no synthesis context). SOP received the PP top-1 precursor set shown here. Candidates keep the model\'s original order.';
  if (Array.isArray(result.warnings) && result.warnings.length) $('result-footnote').append(document.createTextNode(' Model output notes: ' + result.warnings.filter((warning) => typeof warning === 'string').join(' ')));
  $('results').hidden = false; $('empty-state').hidden = true;
}
function recorded(example) {
  if (state.task === 'sop') { const inputs = $('precursor-input').value.split(',').map((p) => p.trim()).filter(Boolean); if (precursorSet(inputs) !== precursorSet(example.pp_candidates[0].precursors)) throw new Error('This saved SOP result exists only for the example’s precursor set. Connect your GPU to try other precursors.'); }
  render({ source: 'recorded', task: state.task, formula: example.formula, top_k: 10, synthesis_context: false, split: 'split2', pp_candidates: state.task === 'sop' ? [] : example.pp_candidates, predictions: state.task === 'pp' ? example.pp_candidates : sopCandidates(example), input_precursors: state.task === 'pp' ? [] : example.pp_candidates[0].precursors, provenance: example.source });
}
async function predict(event) {
  event.preventDefault(); if (state.busy) return; status(); const formula = normalize($('formula').value);
  if (!validFormula(formula)) { status('Enter a chemical formula, such as CaTiO3 or MgAl2O4.', true); $('formula').focus(); return; }
  updateInputPreview();
  if (state.mode === 'recorded') { const example = exampleFor(formula); if (!example) { status('This formula is not one of the saved examples. Pick an example, or connect your GPU to plan it.', true); hideResult(); return; } try { recorded(example); } catch (error) { status(error.message, true); hideResult(); } return; }
  if (!state.connection) { openConnection(); return; }
  const payload = { task: state.task, formula, top_k: 10 };
  if (state.task === 'sop') { payload.precursors = $('precursor-input').value.split(',').map(normalize).filter(Boolean); if (!payload.precursors.length || payload.precursors.some((p) => !validFormula(p))) { status('Enter valid precursor formulas separated by commas.', true); return; } }
  state.busy = true; updateMode(); hideResult(); $('results').setAttribute('aria-busy', 'true'); const controller = new AbortController();
  const start = Date.now(); status('Generating on your GPU server. Model loading can take a few minutes.');
  const ticker = setInterval(() => status(`Generating on your GPU server… ${Math.floor((Date.now() - start) / 1000)} s elapsed.`), 1000); const timeout = setTimeout(() => controller.abort(), 30 * 60 * 1000);
  try {
    const response = await fetch(`${state.connection.url}/api/predict`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(state.connection.key ? { Authorization: `Bearer ${state.connection.key}` } : {}) }, body: JSON.stringify(payload), signal: controller.signal });
    const result = await response.json(); if (!response.ok) throw new Error(result.error?.message || result.detail || `Request failed (${response.status}).`); render(result); status('Prediction complete.');
  } catch (error) { status(error.name === 'AbortError' ? 'The request timed out. Check your GPU server before trying again.' : error instanceof TypeError ? 'Could not reach your GPU server. Check its address, HTTPS, and CORS settings.' : String(error.message), true); }
  finally { clearInterval(ticker); clearTimeout(timeout); state.busy = false; updateMode(); $('results').setAttribute('aria-busy', 'false'); }
}
function openConnection() { if (state.busy) return; $('server-url').value = state.connection?.url || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : ''); $('server-key').value = ''; status('', false, 'connection-status'); $('connection-dialog').showModal(); }
async function connect(event) {
  event.preventDefault(); status('', false, 'connection-status'); let address;
  try { address = new URL($('server-url').value.trim()); if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password || address.search || address.hash || !['/', ''].includes(address.pathname)) throw new Error(); }
  catch { status('Enter a server origin such as https://gpu.example.org, without a path or credentials.', true, 'connection-status'); return; }
  if (location.protocol === 'https:' && address.protocol !== 'https:') { status('Open the bundled interface on your local GPU server, or use an HTTPS server address to connect from this page.', true, 'connection-status'); return; }
  const key = $('server-key').value.trim(); $('connect-submit').disabled = true; status('Checking the server…', false, 'connection-status');
  try {
    const response = await fetch(`${address.origin}/api/health`, { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(15000) }); const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || 'The server rejected the connection.');
    if (result.service !== 'msp-llm') throw new Error('This address does not expose the MSP-LLM demo API.');
    if (result.status !== 'ready') throw new Error('The server is reachable but its model setup is incomplete. Check its adapter paths and GPU environment.');
    state.connection = { url: address.origin, key }; $('connection-dot').classList.remove('disconnected'); $('connection-label').textContent = `Connected · ${address.hostname}`; state.mode = 'live'; updateMode(); hideResult(); $('connection-dialog').close(); $('server-key').value = ''; toast('Server connected. You can now request a prediction.');
  } catch (error) { status(error instanceof TypeError ? 'Connection failed. Check the server is running and allows this page’s origin in CORS.' : error.message, true, 'connection-status'); }
  finally { $('connect-submit').disabled = false; }
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied to clipboard.'); } catch { toast('Clipboard unavailable. Select and copy the commands directly.'); } }
function exportJSON() { if (!state.result) return; const url = URL.createObjectURL(new Blob([JSON.stringify(state.result, null, 2) + '\n'], { type: 'application/json' })); const anchor = element('a'); anchor.href = url; anchor.download = `msp-llm-${state.result.formula.replace(/[^A-Za-z0-9.-]/g, '_')}-${state.result.task}.json`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
async function initialize() {
  updateMode();
  for (const id of ['formula', 'precursor-input']) $(id).addEventListener('input', () => { updateInputPreview(); hideResult(); status(); });
  document.querySelectorAll('[data-task]').forEach((tab) => tab.addEventListener('click', () => setTask(tab.dataset.task)));
  document.querySelector('.task-tabs').addEventListener('keydown', (event) => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const tasks = ['msp', 'pp', 'sop']; const index = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (tasks.indexOf(state.task) + (event.key === 'ArrowRight' ? 1 : -1) + 3) % 3; setTask(tasks[index], true); });
  $('prediction-form').addEventListener('submit', predict); $('recorded-mode').addEventListener('click', () => setMode('recorded')); $('live-mode').addEventListener('click', () => setMode('live')); $('connection-button').addEventListener('click', openConnection); $('connection-form').addEventListener('submit', connect);
  $('disconnect-button').addEventListener('click', () => { state.connection = null; $('server-key').value = ''; $('connection-dot').classList.add('disconnected'); $('connection-label').textContent = 'Connect a server'; $('connection-dialog').close(); setMode('recorded'); toast('Server disconnected.'); });
  $('checkpoint-button').addEventListener('click', () => $('checkpoint-dialog').showModal()); document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => $(button.dataset.close).close()));
  $('connection-dialog').addEventListener('close', () => { $('server-key').value = ''; }); $('copy-setup').addEventListener('click', () => copy($('setup-code').textContent)); $('export-button').addEventListener('click', exportJSON);
  try {
    const response = await fetch('assets/examples.json'); if (!response.ok) throw new Error(); const data = await response.json(); state.examples = Array.isArray(data) ? data : data.examples; if (!state.examples?.length) throw new Error();
    state.examples.forEach((example) => { const button = element('button', pretty(example.formula)); button.type = 'button'; button.dataset.formula = example.formula; button.addEventListener('click', () => { if (!state.busy) fillExample(example); }); $('example-chips').append(button); });
    fillExample(state.examples[0]);
  } catch { status('Saved examples could not load. Refresh the page, or connect your GPU.', true); }
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) { try { const response = await fetch('/api/health', { signal: AbortSignal.timeout(2500) }); const data = await response.json(); if (data.service === 'msp-llm') { $('starter-download').href = '/api/docs'; $('starter-download').removeAttribute('download'); $('starter-download').textContent = 'Open API documentation ↗'; if (data.status === 'ready') { state.connection = { url: location.origin, key: '' }; $('connection-dot').classList.remove('disconnected'); $('connection-label').textContent = 'Local server connected'; } } } catch { /* A static preview has no inference API. */ } }
}
initialize();
