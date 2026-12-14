'use strict';
/* =========================================================
 * CASE UML — editor de diagramas de classes (Análise e Projeto)
 * ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const svg = $('#svg'), panel = $('#panel');
const STORAGE_KEY = 'case-uml:doc';
const FONT_FAMILY = "'Segoe UI', Arial, sans-serif";
const FS = 13, LH = 17, PADX = 8;

const REL = {
  association: { label: 'Associação', a: 'Origem', b: 'Destino', p1: 'ASSOCIAÇÃO — clique na primeira classe:', p2: 'ASSOCIAÇÃO — clique na segunda classe (pode ser a mesma):' },
  aggregation: { label: 'Agregação', a: 'Todo', b: 'Parte', p1: 'AGREGAÇÃO — clique na classe TODO (lado do losango):', p2: 'AGREGAÇÃO — clique na classe PARTE:' },
  composition: { label: 'Composição', a: 'Todo', b: 'Parte', p1: 'COMPOSIÇÃO — clique na classe TODO (lado do losango):', p2: 'COMPOSIÇÃO — clique na classe PARTE:' },
  inheritance: { label: 'Herança (generalização)', a: 'Subclasse (filha)', b: 'Superclasse (mãe)', p1: 'HERANÇA — clique na SUBCLASSE (filha):', p2: 'HERANÇA — clique na SUPERCLASSE (mãe):' },
  dependency: { label: 'Dependência', a: 'Dependente', b: 'Fornecedor', p1: 'DEPENDÊNCIA — clique na classe dependente:', p2: 'DEPENDÊNCIA — clique na classe da qual ela depende:' },
  realization: { label: 'Realização (implementa)', a: 'Classe', b: 'Interface', p1: 'REALIZAÇÃO — clique na classe que implementa:', p2: 'REALIZAÇÃO — clique na interface:' },
  flow: { label: 'Fluxo de dados', a: 'Origem', b: 'Destino', p1: 'FLUXO — clique na origem (processo, terminador ou depósito):', p2: 'FLUXO — clique no destino:' }
};
const UML_REL = Object.keys(REL).filter(t => t !== 'flow');
const MULTS = ['1', '0..1', '*', '0..*', '1..*', '2..*'];
const STEREO_A = ['', 'entity', 'boundary', 'control'];
const STEREO_D = ['entity', 'controller', 'service', 'repository', 'dao', 'dto', 'boundary', 'exception', 'infra', 'utility'];
const TOOL_PROMPT = {
  select: 'SELECIONAR — clique num elemento; arraste para mover; arraste o fundo para deslocar a vista.',
  class: 'CLASSE — clique no local da nova classe:',
  process: DFD_TYPES.process.prompt, terminator: DFD_TYPES.terminator.prompt, store: DFD_TYPES.store.prompt
};
const PHASE_SLUG = { analysis: 'analise', design: 'projeto', dfd: 'dfd' };

const THEMES = {
  dark: {
    bg: '#1e2227', fill: '#252b33', head: '#2d3744', stroke: '#7aa2d6', text: '#e8eaed', sub: '#9aa6b2', line: '#c9d1d9', sel: '#ffb020',
    tech: '#22302a', techHead: '#28402f', techStroke: '#6cc28a', ext: '#2c2735', extHead: '#3a3147', extStroke: '#a98bd8', label: '#d7dde3', sep: '#4a5563'
  },
  light: {
    bg: '#ffffff', fill: '#fffef5', head: '#fff2c2', stroke: '#333333', text: '#111111', sub: '#555555', line: '#333333', sel: '#333333',
    tech: '#f3fbf5', techHead: '#d9f2e1', techStroke: '#333333', ext: '#f6f2fb', extHead: '#e6dcf5', extStroke: '#333333', label: '#222222', sep: '#888888'
  }
};

function newDoc() {
  return { app: 'CASE-UML', version: 1, name: 'Novo modelo', analysis: { classes: [], relations: [] }, design: null, dfd: newDfd(), requirements: '' };
}
const st = {
  doc: newDoc(),
  phase: 'analysis',
  views: { analysis: { tx: 80, ty: 60, s: 1 }, design: { tx: 80, ty: 60, s: 1 }, dfd: { tx: 80, ty: 60, s: 1 } },
  tool: 'select', sel: null, pending: null, drag: null, pan: null,
  mouse: { x: 0, y: 0 }, grid: true, snap: true, space: false,
  undo: [], redo: [], editSnap: null, lastCmd: ''
};
const M = () => st.doc[st.phase] || { classes: [], relations: [] };
const V = () => st.views[st.phase];
const isDfd = () => st.phase === 'dfd';
/* elementos e ligações do diagrama atual: classes/relacionamentos ou, no DFD, nós/fluxos */
const items = () => (isDfd() ? st.doc.dfd.nodes : M().classes);
const links = () => (isDfd() ? st.doc.dfd.flows : M().relations);
const itemGeom = c => (isDfd() ? dfdGeom(c) : geom(c));
const findClass = id => items().find(c => c.id === id);
const findRel = id => links().find(r => r.id === id);

