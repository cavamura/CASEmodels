'use strict';
/* Diagrama de Projeto: derivação a partir da análise, inferência de tipos e classes de tecnologia */

const DESIGN_DEFAULTS = {
  language: 'Java', javaVersion: '17', basePackage: 'br.com.empresa.sistema',
  framework: 'Java SE', persistence: 'Nenhuma', ui: 'Console', architecture: 'Camadas',
  getset: true, constructors: true, toString: false, layerPackages: true
};
const OPT = {
  javaVersion: ['8', '11', '17', '21'],
  framework: ['Java SE', 'Spring Boot', 'Jakarta EE'],
  persistence: ['Nenhuma', 'Memória (List)', 'JDBC (DAO)', 'JPA (Jakarta/Hibernate)', 'JPA (Spring Data)'],
  ui: ['Console', 'Swing', 'JavaFX', 'REST API', 'Web (Servlet/JSP)'],
  architecture: ['Camadas', 'MVC', 'Domínio']
};
const ARCH_LABEL = { 'Camadas': 'Camadas (Controller → Service → Repository)', 'MVC': 'MVC (View → Controller → Model)', 'Domínio': 'Somente domínio (+ persistência)' };
const JAVA_TYPES = ['String', 'int', 'long', 'double', 'float', 'boolean', 'char', 'Integer', 'Long', 'Double', 'Boolean',
  'BigDecimal', 'LocalDate', 'LocalDateTime', 'LocalTime', 'List<>', 'Set<>', 'Map<,>', 'Object', 'void'];

function inferType(attrName, classNames) {
  const k = U.strip(attrName).toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const cn of classNames) if (k === cn.toLowerCase()) return cn;
  for (const cn of classNames) if (k === U.pluralPt(cn.toLowerCase())) return `List<${cn}>`;
  if (/(cpf|cnpj|rg|cep|telefone|celular|fone|cartao|documento|conta|placa|chassi|isbn|codigo|matricula|email|senha|login|renavam)/.test(k)) return 'String';
  if (/datahora/.test(k)) return 'LocalDateTime';
  if (/^(data|dt)/.test(k) || /(nascimento|vencimento|validade|emissao|admissao|demissao)$/.test(k)) return 'LocalDate';
  if (/^(hora|horario)/.test(k)) return 'LocalTime';
  if (/^(valor|preco|custo|total|subtotal|saldo|salario|desconto|multa|juros|taxa|limite|credito|debito|frete|comissao|tarifa|mensalidade|parcela)/.test(k)) return 'BigDecimal';
  if (/^(quantidade|qtd|qtde|idade|ano|numero|num|nro|estoque|prazo|duracao|pontuacao|capacidade|vagas|dias|mes)/.test(k)) return 'int';
  if (/^(peso|altura|largura|comprimento|percentual|porcentagem|media|nota|latitude|longitude|volume|area|distancia|temperatura)/.test(k)) return 'double';
  if (/^(ativo|ativa|is|possui|pago|paga|aprovado|aprovada|bloqueado|bloqueada|cancelado|cancelada|disponivel|habilitado|concluido|finalizado|entregue|lido|vip)/.test(k)) return 'boolean';
  if (k === 'id') return 'Long';
  return 'String';
}
function matchClass(rest, classNames) {
  const r = U.strip(rest).toLowerCase();
  if (!r) return null;
  return classNames.find(cn => cn.toLowerCase() === r) ||
    classNames.find(cn => U.pluralPt(cn.toLowerCase()) === r) ||
    classNames.find(cn => r.endsWith(cn.toLowerCase())) || null;
}
function inferMethod(name, ownerName, classNames) {
  const n = U.jMember(name);
  const m = n.match(/^([a-z]+)(.*)$/);
  const verb = m ? m[1] : n, rest = m ? m[2] : '';
  const cn = matchClass(rest, classNames);
  let ret = 'void', params = '';
  if (/^(calcular|somar|totalizar|obter)$/.test(verb) && /(total|valor|preco|saldo|salario|desconto|multa|juros|frete|imposto|comissao|media)/i.test(rest)) ret = /media/i.test(rest) ? 'double' : 'BigDecimal';
  else if (/^calcular$/.test(verb)) ret = 'BigDecimal';
  else if (/^(verificar|validar|checar|possui|existe|autenticar|conferir|pode)$/.test(verb)) ret = 'boolean';
  else if (/^(listar|pesquisar|filtrar|consultar)$/.test(verb)) ret = `List<${cn || ownerName}>`;
  else if (/^(gerar|emitir|criar|buscar|obter)$/.test(verb) && cn) ret = cn;
  if (cn && /^(adicionar|incluir|remover|registrar|associar|vincular|realizar|efetuar|aprovar|cancelar|confirmar|receber|enviar|cadastrar|atender|avaliar|reservar|devolver|emprestar|pagar|comprar|vender)$/.test(verb) && cn !== ownerName)
    params = `${U.lowerFirst(cn)}: ${cn}`;
  return { name: n, ret, params };
}

