'use strict';
/*
 * Consistência entre os diagramas de ANÁLISE e de PROJETO.
 * Rastreabilidade por identificadores:
 *   classe do projeto      .originId -> id da classe da análise
 *   atributo/método projeto .originId -> id do atributo/método da análise
 *   relacionamento projeto  .originId -> id do relacionamento da análise
 * Exclusões e renomeações propagam nos dois sentidos; inclusões feitas na análise
 * aparecem no projeto; o que nasce no projeto (tecnologia) fica só no projeto.
 */
const idMap = list => Object.fromEntries((list || []).map(x => [x.id, x]));
const reEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bareName = n => String(n || '').replace(/<.*$/, '').trim();

/* garante ids e reconstrói vínculos de modelos antigos (que guardavam só o nome de origem) */
function ensureIds(doc) {
  const a = doc.analysis;
  a.relations = a.relations || [];
  a.classes.forEach(c => {
    if (!c.id) c.id = U.uid();
    c.attrs = c.attrs || []; c.methods = c.methods || [];
    c.attrs.forEach(x => { if (!x.id) x.id = U.uid(); });
    c.methods.forEach(x => { if (!x.id) x.id = U.uid(); });
  });
  a.relations.forEach(r => { if (!r.id) r.id = U.uid(); });
  const d = doc.design;
  if (!d) return;
  d.relations = d.relations || [];
  d.classes.forEach(c => {
    c.attrs = c.attrs || []; c.methods = c.methods || [];
    c.attrs.forEach(x => { if (!x.id) x.id = U.uid(); });
    c.methods.forEach(x => { if (!x.id) x.id = U.uid(); });
    const ac = c.originId && a.classes.find(k => k.id === c.originId);
    if (!ac) return;
    [['attrs', n => U.jMember(n)], ['methods', n => U.jMember(n)]].forEach(([list, conv]) => {
      c[list].forEach(x => {
        if (x.originId) return;
        const m = ac[list].find(y => !c[list].some(z => z.originId === y.id) && ((x.origin && y.name === x.origin) || conv(y.name) === x.name));
        if (m) x.originId = m.id;
      });
    });
  });
}

/* ---------- remoções com cascata ---------- */
function removeAnalysisClass(a, ac) {
  a.classes = a.classes.filter(c => c !== ac);
  a.relations = a.relations.filter(r => r.from !== ac.id && r.to !== ac.id);
  a.relations.forEach(r => { if (r.assocClass === ac.id) r.assocClass = ''; });
}
function typeRefs(d, names) {   // usos de um tipo em atributos, parâmetros, retornos e declarações
  const out = [];
  if (!names.length) return out;
  const re = new RegExp('\\b(' + names.map(reEsc).join('|') + ')\\b');
  d.classes.forEach(c => {
    if (names.includes(bareName(c.name))) return;
    c.attrs.forEach(x => { if (re.test(x.type || '')) out.push({ c, item: x, field: 'type', label: `${c.name}.${x.name}` }); });
    c.methods.forEach(x => {
      if (re.test(x.ret || '')) out.push({ c, item: x, field: 'ret', label: `${c.name}.${x.name}() retorno` });
      if (re.test(x.params || '')) out.push({ c, item: x, field: 'params', label: `${c.name}.${x.name}() parâmetro` });
    });
    if (re.test(c.superDecl || '')) out.push({ c, item: c, field: 'superDecl', label: `${c.name} (extends/implements)` });
  });
  return out;
}
function designCascade(d, dc) {
  const ids = new Set([dc.id]);
  d.classes.forEach(x => { if (x.forEntity === dc.id) ids.add(x.id); });
  const classes = d.classes.filter(x => ids.has(x.id));
  const rels = d.relations.filter(r => ids.has(r.from) || ids.has(r.to));
  const refs = typeRefs({ classes: d.classes.filter(x => !ids.has(x.id)) }, classes.map(x => bareName(x.name)));
  return { ids, classes, rels, refs };
}
function removeDesignClass(d, dc, msgs) {
  const k = designCascade(d, dc);
  const re = new RegExp('\\b(' + k.classes.map(x => reEsc(bareName(x.name))).join('|') + ')\\b', 'g');
  k.refs.forEach(r => {
    if (r.field === 'superDecl') r.item.superDecl = '';
    else r.item[r.field] = r.item[r.field].replace(re, 'Object');
    msgs && msgs.push(`Projeto: ${r.label} usava ${bareName(dc.name)} → trocado por Object.`);
  });
  d.classes = d.classes.filter(x => !k.ids.has(x.id));
  d.relations = d.relations.filter(r => !k.ids.has(r.from) && !k.ids.has(r.to));
  d.relations.forEach(r => { if (k.ids.has(r.assocClass)) r.assocClass = ''; });
  const tech = k.classes.filter(x => x !== dc);
  if (tech.length && msgs) msgs.push(`Projeto: classes de tecnologia removidas: ${tech.map(x => x.name).join(', ')}.`);
}