/* ================= Medição e geometria ================= */
const mctx = document.createElement('canvas').getContext('2d');
const mcache = new Map();
function tw(text, bold, italic) {
  const k = (bold ? 'b' : '') + (italic ? 'i' : '') + text;
  let w = mcache.get(k);
  if (w === undefined) {
    mctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${FS}px ${FONT_FAMILY}`;
    w = mctx.measureText(text).width;
    if (mcache.size > 5000) mcache.clear();
    mcache.set(k, w);
  }
  return w;
}
function classText(c, phase) {
  const design = phase === 'design';
  const st1 = [];
  if (c.kind === 'interface') st1.push('«interface»');
  else if (c.kind === 'enum') st1.push('«enumeration»');
  if (c.stereotype) st1.push('«' + c.stereotype + '»');
  const attrs = (c.attrs || []).map(a => ({
    t: !design || c.kind === 'enum' ? a.name : `${a.vis ? a.vis + ' ' : ''}${a.name}${a.type ? ': ' + a.type : ''}${a.init && a.isStatic && a.isFinal ? ' = ' + a.init : ''}`,
    u: design && a.isStatic, i: false
  }));
  const methods = (c.methods || []).map(m => ({
    t: !design ? m.name + '()' : `${m.vis ? m.vis + ' ' : ''}${m.name}(${m.params || ''})${m.ret && m.ret !== 'void' ? ': ' + m.ret : ''}`,
    u: design && m.isStatic, i: design && m.isAbstract
  }));
  return { stereo: st1.join(' '), name: c.name, italic: !!(c.abstract || c.kind === 'abstract'), attrs, methods };
}
function geom(c, phase = st.phase) {
  const T = classText(c, phase);
  let w = Math.max(tw(T.name, true, T.italic), T.stereo ? tw(T.stereo) * 0.93 : 0);
  T.attrs.forEach(a => { w = Math.max(w, tw(a.t)); });
  T.methods.forEach(m => { w = Math.max(w, tw(m.t, false, m.i)); });
  w = Math.max(120, Math.ceil(w + PADX * 2 + 2));
  const headH = 8 + (T.stereo ? 15 : 0) + LH + 5;
  const showAttrs = !(c.kind === 'interface' && !T.attrs.length);
  const attrH = showAttrs ? (T.attrs.length ? T.attrs.length * LH + 8 : 12) : 0;
  const showMeth = !(c.kind === 'enum' && !T.methods.length);
  const methH = showMeth ? (T.methods.length ? T.methods.length * LH + 8 : 12) : 0;
  return { T, w, h: headH + attrH + methH, headH, attrH, methH };
}
function clip(C, g, p, q) {
  const dx = q[0] - p[0], dy = q[1] - p[1];
  let t = Infinity;
  if (dx > 0) t = Math.min(t, (C.x + g.w - p[0]) / dx); else if (dx < 0) t = Math.min(t, (C.x - p[0]) / dx);
  if (dy > 0) t = Math.min(t, (C.y + g.h - p[1]) / dy); else if (dy < 0) t = Math.min(t, (C.y - p[1]) / dy);
  if (!isFinite(t) || t < 0) t = 0;
  if (t > 1) t = 1;
  return [p[0] + dx * t, p[1] + dy * t];
}
const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
const f1 = n => (Math.round(n * 10) / 10);

/* ================= Renderização SVG ================= */
function classSVG(c, g, th, phase, selected, pending) {
  const T = g.T;
  const isExt = c.external, isTech = !isExt && c.tech;
  const fill = isExt ? th.ext : isTech ? th.tech : th.fill;
  const head = isExt ? th.extHead : isTech ? th.techHead : th.head;
  const stroke = selected || pending ? th.sel : isExt ? th.extStroke : isTech ? th.techStroke : th.stroke;
  const E = U.esc;
  let s = `<g data-cid="${c.id}" transform="translate(${f1(c.x)},${f1(c.y)})" style="cursor:move">`;
  s += `<rect width="${g.w}" height="${g.h}" fill="${fill}"/>`;
  s += `<rect width="${g.w}" height="${g.headH}" fill="${head}"/>`;
  let y = 8;
  if (T.stereo) { s += `<text x="${g.w / 2}" y="${y + 11}" text-anchor="middle" font-size="12" fill="${th.sub}">${E(T.stereo)}</text>`; y += 15; }
  s += `<text x="${g.w / 2}" y="${y + 13}" text-anchor="middle" font-size="${FS}" font-weight="bold"${T.italic ? ' font-style="italic"' : ''} fill="${th.text}">${E(T.name)}</text>`;
  if (g.attrH) {
    s += `<line x1="0" y1="${g.headH}" x2="${g.w}" y2="${g.headH}" stroke="${stroke}" stroke-width="1"/>`;
    T.attrs.forEach((a, i) => {
      s += `<text x="${PADX}" y="${g.headH + 4 + (i + 1) * LH - 4}" font-size="${FS}" fill="${th.text}"${a.u ? ' text-decoration="underline"' : ''}>${E(a.t)}</text>`;
    });
  }
  if (g.methH) {
    const y0 = g.headH + g.attrH;
    s += `<line x1="0" y1="${y0}" x2="${g.w}" y2="${y0}" stroke="${stroke}" stroke-width="1"/>`;
    T.methods.forEach((m, i) => {
      s += `<text x="${PADX}" y="${y0 + 4 + (i + 1) * LH - 4}" font-size="${FS}" fill="${th.text}"${m.u ? ' text-decoration="underline"' : ''}${m.i ? ' font-style="italic"' : ''}>${E(m.t)}</text>`;
    });
  }
  s += `<rect width="${g.w}" height="${g.h}" fill="none" stroke="${stroke}" stroke-width="${selected || pending ? 2.4 : 1.2}"${pending ? ' stroke-dasharray="6 3"' : ''}/>`;
  return s + '</g>';
}

function relSVG(r, pts, th, selected, phase) {
  const col = selected ? th.sel : th.line, sw = selected ? 2.2 : 1.3;
  const n = pts.length;
  let p0 = pts[0], p1 = pts[n - 1];
  const u0 = unit(pts[0], pts[1]), u1 = unit(pts[n - 1], pts[n - 2]);
  const nrm = u => [-u[1], u[0]];
  let marks = '';
  const dashed = r.type === 'dependency' || r.type === 'realization';
  const navTypes = ['association', 'aggregation', 'composition'];
  const P = (p) => `${f1(p[0])},${f1(p[1])}`;
  // extremidade destino
  if (r.type === 'inheritance' || r.type === 'realization') {
    const nn = nrm(u1), base = [pts[n - 1][0] + u1[0] * 15, pts[n - 1][1] + u1[1] * 15];
    const a = [base[0] + nn[0] * 8, base[1] + nn[1] * 8], b = [base[0] - nn[0] * 8, base[1] - nn[1] * 8];
    marks += `<polygon points="${P(pts[n - 1])} ${P(a)} ${P(b)}" fill="${th.bg}" stroke="${col}" stroke-width="${sw}"/>`;
    p1 = base;
  } else if (r.type === 'dependency' || (phase === 'design' && navTypes.includes(r.type) && (r.nav === 'from-to' || r.nav === 'both'))) {
    const nn = nrm(u1), t = pts[n - 1];
    const a = [t[0] + u1[0] * 12 + nn[0] * 6, t[1] + u1[1] * 12 + nn[1] * 6], b = [t[0] + u1[0] * 12 - nn[0] * 6, t[1] + u1[1] * 12 - nn[1] * 6];
    marks += `<polyline points="${P(a)} ${P(t)} ${P(b)}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
  }
  // extremidade origem
  if (r.type === 'aggregation' || r.type === 'composition') {
    const nn = nrm(u0), t = pts[0];
    const mid = [t[0] + u0[0] * 11, t[1] + u0[1] * 11], far = [t[0] + u0[0] * 22, t[1] + u0[1] * 22];
    const a = [mid[0] + nn[0] * 6, mid[1] + nn[1] * 6], b = [mid[0] - nn[0] * 6, mid[1] - nn[1] * 6];
    marks += `<polygon points="${P(t)} ${P(a)} ${P(far)} ${P(b)}" fill="${r.type === 'composition' ? col : th.bg}" stroke="${col}" stroke-width="${sw}"/>`;
    p0 = far;
  } else if (phase === 'design' && navTypes.includes(r.type) && (r.nav === 'to-from' || r.nav === 'both')) {
    const nn = nrm(u0), t = pts[0];
    const a = [t[0] + u0[0] * 12 + nn[0] * 6, t[1] + u0[1] * 12 + nn[1] * 6], b = [t[0] + u0[0] * 12 - nn[0] * 6, t[1] + u0[1] * 12 - nn[1] * 6];
    marks += `<polyline points="${P(a)} ${P(t)} ${P(b)}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
  }
  const Q = [p0, ...pts.slice(1, -1), p1];
  const d = 'M' + Q.map(P).join(' L');
  const line = `<g data-rid="${r.id}" style="cursor:pointer"><path d="${d}" fill="none" stroke="transparent" stroke-width="12"/>` +
    `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}"${dashed ? ' stroke-dasharray="7 5"' : ''}/>${marks}</g>`;
  // rótulos
  const mi = Math.floor((n - 1) / 2);
  const mid = [(pts[mi][0] + pts[mi + 1][0]) / 2, (pts[mi][1] + pts[mi + 1][1]) / 2];
  const um = unit(pts[mi], pts[mi + 1]);
  let nm = nrm(um);
  if (nm[1] > 0 || (nm[1] === 0 && nm[0] > 0)) nm = [-nm[0], -nm[1]];
  const txt = (p, s, anchor = 'middle', extra = '') =>
    `<text x="${f1(p[0])}" y="${f1(p[1] + 4)}" text-anchor="${anchor}" font-size="12" fill="${selected ? th.sel : th.label}" stroke="${th.bg}" stroke-width="3" paint-order="stroke"${extra}>${U.esc(s)}</text>`;
  let labels = '';
  if (r.name) labels += txt([mid[0] + nm[0] * 10, mid[1] + nm[1] * 10], r.type === 'dependency' && !/^«/.test(r.name) && !/\(/.test(r.name) ? '«' + r.name + '»' : r.name, 'middle', ' font-style="italic"');
  const endLbl = (p, u, mult, role) => {
    const nn = nrm(u);
    if (mult) labels += txt([p[0] + u[0] * 18 + nn[0] * 11, p[1] + u[1] * 18 + nn[1] * 11], mult);
    if (role) labels += txt([p[0] + u[0] * 22 - nn[0] * 12, p[1] + u[1] * 22 - nn[1] * 12], role);
  };
  if (r.type !== 'inheritance' && r.type !== 'realization' && r.type !== 'dependency') {
    endLbl(pts[0], u0, r.multFrom, r.roleFrom);
    endLbl(pts[n - 1], u1, r.multTo, r.roleTo);
  }
  return { line, labels, mid };
}

function diagramBody(model, phase, th, opts = {}) {
  const geoms = {}, byId = {};
  model.classes.forEach(c => { geoms[c.id] = geom(c, phase); byId[c.id] = c; });
  let rels = '', labels = '', assoc = '', cls = '';
  const groups = {};
  model.relations.forEach(r => {
    if (!byId[r.from] || !byId[r.to]) return;
    const k = r.from === r.to ? 'self|' + r.from : [r.from, r.to].sort().join('|');
    (groups[k] = groups[k] || []).push(r);
  });
  const mids = {};
  Object.values(groups).forEach(g => {
    g.forEach((r, idx) => {
      const A = byId[r.from], B = byId[r.to], ga = geoms[A.id], gb = geoms[B.id];
      let pts;
      if (A === B) {
        const d = 30 + idx * 16, x1 = A.x + ga.w, y1 = A.y, k = idx * 10;
        pts = [[x1 - 26 - k, y1], [x1 - 26 - k, y1 - d], [x1 + d, y1 - d], [x1 + d, y1 + 26 + k], [x1, y1 + 26 + k]];
      } else {
        const [Pc, Qc] = A.id < B.id ? [A, B] : [B, A];
        const gp = geoms[Pc.id], gq = geoms[Qc.id];
        const u = unit([Pc.x + gp.w / 2, Pc.y + gp.h / 2], [Qc.x + gq.w / 2, Qc.y + gq.h / 2]);
        const off = (idx - (g.length - 1) / 2) * 22;
        const nx = -u[1] * off, ny = u[0] * off;
        const ca = [A.x + ga.w / 2 + nx, A.y + ga.h / 2 + ny], cb = [B.x + gb.w / 2 + nx, B.y + gb.h / 2 + ny];
        pts = [clip(A, ga, ca, cb), clip(B, gb, cb, ca)];
        if (Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) < 1) pts[1] = [pts[0][0] + 1, pts[0][1]];
      }
      const sel = opts.sel && opts.sel.t === 'rel' && opts.sel.id === r.id;
      const o = relSVG(r, pts, th, sel, phase);
      rels += o.line; labels += o.labels; mids[r.id] = o.mid;
    });
  });
  model.relations.forEach(r => {
    const C = byId[r.assocClass];
    if (!C || !mids[r.id]) return;
    const g = geoms[C.id], c = [C.x + g.w / 2, C.y + g.h / 2], p = clip(C, g, c, mids[r.id]);
    assoc += `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(mids[r.id][0])}" y2="${f1(mids[r.id][1])}" stroke="${th.line}" stroke-width="1.2" stroke-dasharray="6 4"/>`;
  });
  model.classes.forEach(c => {
    cls += classSVG(c, geoms[c.id], th, phase, opts.sel && opts.sel.t === 'class' && opts.sel.id === c.id, opts.pendingFrom === c.id);
  });
  return { svg: rels + assoc + cls + labels, geoms };
}

function render() {
  const v = V(), th = THEMES.dark, s = v.s;
  const small = s >= 0.5;
  let out = `<defs>
    <pattern id="gS" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="translate(${v.tx} ${v.ty}) scale(${s})"><path d="M20 0H0V20" fill="none" stroke="#262b32" stroke-width="${1 / s}"/></pattern>
    <pattern id="gL" width="100" height="100" patternUnits="userSpaceOnUse" patternTransform="translate(${v.tx} ${v.ty}) scale(${s})"><path d="M100 0H0V100" fill="none" stroke="#323843" stroke-width="${1 / s}"/></pattern>
  </defs>`;
  if (st.grid) {
    if (small) out += `<rect width="100%" height="100%" fill="url(#gS)"/>`;
    out += `<rect width="100%" height="100%" fill="url(#gL)"/>`;
    out += `<line x1="${v.tx}" y1="0" x2="${v.tx}" y2="100%" stroke="#3fa34d" stroke-opacity=".55"/><line x1="0" y1="${v.ty}" x2="100%" y2="${v.ty}" stroke="#b84a4a" stroke-opacity=".45"/>`;
  }
  const opts = { sel: st.sel, pendingFrom: st.pending && st.pending.from };
  const body = isDfd() ? dfdBody(st.doc.dfd, th, opts) : diagramBody(M(), st.phase, th, opts);
  out += `<g transform="translate(${v.tx},${v.ty}) scale(${s})">${body.svg}`;
  if (st.pending) {
    const c = findClass(st.pending.from);
    if (c) {
      const g = body.geoms[c.id];
      out += `<line x1="${c.x + g.w / 2}" y1="${c.y + g.h / 2}" x2="${st.mouse.x}" y2="${st.mouse.y}" stroke="${th.sel}" stroke-width="${1.2 / s}" stroke-dasharray="6 4" pointer-events="none"/>`;
    }
  }
  out += '</g>';
  if (items().length === 0) {
    out += `<text x="50%" y="45%" text-anchor="middle" fill="#59626e" font-size="15">${U.esc({
      analysis: 'Diagrama de análise vazio — use “Classe” para desenhar ou “Requisitos” para sugerir classes a partir de um texto.',
      design: 'Diagrama de projeto vazio.',
      dfd: 'DFD vazio — use Processo, Terminador, Depósito e Fluxo para desenhar, ou “Requisitos” para sugerir a partir do texto.'
    }[st.phase])}</text>`;
  }
  svg.innerHTML = out;
  updateStatus();
}