function emptyDesign() {
  return { classes: [], relations: [], settings: Object.assign({}, DESIGN_DEFAULTS) };
}
function newDesignClass(over) {
  return Object.assign({
    id: U.uid(), originId: '', name: 'Classe', x: 0, y: 0, kind: 'class', abstract: false, stereotype: '',
    tech: false, external: false, attrs: [], methods: [], annotations: '', superDecl: '', pkg: '', desc: ''
  }, over || {});
}
function newRel(type, from, to, over) {
  return Object.assign({
    id: U.uid(), originId: '', type, from, to, name: '', multFrom: '', multTo: '', roleFrom: '', roleTo: '',
    nav: (type === 'association' || type === 'aggregation' || type === 'composition') ? 'from-to' : 'none', assocClass: ''
  }, over || {});
}

/* Gera (ou sincroniza) o diagrama de projeto a partir da análise */
function buildDesignFromAnalysis(analysis, existing) {
  const d = existing ? U.clone(existing) : emptyDesign();
  if (!d.settings) d.settings = Object.assign({}, DESIGN_DEFAULTS);
  const stats = { classes: 0, attrs: 0, methods: 0, rels: 0 };
  const map = {};
  d.classes.forEach(c => { if (c.originId) map[c.originId] = c.id; });
  const classNames = analysis.classes.map(a => U.jClass(a.name));
  analysis.classes.forEach(a => {
    let c = d.classes.find(x => x.originId === a.id);
    if (!c) {
      c = newDesignClass({
        originId: a.id, name: U.jClass(a.name), x: a.x, y: a.y, kind: a.abstract ? 'abstract' : 'class',
        abstract: !!a.abstract, stereotype: a.stereotype || 'entity', desc: a.desc || ''
      });
      d.classes.push(c); map[a.id] = c.id; stats.classes++;
    }
    (a.attrs || []).forEach(x => {
      const nm = U.jMember(x.name);
      const ex = c.attrs.find(y => (x.id && y.originId === x.id) || (!y.originId && (y.origin === x.name || y.name === nm)));
      if (ex) { if (x.id) ex.originId = x.id; return; }
      c.attrs.push({ id: U.uid(), name: nm, type: inferType(x.name, classNames), vis: '-', isStatic: false, origin: x.name, originId: x.id });
      stats.attrs++;
    });
    (a.methods || []).forEach(x => {
      const inf = inferMethod(x.name, c.name, classNames);
      const ex = c.methods.find(y => (x.id && y.originId === x.id) || (!y.originId && (y.origin === x.name || y.name === inf.name)));
      if (ex) { if (x.id) ex.originId = x.id; return; }
      c.methods.push({ id: U.uid(), name: inf.name, params: inf.params, ret: inf.ret, vis: '+', isStatic: false, isAbstract: false, origin: x.name, originId: x.id });
      stats.methods++;
    });
  });
  analysis.relations.forEach(r => {
    if (d.relations.some(x => x.originId === r.id)) return;
    if (!map[r.from] || !map[r.to]) return;
    d.relations.push(newRel(r.type, map[r.from], map[r.to], {
      originId: r.id, name: r.name || '', multFrom: r.multFrom || '', multTo: r.multTo || '',
      roleFrom: r.roleFrom || '', roleTo: r.roleTo || '', assocClass: r.assocClass ? (map[r.assocClass] || '') : ''
    }));
    stats.rels++;
  });
  return { design: d, stats };
}

