'use strict';
/* Arquivo do modelo (.lcj): novo, abrir, salvar e salvar como.
   O arquivo guarda os requisitos (texto e decisões Sim/Não da análise OO e da estruturada), o DFD, a análise, o projeto e a vista de cada diagrama. */
const FILE_EXT = '.lcj';
const FILE_FORMAT = 'CASE-UML';
const FILE_VERSION = 2;
const FILE_MIME = 'application/x-lcj+json';
const FILE_KEY = 'case-uml:file';   // arquivo atual e decisões dos requisitos, para sobreviver a um recarregamento
const FS_API = typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';
const SAVE_TYPES = [{ description: 'Modelo CASE UML (*.lcj)', accept: { [FILE_MIME]: [FILE_EXT] } }];
const OPEN_TYPES = [{ description: 'Modelo CASE UML (*.lcj)', accept: { [FILE_MIME]: [FILE_EXT, '.caseuml'], 'application/json': ['.json'] } }];   // .caseuml e .uml.json: versões anteriores

const FILE = { handle: null, name: '', saved: '', dirty: false };   // saved: assinatura do conteúdo na última gravação/abertura

/* ---------- conteúdo ---------- */
const DEC_KEYS = ['accept', 'attrOff', 'methOff', 'methCls', 'relOff', 'relType', 'extraOwner'];
function reqDecisions() {
  const text = st.doc.requirements || '';
  return REQ && text.trim() && REQ.res.text === text ? REQ.dec : null;
}
function restoreReq(text, dec) {
  REQ = null;
  if (!text || !text.trim() || !dec || typeof dec !== 'object') return;
  try {
    const res = NLP.analyze(text);
    const base = {};
    DEC_KEYS.forEach(k => { base[k] = Object.assign({}, dec[k] || {}); });
    res.nouns.forEach(n => { if (!(n.key in base.accept)) base.accept[n.key] = n.score >= 50; });
    base.manualNouns = Array.isArray(dec.manualNouns) ? dec.manualNouns : [];
    base.manualMethods = Array.isArray(dec.manualMethods) ? dec.manualMethods : [];
    base.collab = Array.isArray(dec.collab) ? dec.collab.filter(c => c && c.from && c.to) : [];
    REQ = { res, dec: base };
    applyReqManual(REQ);
  } catch (e) { REQ = null; }
}
function hash(str) {   // cyrb53: assinatura curta do conteúdo
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const signature = () => hash(JSON.stringify([st.doc, reqDecisions(), dfdDecisions()]));
const isDirty = () => signature() !== FILE.saved;
const hasContent = () => !!(st.doc.analysis.classes.length || (st.doc.design && st.doc.design.classes.length) || (st.doc.dfd && st.doc.dfd.nodes.length) || (st.doc.requirements || '').trim());
const baseName = n => String(n || '').replace(/\.(lcj|caseuml)$/i, '').replace(/\.uml\.json$/i, '').replace(/\.json$/i, '');

function buildFile() {
  return {
    format: FILE_FORMAT,
    formatVersion: FILE_VERSION,
    savedAt: new Date().toISOString(),
    name: st.doc.name,
    requirements: { text: st.doc.requirements || '', decisions: reqDecisions(), dfdDecisions: dfdDecisions() },
    dfd: st.doc.dfd,
    analysis: st.doc.analysis,
    design: st.doc.design,
    views: st.views
  };
}

/* lê .lcj (e .caseuml, a extensão anterior) e também o formato antigo (.uml.json, que era o próprio documento) */
function parseFile(text, fileName) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error('o arquivo não é um modelo CASE UML válido'); }
  if (!d || typeof d !== 'object') throw new Error('conteúdo vazio');
  let doc, dec = null, ddec = null, views = null, legacy = false;
  if (d.format === FILE_FORMAT) {
    if ((d.formatVersion || 0) > FILE_VERSION) log(`Aviso: o arquivo foi gravado por uma versão mais nova (formato ${d.formatVersion}); partes podem ser ignoradas.`, 'err');
    const rq = d.requirements;
    doc = Object.assign(newDoc(), {
      name: d.name || baseName(fileName) || 'Modelo',
      analysis: d.analysis, design: d.design || null, dfd: d.dfd || null,
      requirements: typeof rq === 'string' ? rq : (rq && rq.text) || ''
    });
    dec = rq && typeof rq === 'object' ? rq.decisions : null;
    ddec = rq && typeof rq === 'object' ? rq.dfdDecisions : null;
    views = d.views;
  } else if (d.analysis) {
    doc = Object.assign(newDoc(), d);
    legacy = true;
  } else throw new Error('o arquivo não é um modelo CASE UML');
  if (!doc.analysis || !Array.isArray(doc.analysis.classes)) throw new Error('diagrama de análise ausente ou inválido');
  doc.analysis.relations = doc.analysis.relations || [];
  if (doc.design) {
    if (!Array.isArray(doc.design.classes)) throw new Error('diagrama de projeto inválido');
    doc.design.relations = doc.design.relations || [];
    doc.design.settings = Object.assign({}, DESIGN_DEFAULTS, doc.design.settings || {});
  }
  ensureIds(doc);
  ensureDfd(doc);
  return { doc, dec, ddec, views, legacy };
}