/* ================= Exportação (SVG / PNG) ================= */
function exportSVGString() {
  const th = THEMES.light, list = items();
  if (!list.length) return null;
  const body = isDfd() ? dfdBody(st.doc.dfd, th, {}) : diagramBody(M(), st.phase, th, {});
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  list.forEach(c => {
    const g = body.geoms[c.id];
    x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + g.w); y1 = Math.max(y1, c.y + g.h);
  });
  const m = 50; x0 -= m; y0 -= m; x1 += m; y1 += m;
  const w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${f1(x0)} ${f1(y0)} ${w} ${h}" font-family="Segoe UI, Arial, sans-serif"><rect x="${f1(x0)}" y="${f1(y0)}" width="${w}" height="${h}" fill="#ffffff"/>${body.svg}</svg>`;
}
function exportSVG() {
  const s = exportSVGString();
  if (!s) return log('Nada para exportar.', 'err');
  U.download(`${U.slug(st.doc.name)}-${PHASE_SLUG[st.phase]}.svg`, s, 'image/svg+xml');
  log('SVG exportado.', 'ok');
}
function exportPNG() {
  const s = exportSVGString();
  if (!s) return log('Nada para exportar.', 'err');
  const img = new Image();
  const url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml;charset=utf-8' }));
  img.onload = () => {
    const scale = 2, cv = document.createElement('canvas');
    cv.width = img.width * scale; cv.height = img.height * scale;
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale); ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    cv.toBlob(b => { U.download(`${U.slug(st.doc.name)}-${PHASE_SLUG[st.phase]}.png`, b); log('PNG exportado.', 'ok'); });
  };
  img.onerror = () => log('Falha ao gerar PNG.', 'err');
  img.src = url;
}

/* ================= Desfazer / salvar ================= */
const snapshot = () => JSON.stringify(st.doc);
function pushUndo(s) { st.undo.push(s); if (st.undo.length > 200) st.undo.shift(); st.redo = []; }
function mutate(fn, panelToo = true, src = st.phase) {
  const s = snapshot();
  const r = fn();
  if (snapshot() !== s) {
    const msgs = reconcile(JSON.parse(s), src);
    pushUndo(s);
    logSync(msgs);
  }
  afterChange(panelToo);
  return r;
}
function logSync(msgs) {
  msgs.slice(0, 12).forEach(m => log('↔ ' + m, 'sync'));
  if (msgs.length > 12) log(`↔ … e mais ${msgs.length - 12} ajuste(s) de consistência.`, 'sync');
}
function afterChange(panelToo = true) {
  persist();
  render();
  if (panelToo) renderPanel();
  updateToolbar();
  updateConsistencyBadge();
}
function persist() {
  try { localStorage.setItem(STORAGE_KEY, snapshot()); } catch (e) { /* cheio ou bloqueado */ }
  if (typeof fileChanged === 'function') fileChanged();
}
function validateState() {
  ensureDfd(st.doc);
  if (st.phase === 'design' && !st.doc.design) st.phase = 'analysis';
  if (st.sel && !(st.sel.t === 'class' ? findClass(st.sel.id) : findRel(st.sel.id))) st.sel = null;
  if (st.pending && !findClass(st.pending.from)) st.pending = null;
}
function undo() {
  if (!st.undo.length) return log('Nada para desfazer.');
  st.redo.push(snapshot());
  st.doc = JSON.parse(st.undo.pop());
  validateState(); afterChange(); log('Desfeito.');
}
function redo() {
  if (!st.redo.length) return log('Nada para refazer.');
  st.undo.push(snapshot());
  st.doc = JSON.parse(st.redo.pop());
  validateState(); afterChange(); log('Refeito.');
}

/* ================= Vista ================= */
function toWorld(e) {
  const r = svg.getBoundingClientRect(), v = V();
  return { x: (e.clientX - r.left - v.tx) / v.s, y: (e.clientY - r.top - v.ty) / v.s };
}
const snapv = n => (st.snap ? Math.round(n / 10) * 10 : Math.round(n));
function zoomExtent() {
  const list = items(), v = V();
  const r = svg.getBoundingClientRect();
  if (!list.length) { v.tx = 80; v.ty = 60; v.s = 1; render(); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  list.forEach(c => { const g = itemGeom(c); x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + g.w); y1 = Math.max(y1, c.y + g.h); });
  const pad = 50;
  const s = Math.min(1.5, Math.max(0.15, Math.min((r.width - pad * 2) / (x1 - x0 || 1), (r.height - pad * 2) / (y1 - y0 || 1))));
  v.s = s;
  v.tx = (r.width - (x1 - x0) * s) / 2 - x0 * s;
  v.ty = (r.height - (y1 - y0) * s) / 2 - y0 * s;
  render();
}
function zoomAt(factor, cx, cy) {
  const v = V();
  const ns = U.clamp(v.s * factor, 0.15, 4);
  v.tx = cx - (cx - v.tx) * (ns / v.s);
  v.ty = cy - (cy - v.ty) * (ns / v.s);
  v.s = ns;
  render();
}

/* ================= Layout automático ================= */
function autoLayout(model, phase = st.phase) {
  if (phase === 'dfd') return dfdLayout(model);
  const cs = model.classes;
  if (!cs.length) return;
  const all = cs.map(c => { const g = geom(c, phase); return { c, w: g.w, h: g.h, x: 0, y: 0 }; });
  const idx = {}; all.forEach((n, i) => { idx[n.c.id] = i; });
  const E = model.relations.filter(r => idx[r.from] !== undefined && idx[r.to] !== undefined && r.from !== r.to).map(r => [idx[r.from], idx[r.to], r.type]);
  // componentes conexos
  const comp = all.map((_, i) => i);
  const find = i => (comp[i] === i ? i : (comp[i] = find(comp[i])));
  E.forEach(([a, b]) => { comp[find(a)] = find(b); });
  const groups = {};
  all.forEach((_, i) => { (groups[find(i)] = groups[find(i)] || []).push(i); });
  const boxes = Object.values(groups).map(ids => {
    const N = ids.map(i => all[i]);
    const local = {}; ids.forEach((i, k) => { local[i] = k; });
    const edges = E.filter(([a, b]) => local[a] !== undefined && local[b] !== undefined).map(([a, b, t]) => [local[a], local[b], t]);
    layoutComponent(N, edges);
    const x0 = Math.min(...N.map(n => n.x)), y0 = Math.min(...N.map(n => n.y));
    N.forEach(n => { n.x -= x0; n.y -= y0; });
    return { N, w: Math.max(...N.map(n => n.x + n.w)), h: Math.max(...N.map(n => n.y + n.h)) };
  }).sort((a, b) => b.N.length - a.N.length || b.w * b.h - a.w * a.h);
  // empacota os componentes em linhas
  const area = boxes.reduce((s, b) => s + (b.w + 80) * (b.h + 80), 0);
  const maxW = Math.max(boxes[0].w, Math.sqrt(area) * 1.5);
  let x = 0, y = 0, rowH = 0;
  boxes.forEach(b => {
    if (x > 0 && x + b.w > maxW) { x = 0; y += rowH + 90; rowH = 0; }
    b.N.forEach(n => { n.c.x = Math.round((n.x + x + 40) / 10) * 10; n.c.y = Math.round((n.y + y + 40) / 10) * 10; });
    x += b.w + 90; rowH = Math.max(rowH, b.h);
  });
}
function layoutComponent(N, edges) {
  if (N.length === 1) return;
  const deg = N.map(() => 0); edges.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  const adj = N.map(() => []); edges.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
  const order = [], seen = new Set();
  N.map((_, i) => i).sort((a, b) => deg[b] - deg[a]).forEach(s0 => {
    if (seen.has(s0)) return;
    const q = [s0]; seen.add(s0);
    while (q.length) { const u = q.shift(); order.push(u); adj[u].sort((a, b) => deg[b] - deg[a]).forEach(w => { if (!seen.has(w)) { seen.add(w); q.push(w); } }); }
  });
  const cols = Math.max(1, Math.ceil(Math.sqrt(N.length * 1.4)));
  order.forEach((i, k) => { N[i].x = (k % cols) * 260; N[i].y = Math.floor(k / cols) * 220; });
  const ITER = 400;
  for (let it = 0; it < ITER; it++) {
    const temp = 40 * (1 - it / ITER) + 2;
    const F = N.map(() => [0, 0]);
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const a = N[i], b = N[j];
      let dx = (b.x + b.w / 2) - (a.x + a.w / 2), dy = (b.y + b.h / 2) - (a.y + a.h / 2);
      let d = Math.hypot(dx, dy); if (d < 1) { dx = 1; dy = 0; d = 1; }
      const want = (a.w + b.w) / 2 + 60;
      const f = 25000 / (d * d) + (d < want ? (want - d) * 0.25 : 0);
      F[i][0] -= dx / d * f; F[i][1] -= dy / d * f; F[j][0] += dx / d * f; F[j][1] += dy / d * f;
    }
    edges.forEach(([i, j, type]) => {
      const a = N[i], b = N[j];
      const dx = (b.x + b.w / 2) - (a.x + a.w / 2), dy = (b.y + b.h / 2) - (a.y + a.h / 2), d = Math.hypot(dx, dy) || 1;
      const L = (a.w + b.w) / 2 + 90;
      const f = (d - L) * 0.08;
      F[i][0] += dx / d * f; F[i][1] += dy / d * f; F[j][0] -= dx / d * f; F[j][1] -= dy / d * f;
      if (type === 'inheritance' || type === 'realization') {   // filho (i) abaixo do pai (j)
        const gap = (b.y + b.h + 80) - a.y;
        if (gap > 0) { F[i][1] += gap * 0.2; F[j][1] -= gap * 0.2; }
      }
    });
    N.forEach((n, i) => {
      const fx = F[i][0], fy = F[i][1], m = Math.hypot(fx, fy) || 1, k = Math.min(m, temp) / m;
      n.x += fx * k; n.y += fy * k;
    });
  }
  removeOverlaps(N, 50);
}
function removeOverlaps(N, mg) {
  for (let it = 0; it < 300; it++) {
    let moved = false;
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const a = N[i], b = N[j];
      const ox = Math.min(a.x + a.w + mg, b.x + b.w + mg) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h + mg, b.y + b.h + mg) - Math.max(a.y, b.y);
      if (ox > 0 && oy > 0) {
        moved = true;
        if (ox < oy) { const s = (a.x < b.x ? -1 : 1) * ox / 2; a.x += s; b.x -= s; }
        else { const s = (a.y < b.y ? -1 : 1) * oy / 2; a.y += s; b.y -= s; }
      }
    }
    if (!moved) break;
  }
}

