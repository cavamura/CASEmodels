'use strict';
/* Análise estruturada dos requisitos: candidatos a processo (verbos de ação), terminador (quem age ou recebe dados)
   e depósito de dados (o que é registrado/consultado), com probabilidade; o operador confirma e o DFD é gerado. */
const DFD_WEAK = new Set('fazer ter ser estar ver participar poder existir permitir ficar usar haver dever precisar seguir servir obter conter possuir'.split(' '));
/* verbos cujo resultado sai do sistema para quem os pratica (o processo devolve dados ao terminador) */
const DFD_OUT = new Set(`consultar listar visualizar exibir mostrar imprimir emitir gerar enviar notificar avisar comunicar entregar publicar
  divulgar apresentar responder despachar encaminhar acompanhar monitorar pesquisar buscar exportar baixar`.split(/\s+/));
/* verbos que apenas leem o depósito (os demais gravam nele) */
const DFD_READ = new Set(`consultar listar visualizar exibir mostrar imprimir emitir gerar calcular verificar validar pesquisar buscar conferir
  analisar comparar filtrar ordenar acompanhar monitorar enviar notificar avisar comunicar autenticar apurar selecionar escolher exportar
  apresentar divulgar publicar estimar medir`.split(/\s+/));
const DFD_ACTOR = new Set(`usuario cliente gerente administrador funcionario vendedor fornecedor aluno professor paciente medico atendente operador
  banco empresa governo secretaria orgao operadora coordenador diretor responsavel colaborador tecnico motorista hospede leitor bibliotecario
  recepcionista caixa comprador consumidor visitante candidato associado socio cidadao contador transportadora instituicao prefeitura
  proprietario locatario inquilino corretor agente supervisor gestor analista auditor representante parceiro distribuidor`.split(/\s+/));

let DREQ = null;   // { res, cand, dec }

