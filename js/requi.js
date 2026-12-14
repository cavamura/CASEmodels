'use strict';
/* Tela de análise de requisitos: candidatos a classe, atributos, métodos e relacionamentos */
const REQ_EXAMPLE = `O sistema deve permitir o cadastro de clientes. O cliente possui nome, CPF, endereço e telefone.
Os clientes podem ser pessoas físicas ou jurídicas.
O cliente realiza pedidos. Cada pedido possui uma data de emissão, uma situação e vários itens.
Cada item tem um produto e uma quantidade. O produto possui código, descrição e preço.
O sistema deve calcular o valor total do pedido.
O vendedor registra a venda e emite a nota fiscal da venda.
O pagamento faz parte do pedido. O gerente aprova os descontos e consulta as vendas.`;

let REQ = null;   // { res, dec }

function openRequirements() {
  if (st.phase !== 'analysis') setPhase('analysis');
  const m = modal({
    title: 'Análise de requisitos — identificação de classes candidatas', wide: true,
    body: `<div class="req">
      <div class="left">
        <p class="muted">Cole ou digite os requisitos (um ou vários). A ferramenta procura <b>substantivos</b> (candidatos a classe ou atributo) e <b>verbos</b> (candidatos a método) e calcula a probabilidade de cada candidato.</p>
        <textarea id="reqText" spellcheck="true" placeholder="Ex.: O cliente realiza pedidos. Cada pedido possui vários itens..."></textarea>
        <div class="row gap"><button class="primary" id="reqGo">Analisar texto</button><button id="reqEx">Inserir exemplo</button><span class="spacer"></span>
          <span class="legend"><span class="n-cls">classe</span> <span class="n-attr">atributo</span> <span class="v">método (verbo)</span> <span class="n-other">descartado</span></span></div>
        <div id="reqHl" class="hl"><span class="muted">O texto analisado aparecerá aqui com os termos destacados.</span></div>
      </div>
      <div class="right" id="reqRes"><div class="req-empty">Clique em <b>Analisar texto</b> para ver os candidatos.</div></div>
    </div>`,
    buttons: [
      { label: 'Fechar' },
      { label: 'Gerar diagrama da análise', cls: 'primary', onClick: close => { applyRequirements(close); return false; } }
    ]
  });
  const ta = $('#reqText', m.el);
  ta.value = st.doc.requirements || '';
  ta.addEventListener('input', () => { st.doc.requirements = ta.value; persist(); });
  $('#reqEx', m.el).onclick = () => { ta.value = REQ_EXAMPLE; st.doc.requirements = ta.value; persist(); runAnalysis(); };
  $('#reqGo', m.el).onclick = runAnalysis;
  $('#reqRes', m.el).addEventListener('click', onReqClick);
  $('#reqRes', m.el).addEventListener('change', onReqChange);
  $('#reqHl', m.el).addEventListener('click', e => {
    const s = e.target.closest('[data-key],[data-verb]');
    if (s) openTermMenu(s); else closeTermMenu();
  });
  $('#reqHl', m.el).addEventListener('scroll', closeTermMenu);
  m.el.addEventListener('mousedown', e => { if (!e.target.closest('.term-menu,#reqHl [data-key],#reqHl [data-verb]')) closeTermMenu(); });
  if (REQ && REQ.res.text === ta.value) renderReq(); else if (ta.value.trim()) runAnalysis();
  ta.focus();
}

function runAnalysis() {
  const text = $('#reqText').value;
  if (!text.trim()) { $('#reqRes').innerHTML = '<div class="req-empty">Digite ou cole um texto de requisitos.</div>'; return; }
  const res = NLP.analyze(text);
  const dec = { accept: {}, attrOff: {}, methOff: {}, methCls: {}, relOff: {}, relType: {}, extraOwner: {}, manualNouns: [], manualMethods: [], collab: [] };
  res.nouns.forEach(n => { dec.accept[n.key] = n.score >= 50; });
  REQ = { res, dec };
  closeTermMenu();
  renderReq();
  fileChanged();
}