/* ================= Operações ================= */
function newClass(name, x, y) {
  const base = { id: U.uid(), name, x: snapv(x), y: snapv(y), attrs: [], methods: [], abstract: false, stereotype: '', desc: '' };
  if (st.phase === 'design') Object.assign(base, { kind: 'class', tech: false, external: false, annotations: '', superDecl: '', pkg: '' });
  return base;
}
function createClassAt(w, name) {
  const m = M();
  const nm = name || U.uniqueName('Classe', m.classes.map(c => c.name));
  let c;
  mutate(() => { c = newClass(nm, w.x - 60, w.y - 30); m.classes.push(c); st.sel = { t: 'class', id: c.id }; });
  log(`Classe "${nm}" criada.`, 'ok');
  return c;
}
function createRelation(type, from, to) {
  if (type === 'flow') return dfdCreateFlow(from, to);
  if (type === 'inheritance' && from === to) return log('Uma classe não pode herdar de si mesma.', 'err');
  if (type === 'realization' && st.phase !== 'design') return log('Realização só está disponível no diagrama de projeto.', 'err');
  const r = {
    id: U.uid(), type, from, to, name: '', multFrom: '', multTo: '', roleFrom: '', roleTo: '', assocClass: '',
    nav: st.phase === 'design' && ['association', 'aggregation', 'composition'].includes(type) ? 'from-to' : 'none'
  };
  mutate(() => { M().relations.push(r); st.sel = { t: 'rel', id: r.id }; });
  log(`${REL[type].label}: ${findClass(from).name} → ${findClass(to).name}`, 'ok');
  return r;
}
function deleteSelected() {
  if (isDfd()) return dfdDeleteSelected();
  if (!st.sel) return log('Nada selecionado.', 'err');
  if (st.sel.t === 'class') return deleteClassWithDeps(st.sel.id);
  const m = M();
  mutate(() => {
    if (st.sel.t === 'class') {
      const id = st.sel.id;
      m.classes = m.classes.filter(c => c.id !== id);
      m.relations = m.relations.filter(r => r.from !== id && r.to !== id);
      m.relations.forEach(r => { if (r.assocClass === id) r.assocClass = ''; });
    } else m.relations = m.relations.filter(r => r.id !== st.sel.id);
    st.sel = null;
  });
  log('Apagado.', 'ok');
}
function findClassByName(name) {
  const k = U.strip(name).toLowerCase();
  return items().find(c => U.strip(c.name).toLowerCase() === k);
}

/* ================= Ferramentas ================= */
const DFD_TOOLS = ['process', 'terminator', 'store', 'flow'];
function setTool(t) {
  if (t === 'realization' && st.phase !== 'design') t = 'select';
  if (t !== 'select' && isDfd() !== DFD_TOOLS.includes(t)) t = 'select';
  st.tool = t; st.pending = null;
  $$('#toolbar [data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
  svg.classList.toggle('crosshair', t !== 'select');
  setPrompt(REL[t] ? REL[t].p1 : TOOL_PROMPT[t]);
  render();
}
function setPhase(p) {
  if (p === 'design' && !st.doc.design) {
    choose('Diagrama de projeto', 'Ainda não existe um diagrama de projeto. Deseja gerá-lo a partir do diagrama de análise?',
      [{ label: 'Gerar projeto', value: 'go', cls: 'primary' }, { label: 'Cancelar', value: null }]).then(v => { if (v) generateDesign(); });
    return;
  }
  st.phase = p; st.sel = null; st.pending = null;
  ['analysis', 'design', 'dfd'].forEach(x => document.body.classList.toggle('phase-' + x, p === x));
  $$('#phaseTabs [data-phase]').forEach(b => b.classList.toggle('active', b.dataset.phase === p));
  setTool(st.tool);
  renderPanel(); updateToolbar();
  log({
    analysis: 'Fase: ANÁLISE (sem tipos, visibilidade ou retorno).',
    design: 'Fase: PROJETO (tipos, visibilidade, tecnologia).',
    dfd: 'DFD — análise estruturada: processos, terminadores, depósitos de dados e fluxos.'
  }[p]);
}

function generateDesign() {
  const a = st.doc.analysis;
  if (!a.classes.length) return log('O diagrama de análise está vazio: desenhe ou gere as classes antes.', 'err');
  ensureIds(st.doc);
  const go = mode => {
    let res;
    mutate(() => {
      res = buildDesignFromAnalysis(a, mode === 'sync' ? st.doc.design : null);
      st.doc.design = res.design;
      spreadDesign(res.design, mode !== 'sync');
    }, false, 'none');
    st.views.design = Object.assign({}, st.views.analysis);
    setPhase('design');
    const s = res.stats;
    log(`Projeto ${mode === 'sync' ? 'sincronizado' : 'gerado'}: ${s.classes} classe(s), ${s.attrs} atributo(s), ${s.methods} método(s), ${s.rels} relacionamento(s) adicionados. Revise os tipos sugeridos.`, 'ok');
  };
  if (!st.doc.design) return go('new');
  choose('Gerar diagrama de projeto', 'Já existe um diagrama de projeto. O que deseja fazer?', [
    { label: 'Sincronizar (mantém o projeto e adiciona o que é novo na análise)', value: 'sync', cls: 'primary' },
    { label: 'Recriar (descarta o projeto atual)', value: 'new' },
    { label: 'Cancelar', value: null }
  ]).then(v => { if (v) go(v); });
}
/* no projeto as classes ficam mais largas (tipos): afasta-as mantendo o arranjo da análise */
function spreadDesign(d, scale) {
  const N = d.classes.map(c => { const g = geom(c, 'design'); return { c, w: g.w, h: g.h, x: c.x, y: c.y }; });
  if (!N.length) return;
  if (scale) {
    const ga = {}; st.doc.analysis.classes.forEach(c => { ga[c.id] = geom(c, 'analysis'); });
    let rw = 1, rh = 1, k = 0;
    N.forEach(n => { const g = ga[n.c.originId]; if (g) { rw += n.w / g.w; rh += n.h / g.h; k++; } });
    rw = Math.min(1.8, k ? rw / (k + 1) : 1); rh = Math.min(1.6, k ? rh / (k + 1) : 1);
    const x0 = Math.min(...N.map(n => n.x)), y0 = Math.min(...N.map(n => n.y));
    N.forEach(n => { n.x = x0 + (n.x - x0) * rw; n.y = y0 + (n.y - y0) * rh; });
  }
  removeOverlaps(N, 40);
  N.forEach(n => { n.c.x = Math.round(n.x / 10) * 10; n.c.y = Math.round(n.y / 10) * 10; });
}
function generateTech() {
  if (!st.doc.design) return;
  let res;
  mutate(() => { res = generateTechClasses(st.doc.design, c => geom(c, 'design')); });
  log(res.msg, res.added ? 'ok' : '');
  if (res.added) zoomExtent();
}
function addTechPreset(i) {
  const p = TECH_PRESETS[i];
  if (!p || !p.make) return;
  const v = V(), r = svg.getBoundingClientRect();
  const w = { x: (r.width / 2 - v.tx) / v.s, y: (r.height / 2 - v.ty) / v.s };
  const over = p.make();
  const names = M().classes.map(c => c.name);
  over.name = U.uniqueName(over.name, names);
  let c;
  mutate(() => {
    c = newDesignClass(Object.assign(over, { x: snapv(w.x - 70), y: snapv(w.y - 40) }));
    c.attrs = (c.attrs || []).map(a => Object.assign({ vis: '-', type: '', isStatic: false }, a));
    c.methods = (c.methods || []).map(m => Object.assign({ vis: '+', params: '', ret: 'void', isStatic: false, isAbstract: false }, m));
    M().classes.push(c);
    st.sel = { t: 'class', id: c.id };
  });
  setTool('select');
  log(`"${c.name}" adicionada. Ajuste o nome no painel.`, 'ok');
}

function showCode() {
  const d = st.doc.design;
  if (!d || !d.classes.length) return log('Gere o diagrama de projeto primeiro.', 'err');
  let files;
  try { files = CG.generate(d, st.doc.name); } catch (e) { console.error(e); return log('Erro ao gerar código: ' + e.message, 'err'); }
  const list = files.map((f, i) => `<button data-i="${i}" title="${U.esc(f.path)}">${U.esc(f.path.split('/').pop())}<br><small class="muted">${U.esc(f.path.split('/').slice(0, -1).join('/') || '/')}</small></button>`).join('');
  const m = modal({
    title: `Código Java gerado — ${files.length} arquivo(s)`, wide: true,
    body: `<div class="code"><div class="files">${list}</div><pre id="codeView"></pre></div>`,
    buttons: [
      { label: 'Copiar', onClick: () => { navigator.clipboard.writeText($('#codeView').textContent).then(() => log('Copiado.', 'ok')); return false; } },
      { label: 'Baixar arquivo', onClick: () => { const f = files[cur]; U.download(f.path.split('/').pop(), f.content); return false; } },
      { label: 'Baixar projeto (.zip)', cls: 'primary', onClick: () => { U.download(U.slug(st.doc.name) + '-java.zip', U.zip(files)); log('Projeto Java baixado (.zip).', 'ok'); return false; } },
      { label: 'Fechar' }
    ]
  });
  let cur = 0;
  const show = i => { cur = i; $('#codeView').textContent = files[i].content; $$('.files button', m.el).forEach(b => b.classList.toggle('active', +b.dataset.i === i)); };
  $('.files', m.el).addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); });
  show(0);
}