/* plural em português para nomes de depósito: "nota fiscal" -> "notas fiscais" */
function pluralWord(w) {
  if (/ão$/.test(w)) return w.slice(0, -2) + 'ões';
  if (/m$/.test(w)) return w.slice(0, -1) + 'ns';
  if (/[rz]$/.test(w)) return w + 'es';
  if (/s$/.test(w)) return w;
  if (/al$/.test(w)) return w.slice(0, -2) + 'ais';
  if (/el$/.test(w)) return w.slice(0, -2) + 'éis';
  if (/ol$/.test(w)) return w.slice(0, -2) + 'óis';
  if (/ul$/.test(w)) return w.slice(0, -2) + 'uis';
  if (/il$/.test(w)) return w.slice(0, -2) + 'is';
  return w + 's';
}
function pluralLabel(label) {
  const ws = label.split(' ');
  const de = ws.indexOf('de');
  return ws.map((w, i) => (de === -1 || i < de ? pluralWord(w) : w)).join(' ');
}
const capFirst = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/* ---------- candidatos ---------- */
function analyzeDfd(res) {
  const strip = U.strip;
  const nounBy = {}; res.nouns.forEach(n => { nounBy[n.key] = n; });
  const nounName = k => (nounBy[k] ? nounBy[k].label : k);

  // processos: verbo + objeto
  const procMap = new Map();
  res.events.forEach((ev, ei) => {
    const vk = strip(String(ev.verb).toLowerCase());
    (ev.objs.length ? ev.objs : [null]).forEach(o => {
      const key = vk + '|' + (o ? o.key + (o.owner ? '<' + o.owner : '') : '');
      let p = procMap.get(key);
      if (!p) {
        p = { id: 'p:' + key, type: 'process', verb: vk, name: capFirst(ev.verb) + (o ? ' ' + o.text : ''), obj: o, count: 0, lex: false, actors: new Set(), nominal: false, evs: [], order: procMap.size };
        procMap.set(key, p);
      }
      p.count++;
      p.lex = p.lex || ev.lex;
      if (ev.subj) p.actors.add(ev.subj);
      if (ev.nominal) p.nominal = true;
      p.evs.push({ ev, ei, o });
    });
  });
  const procs = [...procMap.values()].map(p => {
    let sc = 45 + (p.lex ? 15 : 0) + (p.actors.size ? 10 : 0) + (p.obj ? 10 : 0) + 5 * Math.min(p.count - 1, 3) + (p.nominal ? 5 : 0);
    const why = [];
    if (p.actors.size) why.push('praticado por ' + [...p.actors].map(nounName).join(', '));
    else why.push(p.nominal ? 'funcionalidade do sistema' : 'ação do sistema');
    if (p.count > 1) why.push(`${p.count} ocorrências`);
    if (DFD_WEAK.has(p.verb)) { sc -= 30; why.push('verbo genérico'); }
    if (p.obj && nounBy[p.obj.key] && nounBy[p.obj.key].generic) { sc -= 15; why.push('objeto genérico'); }
    if (!p.lex) why.push('verbo deduzido');
    return Object.assign(p, { score: Math.round(U.clamp(sc, 3, 97)), why: why.join(' · ') });
  });

  // estatística dos substantivos nas ações
  const stat = {};
  const S = k => stat[k] || (stat[k] = { subj: 0, dest: 0, w: 0, r: 0, own: 0 });
  res.events.forEach(ev => {
    if (ev.subj) S(ev.subj).subj++;
    if (ev.dest) S(ev.dest).dest++;
    const rd = DFD_READ.has(strip(String(ev.verb).toLowerCase()));
    ev.objs.forEach(o => { if (rd) S(o.key).r++; else S(o.key).w++; if (o.owner) S(o.owner).own++; });
  });
  const terms = [], stores = [];
  res.nouns.forEach(n => {
    if (n.system) return;
    const s = stat[n.key] || { subj: 0, dest: 0, w: 0, r: 0, own: 0 };
    const actor = DFD_ACTOR.has(n.head);
    if (s.subj || s.dest || actor) {
      let t = 25 + (s.subj ? 25 : 0) + 6 * Math.min(Math.max(s.subj - 1, 0), 3) + (s.dest ? 15 : 0) + (n.agent ? 8 : 0) + (actor ? 20 : 0);
      const why = [];
      if (s.subj) why.push(`pratica ${s.subj} ação(ões)`);
      if (s.dest) why.push('recebe dados');
      if (actor) why.push('papel típico de pessoa/organização');
      if (!s.subj && !s.dest) t -= 15;
      if (n.attrLex) { t -= 40; why.push('parece atributo'); }
      if (n.generic) { t -= 30; why.push('termo genérico'); }
      terms.push({ id: 't:' + n.key, type: 'terminator', key: n.key, name: capFirst(n.label), score: Math.round(U.clamp(t, 3, 97)), why: why.join(' · ') });
    }
    if (s.w || s.r || s.own || n.ownsCount) {
      let d = 20 + 15 * Math.min(s.w, 2) + 10 * Math.min(s.r, 2) + (s.own ? 10 : 0) + (n.ownsCount ? 10 : 0) + Math.round(n.score * 0.25);
      const why = [];
      if (s.w) why.push(`registrado/alterado em ${s.w} ação(ões)`);
      if (s.r) why.push(`consultado em ${s.r} ação(ões)`);
      if (s.own) why.push('seus dados são usados');
      if (n.ownsCount) why.push('tem características');
      if (s.subj && !s.w && !s.r && !s.own) { d -= 25; why.push('só aparece agindo'); }
      else if (!s.w && !s.r && !s.own) { d -= 10; why.push('não aparece em ações'); }
      if (n.attrLex) { d -= 40; why.push('parece atributo'); }
      if (n.generic) { d -= 30; why.push('termo genérico'); }
      stores.push({ id: 's:' + n.key, type: 'store', key: n.key, name: capFirst(pluralLabel(n.label)), score: Math.round(U.clamp(d, 3, 97)), why: why.join(' · ') });
    }
  });
  terms.sort((a, b) => b.score - a.score);
  stores.sort((a, b) => b.score - a.score);
  return { procs, terms, stores };
}
function dfdDefaultDec(cand) {
  const dec = { accept: {}, name: {}, flowOff: {}, flowRev: {}, flowName: {}, extra: [] };
  [...cand.procs, ...cand.terms, ...cand.stores].forEach(c => { dec.accept[c.id] = c.score >= 50; });
  return dec;
}
function dreqAll() {
  const { cand, dec } = DREQ;
  return [...cand.procs, ...cand.terms, ...cand.stores, ...dec.extra];
}
const dreqName = c => (DREQ.dec.name[c.id] !== undefined ? DREQ.dec.name[c.id] : c.name);

