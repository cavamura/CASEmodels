'use strict';
/* =========================================================
 * DFD — diagrama de fluxo de dados (análise estruturada)
 * Elementos: processo, terminador (entidade externa), depósito de dados e fluxo de dados.
 * Notações: Yourdon/DeMarco (processo em círculo) e Gane-Sarson (retângulo arredondado).
 * Usa os utilitários do editor (app.js) apenas em tempo de execução.
 * ========================================================= */
const DFD_TYPES = {
  process: { label: 'Processo', plural: 'processos', prompt: 'PROCESSO — clique no local do novo processo:' },
  terminator: { label: 'Terminador', plural: 'terminadores', prompt: 'TERMINADOR — clique no local da entidade externa:' },
  store: { label: 'Depósito de dados', plural: 'depósitos', prompt: 'DEPÓSITO — clique no local do depósito de dados:' }
};
const DFD_DEFAULTS = { notation: 'yourdon' };
const DFD_NOTATION = { yourdon: 'Yourdon / DeMarco (processo em círculo)', gane: 'Gane-Sarson (processo em retângulo)' };

function newDfd() { return { nodes: [], flows: [], settings: Object.assign({}, DFD_DEFAULTS) }; }
function ensureDfd(doc) {
  if (!doc.dfd || typeof doc.dfd !== 'object') doc.dfd = newDfd();
  const d = doc.dfd;
  d.nodes = (Array.isArray(d.nodes) ? d.nodes : []).filter(n => n && DFD_TYPES[n.type]);
  d.nodes.forEach(n => {
    if (!n.id) n.id = U.uid();
    n.name = String(n.name || '');
    n.x = +n.x || 0; n.y = +n.y || 0;
  });
  const ids = new Set(d.nodes.map(n => n.id));
  d.flows = (Array.isArray(d.flows) ? d.flows : []).filter(f => f && ids.has(f.from) && ids.has(f.to));
  d.flows.forEach(f => { if (!f.id) f.id = U.uid(); f.name = String(f.name || ''); });
  d.settings = Object.assign({}, DFD_DEFAULTS, d.settings || {});
  return d;
}
const dfdNode = id => st.doc.dfd.nodes.find(n => n.id === id);
const dfdIsProc = n => n && n.type === 'process';

/* ---------- geometria ---------- */
function wrapText(text, maxW) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  words.forEach(w => {
    const t = cur ? cur + ' ' + w : w;
    if (cur && tw(t, true) > maxW) { lines.push(cur); cur = w; } else cur = t;
  });
  if (cur) lines.push(cur);
  return lines;
}
function dfdGeom(n, notation = st.doc.dfd.settings.notation) {
  const gane = notation === 'gane';
  if (n.type === 'process') {
    const lines = wrapText(n.name, 118);
    const textW = Math.max(...lines.map(l => tw(l, true)), 30), textH = lines.length * LH;
    if (gane) {
      const w = Math.max(130, Math.ceil(textW + 28)), h = 26 + textH + 18;
      return { w, h, lines, shape: 'rect', headH: 24 };
    }
    const d = Math.max(104, Math.ceil(Math.hypot(textW + 18, textH + 34)));
    return { w: d, h: d, lines, shape: 'circle' };
  }
  if (n.type === 'terminator') {
    const lines = wrapText(n.name, 140);
    const textW = Math.max(...lines.map(l => tw(l, true)), 30), textH = lines.length * LH;
    return { w: Math.max(110, Math.ceil(textW + 30)), h: Math.max(52, textH + 26), lines, shape: 'rect' };
  }
  const lines = wrapText(n.name, 200);
  const textW = Math.max(...lines.map(l => tw(l, true)), 30), textH = lines.length * LH;
  const codeW = gane ? Math.max(34, Math.ceil(tw(n.code || 'D', true) + 16)) : 0;
  return { w: Math.max(120, Math.ceil(textW + 30 + codeW)), h: Math.max(38, textH + 18), lines, shape: 'rect', codeW };
}
/* ponto da borda do elemento na direção p -> q (p dentro do elemento) */
function dfdClip(n, g, p, q) {
  if (g.shape !== 'circle') return clip(n, g, p, q);
  const c = [n.x + g.w / 2, n.y + g.h / 2], r = g.w / 2;
  const d = unit(p, q), px = p[0] - c[0], py = p[1] - c[1];
  const b = px * d[0] + py * d[1], cc = px * px + py * py - r * r;
  const t = -b + Math.sqrt(Math.max(0, b * b - cc));
  return [p[0] + d[0] * t, p[1] + d[1] * t];
}