/* derivações a partir das decisões do operador */
function reqDerived() {
  const { res, dec } = REQ;
  const acc = k => !!dec.accept[k];
  const nounBy = {}; res.nouns.forEach(n => { nounBy[n.key] = n; });
  const attrsOf = {}, orphanAttrs = [];
  res.nouns.forEach(n => {
    if (acc(n.key) || n.system) return;
    const owners = Object.keys(n.owned).filter(acc);
    if (dec.extraOwner[n.key] && acc(dec.extraOwner[n.key]) && !owners.includes(dec.extraOwner[n.key])) owners.push(dec.extraOwner[n.key]);
    if (!owners.length) { orphanAttrs.push(n); return; }
    owners.forEach(o => { (attrsOf[o] = attrsOf[o] || []).push(n); });
  });
  const methodsOf = {}, orphanMethods = [];
  res.methods.forEach(m => {
    const cls = dec.methCls[m.id] || m.cls;
    if (acc(cls)) (methodsOf[cls] = methodsOf[cls] || []).push(m); else orphanMethods.push(m);
  });
  const rels = res.rels.filter(r => acc(r.from) && acc(r.to));
  const collabs = (dec.collab || []).filter(c => acc(c.from) && acc(c.to) && nounBy[c.from] && nounBy[c.to]).map(c => {
    const m = c.method && res.methods.find(x => x.id === c.method && !dec.methOff[x.id] && (dec.methCls[x.id] || x.cls) === c.from);
    return Object.assign({}, c, { methName: m ? m.name : '' });
  });
  return { nounBy, attrsOf, orphanAttrs, methodsOf, orphanMethods, rels, collabs, acc };
}

const pctColor = p => (p >= 70 ? '#3fb950' : p >= 50 ? '#9be36b' : p >= 30 ? '#d29922' : '#8b949e');
const pctBar = p => `<span class="pct" title="${p}%"><i style="width:${p}%;background:${pctColor(p)}"></i></span><b class="pctv">${p}%</b>`;