/* ---------- estado do arquivo ---------- */
function rememberFile() {
  try { localStorage.setItem(FILE_KEY, JSON.stringify({ name: FILE.name, saved: FILE.saved, dec: reqDecisions(), ddec: dfdDecisions() })); } catch (e) { /* ignora */ }
}
function markSaved() { FILE.saved = signature(); FILE.dirty = false; rememberFile(); updateStatus(); }
function fileChanged() { FILE.dirty = isDirty(); rememberFile(); updateStatus(); }   // chamado por persist() e pelos requisitos
function docLabel() {
  const dirty = FILE.dirty;
  const fname = FILE.name || 'sem arquivo';
  document.title = `${dirty ? '• ' : ''}${FILE.name || st.doc.name} — CASE UML`;
  return `${st.doc.name} — ${fname}${dirty ? ' • não salvo' : ''}`;
}

/* ---------- salvar ---------- */
function askFileName(suggested) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title: 'Salvar modelo',
      body: `<div class="field"><label>Nome do arquivo</label><input id="fnInput" value="${U.esc(suggested)}" spellcheck="false"></div>
        <p class="muted">O navegador gravará o arquivo na pasta de downloads (ou perguntará onde salvar, conforme a configuração dele).</p>`,
      buttons: [
        { label: 'Cancelar' },
        { label: 'Salvar', cls: 'primary', onClick: () => { const v = $('#fnInput', m.el).value.trim(); if (!v) return false; done = true; res(v); } }
      ]
    });
    const inp = $('#fnInput', m.el);
    inp.focus(); inp.setSelectionRange(0, baseName(suggested).length);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') $('footer .primary', m.el).click(); });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); if (!done) res(null); } });
    obs.observe($('#modalRoot'), { childList: true });
  });
}
const withExt = n => (/\.lcj$/i.test(n) ? n : baseName(n) + FILE_EXT);
function adoptName(fileName) {
  // um modelo ainda sem nome recebe o nome do arquivo
  if (!st.doc.name || st.doc.name === newDoc().name) { st.doc.name = baseName(fileName); persist(); renderPanel(); }
}

async function saveFile(saveAs = false) {
  try {
    const suggested = withExt(FILE.name || U.slug(st.doc.name) || 'modelo');
    if (FS_API) {
      let h = saveAs ? null : FILE.handle;
      if (!h) {
        try { h = await window.showSaveFilePicker({ suggestedName: suggested, types: SAVE_TYPES }); }
        catch (e) { if (e.name === 'AbortError') return false; throw e; }
      }
      adoptName(h.name);
      const w = await h.createWritable();
      await w.write(JSON.stringify(buildFile(), null, 2));
      await w.close();
      FILE.handle = h; FILE.name = h.name;
    } else {
      let name = FILE.name;
      if (saveAs || !name) { name = await askFileName(suggested); if (!name) return false; }
      name = withExt(name);
      adoptName(name);
      U.download(name, JSON.stringify(buildFile(), null, 2), FILE_MIME);
      FILE.name = name;
    }
    markSaved();
    log(`Modelo salvo em "${FILE.name}" (requisitos, DFD, análise e projeto).`, 'ok');
    return true;
  } catch (e) {
    console.error(e);
    log('Não foi possível salvar: ' + e.message, 'err');
    return false;
  }
}
const saveFileAs = () => saveFile(true);