/* ---------- desenho ---------- */
const DFD_COL = {
  dark: { process: ['#252b33', '#7aa2d6'], terminator: ['#2c2735', '#a98bd8'], store: ['#22302a', '#6cc28a'] },
  light: { process: ['#fffef5', '#333333'], terminator: ['#f6f2fb', '#333333'], store: ['#f3fbf5', '#333333'] }
};
function dfdNodeSVG(n, g, th, notation, selected, pending) {
  const E = U.esc, dark = th === THEMES.dark;
  const [fill, stroke0] = DFD_COL[dark ? 'dark' : 'light'][n.type];
  const stroke = selected || pending ? th.sel : stroke0;
  const sw = selected || pending ? 2.4 : 1.3, dash = pending ? ' stroke-dasharray="6 3"' : '';
  const gane = notation === 'gane';
  const textBlock = (cx, y0) => g.lines.map((l, i) =>
    `<text x="${f1(cx)}" y="${f1(y0 + i * LH + 13)}" text-anchor="middle" font-size="${FS}" font-weight="bold" fill="${th.text}">${E(l)}</text>`).join('');
  let s = `<g data-cid="${n.id}" transform="translate(${f1(n.x)},${f1(n.y)})" style="cursor:move">`;
  const textH = g.lines.length * LH;
  if (n.type === 'process') {
    const num = n.num ? String(n.num) : '';
    if (gane) {
      s += `<rect width="${g.w}" height="${g.h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
      s += `<line x1="0" y1="${g.headH}" x2="${g.w}" y2="${g.headH}" stroke="${stroke}" stroke-width="1"/>`;
      s += `<text x="${g.w / 2}" y="17" text-anchor="middle" font-size="12" fill="${th.sub}">${E(num)}</text>`;
      s += textBlock(g.w / 2, g.headH + (g.h - g.headH - textH) / 2 - 1);
    } else {
      const r = g.w / 2;
      s += `<circle cx="${r}" cy="${r}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
      const y0 = r - (textH + (num ? 16 : 0)) / 2;
      if (num) s += `<text x="${r}" y="${f1(y0 + 11)}" text-anchor="middle" font-size="12" fill="${th.sub}">${E(num)}</text>`;
      s += textBlock(r, y0 + (num ? 16 : 0));
    }
  } else if (n.type === 'terminator') {
    if (gane) s += `<rect x="5" y="5" width="${g.w}" height="${g.h}" fill="${stroke0}" opacity=".45"/>`;
    s += `<rect width="${g.w}" height="${g.h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
    s += textBlock(g.w / 2, (g.h - textH) / 2 - 1);
  } else {
    s += `<rect width="${g.w}" height="${g.h}" fill="${fill}"/>`;
    if (gane) {
      s += `<path d="M${g.w} 0H0V${g.h}H${g.w}M${g.codeW} 0V${g.h}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash}/>`;
      s += `<text x="${g.codeW / 2}" y="${f1(g.h / 2 + 5)}" text-anchor="middle" font-size="12" font-weight="bold" fill="${th.sub}">${E(n.code || '')}</text>`;
      s += textBlock(g.codeW + (g.w - g.codeW) / 2, (g.h - textH) / 2 - 1);
    } else {
      s += `<path d="M0 0H${g.w}M0 ${g.h}H${g.w}" fill="none" stroke="${stroke}" stroke-width="${sw + 0.4}"${dash}/>`;
      s += textBlock(g.w / 2, (g.h - textH) / 2 - 1);
    }
  }
  return s + '</g>';
}
function dfdFlowSVG(f, pts, th, selected) {
  const col = selected ? th.sel : th.line, sw = selected ? 2.2 : 1.4;
  const P = p => `${f1(p[0])},${f1(p[1])}`;
  const [a, b] = pts, u = unit(b, a), nn = [-u[1], u[0]];
  const base = [b[0] + u[0] * 13, b[1] + u[1] * 13];
  const h1 = [base[0] + nn[0] * 6, base[1] + nn[1] * 6], h2 = [base[0] - nn[0] * 6, base[1] - nn[1] * 6];
  const d = `M${P(a)} L${P(base)}`;
  const line = `<g data-rid="${f.id}" style="cursor:pointer"><path d="M${P(a)} L${P(b)}" fill="none" stroke="transparent" stroke-width="12"/>` +
    `<path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}"/><polygon points="${P(b)} ${P(h1)} ${P(h2)}" fill="${col}"/></g>`;
  let labels = '';
  if (f.name) {
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let nm = [-u[1], u[0]];
    if (nm[1] > 0 || (nm[1] === 0 && nm[0] > 0)) nm = [-nm[0], -nm[1]];
    labels = `<text x="${f1(mid[0] + nm[0] * 9)}" y="${f1(mid[1] + nm[1] * 9 + 4)}" text-anchor="middle" font-size="12" fill="${selected ? th.sel : th.label}" stroke="${th.bg}" stroke-width="3" paint-order="stroke">${U.esc(f.name)}</text>`;
  }
  return { line, labels };
}
function dfdBody(model, th, opts = {}) {
  const notation = model.settings.notation;
  const geoms = {}, byId = {};
  model.nodes.forEach(n => { geoms[n.id] = dfdGeom(n, notation); byId[n.id] = n; });
  let lines = '', labels = '', nodes = '';
  const groups = {};
  model.flows.forEach(f => {
    if (!byId[f.from] || !byId[f.to] || f.from === f.to) return;
    const k = [f.from, f.to].sort().join('|');
    (groups[k] = groups[k] || []).push(f);
  });
  Object.values(groups).forEach(g => {
    g.forEach((f, idx) => {
      const A = byId[f.from], B = byId[f.to], ga = geoms[A.id], gb = geoms[B.id];
      const [Pc, Qc] = A.id < B.id ? [A, B] : [B, A];
      const u = unit([Pc.x + geoms[Pc.id].w / 2, Pc.y + geoms[Pc.id].h / 2], [Qc.x + geoms[Qc.id].w / 2, Qc.y + geoms[Qc.id].h / 2]);
      const off = (idx - (g.length - 1) / 2) * 26;
      const nx = -u[1] * off, ny = u[0] * off;
      const ca = [A.x + ga.w / 2 + nx, A.y + ga.h / 2 + ny], cb = [B.x + gb.w / 2 + nx, B.y + gb.h / 2 + ny];
      const pts = [dfdClip(A, ga, ca, cb), dfdClip(B, gb, cb, ca)];
      if (Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]) < 1) pts[1] = [pts[0][0] + 1, pts[0][1]];
      const o = dfdFlowSVG(f, pts, th, opts.sel && opts.sel.t === 'rel' && opts.sel.id === f.id);
      lines += o.line; labels += o.labels;
    });
  });
  model.nodes.forEach(n => {
    nodes += dfdNodeSVG(n, geoms[n.id], th, notation, opts.sel && opts.sel.t === 'class' && opts.sel.id === n.id, opts.pendingFrom === n.id);
  });
  return { svg: lines + nodes + labels, geoms };
}

