# CASE UML — Diagramas de Classes (Análise e Projeto)

Ferramenta web para modelar diagramas de classes UML seguindo a orientação a objetos, em duas fases:

1. **Análise**: classes com nome, atributos e métodos, *sem* tipos, visibilidade, parâmetros ou retorno.
   Relacionamentos: associação, agregação, composição, herança e dependência, com multiplicidades, papéis e classe associativa.
2. **Projeto**: uma nova versão gerada a partir da análise. Nela entram os dados de tecnologia: tipos, visibilidade, parâmetros, retorno, interfaces, enumerações, realização, navegabilidade, classes de tecnologia (Controller, Service, Repository, DAO, View…) e a geração de código **Java**.

Também há uma **análise de requisitos**: a partir de um texto em português, a ferramenta identifica os candidatos a classe (substantivos do domínio), atributos (substantivos que caracterizam outros) e métodos (verbos de ação), cada um com uma probabilidade em %. O operador confirma (**Sim/Não**) cada candidato e a ferramenta sugere o diagrama de análise. Esse passo é opcional: o diagrama pode ser desenhado diretamente.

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

O modelo é salvo automaticamente no navegador; use **Arquivo → Salvar** para gerar um arquivo `.uml.json` (e **Abrir** para carregá-lo).

### Atalhos

| Ação | Como |
|---|---|
| Mover classe | arrastar |
| Deslocar a vista | arrastar o fundo, botão do meio ou Espaço + arrastar |
| Zoom | roda do mouse |
| Apagar | Del |
| Desfazer / Refazer | Ctrl+Z / Ctrl+Y |
| Salvar / Abrir | Ctrl+S / Ctrl+O |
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
js/requi.js       tela de análise de requisitos
```