/* Arquivos (novo, abrir, salvar): ver js/file.js */

/* ================= Modais ================= */
function modal({ title, body, buttons = [], wide = false, cls = '' }) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${cls}"><header><span>${title}</span><button class="xbtn" data-close title="Fechar (Esc)">×</button></header><div class="body">${body}</div><footer></footer></div>`;
  const foot = $('footer', bg);
  const close = () => { bg.remove(); };
  buttons.forEach(b => {
    const el = document.createElement('button');
    el.textContent = b.label;
    if (b.cls) el.className = b.cls;
    if (b.id) el.id = b.id;
    el.onclick = () => { if (b.onClick && b.onClick(close) === false) return; close(); };
    foot.appendChild(el);
  });
  $('[data-close]', bg).onclick = close;
  $('#modalRoot').appendChild(bg);
  return { el: bg, close };
}
function choose(title, text, options) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title, body: `<div>${text}</div>`,
      buttons: options.map(o => ({ label: o.label, cls: o.cls, onClick: () => { done = true; res(o.value); } }))
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(m.el)) { obs.disconnect(); if (!done) res(null); } });
    obs.observe($('#modalRoot'), { childList: true });
  });
}
function showHelp() {
  modal({
    title: 'Ajuda — CASE UML', wide: false, cls: 'help',
    body: `
<h4>Fluxo de trabalho</h4>
<ol>
<li><b>Análise de requisitos</b> (opcional): botão <b>Requisitos</b>. Cole o texto; a ferramenta aponta substantivos (classes e atributos) e verbos (métodos) com a probabilidade de cada um. Marque <b>Sim/Não</b> em cada candidato e clique em <b>Gerar diagrama da análise</b>. Clicar num termo do texto destacado permite reclassificá-lo como <b>classe</b>, <b>atributo</b> ou <b>método</b> de uma classe, ou <b>descartá-lo</b>. No cartão de uma classe aceita, <b>Colaboradoras</b> indica outras classes de que ela depende para realizar um método; elas viram <b>dependências</b> no diagrama.</li>
<li><b>Diagrama de análise</b>: classes com nome, atributos e métodos, <i>sem tipos, visibilidade ou retorno</i>. Relacionamentos: associação, agregação, composição, herança e dependência.</li>
<li><b>Consistência</b>: análise e projeto ficam ligados. Excluir ou renomear uma classe, atributo, método ou relacionamento num diagrama reflete no outro; o que é incluído na análise aparece no projeto; o que nasce no projeto (tecnologia) fica só nele. O indicador na barra de status lista divergências e oferece correções.</li>
<li><b>DFD</b> (análise estruturada, aba <b>DFD</b>): processos (○), terminadores (▭), depósitos de dados (═) e fluxos (→). O botão <b>Requisitos</b> do DFD aponta, no mesmo texto, os verbos de ação (processos), quem age ou recebe dados (terminadores) e os dados mantidos (depósitos); marque Sim/Não e gere o diagrama. O painel verifica as regras: todo fluxo passa por um processo, todo processo tem entrada e saída.</li>
<li><b>Gerar Projeto</b>: cria uma nova versão (o diagrama de projeto) a partir da análise, com tipos sugeridos. Defina a tecnologia no painel lateral (Java, framework, persistência, interface), gere as <b>classes de tecnologia</b> e o <b>código Java</b>.</li>
</ol>
<h4>Mouse</h4>
<ul>
<li>Clique: seleciona. Arraste: move a classe. Arrastar o fundo, botão do meio ou Espaço+arrastar: desloca a vista.</li>
<li>Roda do mouse: zoom. Duplo clique numa classe: edita o nome.</li>
<li>Relacionamento: escolha a ferramenta e clique na 1ª e depois na 2ª classe. Agregação/composição: 1º o <b>todo</b>, depois a <b>parte</b>. Herança: 1º a <b>subclasse</b>, depois a <b>superclasse</b>.</li>
</ul>
<h4>Teclado</h4>
<ul>
<li><b>Del</b> apaga · <b>Esc</b> cancela · <b>Ctrl+Z / Ctrl+Y</b> desfaz/refaz · <b>Ctrl+S</b> salva · <b>Ctrl+Shift+S</b> salva como · <b>Ctrl+O</b> abre (ou arraste um arquivo <code>.lcj</code> para a janela)</li>
<li>Digitar com o foco no desenho escreve na <b>linha de comando</b> (como no CAD). <b>Enter</b> vazio repete o último comando.</li>
</ul>
<h4>Comandos</h4>
<table class="cmds">
<tr><td>C [Nome]</td><td>classe (com nome: cria no centro da tela)</td></tr>
<tr><td>A / AG / CO / H / D / R [Origem Destino]</td><td>associação, agregação, composição, herança, dependência, realização</td></tr>
<tr><td>AT Classe atributo</td><td>adiciona um atributo</td></tr>
<tr><td>M Classe metodo</td><td>adiciona um método</td></tr>
<tr><td>S · DEL · U · REDO · Z · ORG</td><td>selecionar · apagar · desfazer · refazer · zoom extensão · organizar</td></tr>
<tr><td>REQ · PROJ · TEC · COD · CHK</td><td>requisitos · gerar projeto · classes de tecnologia · código Java · verificar consistência</td></tr>
<tr><td>DFD · AN</td><td>vai para o DFD · para a análise orientada a objetos</td></tr>
<tr><td>No DFD: P · T · DEP [nome] · F · REQ · CHK</td><td>processo · terminador · depósito · fluxo · requisitos (DFD) · verificar regras do DFD</td></tr>
<tr><td>NOVO · ABRIR · SALVAR · SALVARCOMO (SC) · PNG · SVG</td><td>arquivos e exportação</td></tr>
</table>
<p class="muted">O modelo é guardado automaticamente no navegador. Use <b>Salvar</b> para gravar o modelo completo (requisitos, DFD, análise e projeto) num arquivo <code>.lcj</code>; <b>Abrir</b> lê <code>.lcj</code> e também os formatos anteriores (<code>.caseuml</code> e <code>.uml.json</code>).</p>`,
    buttons: [{ label: 'Fechar', cls: 'primary' }]
  });
}