/* renomeia uma classe do projeto e atualiza tipos e classes de tecnologia dependentes */
function renameDesignRefs(d, dc, oldName, newName, msgs) {
  oldName = bareName(oldName); newName = bareName(newName);
  if (!oldName || oldName === newName) return;
  const re = new RegExp('\\b' + reEsc(oldName) + '\\b', 'g');
  const has = t => new RegExp('\\b' + reEsc(oldName) + '\\b').test(t || '');
  let n = 0;
  d.classes.forEach(c => {
    if (c === dc) return;
    c.attrs.forEach(x => { if (has(x.type)) { x.type = x.type.replace(re, newName); n++; } });
    c.methods.forEach(x => {
      ['ret', 'params'].forEach(f => { if (has(x[f])) { x[f] = x[f].replace(re, newName); n++; } });
    });
    if (has(c.superDecl)) { c.superDecl = c.superDecl.replace(re, newName); n++; }
    if (c.forEntity === dc.id && c.name.startsWith(oldName)) c.name = newName + c.name.slice(oldName.length);
  });
  if (n && msgs) msgs.push(`Projeto: ${n} referência(s) ao tipo ${oldName} atualizada(s) para ${newName}.`);
}

/* ---------- propagação ---------- */
function makeDesignAttr(x, classNames) {
  return { id: U.uid(), name: U.jMember(x.name), type: inferType(x.name, classNames), vis: '-', isStatic: false, origin: x.name, originId: x.id };
}
function makeDesignMethod(x, owner, classNames) {
  const inf = inferMethod(x.name, owner, classNames);
  return { id: U.uid(), name: inf.name, params: inf.params, ret: inf.ret, vis: '+', isStatic: false, isAbstract: false, origin: x.name, originId: x.id };
}
function makeDesignClass(ac, classNames) {
  const dc = newDesignClass({
    originId: ac.id, name: U.jClass(ac.name), x: ac.x, y: ac.y, kind: ac.abstract ? 'abstract' : 'class',
    abstract: !!ac.abstract, stereotype: ac.stereotype || 'entity', desc: ac.desc || ''
  });
  dc.attrs = ac.attrs.map(x => makeDesignAttr(x, classNames));
  dc.methods = ac.methods.map(x => makeDesignMethod(x, dc.name, classNames));
  return dc;
}
function makeDesignRel(r, d) {
  const dOf = id => d.classes.find(x => x.originId === id);
  const f = dOf(r.from), t = dOf(r.to);
  if (!f || !t) return null;
  return newRel(r.type, f.id, t.id, {
    originId: r.id, name: r.name || '', multFrom: r.multFrom || '', multTo: r.multTo || '',
    roleFrom: r.roleFrom || '', roleTo: r.roleTo || '', assocClass: r.assocClass ? ((dOf(r.assocClass) || {}).id || '') : ''
  });
}