/* ---------- layout: terminadores à esquerda, processos ao centro, depósitos à direita ---------- */
function dfdLayout(model) {
  const notation = model.settings ? model.settings.notation : st.doc.dfd.settings.notation;
  const G = {}; model.nodes.forEach(n => { G[n.id] = dfdGeom(n, notation); });
  const procs = model.nodes.filter(n => n.type === 'process').sort((a, b) => (+a.num || 999) - (+b.num || 999));
  const terms = model.nodes.filter(n => n.type === 'terminator'), stores = model.nodes.filter(n => n.type === 'store');
  const maxW = list => Math.max(0, ...list.map(n => G[n.id].w));
  const pH = Math.max(100, ...procs.map(n => G[n.id].h)), pW = maxW(procs);
  const twoCols = procs.length > 5;
  const xT = 0, xP = maxW(terms) + (terms.length ? 170 : 0);
  const xS = xP + pW + (twoCols ? pW + 90 : 0) + 170;
  procs.forEach((n, k) => {
    const col = twoCols ? k % 2 : 0, row = twoCols ? Math.floor(k / 2) : k;
    n.x = xP + col * (pW + 90) + (pW - G[n.id].w) / 2;
    n.y = row * (pH + 70) + (twoCols && col ? (pH + 70) / 2 : 0);
  });
  const cy = n => n.y + G[n.id].h / 2;
  const linked = n => {
    const ps = model.flows.filter(f => f.from === n.id || f.to === n.id).map(f => (f.from === n.id ? f.to : f.from))
      .map(id => procs.find(p => p.id === id)).filter(Boolean);
    return ps.length ? ps.reduce((s, p) => s + cy(p), 0) / ps.length : null;
  };
  const column = (list, x) => {
    let fallback = 0;
    const items = list.map(n => { const y = linked(n); return { n, want: (y === null ? (fallback += pH) : y) - G[n.id].h / 2 }; })
      .sort((a, b) => a.want - b.want);
    let prev = -Infinity;
    items.forEach(it => {
      const y = Math.max(it.want, prev);
      it.n.x = x + (maxW(list) - G[it.n.id].w) / 2; it.n.y = y;
      prev = y + G[it.n.id].h + 50;
    });
  };
  column(terms, xT);
  column(stores, xS);
  const y0 = Math.min(0, ...model.nodes.map(n => n.y));
  model.nodes.forEach(n => { n.x = Math.round((n.x + 40) / 10) * 10; n.y = Math.round((n.y - y0 + 40) / 10) * 10; });
}