/* fluxos sugeridos entre os candidatos aceitos */
function dreqFlows() {
  const { cand, dec } = DREQ;
  const acc = id => !!dec.accept[id];
  const out = new Map();
  const add = (from, to, name) => {
    const id = from + '>' + to;
    const f = out.get(id);
    if (f) { if (name && !f.names.includes(name)) f.names.push(name); return; }
    out.set(id, { id, from, to, names: name ? [name] : [] });
  };
  cand.procs.forEach(p => {
    if (!acc(p.id)) return;
    const isOut = DFD_OUT.has(p.verb), isRead = DFD_READ.has(p.verb);
    p.evs.forEach(({ ev, o }) => {
      const label = o ? o.text : '';
      if (ev.subj && acc('t:' + ev.subj)) { if (isOut) add(p.id, 't:' + ev.subj, label); else add('t:' + ev.subj, p.id, label); }
      if (ev.dest && acc('t:' + ev.dest)) add(p.id, 't:' + ev.dest, label);
      if (!o) return;
      // o próprio objeto é um terminador: ele fornece seus dados ("cadastro de clientes") ou recebe o resultado
      if (acc('t:' + o.key) && o.key !== ev.subj) { if (isOut) add(p.id, 't:' + o.key, label); else add('t:' + o.key, p.id, 'dados de ' + label); }
      let sk = null, lbl = label;
      if (acc('s:' + o.key)) sk = o.key;
      else if (o.owner && acc('s:' + o.owner)) { sk = o.owner; lbl = (DREQ.res.nouns.find(n => n.key === o.owner) || {}).label || label; }
      if (sk) { if (isRead) add('s:' + sk, p.id, lbl); else add(p.id, 's:' + sk, lbl); }
    });
  });
  return [...out.values()].map(f => Object.assign(f, { name: f.names.join(', ') }));
}

/* ---------- tela ---------- */
function openDfdRequirements() {
  if (st.phase !== 'dfd') setPhase('dfd');
  const m = modal({
    title: 'Análise estruturada dos requisitos — processos, terminadores e depósitos', wide: true,
    body: `<div class="req">
      <div class="left">
        <p class="muted">Os <b>verbos de ação</b> indicam funcionalidades, isto é, candidatos a <b>processo</b>. Quem pratica a ação ou recebe o resultado é candidato a <b>terminador</b>; o que é registrado ou consultado é candidato a <b>depósito de dados</b>. O texto é o mesmo da análise orientada a objetos.</p>
        <textarea id="dreqText" spellcheck="true" placeholder="Ex.: O cliente realiza pedidos. O vendedor registra a venda e emite a nota fiscal..."></textarea>
        <div class="row gap"><button class="primary" id="dreqGo">Analisar texto</button><button id="dreqEx">Inserir exemplo</button><span class="spacer"></span>
          <span class="legend"><span class="t-proc">processo</span> <span class="t-term">terminador</span> <span class="t-store">depósito</span> <span class="n-other">descartado</span></span></div>
        <div id="dreqHl" class="hl"><span class="muted">O texto analisado aparecerá aqui com os termos destacados.</span></div>
      </div>
      <div class="right" id="dreqRes"><div class="req-empty">Clique em <b>Analisar texto</b> para ver os candidatos.</div></div>
    </div>`,
    buttons: [
      { label: 'Fechar' },
      { label: 'Gerar DFD', cls: 'primary', onClick: close => { applyDfdRequirements(close); return false; } }
    ]
  });
  const ta = $('#dreqText', m.el);
  ta.value = st.doc.requirements || '';
  ta.addEventListener('input', () => { st.doc.requirements = ta.value; persist(); });
  $('#dreqEx', m.el).onclick = () => { ta.value = REQ_EXAMPLE; st.doc.requirements = ta.value; persist(); runDfdAnalysis(); };
  $('#dreqGo', m.el).onclick = runDfdAnalysis;
  $('#dreqRes', m.el).addEventListener('click', onDreqClick);
  $('#dreqRes', m.el).addEventListener('input', onDreqInput);
  $('#dreqRes', m.el).addEventListener('change', onDreqChange);
  $('#dreqHl', m.el).addEventListener('click', e => {
    const s = e.target.closest('[data-key]');
    if (!s) return;
    const card = $(`#dreqRes [data-card="${CSS.escape(s.dataset.key)}"]`);
    if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 900); }
  });
  if (DREQ && DREQ.res.text === ta.value) renderDreq(); else if (ta.value.trim()) runDfdAnalysis();
  ta.focus();
}
function runDfdAnalysis() {
  const text = $('#dreqText').value;
  if (!text.trim()) { $('#dreqRes').innerHTML = '<div class="req-empty">Digite ou cole um texto de requisitos.</div>'; return; }
  const res = NLP.analyze(text);
  const cand = analyzeDfd(res);
  DREQ = { res, cand, dec: dfdDefaultDec(cand) };
  renderDreq();
  fileChanged();
}

