'use strict';
/*
 * Análise heurística de requisitos em português.
 * Identifica substantivos (candidatos a classe/atributo), verbos (candidatos a método)
 * e padrões de relacionamento (possui, é composto de, é um, faz parte de...).
 * Não usa serviços externos: tudo roda no navegador.
 */
const NLP = (() => {
  const Uu = (typeof U !== 'undefined') ? U : require('./util.js');
  const strip = Uu.strip;
  const set = s => new Set(s.trim().split(/\s+/));

  const DET_SING = set(`o a um uma cada todo toda seu sua este esta esse essa aquele aquela qualquer nenhum nenhuma
    algum alguma outro outra mesmo mesma determinado determinada respectivo respectiva novo nova referido referida unico unica`);
  const DET_PLUR = set(`os as uns umas todos todas seus suas estes estas esses essas aqueles aquelas quaisquer alguns algumas
    varios varias diversos diversas muitos muitas outros outras mesmos mesmas determinados determinadas respectivos respectivas
    novos novas dois duas tres quatro cinco seis sete oito nove dez demais tais`);
  const CONTR = {
    do: 'de', da: 'de', dos: 'de', das: 'de', deste: 'de', desta: 'de', destes: 'de', destas: 'de', desse: 'de', dessa: 'de',
    desses: 'de', dessas: 'de', daquele: 'de', daquela: 'de', daqueles: 'de', daquelas: 'de', dum: 'de', duma: 'de',
    no: 'em', na: 'em', nos: 'em', nas: 'em', neste: 'em', nesta: 'em', nesse: 'em', nessa: 'em', num: 'em', numa: 'em',
    ao: 'a', aos: 'a', pelo: 'por', pela: 'por', pelos: 'por', pelas: 'por'
  };
  const CONTR_PLUR = set('dos das nos nas aos pelos pelas destes destas desses dessas daqueles daquelas');
  const PREP = set('de em para por com sem sob sobre entre ate apos contra desde perante conforme mediante durante');
  const CONJ = set(`ou mas porem contudo todavia entretanto portanto pois porque se quando onde como enquanto caso embora nem
    quanto qual quais cujo cuja cujos cujas assim ja logo`);
  const PRON = set('ele ela eles elas isso isto aquilo lhe lhes me te vos si mim ti voce voces eu tu ninguem alguem tudo nada algo quem proprio propria proprios proprias');
  const ADV = set(`nao sim mais menos muito muita pouco apenas somente so ainda sempre nunca jamais tambem bem mal aqui ali la entao
    depois antes agora hoje amanha ontem inclusive exceto automaticamente previamente posteriormente obrigatoriamente
    necessariamente diariamente mensalmente anualmente semanalmente imediatamente etc ex exemplo existe existem ha havera devidamente`);
  const BE_L = set('é são será serão foi foram era eram está estão estará estarão ser estar seja sejam fica ficam ficará estiver estiverem sendo');
  const AUX = set(`deve devem devera deverao deveria deveriam pode podem podera poderao poderia poderiam precisa precisam precisara
    necessita necessitam ira irao vai vao deseja desejam quer querem consegue conseguem costuma costumam pretende pretendem gostaria gostariam`);
  const ENABLE = set('permitir permite permitem permitira possibilitar possibilita possibilitam possibilitara oferecer oferece disponibilizar disponibiliza garantir garante viabilizar viabiliza');
  const HAS = set('possui possuem possuira possuirao possuir tem tera terao ter contem conter contera conterao inclui incluem agrupa agrupam reune reunem abrange abrangem engloba englobam');
  const COMPOSE_W = set('composto composta compostos compostas formado formada formados formadas constituido constituida constituidos constituidas dividido dividida divididos divididas');
  const IDENT_W = set('identificado identificada identificados identificadas caracterizado caracterizada caracterizados caracterizadas descrito descrita descritos descritas definido definida definidos definidas');
  const CLASSIF_W = set('classificado classificada classificados classificadas');
  const PARTOF_V = set('pertence pertencem pertencera pertencer');
  const ISA_V = set('herda herdam herdar');
  const COMPOE_V = set('compoe compoem compor');
  const TYPES = set('tipo tipos categoria categorias especie especies modalidade modalidades');
  const CONTAINER = set('lista listas conjunto conjuntos grupo grupos colecao colecoes serie series relacao relacoes');
  const NOMINAL = {
    cadastro: 'cadastrar', cadastramento: 'cadastrar', registro: 'registrar', emissao: 'emitir', alteracao: 'alterar',
    exclusao: 'excluir', inclusao: 'incluir', listagem: 'listar', impressao: 'imprimir', geracao: 'gerar', atualizacao: 'atualizar',
    remocao: 'remover', pesquisa: 'pesquisar', busca: 'buscar', manutencao: 'manter', controle: 'controlar',
    gerenciamento: 'gerenciar', gestao: 'gerenciar', calculo: 'calcular', validacao: 'validar', verificacao: 'verificar',
    aprovacao: 'aprovar', cancelamento: 'cancelar', agendamento: 'agendar', acompanhamento: 'acompanhar',
    monitoramento: 'monitorar', envio: 'enviar', recebimento: 'receber', fechamento: 'fechar', abertura: 'abrir',
    encerramento: 'encerrar', visualizacao: 'visualizar', selecao: 'selecionar', classificacao: 'classificar',
    confirmacao: 'confirmar', autenticacao: 'autenticar', importacao: 'importar', exportacao: 'exportar', distribuicao: 'distribuir'
  };
  const SYSTEM = set('sistema software aplicacao aplicativo app plataforma portal programa ferramenta solucao');
  const GENERIC = set(`informacao dado tela modulo funcionalidade opcao forma vez parte momento caso processo base banco operacao
    acao possibilidade necessidade objetivo requisito maneira modo inicio fim final meio tempo campo botao menu janela formulario
    regra restricao condicao lista conjunto grupo colecao relacao tipo categoria coisa`);
  const ATTR_LEX = set(`nome sobrenome apelido data hora horario dia mes ano idade nascimento codigo cod id identificador numero
    cpf cnpj rg cep telefone celular fone fax email endereco logradouro rua bairro cidade uf estado pais complemento senha login
    valor preco custo total subtotal saldo salario quantidade qtd qtde descricao titulo status situacao sexo genero cor peso altura
    largura comprimento tamanho capacidade volume percentual porcentagem taxa juros desconto multa limite prazo validade vencimento
    emissao duracao observacao comentario foto imagem isbn edicao versao placa chassi renavam profissao nacionalidade naturalidade
    escolaridade credito debito latitude longitude url site pontuacao media frequencia turno ramal sigla marca modelo`);
  const NONVERB = set('lugar celular particular titular exemplar militar familiar auxiliar similar escolar singular regular popular mulher colher talher poder dever prazer bar mar lar par altar jantar radar hangar elixir');

  const VERB_INF = `cadastrar registrar emitir calcular consultar alterar excluir incluir listar imprimir gerar realizar efetuar fazer
    vender comprar pagar receber enviar solicitar aprovar reprovar cancelar reservar agendar matricular avaliar atualizar
    verificar validar autenticar acessar controlar gerenciar manter armazenar buscar pesquisar selecionar escolher informar
    inserir remover adicionar criar abrir fechar encerrar finalizar iniciar confirmar devolver emprestar renovar locar alugar
    contratar demitir admitir transferir depositar sacar faturar entregar despachar notificar avisar comunicar preencher assinar
    anexar publicar visualizar exibir mostrar aplicar conceder atender cobrar classificar associar vincular atribuir designar
    distribuir planejar programar executar produzir fabricar montar estocar requisitar orçar comparar ordenar filtrar
    exportar importar bloquear desbloquear ativar desativar encaminhar responder analisar diagnosticar prescrever tratar internar
    examinar lançar apurar conferir ministrar lecionar cursar frequentar participar inscrever orientar supervisionar coordenar
    administrar operar dirigir transportar embarcar desembarcar hospedar acompanhar monitorar medir pesar abastecer consumir
    fornecer descontar reembolsar estornar parcelar quitar negociar ofertar anunciar divulgar votar homologar arquivar
    digitalizar baixar recusar aceitar rejeitar indicar sugerir recomendar convidar logar acionar disparar processar converter
    retirar trocar substituir reparar consertar revisar inspecionar vistoriar testar instalar configurar apresentar emprestar
    agendar autorizar liberar suspender encomendar registrar calcular imprimir enviar avaliar corrigir aplicar lançar
    conceder solicitar contratar efetivar estimar orçar descrever cadastrar visitar atualizar gravar salvar carregar`.trim().split(/\s+/);

  const VERB_FORM = new Map();   // forma (sem acento) -> infinitivo (com acento)
  function addForms(infAcc) {
    const inf = strip(infAcc);
    const stem = inf.slice(0, -2), end = inf.slice(-2);
    let f = [];
    if (end === 'ar') f = ['a', 'am', 'ou', 'aram', 'ara', 'arao', 'e', 'em', 'ando', 'aria', 'ariam'];
    else if (end === 'er') f = ['e', 'em', 'eu', 'eram', 'era', 'erao', 'a', 'am', 'endo', 'eria'];
    else if (end === 'ir') f = /u$/.test(stem) ? ['i', 'em', 'iu', 'iram', 'ira', 'irao', 'a', 'am', 'indo'] : ['e', 'em', 'iu', 'iram', 'ira', 'irao', 'a', 'am', 'indo', 'iria'];
    VERB_FORM.set(inf, infAcc);
    for (const x of f) if (!VERB_FORM.has(stem + x)) VERB_FORM.set(stem + x, infAcc);
  }
  VERB_INF.forEach(addForms);
  Object.entries({
    faz: 'fazer', fazem: 'fazer', fez: 'fazer', fizeram: 'fazer', fara: 'fazer', farao: 'fazer', faca: 'fazer', facam: 'fazer',
    mantem: 'manter', manteve: 'manter', obtem: 'obter', obter: 'obter', requer: 'requerer', requerem: 'requerer',
    traz: 'trazer', trazem: 'trazer', produz: 'produzir', produzem: 'produzir', conduz: 'conduzir', conduzem: 'conduzir', conduzir: 'conduzir',
    pede: 'pedir', pedem: 'pedir', pedir: 'pedir', segue: 'seguir', seguem: 'seguir', seguir: 'seguir', serve: 'servir', servem: 'servir',
    repoe: 'repor', repoem: 'repor', repor: 'repor', propoe: 'propor', propor: 'propor', dispoe: 'dispor', expoe: 'expor', expor: 'expor',
    ve: 'ver', veem: 'ver', le: 'ler', leem: 'ler', ler: 'ler', ver: 'ver'
  }).forEach(([k, v]) => VERB_FORM.set(k, v));
  const isInf = k => VERB_FORM.has(k) && strip(VERB_FORM.get(k)) === k;

  const ADJ_RE = /(al|ais|ico|ica|icos|icas|ivo|iva|ivos|ivas|ario|aria|arios|arias|ano|ana|anos|anas|ente|entes|ante|antes|oso|osa|osos|osas|vel|veis|eiro|eira|eiros|eiras|ino|ina|inos|inas|orio|oria|orios|orias|ar|ares|il|is|ial|ual)$/;
  const PARTICIPLE_RE = /(ado|ada|ados|adas|ido|ida|idos|idas)$/;
  const NOUN_SUFFIX_RE = /(cao|sao|dade|agem|mento|ismo|ista|or|ora|eiro|eira|ario|aria|encia|ancia|ura|ente|ante)$/;
  const AGENT_RE = /(or|ora|eiro|eira|ista|ente|ante|ario|aria)$/;
  const REQ_ID_RE = /^(rf|rnf|rn|req|us|uc|r)\d+[a-z]?$/;

  const isStop = k => DET_SING.has(k) || DET_PLUR.has(k) || CONTR[k] || PREP.has(k) || CONJ.has(k) || PRON.has(k) ||
    ADV.has(k) || AUX.has(k) || ENABLE.has(k) || HAS.has(k) || k === 'e' || k === 'que';
  const isDetTok = t => t && !t.p && (DET_SING.has(t.k) || DET_PLUR.has(t.k));
  const adjLike = t => t && !t.p && ADJ_RE.test(t.k) && !isStop(t.k) && !VERB_FORM.has(t.k) && !NOMINAL[t.k] && !SYSTEM.has(t.k) && t.k.length > 3;
  const nounLike = t => t && !t.p && !isStop(t.k) && !isInf(t.k) && !/^\d+$/.test(t.k) && !BE_L.has(t.l);

  const INVAR = new Set(['lápis', 'ônibus', 'vírus', 'status', 'campus', 'bônus', 'ônus', 'tênis', 'pires', 'atlas', 'cais', 'gás', 'mês', 'país', 'juros', 'óculos', 'férias', 'parabéns']);
  function singular(w) {
    if (w.length <= 3 || INVAR.has(w)) return w;
    if (w === 'meses') return 'mês';
    if (w === 'países') return 'país';
    if (/(ões|ães)$/.test(w)) return w.slice(0, -3) + 'ão';
    if (/ãos$/.test(w)) return w.slice(0, -1);
    if (/ais$/.test(w)) return w.slice(0, -2) + 'l';
    if (/éis$/.test(w)) return w.slice(0, -3) + 'el';
    if (/óis$/.test(w)) return w.slice(0, -3) + 'ol';
    if (/uis$/.test(w)) return w.slice(0, -2) + 'l';
    if (/ns$/.test(w)) return w.slice(0, -2) + 'm';
    if (/[rz]es$/.test(w) && w.length > 4) return w.slice(0, -2);
    if (/[áéíóúâêô]s$/.test(w) || /us$/.test(w)) return w;
    if (/s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function guessInf(k) {
    if (/am$/.test(k)) return k.slice(0, -2) + 'ar';
    if (/em$/.test(k)) return k.slice(0, -2) + 'er';
    if (/ou$/.test(k)) return k.slice(0, -2) + 'ar';
    if (/eu$/.test(k)) return k.slice(0, -2) + 'er';
    if (/iu$/.test(k)) return k.slice(0, -2) + 'ir';
    if (/a$/.test(k)) return k + 'r';
    if (/e$/.test(k)) return k.slice(0, -1) + 'er';
    return k;
  }

  /* ---------- Tokenização ---------- */
  function tokenize(text) {
    // quebras de linha só separam frases quando a linha seguinte começa como um novo item
    const t = text.replace(/\r/g, ' ').replace(/\n(?!\s*(?:[-•*–]|\d+[.)]|[A-ZÀ-Ý]))/g, ' ');
    const re = /[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:-[A-Za-zÀ-ÖØ-öø-ÿ0-9]+)*|[,:]|[.;!?]+|\n/g;
    const sents = [];
    let cur = [], m;
    while ((m = re.exec(t))) {
      const w = m[0];
      if (/^[.;!?\n]/.test(w)) { if (cur.length) sents.push(cur); cur = []; continue; }
      if (w === ',' || w === ':') { cur.push({ p: w, s: m.index, e: m.index + 1 }); continue; }
      const l = w.toLowerCase();
      const k = strip(l);
      if (REQ_ID_RE.test(k)) continue;
      cur.push({ w, l, k, s: m.index, e: m.index + w.length, cap: /^[A-ZÀ-Ý]/.test(w), first: cur.length === 0 });
    }
    if (cur.length) sents.push(cur);
    return sents;
  }

  function quantPhrase(toks, i) {
    const k0 = toks[i] && toks[i].k, k1 = toks[i + 1] && toks[i + 1].k, k2 = toks[i + 2] && toks[i + 2].k;
    const MANY = ['mais', 'varios', 'varias', 'muitos', 'muitas'];
    if ((k0 === 'um' || k0 === 'uma') && k1 === 'ou' && MANY.includes(k2)) return { quant: '1..*', len: 3, plural: true };
    if (['zero', 'nenhum', 'nenhuma'].includes(k0) && k1 === 'ou' && MANY.includes(k2)) return { quant: '0..*', len: 3, plural: true };
    if (['zero', 'nenhum', 'nenhuma'].includes(k0) && k1 === 'ou' && (k2 === 'um' || k2 === 'uma')) return { quant: '0..1', len: 3 };
    if ((k0 === 'pelo' || k0 === 'ao') && k1 === 'menos' && (k2 === 'um' || k2 === 'uma')) return { quant: '1..*', len: 3, plural: true };
    if (k0 === 'no' && k1 === 'maximo' && (k2 === 'um' || k2 === 'uma')) return { quant: '0..1', len: 3 };
    if (['apenas', 'somente', 'exatamente', 'so'].includes(k0) && (k1 === 'um' || k1 === 'uma')) return { quant: '1', len: 2 };
    if (['varios', 'varias', 'diversos', 'diversas', 'muitos', 'muitas'].includes(k0)) return { quant: '*', len: 1, plural: true };
    if (k0 && /^\d+$/.test(k0) && toks[i + 1] && !toks[i + 1].p) return { quant: +k0 > 1 ? '*' : '1', len: 1, plural: +k0 > 1 };
    return null;
  }

  function mkNP(toks, detPlural, quant) {
    const words = toks.map(t => (t.k === 'e-mail' ? 'email' : t.l));
    const sing = words.map(w => (w === 'de' ? 'de' : singular(w)));
    const plural = sing[0] !== words[0] || detPlural === true;
    const key = sing.map(strip).join(' ');
    return {
      toks, words, sing, key, head: strip(sing[0]), plural,
      quant: quant || (plural ? '*' : '1'),
      s: toks[0].s, e: toks[toks.length - 1].e,
      cap: toks[0].cap && !toks[0].first
    };
  }

  /* ---------- Análise de uma frase: produz elementos (NP, V, P, SEP, ...) ---------- */
  function parseSentence(toks, verbSpans) {
    const E = [];
    let i = 0, afterDet = false, pendQuant = null, pendPlural = null;

    function readNP(j) {
      const words = [toks[j]];
      let n = j + 1;
      while (words.length < 3 && adjLike(toks[n]) && !isDetTok(toks[n + 1])) { words.push(toks[n]); n++; }
      let tail = null, deTok = null;
      if (toks[n] && !toks[n].p && toks[n].k === 'de' && nounLike(toks[n + 1])) {
        deTok = toks[n];
        const tw = [toks[n + 1]];
        let m = n + 2;
        while (tw.length < 2 && adjLike(toks[m]) && !isDetTok(toks[m + 1])) { tw.push(toks[m]); m++; }
        tail = tw; n = m;
      }
      return { words, tail, deTok, next: n };
    }

    function pushNP(j) {
      const r = readNP(j);
      const head = strip(singular(r.words[0].l));
      let np;
      if (r.tail && r.words.length === 1 && (NOMINAL[head] || CONTAINER.has(head) || TYPES.has(head))) {
        np = mkNP(r.tail, null, (CONTAINER.has(head) || TYPES.has(head)) ? '*' : null);
        if (NOMINAL[head]) { np.nominal = NOMINAL[head]; np.nomS = r.words[0].s; np.nomE = r.words[0].e; verbSpans.push({ s: r.words[0].s, e: r.words[0].e, inf: NOMINAL[head] }); }
        if (TYPES.has(head)) np.typesOf = true;
      } else {
        const all = r.tail ? [...r.words, r.deTok, ...r.tail] : r.words;
        np = mkNP(all, pendPlural, pendQuant);
        if (r.tail) np.deCompound = true;
        if (!r.tail && r.words.length === 1 && NOMINAL[head]) np.nominalHead = NOMINAL[head];
        // "pessoas físicas ou jurídicas" -> "pessoa jurídica"
        const a = E[E.length - 1], b = E[E.length - 2];
        if (!afterDet && r.words.length === 1 && !r.tail && adjLike(r.words[0]) && a && a.t === 'SEP' && ['e', 'ou', ','].includes(a.v) &&
            b && b.t === 'NP' && b.np.toks.length >= 2 && !b.np.deCompound) {
          const s0 = np.s, e0 = np.e;
          np = mkNP([b.np.toks[0], r.words[0]], b.np.plural, b.np.quant);
          np.s = s0; np.e = e0;
        }
      }
      E.push({ t: 'NP', np });
      afterDet = false; pendQuant = null; pendPlural = null;
      return r.next;
    }

    function handleBe(j) {
      const auxBefore = E.length && E[E.length - 1].t === 'AUX';
      let n = j + 1;
      while (toks[n] && !toks[n].p && ADV.has(toks[n].k)) n++;
      const a = toks[n], b = toks[n + 1];
      const push = (kind, t0) => { E.push({ t: 'V', kind, s: toks[j].s, e: (t0 || toks[j]).e }); };
      if (a && !a.p && COMPOSE_W.has(a.k)) { push('compose', a); return n + 1; }
      if (a && !a.p && IDENT_W.has(a.k)) { push('has', a); return n + 1; }
      if (a && !a.p && CLASSIF_W.has(a.k)) { push('spec', a); return n + 1; }
      if (a && !a.p && a.k === 'parte' && b && (b.k === 'de' || CONTR[b.k] === 'de')) { push('partof', a); return n + 1; }
      if (a && (a.k === 'um' || a.k === 'uma') && b && TYPES.has(b.k) && toks[n + 2] && (toks[n + 2].k === 'de' || CONTR[toks[n + 2].k] === 'de')) { push('isa', b); return n + 3; }
      if (a && !a.p && PARTICIPLE_RE.test(a.k)) { E.push({ t: 'BE' }); return j + 1; }
      if (auxBefore && a && !a.p) { push('spec'); return j + 1; }
      if (a && (a.k === 'um' || a.k === 'uma')) { push('isa'); return j + 1; }
      if ((toks[j].l === 'são') && nounLike(a) && !ADJ_RE.test(a.k)) { push('isa'); return j + 1; }
      E.push({ t: 'BE' });
      return j + 1;
    }

    function verbOf(t) {
      const prev = E[E.length - 1];
      const k = t.k;
      if (VERB_FORM.has(k)) return { inf: VERB_FORM.get(k), lex: true };
      const auxLike = prev && (prev.t === 'AUX' || (prev.t === 'V' && prev.kind === 'enable') ||
        (prev.t === 'P' && ['para', 'de', 'a', 'sem', 'apos', 'ate', 'por'].includes(prev.v)));
      if (auxLike && /(ar|er|ir)$/.test(k) && k.length > 3 && !NONVERB.has(k)) return { inf: t.l, lex: false };
      const next = toks[i + 1];
      if (prev && prev.t === 'NP' && next && (isDetTok(next) || CONTR[next.k]) && !NOUN_SUFFIX_RE.test(k) && !ADJ_RE.test(k) && k.length > 3)
        return { inf: guessInf(t.l), lex: false };
      return null;
    }

    while (i < toks.length) {
      const t = toks[i];
      if (t.p) { E.push({ t: 'SEP', v: t.p }); afterDet = false; i++; continue; }
      const q = quantPhrase(toks, i);
      if (q) { pendQuant = q.quant; pendPlural = !!q.plural; afterDet = true; i += q.len; continue; }
      const k = t.k, l = t.l;
      if (afterDet) {
        if (DET_SING.has(k) || DET_PLUR.has(k)) { if (DET_PLUR.has(k)) pendPlural = true; i++; continue; }
        if (isInf(k)) {
          E.push({ t: 'V', kind: 'action', inf: VERB_FORM.get(k), lex: true, s: t.s, e: t.e, w: l, isInf: true });
          verbSpans.push({ s: t.s, e: t.e, inf: VERB_FORM.get(k) });
          afterDet = false; i++; continue;
        }
        i = pushNP(i); continue;
      }
      if (l === 'e' || k === 'ou') { E.push({ t: 'SEP', v: k }); i++; continue; }
      if (BE_L.has(l)) { i = handleBe(i); continue; }
      if (DET_SING.has(k) || DET_PLUR.has(k)) { afterDet = true; pendPlural = DET_PLUR.has(k); i++; continue; }
      if (CONTR[k]) { E.push({ t: 'P', v: CONTR[k], contr: true }); afterDet = true; pendPlural = CONTR_PLUR.has(k); i++; continue; }
      if (PREP.has(k)) { E.push({ t: 'P', v: k }); i++; continue; }
      if (HAS.has(k)) { E.push({ t: 'V', kind: 'has', s: t.s, e: t.e }); i++; continue; }
      if ((k === 'faz' || k === 'fazem') && toks[i + 1] && toks[i + 1].k === 'parte') { E.push({ t: 'V', kind: 'partof' }); i += 2; continue; }
      if (PARTOF_V.has(k)) { E.push({ t: 'V', kind: 'partof' }); i++; continue; }
      if (ISA_V.has(k)) { E.push({ t: 'V', kind: 'isa' }); i++; continue; }
      if (COMPOE_V.has(k)) { E.push({ t: 'V', kind: 'compoe' }); i++; continue; }
      if (AUX.has(k)) { E.push({ t: 'AUX' }); i++; continue; }
      if (ENABLE.has(k)) { E.push({ t: 'V', kind: 'enable' }); i++; continue; }
      if (k === 'que') { E.push({ t: 'QUE' }); i++; continue; }
      if (CONJ.has(k) || PRON.has(k) || ADV.has(k) || /^\d+$/.test(k) || k.length < 2) { E.push({ t: 'X' }); i++; continue; }
      const v = verbOf(t);
      if (v) {
        E.push({ t: 'V', kind: 'action', inf: v.inf, lex: v.lex, s: t.s, e: t.e, w: l, isInf: strip(v.inf) === k });
        verbSpans.push({ s: t.s, e: t.e, inf: v.inf });
        i++; continue;
      }
      const prev = E[E.length - 1];
      if (PARTICIPLE_RE.test(k) && prev && (prev.t === 'NP' || prev.t === 'BE')) { E.push({ t: 'X' }); i++; continue; }
      i = pushNP(i);
    }
    return E;
  }

  /* NP (do|da) NP  ->  grupo com dono */
  function collapse(E, verbSpans) {
    const out = [];
    for (let i = 0; i < E.length; i++) {
      const e = E[i];
      if (e.t !== 'NP') { out.push(e); continue; }
      let g = { t: 'NPG', np: e.np, owner: null };
      let last = g;
      while (E[i + 1] && E[i + 1].t === 'P' && E[i + 1].v === 'de' && E[i + 2] && E[i + 2].t === 'NP') {
        const og = { t: 'NPG', np: E[i + 2].np, owner: null };
        last.owner = og; last = og; i += 2;
      }
      while (g.np.nominalHead && g.owner) {
        verbSpans.push({ s: g.np.s, e: g.np.e, inf: g.np.nominalHead });
        g = Object.assign({}, g.owner, { nominalVerb: g.np.nominalHead, nomS: g.np.s, nomE: g.np.e });
      }
      if (g.np.nominal) Object.assign(g, { nominalVerb: g.np.nominal, nomS: g.np.nomS, nomE: g.np.nomE });
      out.push(g);
    }
    return out;
  }

  function collectList(E, j) {
    const items = [];
    while (E[j] && E[j].t === 'NPG') {
      items.push(E[j]); j++;
      if (E[j] && E[j].t === 'SEP' && [',', 'e', 'ou'].includes(E[j].v)) {
        let m = j + 1;
        if (E[m] && E[m].t === 'SEP' && (E[m].v === 'e' || E[m].v === 'ou')) m++;
        if (E[m] && E[m].t === 'NPG') { j = m; continue; }
      }
      break;
    }
    return { items, next: j };
  }
  function nextIsVerb(E, j) {
    while (E[j] && (E[j].t === 'AUX' || E[j].t === 'X')) j++;
    return !!(E[j] && (E[j].t === 'V' || E[j].t === 'BE'));
  }

  /* ---------- Análise completa ---------- */
  function analyze(text) {
    const nouns = new Map(), methods = new Map(), rels = new Map();
    const events = [];   // ações do texto (sujeito, verbo, objetos, destinatário): base do DFD
    const verbSpans = [], nounSpans = [];

    const rec = np => {
      let r = nouns.get(np.key);
      if (!r) {
        r = {
          key: np.key, label: np.sing.join(' '), name: Uu.pascal(np.sing.join(' ')), attrName: Uu.camel(np.sing.join(' '), true), head: np.head,
          count: 0, subj: 0, objAct: 0, objSys: 0, hasSubj: 0, ownsCount: 0, owned: {}, ofCount: 0, isa: 0,
          hasItemSing: 0, hasItemPlur: 0, compound: np.sing.filter(w => w !== 'de').length > 1, cap: 0,
          attrLex: ATTR_LEX.has(np.head), generic: GENERIC.has(np.head) || !!NOMINAL[np.head], system: SYSTEM.has(np.head),
          agent: AGENT_RE.test(np.head)
        };
        nouns.set(np.key, r);
      }
      return r;
    };
    const isSys = g => !g || SYSTEM.has(g.np.head);
    const objInfo = o => {
      let last = o;
      while (last.owner) last = last.owner;
      return { key: o.np.key, owner: o.owner && !isSys(o.owner) ? o.owner.np.key : null, text: o.np.sing.join(' ') + (last !== o ? text.slice(o.np.e, last.np.e) : '') };
    };
    const pascalOf = np => Uu.pascal(np.sing.join(' '), true);

    function addMethod(cls, name, verb, fromSubj, lex) {
      const id = cls + '|' + name;
      const m = methods.get(id);
      if (m) { m.count++; return; }
      methods.set(id, { id, cls, name, verb, fromSubj, lex, count: 1 });
    }
    const PRI = { composition: 4, aggregation: 3, association: 1 };
    function addRel(type, a, b, name, ma, mb, w) {
      if (a === b && type === 'inheritance') return;
      const key = type === 'inheritance' ? 'i|' + a + '|' + b : 'r|' + [a, b].sort().join('|');
      const ex = rels.get(key);
      if (!ex) { rels.set(key, { id: key, type, from: a, to: b, name: name || '', multFrom: ma || '', multTo: mb || '', w, count: 1 }); return; }
      ex.count++;
      if (type !== 'inheritance') {
        const pNew = PRI[type] + (name ? 0.5 : 0), pOld = PRI[ex.type] + (ex.name ? 0.5 : 0);
        if (pNew > pOld) Object.assign(ex, { type, from: a, to: b, multFrom: ma || ex.multFrom, multTo: mb || ex.multTo, w: Math.max(w, ex.w) });
        if (!ex.name && name) ex.name = name;
      }
    }

    function reg(g) {
      const r = rec(g.np);
      r.count++;
      if (g.np.cap) r.cap++;
      nounSpans.push({ s: g.np.s, e: g.np.e, key: g.np.key });
      if (g.owner) { reg(g.owner); OF(g, g.owner); }
      if (g.nominalVerb && !isSys(g)) {
        addMethod(g.np.key, g.nominalVerb, g.nominalVerb, false, true);
        events.push({ verb: g.nominalVerb, lex: true, subj: null, objs: [objInfo(g)], dest: null, s: g.nomS, e: g.nomE, nominal: true });
      }
    }
    function OF(x, y) {
      if (isSys(x) || isSys(y) || x.np.key === y.np.key) return;
      const xr = rec(x.np), yr = rec(y.np);
      xr.owned[y.np.key] = (xr.owned[y.np.key] || 0) + 1; xr.ofCount++; yr.ownsCount++;
      addRel(x.np.plural ? 'aggregation' : 'association', y.np.key, x.np.key, '', '1', x.np.quant, 25);
    }
    function HAS(s, it, comp) {
      if (!s || !it || isSys(s) || isSys(it) || s.np.key === it.np.key) return;
      const sr = rec(s.np), ir = rec(it.np);
      sr.hasSubj++; sr.ownsCount++;
      ir.owned[s.np.key] = (ir.owned[s.np.key] || 0) + 1;
      const many = it.np.quant !== '1';
      if (many) ir.hasItemPlur++; else ir.hasItemSing++;
      const type = comp ? 'composition' : (many ? 'aggregation' : 'association');
      addRel(type, s.np.key, it.np.key, (!comp && !many) ? 'possui' : '', '1', it.np.quant, comp ? 55 : 45);
    }
    function ISA(x, y) {
      if (!x || !y || isSys(x) || isSys(y) || x.np.key === y.np.key) return;
      rec(x.np).isa++; rec(y.np).isa++;
      addRel('inheritance', x.np.key, y.np.key, '', '', '', 65);
    }
    function PARTOF(x, y) {
      if (!x || !y || isSys(x) || isSys(y)) return;
      rec(x.np).partOf = (rec(x.np).partOf || 0) + 1; rec(y.np).ownsCount++;
      addRel('aggregation', y.np.key, x.np.key, '', '1', x.np.quant, 50);
    }
    function ACT(subj, v, objs, dest) {
      const S = subj && !isSys(subj) ? subj : null;
      events.push({
        verb: v.inf, lex: v.lex, subj: S ? S.np.key : null, objs: objs.filter(o => !isSys(o)).map(objInfo),
        dest: dest && !isSys(dest) && dest !== S ? dest.np.key : null, s: v.s, e: v.e
      });
      if (S) {
        const sr = rec(S.np); sr.subj++;
        if (!objs.length) { addMethod(S.np.key, v.inf, v.inf, true, v.lex); return; }
        objs.forEach(o => {
          if (isSys(o)) { addMethod(S.np.key, v.inf, v.inf, true, v.lex); return; }
          rec(o.np).objAct++;
          addMethod(S.np.key, v.inf + pascalOf(o.np), v.inf, true, v.lex);
          addRel('association', S.np.key, o.np.key, v.isInf ? v.inf : (v.w || v.inf), S.np.quant, o.np.quant, 30);
        });
      } else {
        objs.forEach(o => {
          if (isSys(o)) return;
          rec(o.np).objSys++;
          if (o.owner && !isSys(o.owner)) addMethod(o.owner.np.key, v.inf + pascalOf(o.np), v.inf, false, v.lex);
          else addMethod(o.np.key, v.inf, v.inf, false, v.lex);
        });
      }
    }

    const sents = tokenize(text);
    for (const toks of sents) {
      const E = collapse(parseSentence(toks, verbSpans), verbSpans);
      E.forEach(e => { if (e.t === 'NPG') reg(e); });
      let subj = null, lastNPG = null;
      for (let i = 0; i < E.length; i++) {
        const e = E[i];
        if (e.t === 'NPG') {
          if (e.np.typesOf && E[i + 1] && E[i + 1].t === 'SEP' && E[i + 1].v === ':') {
            const L = collectList(E, i + 2);
            L.items.forEach(it => ISA(it, e));
            i = L.next - 1; continue;
          }
          lastNPG = e;
          if (nextIsVerb(E, i + 1)) subj = e;
          continue;
        }
        if (e.t === 'QUE') { if (nextIsVerb(E, i + 1) && lastNPG) subj = lastNPG; continue; }
        if (e.t !== 'V') continue;
        let j = i + 1;
        switch (e.kind) {
          case 'enable':
            if (E[j] && E[j].t === 'P' && E[j].v === 'a' && E[j + 1] && E[j + 1].t === 'NPG') { subj = E[j + 1]; lastNPG = subj; i = j + 1; }
            break;
          case 'has': case 'compose': {
            if (E[j] && E[j].t === 'P') j++;
            const L = collectList(E, j);
            L.items.forEach(it => HAS(subj, it, e.kind === 'compose'));
            if (L.items.length) i = L.next - 1;
            break;
          }
          case 'isa':
            if (E[j] && E[j].t === 'P') j++;
            if (E[j] && E[j].t === 'NPG') { ISA(subj, E[j]); i = j; }
            break;
          case 'spec': {
            if (E[j] && E[j].t === 'P') j++;
            const L = collectList(E, j);
            L.items.forEach(it => ISA(it, subj));
            if (L.items.length) i = L.next - 1;
            break;
          }
          case 'partof':
            if (E[j] && E[j].t === 'P') j++;
            if (E[j] && E[j].t === 'NPG') { PARTOF(subj, E[j]); i = j; }
            break;
          case 'compoe':
            if (E[j] && E[j].t === 'P') j++;
            if (E[j] && E[j].t === 'NPG') { HAS(E[j], subj, true); i = j; }
            break;
          case 'action': {
            const verbs = [e];
            for (;;) {
              let m = j;
              if (E[m] && E[m].t === 'SEP' && ['e', 'ou', ','].includes(E[m].v)) m++;
              while (E[m] && E[m].t === 'AUX') m++;
              if (m > j && E[m] && E[m].t === 'V' && E[m].kind === 'action') { verbs.push(E[m]); j = m + 1; } else break;
            }
            while (E[j] && E[j].t === 'X') j++;
            let objs = [];
            if (E[j] && E[j].t === 'NPG') { const L = collectList(E, j); objs = L.items; j = L.next; }
            // destinatário: "envia o boleto ao cliente", "entrega o pedido para o cliente"
            const dest = E[j] && E[j].t === 'P' && (E[j].v === 'a' || E[j].v === 'para') && E[j + 1] && E[j + 1].t === 'NPG' ? E[j + 1] : null;
            verbs.forEach(v => ACT(subj, v, objs, dest));
            i = j - 1;
            break;
          }
        }
      }
    }

    /* ---------- Pontuação ---------- */
    const methodCount = {};
    methods.forEach(m => { methodCount[m.cls] = (methodCount[m.cls] || 0) + 1; });
    const nounList = [...nouns.values()].map(n => {
      let s = 35;
      s += 10 * Math.min(n.count - 1, 4);
      if (n.subj || n.hasSubj) s += 15;
      if (n.objAct) s += 15; else if (n.objSys) s += 8;
      if (n.ownsCount) s += 12 + (n.ownsCount >= 3 ? 6 : 0);
      if (methodCount[n.key]) s += 8;
      if (n.isa) s += 15;
      if (n.partOf) s += 18;
      if (n.compound) s += 10;
      if (n.agent) s += 5;
      if (n.cap) s += 5;
      if (n.hasItemPlur) s += 10;
      s -= 12 * Math.min(n.hasItemSing, 2);
      if (n.ofCount && !n.subj && !n.objAct && !n.isa && !n.hasSubj) s -= 8;
      if (n.attrLex) s -= 45;
      if (n.generic) s -= 40;
      if (n.system) s -= 80;
      n.score = Math.round(Uu.clamp(s, 2, 98));
      // probabilidade de ser atributo (quando não for classe)
      let a = 45 + (n.attrLex ? 35 : 0) + (n.hasItemSing ? 10 : 0) + 5 * Math.min(n.ofCount, 3) - Math.max(0, n.score - 50) * 0.8;
      if (n.generic || n.system) a -= 30;
      n.attrScore = Math.round(Uu.clamp(a, 3, 97));
      return n;
    }).sort((a, b) => b.score - a.score || b.count - a.count);

    const methodList = [...methods.values()].map(m => {
      const p = (m.lex ? 60 : 42) + (m.fromSubj ? 12 : 0) + 6 * (m.count - 1) + (m.name !== m.verb ? 5 : 0);
      return Object.assign(m, { prob: Math.round(Uu.clamp(p, 5, 95)) });
    });
    const relList = [...rels.values()].map(r => Object.assign(r, { prob: Math.round(Uu.clamp(r.w + 10 * (r.count - 1), 5, 95)) }));

    return { nouns: nounList, methods: methodList, rels: relList, events, spans: { nouns: nounSpans, verbs: verbSpans }, text };
  }

  /* verbo da forma nominal: "remoção" -> "remover" */
  const nominalVerb = w => NOMINAL[strip(String(w).toLowerCase())] || null;
  return { analyze, singular, tokenize, nominalVerb };
})();
if (typeof module !== 'undefined') module.exports = NLP;