/* ---------- regras do DFD ---------- */
function dfdCheck(model) {
  const out = [];
  const by = {}; model.nodes.forEach(n => { by[n.id] = n; });
  const nm = n => (n.type === 'process' && n.num ? n.num + ' ' : n.type === 'store' && n.code ? n.code + ' ' : '') + (n.name || '(sem nome)');
  model.flows.forEach(f => {
    const a = by[f.from], b = by[f.to];
    if (!a || !b) return;
    if (!dfdIsProc(a) && !dfdIsProc(b)) out.push({ id: f.id, t: 'rel', msg: `Fluxo de “${nm(a)}” para “${nm(b)}”: todo fluxo deve começar ou terminar num processo.` });
    else if (!f.name.trim() && a.type !== 'store' && b.type !== 'store') out.push({ id: f.id, t: 'rel', msg: `Fluxo sem nome de “${nm(a)}” para “${nm(b)}”.`, warn: true });
  });
  const nums = {};
  model.nodes.forEach(n => {
    const ins = model.flows.filter(f => f.to === n.id).length, outs = model.flows.filter(f => f.from === n.id).length;
    if (!n.name.trim()) out.push({ id: n.id, t: 'class', msg: `${DFD_TYPES[n.type].label} sem nome.` });
    if (n.type === 'process') {
      if (!ins && !outs) out.push({ id: n.id, t: 'class', msg: `Processo “${nm(n)}” não tem fluxos.` });
      else if (!ins) out.push({ id: n.id, t: 'class', msg: `Processo “${nm(n)}” só tem saídas (milagre): falta um fluxo de entrada.` });
      else if (!outs) out.push({ id: n.id, t: 'class', msg: `Processo “${nm(n)}” só tem entradas (buraco negro): falta um fluxo de saída.` });
      if (n.num) { if (nums[n.num]) out.push({ id: n.id, t: 'class', msg: `Número de processo repetido: ${n.num}.`, warn: true }); nums[n.num] = 1; }
    } else if (!ins && !outs) out.push({ id: n.id, t: 'class', msg: `${DFD_TYPES[n.type].label} “${nm(n)}” não está ligado a nenhum processo.`, warn: true });
    else if (n.type === 'store' && !outs) out.push({ id: n.id, t: 'class', msg: `Depósito “${nm(n)}” só recebe dados: nenhum processo o lê.`, warn: true });
    else if (n.type === 'store' && !ins) out.push({ id: n.id, t: 'class', msg: `Depósito “${nm(n)}” só é lido: nenhum processo grava nele.`, warn: true });
  });
  return out;
}