function renderDreq() {
  if (!DREQ || !$('#dreqRes')) return;
  const { cand, dec } = DREQ;
  const E = U.esc;
  const acc = id => !!dec.accept[id];
  const card = c => {
    const ok = acc(c.id);
    return `<div class="cand ${ok ? 'acc' : 'rej'}" data-card="${E(c.id)}"><div class="cand-head">${c.manual ? '<span class="kind ' + c.type + '">manual</span>' : pctBar(c.score)}
      <input class="cn" data-name="${E(c.id)}" value="${E(dreqName(c))}" title="Nome no DFD (pode ser alterado)">
      <small class="muted">${E(c.why || '')}</small><span class="spacer"></span>
      <span class="yn"><button data-yes="${E(c.id)}" class="${ok ? 'on yes' : ''}">Sim</button><button data-no="${E(c.id)}" class="${ok ? '' : 'on no'}">Não</button></span></div></div>`;
  };
  const section = (title, hint, list, type) => {
    const all = list.concat(dec.extra.filter(x => x.type === type));
    const main = all.filter(c => c.manual || c.score >= 25 || acc(c.id)), low = all.filter(c => !main.includes(c));
    return `<h4>${title} <span class="muted">— ${hint}</span></h4>
      ${main.map(card).join('') || '<p class="muted">Nenhum candidato.</p>'}
      ${low.length ? `<details><summary>Outros com baixa probabilidade (${low.length})</summary>${low.map(card).join('')}</details>` : ''}`;
  };
  const byId = {}; dreqAll().forEach(c => { byId[c.id] = c; });
  const label = id => `<span class="kind ${byId[id].type}">${{ process: 'P', terminator: 'T', store: 'D' }[byId[id].type]}</span> <b>${E(dreqName(byId[id]))}</b>`;
  const flows = dreqFlows().map(f => {
    const off = !!dec.flowOff[f.id], rev = !!dec.flowRev[f.id];
    const [a, b] = rev ? [f.to, f.from] : [f.from, f.to];
    const nm = dec.flowName[f.id] !== undefined ? dec.flowName[f.id] : f.name;
    return `<div class="flowrow${off ? ' off' : ''}"><input type="checkbox" data-flow="${E(f.id)}"${off ? '' : ' checked'}>
      ${label(a)} <span class="arrow">→</span> ${label(b)}
      <input type="text" data-fname="${E(f.id)}" value="${E(nm)}" placeholder="nome do fluxo">
      <button data-frev="${E(f.id)}" title="Inverter o sentido">⇄</button></div>`;
  }).join('');
  const nAcc = t => dreqAll().filter(c => c.type === t && acc(c.id)).length;
  $('#dreqRes').innerHTML = `
    <div class="req-sum"><b>${nAcc('process')}</b> processos · <b>${nAcc('terminator')}</b> terminadores · <b>${nAcc('store')}</b> depósitos aceitos
      <span class="spacer"></span><input id="dreqNew" placeholder="Adicionar…"><select id="dreqType" style="width:auto"><option value="process">processo</option><option value="terminator">terminador</option><option value="store">depósito</option></select><button data-dadd>+</button></div>
    <div class="dreq-cols">
      ${section('Candidatos a processo', 'verbos de ação (funcionalidades)', cand.procs, 'process')}
      ${section('Candidatos a terminador', 'quem fornece ou recebe dados, fora do sistema', cand.terms, 'terminator')}
      ${section('Candidatos a depósito de dados', 'dados que o sistema guarda', cand.stores, 'store')}
      <h4>Fluxos sugeridos <span class="muted">— desmarque, renomeie ou inverta</span></h4>
      ${flows || '<p class="muted">Nenhum fluxo entre os candidatos aceitos.</p>'}
    </div>`;
  renderDreqHighlight();
}

