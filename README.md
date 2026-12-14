# CASE UML — Diagramas de Classes (Análise e Projeto) e DFD

Ferramenta web para modelar diagramas de classes UML seguindo a orientação a objetos, em duas fases:

1. **Análise**: classes com nome, atributos e métodos, *sem* tipos, visibilidade, parâmetros ou retorno.
   Relacionamentos: associação, agregação, composição, herança e dependência, com multiplicidades, papéis e classe associativa.
2. **Projeto**: uma nova versão gerada a partir da análise. Nela entram os dados de tecnologia: tipos, visibilidade, parâmetros, retorno, interfaces, enumerações, realização, navegabilidade, classes de tecnologia (Controller, Service, Repository, DAO, View…) e a geração de código **Java**.

Também há uma **análise de requisitos**: a partir de um texto em português, a ferramenta identifica os candidatos a classe (substantivos do domínio), atributos (substantivos que caracterizam outros) e métodos (verbos de ação), cada um com uma probabilidade em %. O operador confirma (**Sim/Não**) cada candidato e a ferramenta sugere o diagrama de análise. Clicando num termo do texto destacado, o operador reclassifica-o como **classe**, **atributo** ou **método** de uma classe aceita, ou o **descarta** quando a ferramenta errou. No cartão de cada classe aceita, a seção **Colaboradoras (dependência)** indica outras classes candidatas de que ela depende para realizar uma ação, opcionalmente ligada a um dos seus métodos (ex.: `Pedido ⇢ Produto` para `calcularTotal()`); cada colaboração vira uma **dependência** no diagrama de análise, com o nome do método. Esse passo é opcional: o diagrama pode ser desenhado diretamente.

## DFD — diagrama de fluxo de dados (análise estruturada)

A aba **DFD** desenha o diagrama do paradigma estruturado:

| Elemento | Yourdon/DeMarco | Gane-Sarson | Ferramenta / comando |
|---|---|---|---|
| Processo | círculo numerado | retângulo arredondado numerado | **Processo** · `P [nome]` |
| Terminador (entidade externa) | retângulo | retângulo com sombra | **Terminador** · `T [nome]` |
| Depósito de dados | duas linhas paralelas | retângulo aberto com identificador (D1) | **Depósito** · `DEP [nome]` |
| Fluxo de dados | seta com o nome do dado | seta com o nome do dado | **Fluxo** · `F` (clique na origem e depois no destino) |

A notação é escolhida no painel lateral (com nada selecionado). O editor recusa fluxos que não passam por um processo (terminador→depósito, depósito→depósito etc.), e o painel **Verificação** (ou o comando `CHK`) aponta:

- processos sem entrada (milagre) ou sem saída (buraco negro);
- depósitos que só são gravados ou só são lidos;
- elementos soltos, fluxos sem nome e números de processo repetidos.

### Requisitos → DFD

O botão **Requisitos** da aba DFD (comando `REQ` no DFD, ou `RD` de qualquer aba) analisa o mesmo texto de requisitos da análise orientada a objetos:

- **processos**: os verbos de ação (inclusive na forma nominal, como "cadastro de clientes") com seu objeto, por exemplo "Registrar venda";
- **terminadores**: quem pratica as ações ou recebe dados ("o vendedor registra…", "envia o boleto ao cliente"), além de papéis típicos de pessoa ou organização;
- **depósitos**: o que é registrado, alterado ou consultado, com nome no plural (Vendas, Notas fiscais).

Cada candidato tem uma probabilidade em %. O operador marca **Sim/Não**, pode corrigir o nome e incluir candidatos que faltaram. A ferramenta sugere os **fluxos** entre os aceitos: o terminador fornece dados ao processo, as consultas devolvem dados ao terminador, as ações que gravam enviam ao depósito e as que leem recebem dele. Cada fluxo pode ser desmarcado, renomeado ou invertido. **Gerar DFD** monta o diagrama, com terminadores à esquerda, processos ao centro e depósitos à direita.

## Consistência entre análise e projeto

Os dois diagramas ficam ligados por identificadores (rastreabilidade):