/* ---------- operações ---------- */
function dfdNextNum(model) { return Math.max(0, ...model.nodes.filter(n => n.type === 'process').map(n => parseInt(n.num, 10) || 0)) + 1; }
function dfdNextCode(model) { return 'D' + (Math.max(0, ...model.nodes.filter(n => n.type === 'store').map(n => parseInt(String(n.code || '').replace(/\D/g, ''), 10) || 0)) + 1); }
function dfdNewNode(model, type, name, x, y) {
  const n = { id: U.uid(), type, name, x, y, desc: '' };
  if (type === 'process') n.num = String(dfdNextNum(model));
  if (type === 'store') n.code = dfdNextCode(model);
  return n;
}
function dfdCreateNode(type, w, name) {
  const model = st.doc.dfd;
  const nm = name || { process: 'Novo processo', terminator: 'Entidade externa', store: 'Dados' }[type];
  let n;
  mutate(() => {
    n = dfdNewNode(model, type, nm, 0, 0);
    const g = dfdGeom(n);
    n.x = snapv(w.x - g.w / 2); n.y = snapv(w.y - g.h / 2);
    model.nodes.push(n);
    st.sel = { t: 'class', id: n.id };
  });
  log(`${DFD_TYPES[type].label} “${nm}” criado.`, 'ok');
  return n;
}
function dfdCreateFlow(from, to) {
  const a = dfdNode(from), b = dfdNode(to);
  if (!a || !b) return null;
  if (from === to) return log('Um fluxo liga dois elementos diferentes.', 'err');
  if (!dfdIsProc(a) && !dfdIsProc(b)) {
    return log('Todo fluxo de dados começa ou termina num processo: não se liga terminador a depósito, nem terminadores ou depósitos entre si.', 'err');
  }
  const f = { id: U.uid(), from, to, name: '' };
  mutate(() => { st.doc.dfd.flows.push(f); st.sel = { t: 'rel', id: f.id }; });
  log(`Fluxo: ${a.name} → ${b.name}. Dê um nome ao fluxo no painel.`, 'ok');
  const inp = $('#fName'); if (inp) inp.focus();
  return f;
}
function dfdDeleteSelected() {
  const m = st.doc.dfd, sel = st.sel;
  if (!sel) return log('Nada selecionado.', 'err');
  mutate(() => {
    if (sel.t === 'class') { m.nodes = m.nodes.filter(n => n.id !== sel.id); m.flows = m.flows.filter(f => f.from !== sel.id && f.to !== sel.id); }
    else m.flows = m.flows.filter(f => f.id !== sel.id);
    st.sel = null;
  });
  log('Apagado.', 'ok');
}
function dfdRenumber(model) {
  const procs = model.nodes.filter(n => n.type === 'process').sort((a, b) => a.y - b.y || a.x - b.x);
  procs.forEach((n, i) => { n.num = String(i + 1); });
  model.nodes.filter(n => n.type === 'store').sort((a, b) => a.y - b.y || a.x - b.x).forEach((n, i) => { n.code = 'D' + (i + 1); });
}
function showDfdCheck() {
  const list = dfdCheck(st.doc.dfd);
  if (!list.length) return log('DFD sem problemas: todo fluxo passa por um processo e todo processo tem entrada e saída.', 'ok');
  list.forEach(x => log((x.warn ? '⚠ ' : '✗ ') + x.msg, x.warn ? '' : 'err'));
}