function renderReq() {
  if (!REQ || !$('#reqRes')) return;
  const { res, dec } = REQ;
  const D = reqDerived();
  const E = U.esc;
  const accepted = res.nouns.filter(n => D.acc(n.key));
  const classOpts = (cur, empty) => (empty ? `<option value="">${empty}</option>` : '') +
    accepted.map(n => `<option value="${E(n.key)}"${n.key === cur ? ' selected' : ''}>${E(n.name)}</option>`).join('');
  const relLabel = { association: 'associação', aggregation: 'agregação', composition: 'composição', inheritance: 'herança', dependency: 'dependência' };

  const card = n => {
    const ok = D.acc(n.key);
    let body = '';
    if (ok) {
      const attrs = (D.attrsOf[n.key] || []).map(a => {
        const id = n.key + '|' + a.key;
        return `<label class="item"><input type="checkbox" data-attr="${E(id)}"${dec.attrOff[id] ? '' : ' checked'}> ${pctBar(a.attrScore)} <span>${E(a.attrName)}</span></label>`;
      }).join('');
      const meths = (D.methodsOf[n.key] || []).map(m => `<div class="item"><input type="checkbox" data-meth="${E(m.id)}"${dec.methOff[m.id] ? '' : ' checked'}> ${pctBar(m.prob)} <span>${E(m.name)}()</span>
          <select data-mcls="${E(m.id)}" title="Mover para outra classe">${classOpts(dec.methCls[m.id] || m.cls)}</select></div>`).join('');
      // classes colaborativas: outras classes de que esta depende para realizar um método
      const myMeths = (D.methodsOf[n.key] || []).filter(m => !dec.methOff[m.id]);
      const collabs = D.collabs.filter(c => c.from === n.key).map(c => `<div class="item collab"><span class="dep">⇢</span> <span class="cto">${E(D.nounBy[c.to].name)}</span>
          <span class="muted">${c.methName ? 'para ' + E(c.methName) + '()' : 'em geral'}</span><button class="x" data-cdel="${E(c.id)}" title="Remover colaboração">×</button></div>`).join('');
      const usedBy = D.collabs.filter(c => c.to === n.key).map(c => D.nounBy[c.from].name);
      const others = accepted.filter(x => x.key !== n.key);
      const addRow = others.length ? `<div class="item collab-add">
          <select data-cto="${E(n.key)}"><option value="">colabora com…</option>${others.map(x => `<option value="${E(x.key)}">${E(x.name)}</option>`).join('')}</select>
          <select data-cmeth="${E(n.key)}"><option value="">para o método… (opcional)</option>${myMeths.map(m => `<option value="${E(m.id)}">${E(m.name)}()</option>`).join('')}</select>
          <button data-cadd="${E(n.key)}">+ colaboradora</button></div>` : '<span class="muted"> aceite outra classe para indicar colaboração</span>';
      body = `<div class="cand-body"><div class="sub"><b>Atributos</b>${attrs || ' <span class="muted">nenhum identificado</span>'}</div>
        <div class="sub"><b>Métodos</b>${meths || ' <span class="muted">nenhum identificado</span>'}</div>
        <div class="sub"><b>Colaboradoras (dependência)</b>${collabs}${addRow}${usedBy.length ? `<div class="muted">É colaboradora de: ${E(usedBy.join(', '))}</div>` : ''}</div></div>`;
    } else if (!n.system) {
      const owners = Object.keys(n.owned).filter(D.acc).map(k => D.nounBy[k].name);
      body = `<div class="cand-body muted">${owners.length ? `→ será atributo de <b>${E(owners.join(', '))}</b>` : '→ descartado'}
        <span class="spacer"></span> tornar atributo de <select data-owner="${E(n.key)}">${classOpts(dec.extraOwner[n.key] || '', '—')}</select></div>`;
    }
    const why = [];
    if (n.count > 1) why.push(`${n.count} ocorrências`);
    if (n.subj) why.push('sujeito de ação');
    if (n.objAct || n.objSys) why.push('objeto de ação');
    if (n.ownsCount) why.push('possui características');
    if (n.isa) why.push('herança');
    if (n.attrLex) why.push('termo típico de atributo');
    if (n.generic) why.push('termo genérico');
    if (n.system) why.push('é o próprio sistema');
    return `<div class="cand ${ok ? 'acc' : 'rej'}" data-card="${E(n.key)}">
      <div class="cand-head">${pctBar(n.score)}<span class="cname">${E(n.name)}</span><small class="muted">${E(why.join(' · '))}</small><span class="spacer"></span>
        <span class="yn"><button data-yes="${E(n.key)}" class="${ok ? 'on yes' : ''}">Sim</button><button data-no="${E(n.key)}" class="${ok ? '' : 'on no'}">Não</button></span></div>${body}</div>`;
  };

  const main = res.nouns.filter(n => n.score >= 25 || D.acc(n.key));
  const low = res.nouns.filter(n => !(n.score >= 25 || D.acc(n.key)));
  const rels = D.rels.map(r => {
    const t = dec.relType[r.id] || r.type;
    return `<div class="item"><input type="checkbox" data-rel="${E(r.id)}"${dec.relOff[r.id] ? '' : ' checked'}> ${pctBar(r.prob)}
      <b>${E(D.nounBy[r.from].name)}</b>
      <select data-rtype="${E(r.id)}">${['association', 'aggregation', 'composition', 'inheritance', 'dependency'].map(x => `<option value="${x}"${x === t ? ' selected' : ''}>${relLabel[x]}</option>`).join('')}</select>
      <b>${E(D.nounBy[r.to].name)}</b> <span class="muted">${E(r.name || '')} ${t !== 'inheritance' && (r.multFrom || r.multTo) ? `(${E(r.multFrom || '')} : ${E(r.multTo || '')})` : ''}</span></div>`;
  }).join('');
  const orphM = D.orphanMethods.map(m => `<div class="item"><input type="checkbox" data-meth="${E(m.id)}"${dec.methOff[m.id] ? '' : ' checked'}> ${pctBar(m.prob)} <span>${E(m.name)}()</span>
      <span class="muted">(${E((D.nounBy[m.cls] || {}).name || m.cls)} não é classe)</span> mover para <select data-mcls="${E(m.id)}">${classOpts('', '—')}</select></div>`).join('');

  $('#reqRes').innerHTML = `
    <div class="req-sum"><b>${accepted.length}</b> classes aceitas · <b>${res.nouns.length}</b> substantivos · <b>${res.methods.length}</b> verbos/métodos · <b>${D.rels.length}</b> relacionamentos
      <span class="spacer"></span><input id="reqNew" placeholder="Adicionar classe…"><button data-addcls>+</button></div>
    <h4>Candidatos a classe <span class="muted">— marque Sim/Não</span></h4>
    ${main.map(card).join('') || '<p class="muted">Nenhum candidato.</p>'}
    ${low.length ? `<details><summary>Outros substantivos com baixa probabilidade (${low.length})</summary>${low.map(card).join('')}</details>` : ''}
    <h4>Relacionamentos sugeridos</h4>${rels || '<p class="muted">Nenhum relacionamento entre as classes aceitas.</p>'}
    ${D.collabs.length ? `<h4>Colaborações indicadas <span class="muted">— viram dependências no diagrama</span></h4>${D.collabs.map(c => `<div class="item collab"><b>${E(D.nounBy[c.from].name)}</b> <span class="dep">⇢</span> <b>${E(D.nounBy[c.to].name)}</b>
      <span class="muted">${c.methName ? 'para ' + E(c.methName) + '()' : 'dependência'}</span><button class="x" data-cdel="${E(c.id)}" title="Remover colaboração">×</button></div>`).join('')}` : ''}
    ${orphM ? `<h4>Métodos sem classe</h4>${orphM}` : ''}`;
  renderHighlight();
}