function a2d(pa, ca, d, msgs) {
  const P = idMap(pa.classes), C = idMap(ca.classes);
  const dOf = id => d.classes.find(x => x.originId === id);
  const names = () => ca.classes.map(x => U.jClass(x.name));
  let added = false;
  pa.classes.forEach(c => {
    if (C[c.id]) return;
    const dc = dOf(c.id);
    if (dc) { msgs.push(`Projeto: classe ${dc.name} removida.`); removeDesignClass(d, dc, msgs); }
  });
  ca.classes.forEach(c => {
    const old = P[c.id];
    const dc = dOf(c.id);
    if (!old) {
      if (!dc) { const n = makeDesignClass(c, names()); d.classes.push(n); added = true; msgs.push(`Projeto: classe ${n.name} adicionada.`); }
      return;
    }
    if (!dc) return;
    if (old.name !== c.name) {
      const nn = U.jClass(c.name), on = dc.name;
      dc.name = nn;
      renameDesignRefs(d, dc, on, nn, msgs);
      msgs.push(`Projeto: classe ${on} renomeada para ${nn}.`);
    }
    if (!!old.abstract !== !!c.abstract) {
      dc.abstract = !!c.abstract;
      if (dc.kind === 'class' || dc.kind === 'abstract') dc.kind = c.abstract ? 'abstract' : 'class';
    }
    if ((old.desc || '') !== (c.desc || '')) dc.desc = c.desc || '';
    [['attrs', 'atributo', x => makeDesignAttr(x, names())], ['methods', 'método', x => makeDesignMethod(x, dc.name, names())]].forEach(([list, label, make]) => {
      const O = idMap(old[list]), N = idMap(c[list]);
      old[list].forEach(x => {
        if (N[x.id]) return;
        const i = dc[list].findIndex(y => y.originId === x.id);
        if (i >= 0) { msgs.push(`Projeto: ${label} ${dc[list][i].name} removido de ${dc.name}.`); dc[list].splice(i, 1); }
      });
      c[list].forEach(x => {
        const o = O[x.id], y = dc[list].find(z => z.originId === x.id);
        if (!o) { if (!y) { dc[list].push(make(x)); msgs.push(`Projeto: ${label} ${U.jMember(x.name)} adicionado a ${dc.name}.`); } return; }
        if (y && o.name !== x.name) { const nn = U.jMember(x.name); msgs.push(`Projeto: ${label} ${y.name} renomeado para ${nn}.`); y.name = nn; y.origin = x.name; }
      });
    });
  });
  const PR = idMap(pa.relations), CR = idMap(ca.relations);
  const dRel = id => d.relations.find(r => r.originId === id);
  pa.relations.forEach(r => {
    if (CR[r.id]) return;
    const dr = dRel(r.id);
    if (dr) { d.relations = d.relations.filter(x => x !== dr); msgs.push('Projeto: relacionamento removido.'); }
  });
  ca.relations.forEach(r => {
    const o = PR[r.id], dr = dRel(r.id);
    if (!o) { if (!dr) { const n = makeDesignRel(r, d); if (n) { d.relations.push(n); msgs.push('Projeto: relacionamento adicionado.'); } } return; }
    if (!dr) return;
    ['type', 'name', 'multFrom', 'multTo', 'roleFrom', 'roleTo'].forEach(k => { if ((o[k] || '') !== (r[k] || '')) dr[k] = r[k] || ''; });
    if (o.type !== r.type) dr.nav = ['association', 'aggregation', 'composition'].includes(r.type) ? 'from-to' : 'none';
    if (o.from !== r.from) { const x = dOf(r.from); if (x) dr.from = x.id; }
    if (o.to !== r.to) { const x = dOf(r.to); if (x) dr.to = x.id; }
    if ((o.assocClass || '') !== (r.assocClass || '')) dr.assocClass = r.assocClass ? ((dOf(r.assocClass) || {}).id || '') : '';
  });
  if (added) spreadDesign(d, false);
}