/* ---------- Classes de tecnologia (presets do menu) ---------- */
const TECH_PRESETS = [
  { hdr: 'Tipos de classe' },
  { label: 'Interface', make: () => ({ name: 'NovaInterface', kind: 'interface' }) },
  { label: 'Classe abstrata', make: () => ({ name: 'ClasseAbstrata', kind: 'abstract', abstract: true }) },
  { label: 'Enumeração (enum)', make: () => ({ name: 'NovoEnum', kind: 'enum', attrs: [{ name: 'VALOR_1', type: '', vis: '' }, { name: 'VALOR_2', type: '', vis: '' }] }) },
  { hdr: 'Classes de tecnologia' },
  { label: 'Controller «controller»', make: () => ({ name: 'NovoController', stereotype: 'controller', tech: true }) },
  { label: 'Service «service»', make: () => ({ name: 'NovoService', stereotype: 'service', tech: true }) },
  { label: 'Repository (interface)', make: () => ({ name: 'NovoRepository', kind: 'interface', stereotype: 'repository', tech: true }) },
  { label: 'DAO «dao»', make: () => ({ name: 'NovoDAO', stereotype: 'dao', tech: true }) },
  { label: 'DTO «dto»', make: () => ({ name: 'NovoDTO', stereotype: 'dto', tech: true }) },
  { label: 'Tela / View «boundary»', make: () => ({ name: 'NovaTela', stereotype: 'boundary', tech: true }) },
  { label: 'Exceção de negócio', make: () => ({ name: 'NegocioException', stereotype: 'exception', tech: true, superDecl: 'extends RuntimeException' }) },
  { label: 'Fábrica de conexão (JDBC)', make: () => connFactoryClass() },
  { hdr: 'Classes da biblioteca (não geram código)' },
  { label: 'List<T>', make: () => ext('List<T>', 'interface', 'java.util') },
  { label: 'ArrayList<T>', make: () => ext('ArrayList<T>', 'class', 'java.util') },
  { label: 'Map<K, V>', make: () => ext('Map<K, V>', 'interface', 'java.util') },
  { label: 'LocalDate', make: () => ext('LocalDate', 'class', 'java.time') },
  { label: 'BigDecimal', make: () => ext('BigDecimal', 'class', 'java.math') },
  { label: 'Connection (JDBC)', make: () => ext('Connection', 'interface', 'java.sql') },
  { label: 'Scanner', make: () => ext('Scanner', 'class', 'java.util') },
  { label: 'JFrame (Swing)', make: () => ext('JFrame', 'class', 'javax.swing') },
  { label: 'HttpServlet', make: () => ext('HttpServlet', 'class', 'jakarta.servlet') },
  { label: 'EntityManager (JPA)', make: () => ext('EntityManager', 'interface', 'jakarta.persistence') },
  { label: 'JpaRepository<T, ID>', make: () => jpaRepoClass() }
];
function ext(name, kind, pkg) { return { name, kind, external: true, tech: true, stereotype: pkg }; }
function jpaRepoClass() {
  return {
    name: 'JpaRepository<T, ID>', kind: 'interface', external: true, tech: true, stereotype: 'Spring Data',
    methods: [
      { name: 'save', params: 'entity: T', ret: 'T', vis: '+' }, { name: 'findById', params: 'id: ID', ret: 'Optional<T>', vis: '+' },
      { name: 'findAll', params: '', ret: 'List<T>', vis: '+' }, { name: 'deleteById', params: 'id: ID', ret: 'void', vis: '+' }
    ]
  };
}
function connFactoryClass() {
  return {
    name: 'ConnectionFactory', stereotype: 'infra', tech: true,
    attrs: [
      { name: 'URL', type: 'String', vis: '-', isStatic: true, isFinal: true, init: '"jdbc:mysql://localhost:3306/sistema"' },
      { name: 'USUARIO', type: 'String', vis: '-', isStatic: true, isFinal: true, init: '"root"' },
      { name: 'SENHA', type: 'String', vis: '-', isStatic: true, isFinal: true, init: '""' }
    ],
    methods: [{ name: 'getConnection', params: '', ret: 'Connection', vis: '+', isStatic: true, throws: 'SQLException', body: 'return DriverManager.getConnection(URL, USUARIO, SENHA);' }]
  };
}

/* ---------- Geração automática das classes de tecnologia ---------- */
function crudMethods(n, gen) {
  const v = U.lowerFirst(n);
  return [
    { name: 'salvar', params: `${v}: ${n}`, ret: 'void', vis: '+', gen: gen + '.salvar' },
    { name: 'atualizar', params: `${v}: ${n}`, ret: 'void', vis: '+', gen: gen + '.atualizar' },
    { name: 'excluir', params: 'id: Long', ret: 'void', vis: '+', gen: gen + '.excluir' },
    { name: 'buscarPorId', params: 'id: Long', ret: n, vis: '+', gen: gen + '.buscarPorId' },
    { name: 'listarTodos', params: '', ret: `List<${n}>`, vis: '+', gen: gen + '.listarTodos' }
  ];
}