function renderHighlight() {
  const el = $('#reqHl');
  if (!el || !REQ) return;
  const { res, dec } = REQ;
  const text = res.text;
  const D = reqDerived();
  const marks = [];
  const CLS = { class: 'n-cls', attr: 'n-attr', method: 'v', none: 'n-other' };
  res.spans.nouns.forEach(s => {
    const n = D.nounBy[s.key];
    if (!n) return;
    const t = nounState(s.key, D);
    marks.push({ s: s.s, e: s.e, cls: CLS[t.kind], key: s.key, title: `${n.name}: ${t.label} — clique para classificar (classe ${n.score}% · atributo ${n.attrScore}%)` });
  });
  res.spans.verbs.forEach(v => {
    const t = verbState(v.inf, D);
    marks.push({ s: v.s, e: v.e, cls: CLS[t.kind], verb: v.inf, title: `verbo “${v.inf}”: ${t.label} — clique para classificar` });
  });
  marks.sort((a, b) => a.s - b.s || b.e - a.e);
  let out = '', pos = 0;
  marks.forEach(m => {
    if (m.s < pos) return;
    out += U.esc(text.slice(pos, m.s));
    out += `<span class="${m.cls}"${m.key ? ` data-key="${U.esc(m.key)}"` : ''}${m.verb ? ` data-verb="${U.esc(m.verb)}"` : ''} title="${U.esc(m.title)}">${U.esc(text.slice(m.s, m.e))}</span>`;
    pos = m.e;
  });
  out += U.esc(text.slice(pos));
  el.innerHTML = out;
}

function onReqClick(e) {
  const b = e.target.closest('button');
  if (!b || !REQ) return;
  const { dec, res } = REQ;
  if (b.dataset.yes) { dec.accept[b.dataset.yes] = true; renderReq(); }
  else if (b.dataset.no) { dec.accept[b.dataset.no] = false; renderReq(); }
  else if (b.dataset.cadd) {
    const from = b.dataset.cadd, card = b.closest('.cand');
    const to = $(`select[data-cto]`, card).value, method = $(`select[data-cmeth]`, card).value;
    if (!to) { $(`select[data-cto]`, card).focus(); return; }
    dec.collab = dec.collab || [];
    if (!dec.collab.some(c => c.from === from && c.to === to && c.method === method)) dec.collab.push({ id: U.uid(), from, to, method });
    renderReq();
  } else if (b.dataset.cdel) {
    dec.collab = (dec.collab || []).filter(c => c.id !== b.dataset.cdel);
    renderReq();
  } else if (b.dataset.addcls !== undefined) {
    const inp = $('#reqNew');
    const name = inp.value.trim();
    if (!name) return;
    dec.accept[addManualNoun(name)] = true;
    renderReq();
  }
  fileChanged();
}
function onReqChange(e) {
  const t = e.target, d = REQ && REQ.dec;
  if (!d) return;
  if (t.dataset.attr) d.attrOff[t.dataset.attr] = !t.checked;
  else if (t.dataset.meth) d.methOff[t.dataset.meth] = !t.checked;
  else if (t.dataset.rel) d.relOff[t.dataset.rel] = !t.checked;
  else if (t.dataset.rtype) d.relType[t.dataset.rtype] = t.value;
  else if (t.dataset.mcls) { if (t.value) d.methCls[t.dataset.mcls] = t.value; else delete d.methCls[t.dataset.mcls]; renderReq(); fileChanged(); return; }
  else if (t.dataset.owner) { d.extraOwner[t.dataset.owner] = t.value; renderReq(); fileChanged(); return; }
  else return;
  renderHighlight();
  fileChanged();
}