- **Excluir ou renomear** uma classe, atributo, método ou relacionamento num diagrama faz o mesmo no outro. Alterações em multiplicidades, papéis, tipo de relacionamento e classe abstrata também são propagadas.
- O que é **incluído na análise** aparece no projeto (com tipo sugerido). O que nasce **só no projeto** (classes de tecnologia, `id`, atributos técnicos) não volta para a análise. No painel do projeto, `↔` marca os itens vinculados à análise.
- **Excluir uma classe** mostra antes as dependências nos dois diagramas: relacionamentos, classes de tecnologia da entidade e atributos/parâmetros que usam o tipo (que passam a `Object`).
- Renomear uma classe atualiza os tipos que a referenciam e o nome das classes de tecnologia (ex.: `ClienteRepository`).
- O indicador na barra de status (comando `CHK`) lista divergências e oferece correções; serve também para modelos criados em versões anteriores.

## Como usar

- **Local**: abra o `index.html` no navegador. Não precisa de servidor nem de internet.
- **Online**: publicado pelo GitHub Pages.

### Arquivo do modelo (`.lcj`)

O modelo é guardado automaticamente no navegador, mas o trabalho completo fica num arquivo de extensão própria, **`.lcj`**, com:

- os **requisitos**: o texto e as decisões do operador nas duas análises (OO: Sim/Não das classes, atributos, métodos e relacionamentos; estruturada: Sim/Não, nomes e fluxos do DFD);
- o **DFD**;
- o diagrama de **análise** e o de **projeto** (com as configurações de tecnologia e a rastreabilidade entre eles);
- o enquadramento (zoom e posição) de cada diagrama.

| Menu Arquivo | O que faz |
|---|---|
| Novo modelo | começa um modelo vazio (pergunta se deseja salvar as alterações) |
| Abrir… (Ctrl+O) | lê um `.lcj` (ou um `.caseuml` / `.uml.json` de versões anteriores). Também é possível arrastar o arquivo para a janela |
| Salvar (Ctrl+S) | grava no arquivo atual; na primeira vez pergunta o nome |
| Salvar como… (Ctrl+Shift+S) | grava com outro nome |

No Chrome e no Edge a ferramenta grava diretamente no arquivo escolhido (Salvar regrava o mesmo arquivo). Nos demais navegadores o arquivo é baixado para a pasta de downloads.
A barra de status mostra o arquivo atual e a marca **• não salvo** quando há alterações ainda não gravadas.

O `.lcj` é um JSON (`"format": "CASE-UML"`, `"formatVersion": 2`), legível e fácil de versionar no git.

### Atalhos

| Ação | Como |
|---|---|
| Mover classe | arrastar |
| Deslocar a vista | arrastar o fundo, botão do meio ou Espaço + arrastar |
| Zoom | roda do mouse |
| Apagar | Del |
| Desfazer / Refazer | Ctrl+Z / Ctrl+Y |
| Salvar / Salvar como / Abrir | Ctrl+S / Ctrl+Shift+S / Ctrl+O |
| Linha de comando | começar a digitar com o foco no desenho (como em um CAD) |

Comandos: `C Nome`, `A Origem Destino`, `AG`, `CO`, `H`, `D`, `R`, `AT Classe atributo`, `M Classe metodo`, `DEL`, `U`, `REDO`, `Z`, `ORG`, `REQ`, `PROJ`, `TEC`, `COD`, `AJUDA`.

## Tecnologia do projeto

No diagrama de projeto, com nada selecionado, o painel lateral define: versão do Java, pacote base, framework (Java SE, Spring Boot, Jakarta EE), persistência (memória, JDBC/DAO, JPA/Hibernate, Spring Data), interface (Console, Swing, JavaFX, REST, Servlet/JSP) e arquitetura (camadas, MVC ou somente domínio).
**Gerar classes de tecnologia** cria as classes de cada camada; **Código Java** gera os fontes e o `pom.xml` (download em `.zip`).

## Estrutura

```
index.html        interface
css/style.css     estilo
js/util.js        utilitários (nomes, download, zip)
js/nlp.js         análise heurística de requisitos em português
js/design.js      derivação do projeto, inferência de tipos, classes de tecnologia
js/codegen.js     geração de código Java
js/app.js         editor (desenho, interação, painéis, comandos)
js/requi.js       tela de análise de requisitos (classes)
js/dfd.js         editor do DFD (desenho, layout, verificação das regras, painel)
js/dfdreq.js      análise estruturada dos requisitos (processos, terminadores, depósitos, fluxos)
js/file.js        arquivo do modelo (.lcj): novo, abrir, salvar, salvar como
```