/* ---------- painel ---------- */
function dfdPanel() {
  const E = U.esc, m = st.doc.dfd;
  const nodeName = n => (n.type === 'process' && n.num ? n.num + ' · ' : n.type === 'store' && n.code ? n.code + ' · ' : '') + n.name;
  const nodeOpts = cur => ['process', 'terminator', 'store'].map(t => {
    const ns = m.nodes.filter(n => n.type === t);
    return ns.length ? `<optgroup label="${DFD_TYPES[t].label}">${ns.map(n => `<option value="${n.id}"${n.id === cur ? ' selected' : ''}>${E(nodeName(n))}</option>`).join('')}</optgroup>` : '';
  }).join('');
  const sel = st.sel;
  if (sel && sel.t === 'class') {
    const n = dfdNode(sel.id);
    if (n) {
      const T = DFD_TYPES[n.type];
      const flows = m.flows.filter(f => f.from === n.id || f.to === n.id).map(f => {
        const o = dfdNode(f.from === n.id ? f.to : f.from);
        return `<div class="row"><button class="link" data-act="goto" data-gt="rel" data-id="${f.id}">${f.from === n.id ? '→' : '←'} ${E(f.name || '(sem nome)')}</button><span class="muted">${f.from === n.id ? 'para' : 'de'} ${E(o ? o.name : '?')}</span></div>`;
      }).join('');
      return `<h3>${T.label} <span class="badge f">DFD</span></h3>
        <div class="field"><label>Tipo</label><select data-f="type">${opt(Object.keys(DFD_TYPES), n.type, Object.fromEntries(Object.entries(DFD_TYPES).map(([k, v]) => [k, v.label])))}</select></div>
        <div class="field"><label>Nome${n.type === 'process' ? ' <span class="muted">(verbo + objeto: “Registrar venda”)</span>' : n.type === 'store' ? ' <span class="muted">(dados guardados: “Clientes”)</span>' : ' <span class="muted">(quem troca dados com o sistema)</span>'}</label><input id="fName" data-f="name" value="${E(n.name)}"></div>
        ${n.type === 'process' ? `<div class="field"><label>Número</label><input data-f="num" value="${E(n.num || '')}" style="width:80px"></div>` : ''}
        ${n.type === 'store' ? `<div class="field"><label>Identificador</label><input data-f="code" value="${E(n.code || '')}" style="width:80px" placeholder="D1"></div>` : ''}
        <div class="field"><label>Descrição</label><textarea data-f="desc" rows="3">${E(n.desc || '')}</textarea></div>
        <div class="field"><label>Fluxos</label>${flows || '<p class="muted">nenhum</p>'}</div>
        <button data-act="delete" class="danger">Apagar ${T.label.toLowerCase()}</button>`;
    }
  }
  if (sel && sel.t === 'rel') {
    const f = m.flows.find(x => x.id === sel.id);
    if (f) {
      return `<h3>Fluxo de dados <span class="badge f">DFD</span></h3>
        <div class="field"><label>Nome <span class="muted">(dado que flui: “pedido”, “nota fiscal”)</span></label><input id="fName" data-f="name" value="${E(f.name)}"></div>
        <div class="field"><label>Origem</label><select data-f="from">${nodeOpts(f.from)}</select></div>
        <div class="field"><label>Destino</label><select data-f="to">${nodeOpts(f.to)}</select></div>
        <button data-act="flowSwap">⇅ Inverter sentido</button>
        <div class="field"><label>Descrição</label><textarea data-f="desc" rows="3">${E(f.desc || '')}</textarea></div>
        <button data-act="delete" class="danger">Apagar fluxo</button>`;
    }
  }
  const cnt = t => m.nodes.filter(n => n.type === t).length;
  const issues = dfdCheck(m);
  const issueHtml = issues.length
    ? `<ul class="issues">${issues.map(x => `<li class="${x.warn ? 'warn' : 'err'}"><button class="link" data-act="goto" data-gt="${x.t}" data-id="${x.id}">${E(x.msg)}</button></li>`).join('')}</ul>`
    : (m.nodes.length ? '<p class="okc">✓ Sem problemas: todo fluxo passa por um processo e todo processo tem entrada e saída.</p>' : '');
  return `<h3>DFD — diagrama de fluxo de dados</h3>
    <div class="field"><label>Nome do modelo</label><input data-doc="name" value="${E(st.doc.name)}"></div>
    <p class="stats"><b>${cnt('process')}</b> processos · <b>${cnt('terminator')}</b> terminadores · <b>${cnt('store')}</b> depósitos · <b>${m.flows.length}</b> fluxos</p>
    <div class="field"><label>Notação</label><select data-ds="notation">${opt(Object.keys(DFD_NOTATION), m.settings.notation, DFD_NOTATION)}</select></div>
    <ol class="steps">
      <li><button data-act="dfdReq">Analisar requisitos (DFD)…</button><br><span class="muted">sugere processos, terminadores, depósitos e fluxos a partir do texto</span></li>
      <li>Desenhe ou ajuste: <b>Processo</b>, <b>Terminador</b>, <b>Depósito</b> e <b>Fluxo</b> (clique na origem e depois no destino).</li>
    </ol>
    <div class="btncol">
      <button data-act="layout">Organizar automaticamente</button>
      <button data-act="renumber">Renumerar processos e depósitos</button>
    </div>
    <h4>Verificação</h4>${issueHtml || '<p class="muted">Diagrama vazio.</p>'}
    <p class="hint"><span class="sw dom"></span> processo &nbsp; <span class="sw ext"></span> terminador &nbsp; <span class="sw tec"></span> depósito</p>`;
}