function generateTechClasses(d, geomFn) {
  const s = d.settings;
  const byName = n => d.classes.find(c => c.name === n);
  const isEntity = c => !c.tech && !c.external && (c.kind === 'class' || c.kind === 'abstract') && (!c.stereotype || c.stereotype === 'entity');
  const entities = d.classes.filter(isEntity);
  if (!entities.length) return { added: 0, msg: 'Não há classes de domínio (entidades) no projeto.' };

  const cols = [], libs = [], fresh = new Set();
  let col = null, added = 0;
  const add = (row, over) => {
    const ex = byName(over.name);
    if (ex) return ex;
    const c = newDesignClass(over);
    d.classes.push(c); fresh.add(c); added++;
    if (row === 'lib') libs.push(c); else if (col) col.push({ row, c });
    return c;
  };
  const rel = (type, a, b, over) => {
    if (!a || !b) return;
    if (d.relations.some(r => r.type === type && r.from === a.id && r.to === b.id)) return;
    d.relations.push(newRel(type, a.id, b.id, over));
  };
  const superOf = c => {
    const r = d.relations.find(x => x.type === 'inheritance' && x.from === c.id);
    return r ? d.classes.find(x => x.id === r.to) : null;
  };

  const spring = s.framework === 'Spring Boot';
  const P = s.persistence;
  // chave primária
  if (P !== 'Nenhuma') {
    entities.forEach(e => {
      const sup = superOf(e);
      if (sup && isEntity(sup)) return;
      if (!e.attrs.some(a => a.isId || a.name === 'id'))
        e.attrs.unshift({ name: 'id', type: 'Long', vis: '-', isStatic: false, isId: true });
    });
  }

  // persistem-se as raízes: subclasses usam o repositório da superclasse e as partes
  // de uma composição são gravadas junto com o todo (cascata)
  const isPart = e => d.relations.some(r => r.type === 'composition' && r.to === e.id && r.from !== e.id);
  const subs = e => d.relations.filter(r => r.type === 'inheritance' && r.to === e.id).map(r => d.classes.find(c => c.id === r.from)).filter(c => c && isEntity(c));
  const targets = [];
  entities.filter(e => !(superOf(e) && isEntity(superOf(e))) && !isPart(e)).forEach(e => {
    if (e.kind === 'abstract') subs(e).filter(x => x.kind === 'class').forEach(x => targets.push(x));
    else targets.push(e);
  });
  let jpaRepo = null, conn = null;
  targets.forEach(e => {
    col = []; cols.push(col);
    const n = e.name, v = U.lowerFirst(n), pl = U.pluralPt(v);
    let repo = null;
    if (P === 'JPA (Spring Data)') {
      jpaRepo = jpaRepo || add('lib', jpaRepoClass());
      repo = add('repo', { name: n + 'Repository', kind: 'interface', stereotype: 'repository', tech: true, superDecl: `extends JpaRepository<${n}, Long>`, forEntity: e.id });
      rel('inheritance', repo, jpaRepo);
    } else if (P === 'JDBC (DAO)') {
      conn = conn || add('lib', connFactoryClass());
      const iface = add('repo', { name: n + 'DAO', kind: 'interface', stereotype: 'dao', tech: true, forEntity: e.id, methods: crudMethods(n, 'iface') });
      const impl = add('impl', { name: n + 'DAOJdbc', stereotype: 'dao', tech: true, forEntity: e.id, methods: crudMethods(n, 'jdbc') });
      rel('realization', impl, iface);
      rel('dependency', impl, conn);
      repo = iface;
    } else if (P === 'JPA (Jakarta/Hibernate)') {
      repo = add('repo', {
        name: n + 'DAO', stereotype: 'dao', tech: true, forEntity: e.id, noCtor: true,
        attrs: [{ name: 'em', type: 'EntityManager', vis: '-', annot: '@PersistenceContext' }], methods: crudMethods(n, 'jpa')
      });
    } else if (P === 'Memória (List)') {
      repo = add('repo', {
        name: n + 'Repository', stereotype: 'repository', tech: true, forEntity: e.id,
        attrs: [{ name: pl, type: `List<${n}>`, vis: '-', isFinal: true, init: 'new ArrayList<>()' }, { name: 'sequencia', type: 'long', vis: '-' }],
        methods: crudMethods(n, 'mem')
      });
    }

    let svc = null;
    if (s.architecture === 'Camadas') {
      svc = add('service', {
        name: n + 'Service', stereotype: 'service', tech: true, forEntity: e.id, annotations: spring ? '@Service' : '',
        methods: [
          { name: 'salvar', params: `${v}: ${n}`, ret: n, vis: '+', gen: 'svc.salvar' },
          { name: 'buscarPorId', params: 'id: Long', ret: n, vis: '+', gen: 'svc.buscarPorId' },
          { name: 'listarTodos', params: '', ret: `List<${n}>`, vis: '+', gen: 'svc.listarTodos' },
          { name: 'excluir', params: 'id: Long', ret: 'void', vis: '+', gen: 'svc.excluir' }
        ]
      });
      if (repo) rel('association', svc, repo, { roleTo: 'repository', multTo: '1' });
    }
    let ctrl = null;
    if (s.architecture !== 'Domínio') {
      const rest = s.ui === 'REST API';
      ctrl = add('controller', {
        name: n + 'Controller', stereotype: 'controller', tech: true, forEntity: e.id,
        annotations: rest && spring ? `@RestController\n@RequestMapping("/${pl}")` : (spring ? '@Controller' : ''),
        methods: [
          { name: 'listar', params: '', ret: `List<${n}>`, vis: '+', gen: 'ctl.listar' },
          { name: 'buscar', params: 'id: Long', ret: n, vis: '+', gen: 'ctl.buscar' },
          { name: 'criar', params: `${v}: ${n}`, ret: n, vis: '+', gen: 'ctl.criar' },
          { name: 'atualizar', params: `id: Long, ${v}: ${n}`, ret: n, vis: '+', gen: 'ctl.atualizar' },
          { name: 'excluir', params: 'id: Long', ret: 'void', vis: '+', gen: 'ctl.excluir' }
        ]
      });
      const target = svc || repo;
      if (target) rel('association', ctrl, target, { roleTo: svc ? 'service' : 'repository', multTo: '1' });
    }
    if (ctrl && s.ui !== 'REST API') {
      let view;
      if (s.ui === 'Console') view = { name: n + 'ConsoleView', methods: [{ name: 'exibirMenu', params: '', ret: 'void', vis: '+', gen: 'view.console' }] };
      else if (s.ui === 'Swing') view = { name: n + 'Frame', superDecl: 'extends JFrame', methods: [{ name: 'inicializarComponentes', params: '', ret: 'void', vis: '+', gen: 'view.swing' }] };
      else if (s.ui === 'JavaFX') view = { name: n + 'ViewFX', methods: [{ name: 'mostrar', params: 'stage: Stage', ret: 'void', vis: '+', gen: 'view.fx' }] };
      else view = {
        name: n + 'Servlet', superDecl: 'extends HttpServlet', noCtor: true, annotations: `@WebServlet("/${pl}")`,
        methods: [{ name: 'doGet', params: 'req: HttpServletRequest, resp: HttpServletResponse', ret: 'void', vis: '#', throws: 'ServletException, IOException', gen: 'view.servlet' }]
      };
      const vc = add('view', Object.assign({ stereotype: 'boundary', tech: true, forEntity: e.id }, view));
      rel('association', vc, ctrl, { roleTo: 'controller', multTo: '1' });
    }
  });

  // posiciona as novas classes em colunas (uma por entidade), abaixo do domínio
  let bottom = 0, left = Infinity;
  d.classes.filter(c => !fresh.has(c)).forEach(c => { const g = geomFn(c); bottom = Math.max(bottom, c.y + g.h); left = Math.min(left, c.x); });
  if (!isFinite(left)) left = 40;
  const ORDER = ['view', 'controller', 'service', 'repo', 'impl'];
  const sn = n => Math.round(n / 10) * 10;
  let x = left, maxY = bottom + 130;
  cols.forEach(cl => {
    if (!cl.length) return;
    cl.sort((a, b) => ORDER.indexOf(a.row) - ORDER.indexOf(b.row));
    let y = bottom + 130, w = 0;
    cl.forEach(({ c }) => { c.x = sn(x); c.y = sn(y); const g = geomFn(c); y += g.h + 70; w = Math.max(w, g.w); });
    maxY = Math.max(maxY, y); x += w + 60;
  });
  const libW = libs.reduce((t, c) => t + geomFn(c).w + 60, -60);
  x = left + Math.max(0, (x - left - 60 - libW) / 2);
  libs.forEach(c => { c.x = sn(x); c.y = sn(maxY + 30); x += geomFn(c).w + 60; });
  return { added, msg: added ? `${added} classe(s) de tecnologia adicionada(s).` : 'Nenhuma classe nova: as classes de tecnologia já existem ou a configuração não pede nenhuma.' };
}