/* ---------- abrir ---------- */
async function confirmDiscard(action) {
  if (!hasContent() || !isDirty()) return true;
  const v = await choose(action, `O modelo atual tem alterações não salvas${FILE.name ? ` em <b>${U.esc(FILE.name)}</b>` : ''}. Deseja salvá-las antes?`, [
    { label: 'Salvar', value: 'save', cls: 'primary' }, { label: 'Não salvar', value: 'discard' }, { label: 'Cancelar', value: null }
  ]);
  if (v === 'save') return saveFile();
  return v === 'discard';
}
function loadModel(text, fileName, handle) {
  try {
    const { doc, dec, ddec, views, legacy } = parseFile(text, fileName);
    pushUndo(snapshot());
    st.doc = doc; st.sel = null; st.pending = null; st.phase = 'analysis';
    restoreReq(doc.requirements, dec);
    restoreDfdReq(doc.requirements, ddec);
    const okView = v => v && isFinite(v.tx) && isFinite(v.ty) && isFinite(v.s) && v.s > 0;
    const hasViews = views && okView(views.analysis);
    if (hasViews) ['analysis', 'design', 'dfd'].forEach(p => { if (okView(views[p])) st.views[p] = { tx: +views[p].tx, ty: +views[p].ty, s: +views[p].s }; });
    FILE.handle = legacy ? null : (handle || null);
    FILE.name = legacy ? '' : fileName;
    markSaved();
    afterChange(); setPhase(doc.analysis.classes.length || !doc.dfd.nodes.length ? 'analysis' : 'dfd');
    if (!hasViews) zoomExtent();
    const parts = [`${doc.analysis.classes.length} classe(s) na análise`];
    if (doc.design) parts.push(`${doc.design.classes.length} no projeto`);
    if (doc.dfd.nodes.length) parts.push(`${doc.dfd.nodes.length} elemento(s) no DFD`);
    if (doc.requirements.trim()) parts.push('requisitos');
    log(`Modelo "${doc.name}" aberto de "${fileName}": ${parts.join(', ')}.`, 'ok');
    if (legacy) log('Arquivo no formato antigo (.uml.json). Use Salvar para gravá-lo como .lcj.');
  } catch (err) { log(`Não foi possível abrir "${fileName}": ${err.message}`, 'err'); }
}
async function openFile() {
  if (!(await confirmDiscard('Abrir modelo'))) return;
  if (!FS_API) { $('#fileInput').value = ''; $('#fileInput').click(); return; }
  try {
    const [h] = await window.showOpenFilePicker({ types: OPEN_TYPES, multiple: false });
    const f = await h.getFile();
    loadModel(await f.text(), f.name, h);
  } catch (e) { if (e.name !== 'AbortError') log('Não foi possível abrir: ' + e.message, 'err'); }
}
$('#fileInput').addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) f.text().then(t => loadModel(t, f.name, null));
});

/* arrastar um arquivo .lcj para a janela */
window.addEventListener('dragover', e => {
  if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
});
window.addEventListener('drop', async e => {
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault();
  const item = e.dataTransfer.items && e.dataTransfer.items[0];
  const handleP = item && item.getAsFileSystemHandle ? item.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null);
  const f = e.dataTransfer.files[0];
  if (!/\.(lcj|caseuml|json)$/i.test(f.name)) return log(`"${f.name}" não é um modelo (.lcj).`, 'err');
  const handle = await handleP;
  if (!(await confirmDiscard('Abrir modelo'))) return;
  loadModel(await f.text(), f.name, handle && handle.kind === 'file' ? handle : null);
});

/* ---------- novo ---------- */
async function newModel() {
  if (hasContent() && !(await confirmDiscard('Novo modelo'))) return;
  pushUndo(snapshot());
  st.doc = newDoc(); st.sel = null; st.pending = null; st.phase = 'analysis'; REQ = null; DREQ = null;
  FILE.handle = null; FILE.name = '';
  markSaved();
  afterChange(); setPhase('analysis'); zoomExtent();
  log('Novo modelo.', 'ok');
}

window.addEventListener('beforeunload', e => {
  // o modelo continua guardado no navegador; o aviso é só para o arquivo não estar atualizado
  if (FILE.name && isDirty()) { e.preventDefault(); e.returnValue = ''; }
});

/* ---------- inicialização: retoma o arquivo e as decisões dos requisitos da sessão anterior ---------- */
(function initFile() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(FILE_KEY) || 'null'); } catch (e) { /* ignora */ }
  if (saved && typeof saved === 'object') {
    restoreReq(st.doc.requirements, saved.dec);
    restoreDfdReq(st.doc.requirements, saved.ddec);
    FILE.name = saved.name || '';
    FILE.saved = typeof saved.saved === 'string' ? saved.saved : '';
  } else FILE.saved = hasContent() ? '' : signature();
  FILE.dirty = isDirty();
  updateStatus();
})();