function renderDreqHighlight() {
  const el = $('#dreqHl');
  if (!el || !DREQ) return;
  const { res, cand, dec } = DREQ;
  const acc = id => !!dec.accept[id];
  const text = res.text, marks = [];
  const procOfEv = {};
  cand.procs.forEach(p => p.evs.forEach(x => { (procOfEv[x.ei] = procOfEv[x.ei] || []).push(p); }));
  res.events.forEach((ev, ei) => {
    if (ev.s === undefined) return;
    const ps = procOfEv[ei] || [];
    const p = ps.find(x => acc(x.id)) || ps[0];
    if (!p) return;
    marks.push({ s: ev.s, e: ev.e, cls: acc(p.id) ? 't-proc' : 'n-other', key: p.id, title: `processo: ${dreqName(p)} (${p.score}%)` });
  });
  const termBy = {}, storeBy = {};
  cand.terms.forEach(c => { termBy[c.key] = c; });
  cand.stores.forEach(c => { storeBy[c.key] = c; });
  res.spans.nouns.forEach(s => {
    const t = termBy[s.key], d = storeBy[s.key];
    if (!t && !d) return;
    const title = [t && `terminador ${t.score}%`, d && `depósito ${d.score}%`].filter(Boolean).join(' · ');
    if (t && acc(t.id)) marks.push({ s: s.s, e: s.e, cls: 't-term', key: t.id, title });
    else if (d && acc(d.id)) marks.push({ s: s.s, e: s.e, cls: 't-store', key: d.id, title });
    else marks.push({ s: s.s, e: s.e, cls: 'n-other', key: (t || d).id, title });
  });
  marks.sort((a, b) => a.s - b.s || b.e - a.e);
  let out = '', pos = 0;
  marks.forEach(m => {
    if (m.s < pos) return;
    out += U.esc(text.slice(pos, m.s));
    out += `<span class="${m.cls}" data-key="${U.esc(m.key)}" title="${U.esc(m.title)}">${U.esc(text.slice(m.s, m.e))}</span>`;
    pos = m.e;
  });
  el.innerHTML = out + U.esc(text.slice(pos));
}

function onDreqClick(e) {
  const b = e.target.closest('button');
  if (!b || !DREQ) return;
  const dec = DREQ.dec;
  if (b.dataset.yes) dec.accept[b.dataset.yes] = true;
  else if (b.dataset.no) dec.accept[b.dataset.no] = false;
  else if (b.dataset.frev) dec.flowRev[b.dataset.frev] = !dec.flowRev[b.dataset.frev];
  else if (b.dataset.dadd !== undefined) {
    const name = $('#dreqNew').value.trim();
    if (!name) return;
    const c = { id: 'm:' + U.uid(), type: $('#dreqType').value, name, manual: true, score: 100 };
    dec.extra.push(c); dec.accept[c.id] = true;
  } else return;
  renderDreq();
  fileChanged();
}
function onDreqInput(e) {
  const t = e.target, dec = DREQ && DREQ.dec;
  if (!dec) return;
  if (t.dataset.name) { dec.name[t.dataset.name] = t.value; fileChanged(); }
  else if (t.dataset.fname) { dec.flowName[t.dataset.fname] = t.value; fileChanged(); }
}
function onDreqChange(e) {
  const t = e.target, dec = DREQ && DREQ.dec;
  if (!dec) return;
  if (t.dataset.flow) { dec.flowOff[t.dataset.flow] = !t.checked; renderDreq(); fileChanged(); }
  else if (t.dataset.name) { renderDreq(); }   // atualiza os nomes nos fluxos
}