function d2a(pd, cd, a, msgs) {
  const P = idMap(pd.classes), C = idMap(cd.classes);
  const aOf = id => a.classes.find(x => x.id === id);
  pd.classes.forEach(c => {
    if (C[c.id] || !c.originId) return;
    const ac = aOf(c.originId);
    if (ac) { removeAnalysisClass(a, ac); msgs.push(`Análise: classe ${ac.name} removida.`); }
  });
  cd.classes.forEach(c => {
    const o = P[c.id];
    if (!o) return;
    if (o.name !== c.name) renameDesignRefs(cd, c, o.name, c.name, msgs);
    const ac = c.originId && aOf(c.originId);
    if (!ac) return;
    if (o.name !== c.name) { msgs.push(`Análise: classe ${ac.name} renomeada para ${c.name}.`); ac.name = c.name; }
    const wasAbs = o.kind === 'abstract' || !!o.abstract, isAbs = c.kind === 'abstract' || !!c.abstract;
    if (wasAbs !== isAbs) ac.abstract = isAbs;
    if ((o.desc || '') !== (c.desc || '')) ac.desc = c.desc || '';
    [['attrs', 'atributo'], ['methods', 'método']].forEach(([list, label]) => {
      const O = idMap(o[list]), N = idMap(c[list]);
      o[list].forEach(x => {
        if (N[x.id] || !x.originId) return;
        const i = ac[list].findIndex(y => y.id === x.originId);
        if (i >= 0) { msgs.push(`Análise: ${label} ${ac[list][i].name} removido de ${ac.name}.`); ac[list].splice(i, 1); }
      });
      c[list].forEach(x => {
        const ox = O[x.id];
        if (!ox || !x.originId || ox.name === x.name) return;
        const y = ac[list].find(z => z.id === x.originId);
        if (y) { msgs.push(`Análise: ${label} ${y.name} renomeado para ${x.name}.`); y.name = x.name; x.origin = x.name; }
      });
    });
  });
  const PR = idMap(pd.relations), CR = idMap(cd.relations);
  const orig = id => { const c = cd.classes.find(x => x.id === id); return c && c.originId && aOf(c.originId) ? c.originId : null; };
  pd.relations.forEach(r => {
    if (CR[r.id] || !r.originId) return;
    if (a.relations.some(x => x.id === r.originId)) { a.relations = a.relations.filter(x => x.id !== r.originId); msgs.push('Análise: relacionamento removido.'); }
  });
  cd.relations.forEach(r => {
    const o = PR[r.id];
    if (!o || !r.originId) return;
    const ar = a.relations.find(x => x.id === r.originId);
    if (!ar) return;
    if (o.type !== r.type && r.type !== 'realization') ar.type = r.type;
    ['name', 'multFrom', 'multTo', 'roleFrom', 'roleTo'].forEach(k => { if ((o[k] || '') !== (r[k] || '')) ar[k] = r[k] || ''; });
    if (o.from !== r.from) { const x = orig(r.from); if (x) ar.from = x; }
    if (o.to !== r.to) { const x = orig(r.to); if (x) ar.to = x; }
    if ((o.assocClass || '') !== (r.assocClass || '')) ar.assocClass = r.assocClass ? (orig(r.assocClass) || '') : '';
  });
}

/* chamado após cada alteração: prev = documento antes, src = fase alterada */
function reconcile(prev, src) {
  ensureIds(st.doc);
  const msgs = [];
  if (!prev || !st.doc.design || (src !== 'analysis' && src !== 'design')) return msgs;
  if (src === 'analysis') a2d(prev.analysis, st.doc.analysis, st.doc.design, msgs);
  else if (prev.design) d2a(prev.design, st.doc.design, st.doc.analysis, msgs);
  return msgs;
}

/* ---------- exclusão de classe com verificação de dependências ---------- */
function classDeletionPlan(id) {
  const a = st.doc.analysis, d = st.doc.design;
  let ac = null, dc = null;
  if (st.phase === 'analysis') { ac = a.classes.find(c => c.id === id); dc = d ? d.classes.find(c => c.originId === id) : null; }
  else { dc = d.classes.find(c => c.id === id); ac = dc && dc.originId ? a.classes.find(c => c.id === dc.originId) : null; }
  const lines = [];
  let cross = false;
  if (ac) {
    const n = a.relations.filter(r => r.from === ac.id || r.to === ac.id).length;
    lines.push(`<b>Análise</b>: classe <b>${U.esc(ac.name)}</b>${n ? ` e ${n} relacionamento(s)` : ''}.`);
    if (st.phase !== 'analysis') cross = true;
  }
  if (dc) {
    const k = designCascade(d, dc);
    lines.push(`<b>Projeto</b>: classe <b>${U.esc(dc.name)}</b>${k.rels.length ? ` e ${k.rels.length} relacionamento(s)` : ''}.`);
    const tech = k.classes.filter(x => x !== dc);
    if (tech.length) { lines.push(`<b>Projeto</b>: classes de tecnologia dependentes: ${tech.map(x => U.esc(x.name)).join(', ')}.`); cross = true; }
    if (k.refs.length) { lines.push(`<b>Projeto</b>: usos do tipo que passarão a <code>Object</code>: ${k.refs.map(r => U.esc(r.label)).join('; ')}.`); cross = true; }
    if (st.phase !== 'design') cross = true;
  }
  return { ac, dc, lines, cross };
}
function deleteClassWithDeps(id) {
  const p = classDeletionPlan(id);
  const run = () => {
    const msgs = [];
    mutate(() => {
      if (p.ac) removeAnalysisClass(st.doc.analysis, p.ac);
      if (p.dc) removeDesignClass(st.doc.design, p.dc, msgs);
      st.sel = null;
    }, true, 'none');
    log('Classe excluída.', 'ok');
    msgs.forEach(m => log(m, 'sync'));
  };
  if (!p.cross) return run();
  choose('Excluir classe — dependências', `<p>Para manter a análise e o projeto consistentes, serão excluídos:</p><ul>${p.lines.map(l => `<li>${l}</li>`).join('')}</ul><p class="muted">É possível desfazer com Ctrl+Z.</p>`,
    [{ label: 'Excluir', value: true, cls: 'danger' }, { label: 'Cancelar', value: null }]).then(v => { if (v) run(); });
}