/* monta o diagrama de análise sugerido */
function buildFromRequirements() {
  const { res, dec } = REQ;
  const D = reqDerived();
  const out = { classes: [], relations: [] };
  const idOf = {};
  res.nouns.filter(n => D.acc(n.key)).forEach(n => {
    const c = { id: U.uid(), name: n.name, x: 0, y: 0, attrs: [], methods: [], abstract: false, stereotype: '', desc: '' };
    (D.attrsOf[n.key] || []).forEach(a => {
      if (dec.attrOff[n.key + '|' + a.key]) return;
      if (!c.attrs.some(x => x.name === a.attrName)) c.attrs.push({ name: a.attrName });
    });
    (D.methodsOf[n.key] || []).forEach(m => {
      if (dec.methOff[m.id]) return;
      if (!c.methods.some(x => x.name === m.name)) c.methods.push({ name: m.name });
    });
    idOf[n.key] = c.id;
    out.classes.push(c);
  });
  D.rels.forEach(r => {
    if (dec.relOff[r.id]) return;
    const type = dec.relType[r.id] || r.type;
    out.relations.push({
      id: U.uid(), type, from: idOf[r.from], to: idOf[r.to], name: type === 'inheritance' ? '' : (r.name || ''),
      multFrom: type === 'inheritance' ? '' : r.multFrom, multTo: type === 'inheritance' ? '' : r.multTo, roleFrom: '', roleTo: '', assocClass: '', nav: 'none'
    });
  });
  D.collabs.forEach(c => {
    if (!idOf[c.from] || !idOf[c.to]) return;
    out.relations.push({ id: U.uid(), type: 'dependency', from: idOf[c.from], to: idOf[c.to], name: c.methName ? c.methName + '()' : 'use',
      multFrom: '', multTo: '', roleFrom: '', roleTo: '', assocClass: '', nav: 'none' });
  });
  autoLayout(out, 'analysis');
  return out;
}

function applyRequirements(closeModal) {
  if (!REQ) { runAnalysis(); if (!REQ) return; }
  const built = buildFromRequirements();
  if (!built.classes.length) { alert('Nenhuma classe aceita. Marque "Sim" em pelo menos um candidato.'); return; }
  const a = st.doc.analysis;
  const apply = mode => {
    mutate(() => {
      if (mode === 'replace' || !a.classes.length) { a.classes = built.classes; a.relations = built.relations; }
      else {
        let maxX = -Infinity;
        a.classes.forEach(c => { maxX = Math.max(maxX, c.x + geom(c, 'analysis').w); });
        built.classes.forEach(c => { c.x += maxX + 120; });
        a.classes.push(...built.classes); a.relations.push(...built.relations);
      }
      st.sel = null;
    });
    closeModal();
    zoomExtent();
    log(`Diagrama da análise sugerido: ${built.classes.length} classes e ${built.relations.length} relacionamentos. Revise e ajuste.`, 'ok');
  };
  if (!a.classes.length) return apply('replace');
  choose('Gerar diagrama da análise', `O diagrama de análise já tem ${a.classes.length} classe(s). O que fazer com as ${built.classes.length} classe(s) sugerida(s)?${st.doc.design ? '<p class="muted">O diagrama de projeto será atualizado para continuar consistente com a análise.</p>' : ''}`, [
    { label: 'Substituir o diagrama', value: 'replace', cls: 'primary' }, { label: 'Adicionar ao lado', value: 'add' }, { label: 'Cancelar', value: null }
  ]).then(v => { if (v) apply(v); });
}