/* ================= Painel de propriedades ================= */
const opt = (vals, cur, labels) => vals.map(v => `<option value="${U.esc(v)}"${v === cur ? ' selected' : ''}>${U.esc(labels ? (labels[v] || v) : (v || '—'))}</option>`).join('');
function classOptions(cur, allowEmpty) {
  return (allowEmpty ? `<option value="">— nenhuma —</option>` : '') +
    M().classes.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => `<option value="${c.id}"${c.id === cur ? ' selected' : ''}>${U.esc(c.name)}</option>`).join('');
}
function renderPanel() {
  if (isDfd()) { panel.innerHTML = dfdPanel(); return; }
  const E = U.esc, m = M();
  let h = '';
  if (st.sel && st.sel.t === 'class') {
    const c = findClass(st.sel.id);
    if (c) h = st.phase === 'analysis' ? panelClassA(c) : panelClassD(c);
  } else if (st.sel && st.sel.t === 'rel') {
    const r = findRel(st.sel.id);
    if (r) h = panelRel(r);
  }
  if (!h) h = st.phase === 'analysis' ? panelDocA() : panelDocD();
  panel.innerHTML = h;

  function panelClassA(c) {
    return `<h3>Classe <span class="badge">análise</span></h3>
      <div class="field"><label>Nome</label><input id="fName" data-f="name" value="${E(c.name)}"></div>
      <div class="field two"><label class="chk"><input type="checkbox" data-f="abstract"${c.abstract ? ' checked' : ''}> Abstrata</label>
        <div><label>Estereótipo</label><select data-f="stereotype">${opt(STEREO_A, c.stereotype || '')}</select></div></div>
      <div class="field"><label>Atributos <span class="muted">(um por linha)</span></label><textarea data-f="attrsText" rows="7" placeholder="nome&#10;dataNascimento">${E(c.attrs.map(a => a.name).join('\n'))}</textarea></div>
      <div class="field"><label>Métodos <span class="muted">(um por linha)</span></label><textarea data-f="methodsText" rows="6" placeholder="calcularTotal&#10;emitirNotaFiscal">${E(c.methods.map(x => x.name).join('\n'))}</textarea></div>
      <div class="field"><label>Descrição / responsabilidades</label><textarea data-f="desc" rows="3">${E(c.desc || '')}</textarea></div>
      <p class="hint">Na análise não se definem tipos, visibilidade, parâmetros nem retorno. Eles aparecem no diagrama de projeto.</p>
      <button data-act="delete" class="danger">Apagar classe</button>`;
  }
  function panelClassD(c) {
    const types = JAVA_TYPES.concat(m.classes.filter(x => x.id !== c.id).map(x => x.name));
    const dl = `<datalist id="dlTypes">${types.map(t => `<option value="${E(t)}">`).join('')}</datalist><datalist id="dlStereo">${STEREO_D.map(t => `<option value="${t}">`).join('')}</datalist>`;
    const vis = (v, list, i) => `<select class="vis" data-list="${list}" data-i="${i}" data-f="vis" title="Visibilidade">${opt(['+', '-', '#', '~', ''], v || '', { '+': '+', '-': '−', '#': '#', '~': '~', '': '·' })}</select>`;
    const isEnum = c.kind === 'enum';
    const attrs = c.attrs.map((a, i) => isEnum
      ? `<div class="row"><input class="nm" data-list="attrs" data-i="${i}" data-f="name" value="${E(a.name)}" placeholder="LITERAL"><button class="x" data-act="delAttr" data-i="${i}" title="Remover">×</button></div>`
      : `<div class="row">${a.originId ? '<span class="lnk" title="Vinculado a um atributo da análise">↔</span>' : '<span class="lnk off" title="Só no projeto">·</span>'}${vis(a.vis, 'attrs', i)}<input class="nm" data-list="attrs" data-i="${i}" data-f="name" value="${E(a.name)}" placeholder="nome">
        <input class="tp" list="dlTypes" data-list="attrs" data-i="${i}" data-f="type" value="${E(a.type || '')}" placeholder="Tipo">
        <label class="mini" title="static"><input type="checkbox" data-list="attrs" data-i="${i}" data-f="isStatic"${a.isStatic ? ' checked' : ''}>S</label>
        <button class="x" data-act="delAttr" data-i="${i}" title="Remover">×</button></div>`).join('');
    const meths = c.methods.map((x, i) => `<div class="mrow"><div class="row">${x.originId ? '<span class="lnk" title="Vinculado a um método da análise">↔</span>' : '<span class="lnk off" title="Só no projeto">·</span>'}${vis(x.vis, 'methods', i)}<input class="nm" data-list="methods" data-i="${i}" data-f="name" value="${E(x.name)}" placeholder="nome">
        <input class="tp" list="dlTypes" data-list="methods" data-i="${i}" data-f="ret" value="${E(x.ret || '')}" placeholder="retorno">
        <button class="x" data-act="delMethod" data-i="${i}" title="Remover">×</button></div>
        <div class="row"><input class="pr" data-list="methods" data-i="${i}" data-f="params" value="${E(x.params || '')}" placeholder="parâmetros: nome: Tipo, outro: Tipo">
        <label class="mini" title="static"><input type="checkbox" data-list="methods" data-i="${i}" data-f="isStatic"${x.isStatic ? ' checked' : ''}>S</label>
        <label class="mini" title="abstract"><input type="checkbox" data-list="methods" data-i="${i}" data-f="isAbstract"${x.isAbstract ? ' checked' : ''}>A</label></div></div>`).join('');
    const origin = c.originId ? (st.doc.analysis.classes.find(a => a.id === c.originId) || {}).name : '';
    return `${dl}<h3>Classe <span class="badge d">projeto</span></h3>
      ${origin ? `<p class="hint">Derivada da classe <b>${E(origin)}</b> da análise.</p>` : ''}
      <div class="field"><label>Nome</label><input id="fName" data-f="name" value="${E(c.name)}"></div>
      <div class="field two"><div><label>Tipo</label><select data-f="kind">${opt(['class', 'abstract', 'interface', 'enum'], c.kind || 'class', { class: 'Classe', abstract: 'Abstrata', interface: 'Interface', enum: 'Enumeração' })}</select></div>
        <div><label>Estereótipo</label><input data-f="stereotype" list="dlStereo" value="${E(c.stereotype || '')}"></div></div>
      <div class="field two"><label class="chk"><input type="checkbox" data-f="tech"${c.tech ? ' checked' : ''}> Classe de tecnologia</label>
        <label class="chk"><input type="checkbox" data-f="external"${c.external ? ' checked' : ''}> Biblioteca (não gera código)</label></div>
      <div class="field"><label>${isEnum ? 'Literais' : 'Atributos'}</label>${attrs || '<p class="muted">nenhum</p>'}<button data-act="addAttr">+ ${isEnum ? 'literal' : 'atributo'}</button></div>
      <div class="field"><label>Métodos</label>${meths || '<p class="muted">nenhum</p>'}<button data-act="addMethod">+ método</button></div>
      <details class="field"${c.annotations || c.superDecl || c.pkg ? ' open' : ''}><summary>Tecnologia (anotações, extends, pacote)</summary>
        <label>Anotações Java</label><textarea data-f="annotations" rows="2" placeholder="@Entity">${E(c.annotations || '')}</textarea>
        <label>Declaração extra (substitui extends/implements)</label><input data-f="superDecl" value="${E(c.superDecl || '')}" placeholder="extends JFrame">
        <label>Pacote (vazio = automático)</label><input data-f="pkg" value="${E(c.pkg || '')}" placeholder="${E((st.doc.design.settings || {}).basePackage || '')}...">
      </details>
      <div class="field"><label>Descrição</label><textarea data-f="desc" rows="2">${E(c.desc || '')}</textarea></div>
      <button data-act="delete" class="danger">Apagar classe</button>`;
  }
  function panelRel(r) {
    const R = REL[r.type] || REL.association;
    const types = UML_REL.filter(t => t !== 'realization' || st.phase === 'design');
    const full = ['association', 'aggregation', 'composition'].includes(r.type);
    const dl = `<datalist id="dlMult">${MULTS.map(x => `<option value="${x}">`).join('')}</datalist>`;
    return `${dl}<h3>Relacionamento</h3>
      <div class="field"><label>Tipo</label><select data-f="type">${opt(types, r.type, Object.fromEntries(types.map(t => [t, REL[t].label])))}</select></div>
      <div class="field"><label>${R.a}</label><select data-f="from">${classOptions(r.from)}</select></div>
      <div class="field"><label>${R.b}</label><select data-f="to">${classOptions(r.to)}</select></div>
      <button data-act="swap">⇅ Inverter sentido</button>
      ${r.type !== 'inheritance' && r.type !== 'realization' ? `<div class="field"><label>Nome${r.type === 'dependency' ? ' / estereótipo (ex.: use)' : ' (verbo da associação)'}</label><input data-f="name" value="${E(r.name || '')}"></div>` : ''}
      ${full ? `<div class="field two"><div><label>Mult. ${R.a.toLowerCase()}</label><input data-f="multFrom" list="dlMult" value="${E(r.multFrom || '')}" placeholder="1"></div>
        <div><label>Mult. ${R.b.toLowerCase()}</label><input data-f="multTo" list="dlMult" value="${E(r.multTo || '')}" placeholder="*"></div></div>
      <div class="field two"><div><label>Papel ${R.a.toLowerCase()}</label><input data-f="roleFrom" value="${E(r.roleFrom || '')}"></div>
        <div><label>Papel ${R.b.toLowerCase()}</label><input data-f="roleTo" value="${E(r.roleTo || '')}"></div></div>
      ${st.phase === 'design' ? `<div class="field"><label>Navegabilidade</label><select data-f="nav">${opt(['from-to', 'to-from', 'both', 'none'], r.nav || 'none', { 'from-to': `${R.a} → ${R.b}`, 'to-from': `${R.b} → ${R.a}`, both: 'Bidirecional', none: 'Não especificada' })}</select></div>` : ''}
      <div class="field"><label>Classe associativa</label><select data-f="assocClass">${classOptions(r.assocClass, true)}</select></div>` : ''}
      <button data-act="delete" class="danger">Apagar relacionamento</button>`;
  }
  function panelDocA() {
    const a = st.doc.analysis;
    return `<h3>Modelo</h3>
      <div class="field"><label>Nome do modelo</label><input data-doc="name" value="${E(st.doc.name)}"></div>
      <p class="stats"><b>${a.classes.length}</b> classes · <b>${a.relations.length}</b> relacionamentos</p>
      <h4>Diagrama de análise</h4>
      <ol class="steps">
        <li><button data-act="req">Analisar requisitos…</button><br><span class="muted">sugere classes a partir de um texto (opcional)</span></li>
        <li>Desenhe ou ajuste classes e relacionamentos com a barra de ferramentas.</li>
        <li><button data-act="genDesign" class="primary">Gerar diagrama de projeto</button></li>
      </ol>
      <button data-act="layout">Organizar automaticamente</button>
      <p class="hint">Selecione uma classe ou um relacionamento para editar suas propriedades aqui.</p>`;
  }
  function panelDocD() {
    const d = st.doc.design, s = d.settings;
    const sel = (k, labels) => `<select data-s="${k}">${opt(OPT[k], s[k], labels)}</select>`;
    const chk = (k, l) => `<label class="chk"><input type="checkbox" data-s="${k}"${s[k] ? ' checked' : ''}> ${l}</label>`;
    return `<h3>Projeto — tecnologia</h3>
      <p class="stats"><b>${d.classes.length}</b> classes · <b>${d.relations.length}</b> relacionamentos</p>
      <div class="field two"><div><label>Linguagem</label><select disabled><option>Java</option></select></div><div><label>Versão</label>${sel('javaVersion')}</div></div>
      <div class="field"><label>Pacote base</label><input data-s="basePackage" value="${E(s.basePackage)}"></div>
      <div class="field"><label>Framework</label>${sel('framework')}</div>
      <div class="field"><label>Persistência</label>${sel('persistence')}</div>
      <div class="field"><label>Interface com o usuário</label>${sel('ui')}</div>
      <div class="field"><label>Arquitetura</label>${sel('architecture', ARCH_LABEL)}</div>
      <div class="field">${chk('getset', 'Gerar getters e setters')}${chk('constructors', 'Gerar construtores')}${chk('toString', 'Gerar toString()')}${chk('layerPackages', 'Pacotes por camada')}</div>
      <div class="btncol">
        <button data-act="genTech" class="primary">Gerar classes de tecnologia</button>
        <button data-act="code" class="primary">Gerar código Java…</button>
        <button data-act="genDesign">Sincronizar com a análise</button>
        <button data-act="layout">Organizar automaticamente</button>
      </div>
      <p class="hint"><span class="sw dom"></span> domínio &nbsp; <span class="sw tec"></span> tecnologia &nbsp; <span class="sw ext"></span> biblioteca</p>`;
  }
}