/* ---------- geração do DFD ---------- */
function buildDfdFromRequirements() {
  const { dec } = DREQ;
  const model = { nodes: [], flows: [], settings: st.doc.dfd.settings };
  const idOf = {};
  const all = dreqAll().filter(c => dec.accept[c.id]);
  ['process', 'terminator', 'store'].forEach(type => {
    all.filter(c => c.type === type).sort((a, b) => (a.order === undefined ? 1e6 : a.order) - (b.order === undefined ? 1e6 : b.order))
      .forEach(c => {
        const n = dfdNewNode(model, type, dreqName(c).trim() || c.name, 0, 0);
        model.nodes.push(n);
        idOf[c.id] = n.id;
      });
  });
  dreqFlows().forEach(f => {
    if (dec.flowOff[f.id]) return;
    const [a, b] = dec.flowRev[f.id] ? [f.to, f.from] : [f.from, f.to];
    if (!idOf[a] || !idOf[b]) return;
    model.flows.push({ id: U.uid(), from: idOf[a], to: idOf[b], name: dec.flowName[f.id] !== undefined ? dec.flowName[f.id] : f.name });
  });
  dfdLayout(model);
  return model;
}
function applyDfdRequirements(closeModal) {
  if (!DREQ) { runDfdAnalysis(); if (!DREQ) return; }
  const built = buildDfdFromRequirements();
  if (!built.nodes.length) { alert('Nenhum candidato aceito. Marque "Sim" em pelo menos um processo.'); return; }
  const d = st.doc.dfd;
  const apply = mode => {
    if (st.phase !== 'dfd') setPhase('dfd');
    mutate(() => {
      if (mode === 'replace' || !d.nodes.length) { d.nodes = built.nodes; d.flows = built.flows; }
      else {
        let maxX = -Infinity;
        d.nodes.forEach(n => { maxX = Math.max(maxX, n.x + dfdGeom(n).w); });
        let num = dfdNextNum(d), code = parseInt(dfdNextCode(d).slice(1), 10);
        built.nodes.forEach(n => {
          n.x += maxX + 150;
          if (n.type === 'process') n.num = String(num++);
          if (n.type === 'store') n.code = 'D' + code++;
        });
        d.nodes.push(...built.nodes); d.flows.push(...built.flows);
      }
      st.sel = null;
    });
    closeModal();
    zoomExtent();
    const issues = dfdCheck(d).length;
    log(`DFD sugerido: ${built.nodes.length} elementos e ${built.flows.length} fluxos.${issues ? ` Há ${issues} ponto(s) a revisar no painel “Verificação”.` : ''}`, 'ok');
  };
  if (!d.nodes.length) return apply('replace');
  choose('Gerar DFD', `O DFD já tem ${d.nodes.length} elemento(s). O que fazer com os ${built.nodes.length} elemento(s) sugerido(s)?`, [
    { label: 'Substituir o DFD', value: 'replace', cls: 'primary' }, { label: 'Adicionar ao lado', value: 'add' }, { label: 'Cancelar', value: null }
  ]).then(v => { if (v) apply(v); });
}

/* ---------- arquivo: decisões do operador ---------- */
function dfdDecisions() {
  const text = st.doc.requirements || '';
  return DREQ && text.trim() && DREQ.res.text === text ? DREQ.dec : null;
}
function restoreDfdReq(text, dec) {
  DREQ = null;
  if (!text || !text.trim() || !dec || typeof dec !== 'object') return;
  try {
    const res = NLP.analyze(text);
    const cand = analyzeDfd(res);
    const base = dfdDefaultDec(cand);
    ['accept', 'name', 'flowOff', 'flowRev', 'flowName'].forEach(k => Object.assign(base[k], dec[k] || {}));
    base.extra = Array.isArray(dec.extra) ? dec.extra.filter(x => x && x.id && DFD_TYPES[x.type]) : [];
    DREQ = { res, cand, dec: base };
  } catch (e) { DREQ = null; }
}