/* ---------- verificação de consistência ---------- */
const KNOWN_TYPES = new Set(('String Integer Long Double Float Boolean Character Short Byte Object Number BigDecimal BigInteger ' +
  'LocalDate LocalDateTime LocalTime Instant Duration Date UUID List ArrayList LinkedList Set HashSet TreeSet Map HashMap TreeMap ' +
  'Optional Collection Iterable Scanner Connection PreparedStatement ResultSet DriverManager SQLException EntityManager JFrame Stage ' +
  'HttpServletRequest HttpServletResponse ServletException IOException Exception RuntimeException T ID K V E R').split(' '));

function checkConsistency(doc) {
  const a = doc.analysis, d = doc.design, out = [];
  if (!d) return out;
  const E = U.esc;
  const dOf = id => d.classes.find(c => c.originId === id);
  const aById = idMap(a.classes);
  const names = () => a.classes.map(x => U.jClass(x.name));
  a.classes.forEach(ac => {
    const dc = dOf(ac.id);
    if (!dc) {
      out.push({
        msg: `Classe <b>${E(ac.name)}</b> existe na análise e não no projeto.`,
        fixes: [{ label: 'Adicionar ao projeto', fn: () => { d.classes.push(makeDesignClass(ac, names())); a.relations.forEach(r => { if (!d.relations.some(x => x.originId === r.id)) { const n = makeDesignRel(r, d); if (n) d.relations.push(n); } }); spreadDesign(d, false); } },
          { label: 'Remover da análise', fn: () => removeAnalysisClass(a, ac) }]
      });
      return;
    }
    [['attrs', 'Atributo', x => makeDesignAttr(x, names())], ['methods', 'Método', x => makeDesignMethod(x, dc.name, names())]].forEach(([list, label, make]) => {
      ac[list].forEach(x => {
        if (dc[list].some(y => y.originId === x.id)) return;
        out.push({
          msg: `${label} <b>${E(x.name)}</b> de <b>${E(ac.name)}</b> existe na análise e não no projeto.`,
          fixes: [{ label: 'Remover da análise', fn: () => { ac[list] = ac[list].filter(y => y !== x); } },
            { label: 'Adicionar ao projeto', fn: () => dc[list].push(make(x)) }]
        });
      });
      dc[list].forEach(y => {
        if (!y.originId || ac[list].some(x => x.id === y.originId)) return;
        out.push({
          msg: `${label} <b>${E(y.name)}</b> de <b>${E(dc.name)}</b> veio da análise, mas não existe mais lá.`,
          fixes: [{ label: 'Remover do projeto', fn: () => { dc[list] = dc[list].filter(z => z !== y); } },
            { label: 'Adicionar à análise', fn: () => { const n = { id: U.uid(), name: y.name }; ac[list].push(n); y.originId = n.id; } },
            { label: 'Manter só no projeto', fn: () => { delete y.originId; delete y.origin; } }]
        });
      });
    });
  });
  d.classes.forEach(dc => {
    if (dc.originId && !aById[dc.originId]) out.push({
      msg: `Classe <b>${E(dc.name)}</b> do projeto veio da análise, mas não existe mais lá.`,
      fixes: [{ label: 'Remover do projeto', fn: () => removeDesignClass(d, dc, null) },
        { label: 'Manter só no projeto', fn: () => { dc.originId = ''; } }]
    });
    if (dc.forEntity && !d.classes.some(x => x.id === dc.forEntity)) out.push({
      msg: `Classe de tecnologia <b>${E(dc.name)}</b> refere-se a uma entidade que não existe mais.`,
      fixes: [{ label: 'Remover', fn: () => removeDesignClass(d, dc, null) }, { label: 'Manter', fn: () => { delete dc.forEntity; } }]
    });
  });
  const cn = id => (aById[id] || {}).name || '?';
  a.relations.forEach(r => {
    if (!dOf(r.from) || !dOf(r.to) || d.relations.some(x => x.originId === r.id)) return;
    out.push({
      msg: `Relacionamento <b>${E(REL[r.type].label)}</b> ${E(cn(r.from))} — ${E(cn(r.to))} existe na análise e não no projeto.`,
      fixes: [{ label: 'Adicionar ao projeto', fn: () => { const n = makeDesignRel(r, d); if (n) d.relations.push(n); } },
        { label: 'Remover da análise', fn: () => { a.relations = a.relations.filter(x => x !== r); } }]
    });
  });
  const dn = id => (d.classes.find(c => c.id === id) || {}).name || '?';
  d.relations.forEach(r => {
    if (!r.originId || a.relations.some(x => x.id === r.originId)) return;
    out.push({
      msg: `Relacionamento <b>${E(REL[r.type].label)}</b> ${E(dn(r.from))} — ${E(dn(r.to))} do projeto veio da análise, mas não existe mais lá.`,
      fixes: [{ label: 'Remover do projeto', fn: () => { d.relations = d.relations.filter(x => x !== r); } },
        { label: 'Manter só no projeto', fn: () => { r.originId = ''; } }]
    });
  });
  // tipos que não existem
  const known = new Set([...KNOWN_TYPES, ...d.classes.map(c => bareName(c.name))]);
  const unknown = t => (String(t || '').match(/\b[A-Z][A-Za-z0-9_]*\b/g) || []).filter(x => !known.has(x));
  d.classes.filter(c => !c.external && c.kind !== 'enum').forEach(c => {
    const chk = (t, where, setter) => {
      const u = unknown(t);
      if (u.length) out.push({ msg: `Tipo inexistente <b>${E(u.join(', '))}</b> em ${E(where)}.`, fixes: [{ label: 'Trocar por Object', fn: setter }] });
    };
    c.attrs.forEach(x => chk(x.type, `${c.name}.${x.name}`, () => { x.type = x.type.replace(/\b[A-Z][A-Za-z0-9_]*\b/g, m => (known.has(m) ? m : 'Object')); }));
    c.methods.forEach(x => {
      chk(x.ret, `${c.name}.${x.name}() retorno`, () => { x.ret = x.ret.replace(/\b[A-Z][A-Za-z0-9_]*\b/g, m => (known.has(m) ? m : 'Object')); });
      const ptypes = CG.parseParams(x.params).map(p => p.type).join(' ');
      chk(ptypes, `${c.name}.${x.name}() parâmetros`, () => {
        x.params = CG.parseParams(x.params).map(p => `${p.name}: ${p.type.replace(/\b[A-Z][A-Za-z0-9_]*\b/g, m => (known.has(m) ? m : 'Object'))}`).join(', ');
      });
    });
  });
  return out;
}