/* ---------- itens incluídos pelo operador (guardados nas decisões, para sobreviver a reabrir o arquivo) ---------- */
function makeManualNoun(name) {
  const key = U.strip(name.toLowerCase());
  return { key, label: name.toLowerCase(), name: U.pascal(name), attrName: U.camel(name, true), head: key, count: 0, subj: 0, objAct: 0, objSys: 0, hasSubj: 0, ownsCount: 0, owned: {}, ofCount: 0, isa: 0, hasItemSing: 0, hasItemPlur: 0, score: 100, attrScore: 0, manual: true };
}
function addManualNoun(name) {
  const { res, dec } = REQ;
  const key = U.strip(name.toLowerCase());
  if (!res.nouns.some(x => x.key === key)) {
    (dec.manualNouns = dec.manualNouns || []).push({ key, name });
    res.nouns.unshift(makeManualNoun(name));
  }
  return key;
}
function addManualMethod(mm) {
  const { res, dec } = REQ;
  dec.manualMethods = dec.manualMethods || [];
  if (!dec.manualMethods.some(x => x.id === mm.id)) dec.manualMethods.push(mm);
  if (!res.methods.some(x => x.id === mm.id)) res.methods.push(Object.assign({ fromSubj: false, lex: true, count: 1, prob: 100, manual: true }, mm));
  delete dec.methOff[mm.id]; delete dec.methCls[mm.id];
}
function removeManualMethods(pred) {
  const { res, dec } = REQ;
  dec.manualMethods = (dec.manualMethods || []).filter(m => !pred(m));
  res.methods = res.methods.filter(m => !(m.manual && pred(m)));
}
/* reaplica os itens manuais sobre uma análise refeita a partir do texto */
function applyReqManual(R) {
  const { res, dec } = R;
  dec.manualNouns = Array.isArray(dec.manualNouns) ? dec.manualNouns : [];
  dec.manualMethods = Array.isArray(dec.manualMethods) ? dec.manualMethods : [];
  dec.manualNouns.forEach(mn => { if (mn && mn.name && !res.nouns.some(n => n.key === mn.key)) res.nouns.unshift(makeManualNoun(mn.name)); });
  dec.manualMethods.forEach(mm => { if (mm && mm.id && !res.methods.some(m => m.id === mm.id)) res.methods.push(Object.assign({ fromSubj: false, lex: true, count: 1, prob: 100, manual: true }, mm)); });
}

/* ---------- classificação de um termo do texto: classe, atributo, método ou descartado ---------- */
function nounState(key, D = reqDerived()) {
  const { res, dec } = REQ;
  const n = D.nounBy[key];
  if (n && D.acc(key)) return { kind: 'class', label: 'classe' };
  const owners = Object.keys(D.attrsOf).filter(o => D.attrsOf[o].some(a => a.key === key) && !dec.attrOff[o + '|' + key]);
  if (owners.length) return { kind: 'attr', owners, label: 'atributo de ' + owners.map(o => D.nounBy[o].name).join(', ') };
  const meths = res.methods.filter(m => m.src === key && !dec.methOff[m.id] && D.acc(dec.methCls[m.id] || m.cls));
  if (meths.length) return { kind: 'method', label: 'método de ' + meths.map(m => D.nounBy[dec.methCls[m.id] || m.cls].name).join(', ') };
  return { kind: 'none', label: 'descartado' };
}
const verbMethods = inf => REQ.res.methods.filter(m => m.verb === inf && !m.src);
function verbState(inf, D = reqDerived()) {
  const dec = REQ.dec;
  const on = verbMethods(inf).filter(m => !dec.methOff[m.id] && D.acc(dec.methCls[m.id] || m.cls));
  if (on.length) return { kind: 'method', label: 'método de ' + [...new Set(on.map(m => D.nounBy[dec.methCls[m.id] || m.cls].name))].join(', ') };
  return { kind: 'none', label: 'descartado' };
}
/* nome do método a partir de um substantivo: "remoção" -> "remover"; outros viram camelCase */
function methodNameFromNoun(n) {
  const words = (n.label || n.key).split(' ');
  const v = NLP.nominalVerb(words[0]);
  return v ? v + (words.length > 1 ? U.pascal(words.slice(1).filter(w => w !== 'de').join(' '), true) : '') : U.camel(n.label || n.key, true);
}
/* tira o termo de qualquer papel (classe, atributo, método criado a partir dele) */
function discardNoun(key) {
  const { res, dec } = REQ;
  const n = res.nouns.find(x => x.key === key);
  dec.accept[key] = false;
  delete dec.extraOwner[key];
  Object.keys(n ? n.owned : {}).forEach(o => { if (o !== key) dec.attrOff[o + '|' + key] = true; });
  removeManualMethods(m => m.src === key);
}
function classifyNoun(key, kind, cls) {
  const { res, dec } = REQ;
  const n = res.nouns.find(x => x.key === key);
  if (!n) return;
  discardNoun(key);
  if (kind === 'class') dec.accept[key] = true;
  else if (kind === 'attr') { dec.extraOwner[key] = cls; delete dec.attrOff[cls + '|' + key]; Object.keys(n.owned).forEach(o => { if (o !== cls) dec.attrOff[o + '|' + key] = true; }); }
  else if (kind === 'method') {
    const name = methodNameFromNoun(n);
    addManualMethod({ id: 'mn:' + key + '|' + cls, cls, name, verb: name, src: key });
  }
}
function classifyVerb(inf, kind, cls) {
  const { dec } = REQ;
  const ms = verbMethods(inf);
  if (kind === 'none') { ms.forEach(m => { dec.methOff[m.id] = true; }); return; }
  // método da classe escolhida: reaproveita o candidato do verbo (o primeiro) e desliga os demais
  const keep = ms.find(m => (dec.methCls[m.id] || m.cls) === cls) || ms.find(m => !m.manual) || ms[0];
  ms.forEach(m => { dec.methOff[m.id] = m !== keep; });
  if (keep) { delete dec.methOff[keep.id]; if (keep.cls === cls) delete dec.methCls[keep.id]; else dec.methCls[keep.id] = cls; }
  else addManualMethod({ id: 'mv:' + inf + '|' + cls, cls, name: inf, verb: inf });
}

