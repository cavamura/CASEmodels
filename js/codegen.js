'use strict';
/* Geração de código Java a partir do diagrama de projeto */
const CG = (() => {
  const IMPORTS = {
    List: 'java.util.List', ArrayList: 'java.util.ArrayList', Map: 'java.util.Map', HashMap: 'java.util.HashMap',
    Set: 'java.util.Set', HashSet: 'java.util.HashSet', Optional: 'java.util.Optional', Scanner: 'java.util.Scanner',
    LocalDate: 'java.time.LocalDate', LocalDateTime: 'java.time.LocalDateTime', LocalTime: 'java.time.LocalTime',
    BigDecimal: 'java.math.BigDecimal', Connection: 'java.sql.Connection', DriverManager: 'java.sql.DriverManager',
    PreparedStatement: 'java.sql.PreparedStatement', ResultSet: 'java.sql.ResultSet', SQLException: 'java.sql.SQLException',
    JpaRepository: 'org.springframework.data.jpa.repository.JpaRepository', EntityManager: 'jakarta.persistence.EntityManager',
    JFrame: 'javax.swing.JFrame', SwingUtilities: 'javax.swing.SwingUtilities',
    Stage: 'javafx.stage.Stage', Scene: 'javafx.scene.Scene', VBox: 'javafx.scene.layout.VBox', Application: 'javafx.application.Application',
    HttpServlet: 'jakarta.servlet.http.HttpServlet', HttpServletRequest: 'jakarta.servlet.http.HttpServletRequest',
    HttpServletResponse: 'jakarta.servlet.http.HttpServletResponse', ServletException: 'jakarta.servlet.ServletException',
    IOException: 'java.io.IOException', SpringApplication: 'org.springframework.boot.SpringApplication'
  };
  const JPA = 'jakarta.persistence.*', WEB = 'org.springframework.web.bind.annotation.*';
  const ANNOT = {
    Entity: JPA, Id: JPA, GeneratedValue: JPA, OneToMany: JPA, ManyToOne: JPA, ManyToMany: JPA, OneToOne: JPA, JoinColumn: JPA,
    Inheritance: JPA, PersistenceContext: JPA, Table: JPA, Column: JPA, Enumerated: JPA, Transient: JPA,
    Service: 'org.springframework.stereotype.Service', Repository: 'org.springframework.stereotype.Repository',
    Component: 'org.springframework.stereotype.Component', Controller: 'org.springframework.stereotype.Controller',
    RestController: WEB, RequestMapping: WEB, GetMapping: WEB, PostMapping: WEB, PutMapping: WEB, DeleteMapping: WEB,
    PathVariable: WEB, RequestBody: WEB, Autowired: 'org.springframework.beans.factory.annotation.Autowired',
    Transactional: 'org.springframework.transaction.annotation.Transactional',
    SpringBootApplication: 'org.springframework.boot.autoconfigure.SpringBootApplication',
    WebServlet: 'jakarta.servlet.annotation.WebServlet'
  };
  const VIS = { '+': 'public', '-': 'private', '#': 'protected', '~': '' };
  const SIMPLE = new Set(['String', 'int', 'long', 'double', 'float', 'boolean', 'Integer', 'Long', 'Double', 'Float', 'Boolean', 'BigDecimal', 'LocalDate', 'LocalDateTime', 'LocalTime']);

  const bare = n => String(n).replace(/<.*$/, '').trim();
  const snake = s => U.strip(s).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  const ind = (txt, n = 1) => txt.split('\n').map(l => (l ? '    '.repeat(n) + l : l)).join('\n');
  function splitTop(s) {
    const out = []; let depth = 0, cur = '';
    for (const ch of String(s || '')) {
      if (ch === '<') depth++;
      if (ch === '>') depth--;
      if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out.map(x => x.trim()).filter(Boolean);
  }
  function parseParams(p) {
    return splitTop(p).map(x => {
      if (x.includes(':')) { const i = x.indexOf(':'); return { name: x.slice(0, i).trim(), type: x.slice(i + 1).trim() || 'Object' }; }
      const parts = x.split(/\s+/);
      if (parts.length >= 2) { const name = parts.pop(); return { name, type: parts.join(' ') }; }
      return { name: x, type: 'Object' };
    });
  }
  function defaultValue(t) {
    t = (t || '').trim();
    if (t === 'boolean') return 'false';
    if (/^(int|long|short|byte)$/.test(t)) return '0';
    if (t === 'double') return '0.0';
    if (t === 'float') return '0f';
    if (t === 'char') return "'\\0'";
    if (t === 'BigDecimal') return 'BigDecimal.ZERO';
    if (/^(List|ArrayList)\b/.test(t)) return 'new ArrayList<>()';
    return 'null';
  }
  const isMany = m => { if (!m) return false; const up = String(m).split('..').pop().trim(); return up === '*' || up === 'n' || (+up > 1); };
  const getterName = a => (a.type === 'boolean' ? 'is' : 'get') + U.cap(a.name);

  function generate(design, docName) {
    const s = Object.assign({}, DESIGN_DEFAULTS, design.settings || {});
    const classes = design.classes, rels = design.relations;
    const byId = id => classes.find(c => c.id === id);
    const projectClasses = classes.filter(c => !c.external);
    const spring = s.framework === 'Spring Boot';
    const jpa = s.persistence.startsWith('JPA');
    const rest = s.ui === 'REST API';
    const springData = s.persistence === 'JPA (Spring Data)';
    const enumNames = new Set(classes.filter(c => c.kind === 'enum').map(c => c.name));
    const isEntity = c => c && !c.tech && !c.external && (c.kind === 'class' || c.kind === 'abstract') && (!c.stereotype || c.stereotype === 'entity');
    const LAYER = { controller: 'controller', service: 'service', repository: 'repository', dao: 'dao', boundary: 'view', view: 'view', dto: 'dto', exception: 'exception', infra: 'infra' };
    const pkgOf = c => {
      if (c.pkg) return c.pkg;
      if (!s.layerPackages) return s.basePackage;
      const st = (c.stereotype || '').toLowerCase();
      if (!c.tech || st === 'entity') return s.basePackage + '.model';
      return s.basePackage + '.' + (LAYER[st] || 'util');
    };
    const tecladoPkg = s.layerPackages ? s.basePackage + '.util' : s.basePackage;
    const superOf = c => { const r = rels.find(x => x.type === 'inheritance' && x.from === c.id); return r ? byId(r.to) : null; };
    const fieldNameTo = (target, role, mult) => {
      if (role) return U.jMember(role);
      const nm = U.lowerFirst(U.jClass(bare(target.name)));
      return isMany(mult) ? U.pluralPt(nm) : nm;
    };

    /* campos gerados pelos relacionamentos navegáveis */
    function relFields(c) {
      const out = [];
      rels.forEach(r => {
        if (!['association', 'aggregation', 'composition'].includes(r.type)) return;
        const nav = r.nav || 'from-to';
        const sides = [];
        if (r.from === c.id && nav !== 'to-from') sides.push({ other: byId(r.to), multOther: r.multTo, multSelf: r.multFrom, role: r.roleTo, whole: true });
        if (r.to === c.id && (nav === 'to-from' || nav === 'both') && r.from !== r.to) sides.push({ other: byId(r.from), multOther: r.multFrom, multSelf: r.multTo, role: r.roleFrom, whole: false });
        sides.forEach(sd => {
          const o = sd.other;
          if (!o) return;
          const many = isMany(sd.multOther);
          const name = fieldNameTo(o, sd.role, sd.multOther);
          const f = { name, type: many ? `List<${o.name}>` : o.name, init: many ? 'new ArrayList<>()' : '', annots: [], dep: !!(c.tech && o.tech), other: o };
          if (jpa && isEntity(c) && isEntity(o)) {
            const selfMany = isMany(sd.multSelf);
            const comp = r.type === 'composition' && sd.whole;
            const cascade = comp ? 'cascade = CascadeType.ALL, orphanRemoval = true' : '';
            const backName = sd.whole ? fieldNameTo(c, r.roleFrom, r.multFrom) : fieldNameTo(c, r.roleTo, r.multTo);
            if (many && selfMany) f.annots.push('@ManyToMany' + (nav === 'both' && !sd.whole ? `(mappedBy = "${backName}")` : ''));
            else if (many) {
              if (nav === 'both') f.annots.push(`@OneToMany(mappedBy = "${backName}"${cascade ? ', ' + cascade : ''})`);
              else { f.annots.push(`@OneToMany${cascade ? '(' + cascade + ')' : ''}`); f.annots.push(`@JoinColumn(name = "${snake(c.name)}_id")`); }
            } else if (selfMany) { f.annots.push('@ManyToOne'); f.annots.push(`@JoinColumn(name = "${snake(name)}_id")`); }
            else if (nav === 'both' && !sd.whole) f.annots.push(`@OneToOne(mappedBy = "${backName}")`);
            else { f.annots.push(`@OneToOne${cascade ? '(' + cascade + ')' : ''}`); f.annots.push(`@JoinColumn(name = "${snake(name)}_id")`); }
          }
          out.push(f);
        });
      });
      return out;
    }

    /* corpos de métodos gerados para classes de tecnologia */
    function genBody(m, c, fields) {
      const E = byId(c.forEntity);
      const n = E ? E.name : 'Object', v = U.lowerFirst(n), table = snake(n);
      const kind = (m.gen || '').split('.')[0], op = (m.gen || '').split('.')[1];
      const cols = E ? E.attrs.filter(a => !a.isStatic && !(a.isId || a.name === 'id') && (SIMPLE.has(a.type) || enumNames.has(a.type))) : [];
      const setter = a => {
        const t = a.type;
        if (enumNames.has(t)) return ['setString', `.${getterName(a)}.name()`];
        const map = { String: 'setString', int: 'setInt', Integer: 'setInt', long: 'setLong', Long: 'setLong', double: 'setDouble', Double: 'setDouble', float: 'setFloat', Float: 'setFloat', boolean: 'setBoolean', Boolean: 'setBoolean', BigDecimal: 'setBigDecimal' };
        return [map[t] || 'setObject', `.${getterName(a)}()`];
      };
      const rsGet = a => {
        const t = a.type, col = snake(a.name);
        if (enumNames.has(t)) return `${t}.valueOf(rs.getString("${col}"))`;
        const map = { String: 'getString', int: 'getInt', Integer: 'getInt', long: 'getLong', Long: 'getLong', double: 'getDouble', Double: 'getDouble', float: 'getFloat', Float: 'getFloat', boolean: 'getBoolean', Boolean: 'getBoolean', BigDecimal: 'getBigDecimal' };
        return map[t] ? `rs.${map[t]}("${col}")` : `rs.getObject("${col}", ${t}.class)`;
      };
      const tryPs = (sql, inner, errMsg, after = '') =>
        `String sql = "${sql}";\ntry (Connection con = ConnectionFactory.getConnection();\n     PreparedStatement ps = con.prepareStatement(sql)) {\n${ind(inner)}\n} catch (SQLException e) {\n    throw new RuntimeException("${errMsg}", e);\n}${after}`;
      const listField = (c.attrs.find(a => /^List</.test(a.type || '')) || {}).name || 'itens';
      const dep = role => (fields.find(f => f.dep && f.name === role) || fields.find(f => f.dep));
      if (kind === 'jdbc') {
        if (op === 'salvar') return tryPs(`INSERT INTO ${table} (${cols.map(a => snake(a.name)).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          cols.map((a, i) => { const [st, g] = setter(a); return `ps.${st}(${i + 1}, ${v}${g});`; }).concat('ps.executeUpdate();').join('\n'), `Erro ao salvar ${n}`);
        if (op === 'atualizar') return tryPs(`UPDATE ${table} SET ${cols.map(a => snake(a.name) + ' = ?').join(', ')} WHERE id = ?`,
          cols.map((a, i) => { const [st, g] = setter(a); return `ps.${st}(${i + 1}, ${v}${g});`; }).concat(`ps.setLong(${cols.length + 1}, ${v}.getId());`, 'ps.executeUpdate();').join('\n'), `Erro ao atualizar ${n}`);
        if (op === 'excluir') return tryPs(`DELETE FROM ${table} WHERE id = ?`, 'ps.setLong(1, id);\nps.executeUpdate();', `Erro ao excluir ${n}`);
        if (op === 'buscarPorId') return tryPs(`SELECT * FROM ${table} WHERE id = ?`, 'ps.setLong(1, id);\ntry (ResultSet rs = ps.executeQuery()) {\n    if (rs.next()) {\n        return mapear(rs);\n    }\n}', `Erro ao buscar ${n}`, '\nreturn null;');
        if (op === 'listarTodos') return `List<${n}> lista = new ArrayList<>();\n` + tryPs(`SELECT * FROM ${table}`, 'try (ResultSet rs = ps.executeQuery()) {\n    while (rs.next()) {\n        lista.add(mapear(rs));\n    }\n}', `Erro ao listar ${n}`, '\nreturn lista;');
      }
      if (kind === 'jpa') {
        if (op === 'salvar') return `em.persist(${v});`;
        if (op === 'atualizar') return `em.merge(${v});`;
        if (op === 'excluir') return `${n} obj = em.find(${n}.class, id);\nif (obj != null) {\n    em.remove(obj);\n}`;
        if (op === 'buscarPorId') return `return em.find(${n}.class, id);`;
        if (op === 'listarTodos') return `return em.createQuery("SELECT e FROM ${n} e", ${n}.class).getResultList();`;
      }
      if (kind === 'mem') {
        if (op === 'salvar') return `if (${v}.getId() == null) {\n    ${v}.setId(++sequencia);\n}\n${listField}.removeIf(x -> x.getId().equals(${v}.getId()));\n${listField}.add(${v});`;
        if (op === 'atualizar') return `salvar(${v});`;
        if (op === 'excluir') return `${listField}.removeIf(x -> x.getId().equals(id));`;
        if (op === 'buscarPorId') return `return ${listField}.stream().filter(x -> x.getId().equals(id)).findFirst().orElse(null);`;
        if (op === 'listarTodos') return `return new ArrayList<>(${listField});`;
      }
      // API de quem está "abaixo" (service ou repositório)
      const api = (f, o, x) => {
        if (!f) return null;
        const t = f.other, svc = (t.stereotype || '') === 'service';
        if (svc) return { salvar: `return ${f.name}.salvar(${x});`, buscar: `return ${f.name}.buscarPorId(id);`, listar: `return ${f.name}.listarTodos();`, excluir: `${f.name}.excluir(id);` }[o];
        if (springData) return { salvar: `return ${f.name}.save(${x});`, buscar: `return ${f.name}.findById(id).orElse(null);`, listar: `return ${f.name}.findAll();`, excluir: `${f.name}.deleteById(id);` }[o];
        return {
          salvar: `if (${x}.getId() == null) {\n    ${f.name}.salvar(${x});\n} else {\n    ${f.name}.atualizar(${x});\n}\nreturn ${x};`,
          buscar: `return ${f.name}.buscarPorId(id);`, listar: `return ${f.name}.listarTodos();`, excluir: `${f.name}.excluir(id);`
        }[o];
      };
      if (kind === 'svc') {
        const f = dep('repository');
        const o = { salvar: 'salvar', buscarPorId: 'buscar', listarTodos: 'listar', excluir: 'excluir' }[op];
        const b = api(f, o, v);
        if (b) return (op === 'salvar' ? '// TODO: validar regras de negócio antes de salvar\n' : '') + b;
      }
      if (kind === 'ctl') {
        const f = dep('service') || dep('repository');
        if (op === 'listar') return api(f, 'listar', v);
        if (op === 'buscar') return api(f, 'buscar', v);
        if (op === 'criar') return api(f, 'salvar', v);
        if (op === 'atualizar') { const b = api(f, 'salvar', v); return b ? `${v}.setId(id);\n${b}` : null; }
        if (op === 'excluir') return api(f, 'excluir', v);
      }
      if (kind === 'view') {
        const ctl = (fields.find(f => f.dep) || {}).name || 'controller';
        if (op === 'console') return [
          'int opcao;', 'do {',
          `    System.out.println("=== ${n} ===");`, '    System.out.println("1 - Listar");', '    System.out.println("2 - Cadastrar");',
          '    System.out.println("3 - Excluir");', '    System.out.println("0 - Voltar");', '    opcao = Teclado.lerInteiro("Opção: ");',
          '    switch (opcao) {', `        case 1: ${ctl}.listar().forEach(System.out::println); break;`,
          '        case 2:', `            ${n} ${v} = new ${n}();`, '            // TODO: ler os dados com Teclado.lerTexto("...") e preencher o objeto',
          `            ${ctl}.criar(${v});`, '            break;', '        case 3:',
          `            ${ctl}.excluir((long) Teclado.lerInteiro("Id: "));`, '            break;', '        default: break;', '    }', '} while (opcao != 0);'
        ].join('\n');
        if (op === 'swing') return `setTitle("${n}");\nsetSize(640, 480);\nsetDefaultCloseOperation(JFrame.DISPOSE_ON_CLOSE);\nsetLocationRelativeTo(null);\n// TODO: adicionar componentes (JTable, JTextField, JButton...) e usar ${ctl}`;
        if (op === 'fx') return `stage.setTitle("${n}");\nstage.setScene(new Scene(new VBox(10), 640, 480));\n// TODO: montar a tela e usar ${ctl}\nstage.show();`;
        if (op === 'servlet') return `req.setAttribute("${U.pluralPt(v)}", ${ctl}.listar());\nreq.getRequestDispatcher("/WEB-INF/views/${v}.jsp").forward(req, resp);`;
      }
      return null;
    }

    function genClass(c) {
      const pkg = pkgOf(c);
      const L = [];
      const kindWord = c.kind === 'interface' ? 'interface' : c.kind === 'enum' ? 'enum' : 'class';
      const abstract = c.kind === 'abstract' || c.abstract;
      if (c.desc) L.push('/**', ...c.desc.split('\n').map(x => ' * ' + x), ' */');
      // anotações da classe
      const ann = (c.annotations || '').split('\n').map(x => x.trim()).filter(Boolean);
      if (jpa && isEntity(c)) {
        if (!ann.some(a => /^@Entity/.test(a))) ann.unshift('@Entity');
        const hasSub = rels.some(r => r.type === 'inheritance' && r.to === c.id && isEntity(byId(r.from)));
        const sup = superOf(c);
        if (hasSub && !(sup && isEntity(sup)) && !ann.some(a => /^@Inheritance/.test(a))) ann.push('@Inheritance(strategy = InheritanceType.JOINED)');
      }
      if (spring && c.tech && c.kind === 'class' && ['dao', 'repository'].includes(c.stereotype) && !ann.length) ann.push('@Repository');
      L.push(...ann);
      // declaração
      const supers = rels.filter(r => r.type === 'inheritance' && r.from === c.id).map(r => byId(r.to)).filter(Boolean);
      const impls = rels.filter(r => r.type === 'realization' && r.from === c.id).map(r => byId(r.to)).filter(Boolean);
      let decl = '';
      if (c.superDecl && c.superDecl.trim()) {
        decl = ' ' + c.superDecl.trim();
        if (impls.length && !/implements/.test(decl) && c.kind !== 'interface') decl += ' implements ' + impls.map(x => x.name).join(', ');
      } else if (c.kind === 'interface') decl = supers.length ? ' extends ' + supers.map(x => x.name).join(', ') : '';
      else {
        if (supers.length) decl = ' extends ' + supers[0].name;
        if (impls.length) decl += ' implements ' + impls.map(x => x.name).join(', ');
      }
      L.push(`public ${abstract && kindWord === 'class' ? 'abstract ' : ''}${kindWord} ${bare(c.name)}${decl} {`);
      const B = [];
      if (c.kind === 'enum') {
        const lits = c.attrs.map(a => U.strip(a.name).replace(/\W+/g, '_').toUpperCase()).filter(Boolean);
        B.push((lits.join(',\n') || 'VALOR') + ';');
      }
      const fields = c.kind === 'enum' ? [] : relFields(c);
      // atributos
      if (c.kind !== 'enum') {
        c.attrs.forEach(a => {
          const t = a.type || 'String';
          const an = (a.annot || '').split('\n').map(x => x.trim()).filter(Boolean);
          if (jpa && isEntity(c) && (a.isId || a.name === 'id')) an.push('@Id', '@GeneratedValue(strategy = GenerationType.IDENTITY)');
          if (jpa && isEntity(c) && enumNames.has(t)) an.push('@Enumerated(EnumType.STRING)');
          if (c.kind === 'interface') { B.push(`${t} ${a.name} = ${a.init || defaultValue(t)};`); return; }
          const mods = [VIS[a.vis] !== undefined ? VIS[a.vis] : 'private', a.isStatic ? 'static' : '', a.isFinal ? 'final' : ''].filter(Boolean).join(' ');
          B.push(...an, `${mods ? mods + ' ' : ''}${t} ${a.name}${a.init ? ' = ' + a.init : ''};`);
        });
        fields.forEach(f => {
          if (f.dep) B.push(`private ${c.noCtor ? '' : 'final '}${f.type} ${f.name};${c.noCtor ? ' // TODO: obter a instância' : ''}`);
          else B.push(...f.annots, `private ${f.type} ${f.name}${f.init ? ' = ' + f.init : ''};`);
        });
      }
      const instAttrs = c.attrs.filter(a => !a.isStatic);
      const isPlainClass = c.kind === 'class' || c.kind === 'abstract';
      // construtores
      if (isPlainClass && !c.tech && s.constructors) {
        B.push('', `public ${c.name}() {`, '}');
        const ctorAttrs = instAttrs.filter(a => !(a.isId || a.name === 'id') && !a.isFinal);
        if (ctorAttrs.length) {
          B.push('', `public ${c.name}(${ctorAttrs.map(a => `${a.type || 'String'} ${a.name}`).join(', ')}) {`,
            ...ctorAttrs.map(a => `    this.${a.name} = ${a.name};`), '}');
        }
      } else if (isPlainClass && c.tech && !c.noCtor) {
        const deps = fields.filter(f => f.dep);
        if (deps.length) B.push('', `public ${c.name}(${deps.map(f => `${f.type} ${f.name}`).join(', ')}) {`, ...deps.map(f => `    this.${f.name} = ${f.name};`), '}');
      }
      // métodos
      c.methods.forEach(m => {
        let params = parseParams(m.params);
        const mAnn = (m.annot || '').split('\n').map(x => x.trim()).filter(Boolean);
        let jp = params.map(p => `${p.type} ${p.name}`);
        if (spring && rest && (m.gen || '').startsWith('ctl.')) {
          const op = m.gen.split('.')[1];
          mAnn.push({ listar: '@GetMapping', buscar: '@GetMapping("/{id}")', criar: '@PostMapping', atualizar: '@PutMapping("/{id}")', excluir: '@DeleteMapping("/{id}")' }[op]);
          jp = params.map(p => (p.name === 'id' ? '@PathVariable ' : (SIMPLE.has(p.type) ? '' : '@RequestBody ')) + `${p.type} ${p.name}`);
        }
        if (m.gen === 'view.servlet') mAnn.push('@Override');
        const ret = m.ret || 'void';
        const thr = m.throws ? ` throws ${m.throws}` : '';
        B.push('');
        if (m.desc) B.push('/** ' + m.desc + ' */');
        B.push(...mAnn);
        if (c.kind === 'interface') { B.push(`${m.isStatic ? 'static ' : ''}${ret} ${m.name}(${jp.join(', ')})${thr};`); return; }
        const vis = VIS[m.vis] !== undefined ? VIS[m.vis] : 'public';
        const mods = [vis, m.isStatic ? 'static' : '', m.isAbstract ? 'abstract' : ''].filter(Boolean).join(' ');
        const head = `${mods ? mods + ' ' : ''}${ret} ${m.name}(${jp.join(', ')})${thr}`;
        if (m.isAbstract) { B.push(head + ';'); return; }
        const body = m.body || genBody(m, c, fields) || (ret === 'void' ? '// TODO: implementar' : `// TODO: implementar\nreturn ${defaultValue(ret)};`);
        B.push(head + ' {', ind(body), '}');
      });
      if (c.methods.some(m => (m.gen || '').startsWith('jdbc.'))) {
        const E = byId(c.forEntity);
        if (E) {
          const v = U.lowerFirst(E.name);
          const cols = E.attrs.filter(a => !a.isStatic && (SIMPLE.has(a.type) || enumNames.has(a.type)));
          const rsGet = a => {
            const col = snake(a.name), t = a.type;
            if (a.isId || a.name === 'id') return `rs.getLong("id")`;
            if (enumNames.has(t)) return `${t}.valueOf(rs.getString("${col}"))`;
            const map = { String: 'getString', int: 'getInt', Integer: 'getInt', long: 'getLong', Long: 'getLong', double: 'getDouble', Double: 'getDouble', float: 'getFloat', Float: 'getFloat', boolean: 'getBoolean', Boolean: 'getBoolean', BigDecimal: 'getBigDecimal' };
            return map[t] ? `rs.${map[t]}("${col}")` : `rs.getObject("${col}", ${t}.class)`;
          };
          const hasId = cols.some(a => a.isId || a.name === 'id');
          B.push('', `private ${E.name} mapear(ResultSet rs) throws SQLException {`, `    ${E.name} ${v} = new ${E.name}();`,
            ...(hasId ? [] : [`    ${v}.setId(rs.getLong("id"));`]),
            ...cols.map(a => `    ${v}.set${U.cap(a.name)}(${rsGet(a)});`), `    return ${v};`, '}');
        }
      }
      // getters e setters
      if (isPlainClass && !c.tech && s.getset) {
        const names = new Set(c.methods.map(m => m.name));
        const all = instAttrs.map(a => ({ name: a.name, type: a.type || 'String' })).concat(fields.map(f => ({ name: f.name, type: f.type })));
        all.forEach(a => {
          const g = getterName(a), st = 'set' + U.cap(a.name);
          if (!names.has(g)) B.push('', `public ${a.type} ${g}() {`, `    return ${a.name};`, '}');
          if (!names.has(st)) B.push('', `public void ${st}(${a.type} ${a.name}) {`, `    this.${a.name} = ${a.name};`, '}');
        });
      }
      if (isPlainClass && !c.tech && s.toString && instAttrs.length) {
        B.push('', '@Override', 'public String toString() {',
          `    return "${c.name}{" +`, ...instAttrs.map((a, i) => `            "${i ? ', ' : ''}${a.name}=" + ${a.name} +`), `            "}";`, '}');
      }
      // remove linha em branco inicial
      while (B.length && B[0] === '') B.shift();
      L.push(ind(B.join('\n')), '}');
      const body = L.join('\n');
      const imports = collectImports(body, c, pkg);
      return `package ${pkg};\n\n${imports.length ? imports.map(i => `import ${i};`).join('\n') + '\n\n' : ''}${body}\n`;
    }

    function collectImports(body, c, pkg) {
      const imps = new Set();
      const code = body.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/gm, '');
      for (const [k, v] of Object.entries(IMPORTS)) if (new RegExp('\\b' + k + '\\b').test(code)) imps.add(v);
      (code.match(/@\w+/g) || []).forEach(a => { const v = ANNOT[a.slice(1)]; if (v) imps.add(v); });
      if (/\b(CascadeType|GenerationType|InheritanceType|EnumType)\b/.test(code)) imps.add(JPA);
      if (/\bTeclado\b/.test(code) && tecladoPkg !== pkg) imps.add(tecladoPkg + '.Teclado');
      projectClasses.forEach(p => {
        const nm = bare(p.name);
        if (p.id === c.id) return;
        const pp = pkgOf(p);
        if (pp !== pkg && new RegExp('\\b' + nm + '\\b').test(code)) imps.add(pp + '.' + nm);
      });
      if (imps.has(JPA)) [...imps].forEach(i => { if (i !== JPA && i.startsWith('jakarta.persistence.')) imps.delete(i); });
      return [...imps].sort();
    }

    /* classe principal com a "injeção" manual das dependências */
    function mainFile() {
      const pkg = s.basePackage;
      if (spring) {
        return `package ${pkg};\n\nimport org.springframework.boot.SpringApplication;\nimport org.springframework.boot.autoconfigure.SpringBootApplication;\n\n@SpringBootApplication\npublic class Aplicacao {\n\n    public static void main(String[] args) {\n        SpringApplication.run(Aplicacao.class, args);\n    }\n}\n`;
      }
      if (s.ui === 'Web (Servlet/JSP)') return null;
      const build = (c, depth) => {
        if (!c || depth > 8) return 'null';
        let impl = c;
        if (c.kind === 'interface') {
          const r = rels.find(x => x.type === 'realization' && x.to === c.id);
          impl = r ? byId(r.from) : null;
          if (!impl) return `null /* TODO: implementação de ${bare(c.name)} */`;
        }
        if (impl.noCtor) return `new ${impl.name}()`;
        const deps = relFields(impl).filter(f => f.dep);
        return `new ${impl.name}(${deps.map(f => build(f.other, depth + 1)).join(', ')})`;
      };
      let tops = projectClasses.filter(c => c.tech && c.stereotype === 'boundary');
      if (!tops.length) tops = projectClasses.filter(c => c.tech && c.stereotype === 'controller');
      const body = [];
      let header = 'public class Aplicacao {';
      if (s.ui === 'JavaFX' && tops.length && tops[0].stereotype === 'boundary') {
        header = 'public class Aplicacao extends Application {';
        body.push('@Override', 'public void start(Stage stage) {', `    ${build(tops[0], 0)}.mostrar(stage);`, '}', '',
          'public static void main(String[] args) {', '    launch(args);', '}');
      } else {
        body.push('public static void main(String[] args) {');
        if (!tops.length) body.push('    // TODO: ponto de entrada da aplicação');
        tops.forEach(t => body.push(`    ${t.name} ${U.lowerFirst(t.name)} = ${build(t, 0)};`));
        if (s.ui === 'Console' && tops.length && tops[0].stereotype === 'boundary') {
          body.push('', '    int opcao;', '    do {', '        System.out.println("=== MENU PRINCIPAL ===");',
            ...tops.map((t, i) => `        System.out.println("${i + 1} - ${t.forEntity && byId(t.forEntity) ? byId(t.forEntity).name : t.name}");`),
            '        System.out.println("0 - Sair");', '        opcao = Teclado.lerInteiro("Opção: ");', '        switch (opcao) {',
            ...tops.map((t, i) => `            case ${i + 1}: ${U.lowerFirst(t.name)}.exibirMenu(); break;`), '            default: break;', '        }', '    } while (opcao != 0);');
        } else if (s.ui === 'Swing' && tops.length && tops[0].stereotype === 'boundary') {
          const t = tops[0], v = U.lowerFirst(t.name);
          body.push('', '    SwingUtilities.invokeLater(() -> {', `        ${v}.inicializarComponentes();`, `        ${v}.setVisible(true);`, '    });');
        }
        body.push('}');
      }
      const txt = `${header}\n\n${ind(body.join('\n'))}\n}`;
      const imports = collectImports(txt, { id: '__main__' }, pkg);
      return `package ${pkg};\n\n${imports.length ? imports.map(i => `import ${i};`).join('\n') + '\n\n' : ''}${txt}\n`;
    }

    function pom() {
      const parts = s.basePackage.split('.');
      const groupId = parts.length > 1 ? parts.slice(0, -1).join('.') : s.basePackage;
      const artifact = U.slug(docName || parts[parts.length - 1] || 'sistema');
      const javaV = spring ? String(Math.max(17, +s.javaVersion)) : s.javaVersion;
      const dep = (g, a, v, scope) => `        <dependency>\n            <groupId>${g}</groupId>\n            <artifactId>${a}</artifactId>${v ? `\n            <version>${v}</version>` : ''}${scope ? `\n            <scope>${scope}</scope>` : ''}\n        </dependency>`;
      const deps = [];
      const war = s.ui === 'Web (Servlet/JSP)';
      if (spring) {
        deps.push(dep('org.springframework.boot', 'spring-boot-starter-web'));
        if (jpa) { deps.push(dep('org.springframework.boot', 'spring-boot-starter-data-jpa')); deps.push(dep('com.h2database', 'h2', '', 'runtime')); }
        if (s.persistence === 'JDBC (DAO)') deps.push(dep('com.mysql', 'mysql-connector-j', '', 'runtime'));
      } else {
        if (s.persistence === 'JPA (Jakarta/Hibernate)') { deps.push(dep('org.hibernate.orm', 'hibernate-core', '6.5.2.Final')); deps.push(dep('com.h2database', 'h2', '2.2.224')); }
        if (s.persistence === 'JDBC (DAO)') deps.push(dep('com.mysql', 'mysql-connector-j', '8.4.0'));
        if (s.ui === 'JavaFX') deps.push(dep('org.openjfx', 'javafx-controls', '21.0.4'));
        if (war) deps.push(dep('jakarta.servlet', 'jakarta.servlet-api', '6.0.0', 'provided'));
      }
      const parent = spring ? `\n    <parent>\n        <groupId>org.springframework.boot</groupId>\n        <artifactId>spring-boot-starter-parent</artifactId>\n        <version>3.3.5</version>\n        <relativePath/>\n    </parent>\n` : '';
      const props = spring ? `        <java.version>${javaV}</java.version>` : `        <maven.compiler.release>${javaV === '8' ? '8' : javaV}</maven.compiler.release>\n        <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>`;
      const build = spring ? `\n    <build>\n        <plugins>\n            <plugin>\n                <groupId>org.springframework.boot</groupId>\n                <artifactId>spring-boot-maven-plugin</artifactId>\n            </plugin>\n        </plugins>\n    </build>\n` : '';
      return `<?xml version="1.0" encoding="UTF-8"?>\n<project xmlns="http://maven.apache.org/POM/4.0.0"\n         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"\n         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">\n    <modelVersion>4.0.0</modelVersion>\n${parent}\n    <groupId>${groupId}</groupId>\n    <artifactId>${artifact}</artifactId>\n    <version>0.0.1-SNAPSHOT</version>${war ? '\n    <packaging>war</packaging>' : ''}\n\n    <properties>\n${props}\n    </properties>\n\n    <dependencies>\n${deps.join('\n')}\n    </dependencies>\n${build}</project>\n`;
    }

    const files = [];
    if (s.ui === 'Console' && projectClasses.some(c => c.methods.some(m => m.gen === 'view.console'))) {
      files.push({ path: `src/main/java/${tecladoPkg.replace(/\./g, '/')}/Teclado.java`, content: `package ${tecladoPkg};\n\nimport java.util.Scanner;\n\n/** Entrada única do console (um só Scanner para toda a aplicação). */\npublic final class Teclado {\n    private static final Scanner ENTRADA = new Scanner(System.in);\n\n    private Teclado() {\n    }\n\n    public static String lerTexto(String rotulo) {\n        System.out.print(rotulo);\n        return ENTRADA.hasNextLine() ? ENTRADA.nextLine().trim() : "";\n    }\n\n    public static int lerInteiro(String rotulo) {\n        while (true) {\n            String s = lerTexto(rotulo);\n            if (s.isEmpty() && !ENTRADA.hasNextLine()) {\n                return 0;\n            }\n            try {\n                return Integer.parseInt(s);\n            } catch (NumberFormatException e) {\n                System.out.println("Valor inválido.");\n            }\n        }\n    }\n}\n` });
    }
    projectClasses.forEach(c => {
      files.push({ path: `src/main/java/${pkgOf(c).replace(/\./g, '/')}/${bare(c.name)}.java`, content: genClass(c) });
    });
    const main = mainFile();
    if (main) files.push({ path: `src/main/java/${s.basePackage.replace(/\./g, '/')}/Aplicacao.java`, content: main });
    files.push({ path: 'pom.xml', content: pom() });
    return files;
  }

  return { generate, parseParams };
})();