function updateConsistencyBadge() {
  const b = $('#stCheck');
  if (!b) return;
  if (!st.doc.design) { b.hidden = true; return; }
  const n = checkConsistency(st.doc).length;
  b.hidden = false;
  b.textContent = n ? `⚠ ${n} inconsistência${n > 1 ? 's' : ''}` : '✓ Análise e projeto consistentes';
  b.classList.toggle('warn', n > 0);
  b.classList.toggle('okc', n === 0);
}

function showConsistency() {
  if (!st.doc.design) return log('Ainda não há diagrama de projeto: não há o que comparar.', 'err');
  const m = modal({ title: 'Consistência entre análise e projeto', body: '<div id="consList"></div>', buttons: [{ label: 'Fechar', cls: 'primary' }], cls: 'cons' });
  const draw = () => {
    const issues = checkConsistency(st.doc);
    const el = $('#consList', m.el);
    if (!issues.length) { el.innerHTML = '<p class="okc">✓ Nenhuma inconsistência: a análise e o projeto estão de acordo.</p>'; return; }
    el.innerHTML = `<p class="muted">${issues.length} item(ns). Escolha a correção de cada um (é possível desfazer com Ctrl+Z).</p>` +
      issues.map((it, i) => `<div class="cons-item"><div>${it.msg}</div><div class="cons-fix">${it.fixes.map((f, j) => `<button data-i="${i}" data-j="${j}">${U.esc(f.label)}</button>`).join('')}</div></div>`).join('');
    el.onclick = e => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      const fix = issues[+b.dataset.i].fixes[+b.dataset.j];
      mutate(() => { fix.fn(); ensureIds(st.doc); }, true, 'none');
      draw();
    };
  };
  draw();
}