function closeTermMenu() { const m = $('.term-menu'); if (m) m.remove(); }
function openTermMenu(span) {
  closeTermMenu();
  if (!REQ) return;
  const E = U.esc, D = reqDerived();
  const key = span.dataset.key, inf = span.dataset.verb;
  const state = key ? nounState(key, D) : verbState(inf, D);
  const classes = REQ.res.nouns.filter(n => D.acc(n.key) && n.key !== key);
  const sel = (what, cur) => classes.length
    ? `<select data-tm="${what}"><option value="">escolha a classe…</option>${classes.map(n => `<option value="${E(n.key)}"${n.key === cur ? ' selected' : ''}>${E(n.name)}</option>`).join('')}</select>`
    : '<span class="muted">nenhuma classe aceita</span>';
  const curOwner = state.kind === 'attr' ? state.owners[0] : '';
  const curMeth = inf ? (verbMethods(inf).filter(m => !REQ.dec.methOff[m.id]).map(m => REQ.dec.methCls[m.id] || m.cls)[0] || '') : '';
  const menu = document.createElement('div');
  menu.className = 'term-menu';
  menu.innerHTML = `<div class="tm-h">“${E(span.textContent)}” <span class="muted">— ${E(state.label)}</span></div>
    ${key ? `<button data-tm="class" class="${state.kind === 'class' ? 'on' : ''}">É uma classe</button>
    <div class="tm-row"><span>Atributo de</span>${sel('attr', curOwner)}</div>` : ''}
    <div class="tm-row"><span>Método de</span>${sel('method', curMeth)}</div>
    <div class="tm-foot"><button data-tm="none" class="${state.kind === 'none' ? 'on' : ''}">Descartar</button>
      ${key && $(`#reqRes [data-card="${CSS.escape(key)}"]`) ? '<button data-tm="card">Ver na lista</button>' : ''}</div>`;
  document.body.appendChild(menu);
  const r = span.getBoundingClientRect();
  const mw = menu.offsetWidth, mh = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - mw - 8)) + 'px';
  menu.style.top = (r.bottom + 4 + mh > innerHeight ? r.top - mh - 4 : r.bottom + 4) + 'px';
  const apply = (kind, cls) => {
    if (key) classifyNoun(key, kind, cls); else classifyVerb(inf, kind, cls);
    closeTermMenu(); renderReq(); fileChanged();
  };
  menu.addEventListener('click', e => {
    const b = e.target.closest('button[data-tm]');
    if (!b) return;
    if (b.dataset.tm === 'card') {
      const card = $(`#reqRes [data-card="${CSS.escape(key)}"]`);
      const det = card.closest('details'); if (det) det.open = true;
      card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 900);
      closeTermMenu();
    } else apply(b.dataset.tm);
  });
  menu.addEventListener('change', e => { const s = e.target.closest('select[data-tm]'); if (s && s.value) apply(s.dataset.tm, s.value); });
}