panel.addEventListener('focusin', e => { if (e.target.matches('input,textarea,select')) st.editSnap = snapshot(); });
panel.addEventListener('focusout', e => {
  if (st.editSnap && snapshot() !== st.editSnap) {
    const msgs = reconcile(JSON.parse(st.editSnap), st.phase);
    pushUndo(st.editSnap); persist(); updateToolbar();
    logSync(msgs);
    if (msgs.length) render();
    updateConsistencyBadge();
  }
  st.editSnap = null;
});
function onPanelInput(e) {
  const t = e.target;
  const val = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.doc) { st.doc[t.dataset.doc] = val; persist(); updateStatus(); return; }
  if (t.dataset.s) {
    st.doc.design.settings[t.dataset.s] = val; persist();
    return;
  }
  if (t.dataset.ds) { st.doc.dfd.settings[t.dataset.ds] = val; persist(); render(); return; }
  const f = t.dataset.f;
  if (!f || !st.sel) return;
  const obj = st.sel.t === 'class' ? findClass(st.sel.id) : findRel(st.sel.id);
  if (!obj) return;
  if (t.dataset.list) {
    const item = obj[t.dataset.list][+t.dataset.i];
    if (item) item[f] = val;
  } else if (f === 'attrsText') {
    obj.attrs = keepIds(obj.attrs, val.split('\n').map(x => x.trim()).filter(Boolean));
  } else if (f === 'methodsText') {
    obj.methods = keepIds(obj.methods, val.split('\n').map(x => x.trim().replace(/\(.*$/, '').trim()).filter(Boolean));
  } else if (f === 'kind') {
    obj.kind = val; obj.abstract = val === 'abstract';
  } else obj[f] = val;
  if (isDfd() && f === 'type') {
    if (val === 'process' && !obj.num) obj.num = String(dfdNextNum(st.doc.dfd));
    if (val === 'store' && !obj.code) obj.code = dfdNextCode(st.doc.dfd);
  }
  if (isDfd() && e.type === 'change' && f !== 'name' && f !== 'desc') renderPanel();
  persist(); render();
  if (e.type === 'change' && ['type', 'kind', 'from', 'to'].includes(f)) renderPanel();
}
/* reaplica os ids dos itens ao reler a lista digitada (mantém o vínculo com o projeto) */
function keepIds(oldList, names) {
  const used = new Set();
  const out = names.map(name => ({ name }));
  out.forEach(r => { const o = oldList.find(x => !used.has(x.id) && x.name === r.name); if (o) { r.id = o.id; used.add(o.id); } });
  const freeOld = oldList.filter(x => !used.has(x.id)), freeNew = out.filter(r => !r.id);
  if (freeOld.length === freeNew.length) freeNew.forEach((r, i) => { r.id = freeOld[i].id; });
  out.forEach(r => { if (!r.id) r.id = U.uid(); });
  return out;
}
panel.addEventListener('input', onPanelInput);
panel.addEventListener('change', onPanelInput);
panel.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const obj = st.sel ? (st.sel.t === 'class' ? findClass(st.sel.id) : findRel(st.sel.id)) : null;
  switch (act) {
    case 'delete': deleteSelected(); break;
    case 'addAttr': mutate(() => obj.attrs.push(obj.kind === 'enum' ? { id: U.uid(), name: 'NOVO_VALOR', type: '', vis: '' } : { id: U.uid(), name: 'novoAtributo', type: 'String', vis: '-', isStatic: false })); focusLast('attrs'); break;
    case 'delAttr': mutate(() => obj.attrs.splice(+b.dataset.i, 1)); break;
    case 'addMethod': mutate(() => obj.methods.push({ id: U.uid(), name: 'novoMetodo', params: '', ret: 'void', vis: '+', isStatic: false, isAbstract: false })); focusLast('methods'); break;
    case 'delMethod': mutate(() => obj.methods.splice(+b.dataset.i, 1)); break;
    case 'swap': mutate(() => {
      [obj.from, obj.to] = [obj.to, obj.from]; [obj.multFrom, obj.multTo] = [obj.multTo, obj.multFrom]; [obj.roleFrom, obj.roleTo] = [obj.roleTo, obj.roleFrom];
      if (obj.nav === 'from-to') obj.nav = 'to-from'; else if (obj.nav === 'to-from') obj.nav = 'from-to';
    }); break;
    case 'req': openRequirements(); break;
    case 'dfdReq': openDfdRequirements(); break;
    case 'flowSwap': mutate(() => { [obj.from, obj.to] = [obj.to, obj.from]; }); break;
    case 'renumber': mutate(() => dfdRenumber(st.doc.dfd)); log('Processos e depósitos renumerados (de cima para baixo).', 'ok'); break;
    case 'goto': st.sel = { t: b.dataset.gt, id: b.dataset.id }; render(); renderPanel(); break;
    case 'genDesign': generateDesign(); break;
    case 'genTech': generateTech(); break;
    case 'code': showCode(); break;
    case 'layout': mutate(() => autoLayout(M())); zoomExtent(); break;
  }
});
function focusLast(list) {
  const els = $$(`[data-list="${list}"][data-f="name"]`, panel);
  const el = els[els.length - 1];
  if (el) { el.focus(); el.select(); }
}

/* ================= Eventos do canvas ================= */
svg.addEventListener('mousedown', e => {
  const w = toWorld(e);
  st.mouse = w;
  if (e.button === 1 || (e.button === 0 && st.space)) {
    e.preventDefault();
    st.pan = { x: e.clientX, y: e.clientY, tx: V().tx, ty: V().ty };
    svg.classList.add('panning');
    return;
  }
  if (e.button !== 0) return;
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  const cEl = e.target.closest('[data-cid]'), rEl = e.target.closest('[data-rid]');
  const t = st.tool;
  if (t === 'select') {
    if (cEl) {
      const c = findClass(cEl.dataset.cid);
      st.sel = { t: 'class', id: c.id };
      st.drag = { id: c.id, ox: w.x - c.x, oy: w.y - c.y, snap: snapshot(), moved: false };
      render(); renderPanel();
      if (e.detail === 2) { const n = $('#fName'); if (n) { n.focus(); n.select(); } }
    } else if (rEl) {
      st.sel = { t: 'rel', id: rEl.dataset.rid };
      render(); renderPanel();
    } else {
      if (st.sel) { st.sel = null; render(); renderPanel(); }
      st.pan = { x: e.clientX, y: e.clientY, tx: V().tx, ty: V().ty };
      svg.classList.add('panning');
    }
    return;
  }
  if (DFD_TYPES[t]) {
    if (cEl) { st.sel = { t: 'class', id: cEl.dataset.cid }; setTool('select'); renderPanel(); return; }
    dfdCreateNode(t, w);
    setTool('select');
    const n = $('#fName'); if (n) { n.focus(); n.select(); }
    return;
  }
  if (t === 'class') {
    if (cEl) { st.sel = { t: 'class', id: cEl.dataset.cid }; setTool('select'); renderPanel(); return; }
    createClassAt(w);
    setTool('select');
    const n = $('#fName'); if (n) { n.focus(); n.select(); }
    return;
  }
  if (REL[t]) {
    if (!cEl) { if (st.pending) { st.pending = null; setPrompt(REL[t].p1); render(); } return; }
    const id = cEl.dataset.cid;
    if (!st.pending) { st.pending = { from: id }; setPrompt(REL[t].p2); render(); return; }
    const from = st.pending.from;
    st.pending = null;
    createRelation(t, from, id);
    setPrompt(REL[t].p1);
  }
});
window.addEventListener('mousemove', e => {
  const r = svg.getBoundingClientRect();
  const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  if (st.pan) {
    const v = V();
    v.tx = st.pan.tx + (e.clientX - st.pan.x);
    v.ty = st.pan.ty + (e.clientY - st.pan.y);
    render(); return;
  }
  if (!inside && !st.drag) return;
  const w = toWorld(e);
  st.mouse = w;
  $('#stCoords').textContent = `X: ${Math.round(w.x)}  Y: ${Math.round(w.y)}`;
  if (st.drag) {
    const c = findClass(st.drag.id);
    if (!c) return;
    const nx = snapv(w.x - st.drag.ox), ny = snapv(w.y - st.drag.oy);
    if (nx !== c.x || ny !== c.y) { c.x = nx; c.y = ny; st.drag.moved = true; render(); }
    return;
  }
  if (st.pending) render();
});
window.addEventListener('mouseup', () => {
  if (st.drag) {
    if (st.drag.moved) { pushUndo(st.drag.snap); persist(); updateToolbar(); }
    st.drag = null;
  }
  if (st.pan) { st.pan = null; svg.classList.remove('panning'); }
});
svg.addEventListener('wheel', e => {
  e.preventDefault();
  const r = svg.getBoundingClientRect();
  zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
svg.addEventListener('contextmenu', e => { e.preventDefault(); if (st.pending || st.tool !== 'select') setTool('select'); });
window.addEventListener('resize', render);

/* ================= Teclado e linha de comando ================= */
const cmdInput = $('#cmdInput');
function setPrompt(t) { $('#cmdPrompt').textContent = t || 'Comando:'; }
function log(msg, cls = '') {
  const h = $('#cmdHistory');
  const d = document.createElement('div');
  d.textContent = msg;
  if (cls) d.className = cls;
  h.appendChild(d);
  while (h.children.length > 60) h.firstChild.remove();
  h.scrollTop = h.scrollHeight;
}
const isTyping = el => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
document.addEventListener('keydown', e => {
  const modalOpen = $('#modalRoot').children.length > 0;
  if (e.key === 'Escape' && $('.term-menu')) { closeTermMenu(); return; }
  if (e.key === 'Escape' && modalOpen) { const all = $$('#modalRoot .modal-bg'); all[all.length - 1].remove(); return; }
  if (modalOpen) return;
  const typing = isTyping(e.target);
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); saveFile(e.shiftKey); return; }
  if (ctrl && e.key.toLowerCase() === 'o') { e.preventDefault(); openFile(); return; }
  if (e.key === 'Escape') {
    if (typing && e.target !== cmdInput) { e.target.blur(); return; }
    cmdInput.value = ''; cmdInput.blur();
    if (st.pending) { st.pending = null; setPrompt(REL[st.tool] ? REL[st.tool].p1 : ''); render(); }
    else setTool('select');
    return;
  }
  if (typing && e.target !== cmdInput) return;
  if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
  if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
  if (e.target === cmdInput) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
  if (e.key === ' ') { st.space = true; svg.classList.add('grab'); e.preventDefault(); return; }
  if (e.key === 'Enter') { cmdInput.focus(); return; }
  if (e.key.length === 1 && !ctrl && !e.altKey) cmdInput.focus();
});
document.addEventListener('keyup', e => { if (e.key === ' ') { st.space = false; svg.classList.remove('grab'); } });
cmdInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const v = cmdInput.value.trim();
    cmdInput.value = '';
    execCommand(v || st.lastCmd);
    if (v) st.lastCmd = v;
  }
});

function execCommand(str) {
  if (!str) return;
  log('> ' + str);
  const parts = str.trim().split(/\s+/);
  const cmd = U.strip(parts[0]).toUpperCase();
  const args = parts.slice(1);
  const relCmd = { A: 'association', ASSOC: 'association', ASSOCIACAO: 'association', AG: 'aggregation', AGREG: 'aggregation', AGREGACAO: 'aggregation', CO: 'composition', COMP: 'composition', COMPOSICAO: 'composition', H: 'inheritance', HER: 'inheritance', HERANCA: 'inheritance', D: 'dependency', DEP: 'dependency', DEPENDENCIA: 'dependency', R: 'realization', REAL: 'realization', REALIZACAO: 'realization' };
  const center = () => { const v = V(), r = svg.getBoundingClientRect(); const k = items().length % 6; return { x: (r.width / 2 - v.tx) / v.s + k * 30, y: (r.height / 2 - v.ty) / v.s + k * 30 }; };
  if (isDfd()) {
    const dt = { P: 'process', PROC: 'process', PROCESSO: 'process', T: 'terminator', TERM: 'terminator', TERMINADOR: 'terminator', DEP: 'store', DEPOSITO: 'store', DS: 'store' }[cmd];
    if (dt) { if (args.length) dfdCreateNode(dt, center(), args.join(' ')); else setTool(dt); return; }
    if (cmd === 'F' || cmd === 'FLUXO') return setTool('flow');
    if (cmd === 'CHK' || cmd === 'VERIFICAR') return showDfdCheck();
    if (cmd === 'REQ' || cmd === 'REQUISITOS') return openDfdRequirements();
    if (relCmd[cmd] || ['C', 'CLASSE', 'AT', 'ATR', 'ATRIBUTO', 'M', 'MET', 'METODO'].includes(cmd)) return log('No DFD use P (processo), T (terminador), DEP (depósito) e F (fluxo).', 'err');
  }
  if (cmd === 'C' || cmd === 'CLASSE') {
    if (args.length) { const nm = args.join(''); if (findClassByName(nm)) return log(`Já existe a classe "${nm}".`, 'err'); createClassAt(center(), nm); }
    else setTool('class');
    return;
  }
  if (relCmd[cmd]) {
    const type = relCmd[cmd];
    if (args.length >= 2) {
      const a = findClassByName(args[0]), b = findClassByName(args[1]);
      if (!a || !b) return log(`Classe não encontrada: ${!a ? args[0] : args[1]}`, 'err');
      createRelation(type, a.id, b.id);
    } else setTool(type);
    return;
  }
  if (['AT', 'ATR', 'ATRIBUTO', 'M', 'MET', 'METODO'].includes(cmd)) {
    if (args.length < 2) return log('Uso: AT Classe atributo  |  M Classe metodo', 'err');
    const c = findClassByName(args[0]);
    if (!c) return log(`Classe não encontrada: ${args[0]}`, 'err');
    const nm = args.slice(1).join(' ').replace(/\(.*$/, '');
    const isAttr = cmd.startsWith('AT');
    mutate(() => {
      if (isAttr) c.attrs.push(st.phase === 'design' ? { name: U.jMember(nm), type: inferType(nm, M().classes.map(x => x.name)), vis: '-', isStatic: false } : { name: nm });
      else c.methods.push(st.phase === 'design' ? { name: U.jMember(nm), params: '', ret: 'void', vis: '+', isStatic: false, isAbstract: false } : { name: nm });
      st.sel = { t: 'class', id: c.id };
    });
    return log(`${isAttr ? 'Atributo' : 'Método'} "${nm}" adicionado a ${c.name}.`, 'ok');
  }
  const simple = {
    S: () => setTool('select'), SEL: () => setTool('select'), SELECIONAR: () => setTool('select'),
    DEL: deleteSelected, APAGAR: deleteSelected, E: deleteSelected,
    U: undo, DESFAZER: undo, REDO: redo, REFAZER: redo,
    Z: zoomExtent, ZOOM: zoomExtent, ORG: () => { mutate(() => autoLayout(M())); zoomExtent(); }, ORGANIZAR: () => { mutate(() => autoLayout(M())); zoomExtent(); },
    NOVO: newModel, ABRIR: openFile, SALVAR: () => saveFile(), SALVARCOMO: saveFileAs, SC: saveFileAs, PNG: exportPNG, SVG: exportSVG,
    REQ: openRequirements, REQUISITOS: openRequirements, PROJ: generateDesign, PROJETO: generateDesign,
    AN: () => setPhase('analysis'), ANALISE: () => setPhase('analysis'), DFD: () => setPhase('dfd'),
    RD: openDfdRequirements, REQDFD: openDfdRequirements,
    TEC: () => (st.doc.design ? (setPhase('design'), generateTech()) : log('Gere o projeto primeiro.', 'err')),
    COD: showCode, CODIGO: showCode, CHK: showConsistency, VERIFICAR: showConsistency, '?': showHelp, AJUDA: showHelp, HELP: showHelp
  };
  if (simple[cmd]) return simple[cmd]();
  log(`Comando desconhecido: ${parts[0]}. Digite AJUDA.`, 'err');
}

/* ================= Barra de ferramentas / status ================= */
function updateToolbar() {
  $('#btnUndo').disabled = !st.undo.length;
  $('#btnRedo').disabled = !st.redo.length;
  $('#btnDesignTab').classList.toggle('empty', !st.doc.design);
}
function updateStatus() {
  const v = V(), m = M();
  $('#stZoom').textContent = Math.round(v.s * 100) + '%';
  if (isDfd()) {
    const cnt = t => st.doc.dfd.nodes.filter(n => n.type === t).length;
    $('#stInfo').textContent = `DFD · ${cnt('process')} processos · ${cnt('terminator')} terminadores · ${cnt('store')} depósitos · ${st.doc.dfd.flows.length} fluxos`;
  } else $('#stInfo').textContent = `${st.phase === 'analysis' ? 'ANÁLISE' : 'PROJETO'} · ${m.classes.length} classes · ${m.relations.length} relações`;
  $('#stDoc').textContent = typeof docLabel === 'function' ? docLabel() : st.doc.name;
  $('#stGrid').classList.toggle('on', st.grid);
  $('#stSnap').classList.toggle('on', st.snap);
}
$('#toolbar').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const dd = b.closest('.dropdown');
  $$('.dropdown.open').forEach(x => { if (x !== dd) x.classList.remove('open'); });
  if (b.dataset.dd) { dd.classList.toggle('open'); return; }
  if (dd) dd.classList.remove('open');
  if (b.dataset.tool) return setTool(b.dataset.tool);
  if (b.dataset.phase) return setPhase(b.dataset.phase);
  if (b.dataset.tech !== undefined) return addTechPreset(+b.dataset.tech);
  const A = {
    undo, redo, del: deleteSelected, zoom: zoomExtent, layout: () => { mutate(() => autoLayout(M())); zoomExtent(); },
    novo: newModel, abrir: openFile, salvar: () => saveFile(), salvarComo: saveFileAs, png: exportPNG, svg: exportSVG,
    req: openRequirements, reqdfd: openDfdRequirements, dfdchk: showDfdCheck, proj: generateDesign, tec: generateTech, code: showCode, help: showHelp
  };
  if (A[b.dataset.a]) A[b.dataset.a]();
});
document.addEventListener('mousedown', e => { if (!e.target.closest('.dropdown')) $$('.dropdown.open').forEach(x => x.classList.remove('open')); });
$('#stGrid').addEventListener('click', () => { st.grid = !st.grid; render(); });
$('#stSnap').addEventListener('click', () => { st.snap = !st.snap; updateStatus(); });
$('#stCheck').addEventListener('click', () => showConsistency());
$('#techMenu').innerHTML = TECH_PRESETS.map((p, i) => p.hdr ? `<div class="hdr">${U.esc(p.hdr)}</div>` : `<button data-tech="${i}">${U.esc(p.label)}</button>`).join('');

/* ================= Inicialização ================= */
(function init() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const d = JSON.parse(saved);
      if (d && d.analysis) {
        st.doc = d;
        if (d.design) d.design.settings = Object.assign({}, DESIGN_DEFAULTS, d.design.settings || {});
        ensureIds(d);
      }
      ensureDfd(st.doc);
    }
  } catch (e) { /* ignora */ }
  setPhase('analysis');
  updateToolbar();
  updateConsistencyBadge();
  if (M().classes.length) zoomExtent(); else render();
  log('CASE UML pronto. Digite AJUDA ou clique em “Ajuda”. O modelo é guardado automaticamente neste navegador; use Ctrl+S para gravá-lo num arquivo .lcj.');
})();
