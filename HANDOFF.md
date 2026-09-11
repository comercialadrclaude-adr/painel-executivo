# Handoff — Painel Executivo Interior Lagos

Gerado em 2026-09-05, sessão `session_016vV9aGnNoFdXULemFku5jz`. Leia
`PROMPT_PARA_CONTINUAR.md` primeiro (regras de negócio permanentes) e
`COMO_ATUALIZAR.md` (fluxo de deploy). Este arquivo é o estado desta rodada.

## Onde tudo fica

- **Repo**: `analistafjp-design/painel-executivo` — **privado**.
- **Branch de trabalho**: `claude/painel-repositorio-git-75nbqt`.
- **PR**: [#2](https://github.com/analistafjp-design/painel-executivo/pull/2) — **aberto, draft, nunca mergeado**, base `main`.
- **⚠️ Importante**: o Cloudflare Workers Builds está configurado para tratar
  ESTA branch (não `main`) como produção — cada push aqui já publica em
  `painel-executivo.analistafjp.workers.dev`, independente do PR ser
  mergeado. Confirmado pelo check run "Workers Builds: painel-executivo",
  cuja `details_url` aponta para `.../workers/services/view/painel-executivo/production/...`.
  Ou seja: **push nesta branch = produção**, com ou sem merge do PR.
- **Arquivo principal**: `app/dashboard-client.tsx` — componente client único,
  ~7.400 linhas, toda a lógica de negócio mora aqui (parsing, cálculos, UI).
- **SheetJS vendorizado**: `public/vendor/xlsx.full.min.js` (v0.18.5, sem
  suporte a modo denso `!data`) — carregado via `<script>`, não é import npm.
- **Testes**: `tests/*.test.mjs` — **não são testes de execução real**, são
  asserções regex contra o texto-fonte de `dashboard-client.tsx` (procuram
  trechos de código específicos). Rodar com `npm test` (= `next build &&
  node --test`). Build de produção real acontece nesse mesmo comando.
- **Lint**: `npx eslint app/dashboard-client.tsx` — hoje 0 erros, 2 warnings
  pré-existentes e conhecidos (deixados de propósito, não relacionados a
  nada desta sessão): `__FILE_MODIFIED` não usado (~linha 2214) e
  `useEffect` sem `loadFiles` na dependência (~linha 2607).

## Correção de 08/09/2026 — contagem e publicação

- Os dois envios `89de50c` e `c105326` falharam no Workers Builds. Não foi
  uma troca de branch: o site continuou servindo a última versão válida.
  Falha reproduzida localmente no `LabelList`: um formatter anotado como
  `(value: number)` não aceitava o tipo de valor fornecido pelo Recharts.
- Corrigida a tipagem; produção diária usa gráfico empilhado de altura
  fixa, datas dia/mês, valores por frente e rótulo do total diário.
- Restaurada a identificação de termos pelo serviço **adicional**, não
  pelo código principal da atividade. Resposta explícita preenchida tem
  precedência; JSON/Body são fallback histórico. Códigos dentro de IDs
  maiores não contam. Cache v13 preserva respostas preenchidas sem termo.
- A referência histórica validada continua preenchendo lacunas, inclusive
  linhas sem resposta e as quatro exceções históricas. Só uma resposta
  explícita preenchida sem código de termo impede sua inclusão, assim como
  nos arquivos diários. Sem exclusão ad-hoc de 07/09, O.S. ou ajuste fixo.
- Validação local: build, lint e 75 testes passaram. Fixtures com os
  quantitativos informados pelo usuário fecharam 53 Serviços + 4 VCG;
  **não confundir isso com conferência da base real completa de setembro**,
  que não estava disponível nesta sessão. O número efetivo depende dos
  arquivos lidos na pasta do usuário após a releitura do cache.
- Antes de afirmar que chegou ao site, conferir o check do novo envio
  `Workers Builds: painel-executivo` com conclusão `success`.

## O que foi feito nesta sessão (mais recente primeiro)

Commits em ordem cronológica em `claude/painel-repositorio-git-75nbqt`:

1. `bd3bbfa` — **Aba fantasma não derruba mais o arquivo inteiro**. SheetJS
   pode listar uma aba em `SheetNames` sem materializá-la em `Sheets`;
   ler `sheet["!ref"]` nesse caso lançava exceção não tratada dentro do
   laço de abas em `parseSelectedFile`, perdendo o arquivo inteiro (um
   Atendimento de fevereiro perdeu ~360 mil linhas por isso). Guard
   `if (!sheet) { ...continue; }` — ver `app/dashboard-client.tsx` logo
   após `for (const sheetName of wb.SheetNames) {`. `PARSER_VERSION` 10→11.

2. `3770bb5` — **Nova fonte "Termos Referência"**. Um arquivo cujo nome
   começa com "Total de Termos" (`isTermReferenceFile`, linha ~970) é
   roteado para `store.termReference` (NUNCA `store.activities` — não
   polui Venda/Implantação/SLA). `buildTermCases` (linha ~1586) ganhou um
   4º parâmetro `referenceRows` que só **preenche uma O.S. que nenhum
   export diário capturou** (critério: `Cód. Protocolo Origem`, nunca
   `ID da Atividade` — podem ser numerados diferente entre as duas
   fontes). Cada caso fica marcado `fromReference: boolean`. `PARSER_VERSION` 11→12.

3. `94a0ff8` — **Fecha em 2.459 (não 2.455)**. `appliedTermFront` (linha
   ~1346, regra dos exports diários, **não mexer** — validada mês a mês)
   rejeitava 4 das 2.459 linhas da planilha de referência do usuário (2
   com status "Paralisada", 2 com código 110013 aplicado por equipe
   "RIOVCGEXTIN", barradas por `!activityTeam(row).includes("VCG")`). Para
   linhas de `fromReference`, criei `referenceTermFront` (linha ~1371) —
   só decide a frente (código manda; sem código, cai pro prefixo da
   equipe), nunca recusa a linha, porque o usuário já validou manualmente
   que toda linha da planilha é um termo de verdade. Excel exportado (aba
   "Termos") ganhou coluna **Origem** (`Ao vivo` / `Referência`).

4. `e819b1a` — **Eixo da matriz "Mês de aplicação × mês de faturamento"
   invertido**. Agrupava por Data de Notificação (Status Termos) quando
   existia, senão Data de aplicação. Trocado para Data de aplicação
   primeiro (`row.application ?? row.notification`, linha ~4065 e ~4076)
   — é o que a tabela dinâmica do usuário usa. Confirmado contra o Excel
   exportado pelo painel: isso sozinho fecha fev/mar/mai/set exatos.

### Metodologia que funcionou (repita se precisar investigar de novo)

Toda vez que o usuário reportou "os números não batem", a solução veio de
**medir, não supor**:

- Peça o **CSV de auditoria** (botão "Exportar auditoria" na aba
  Auditoria) — lista arquivo por arquivo: tipo identificado, linhas,
  status, observação. Revela arquivos que falharam silenciosamente.
- Peça o **Excel exportado** (aba "Termos" agora tem coluna Origem) —
  permite conferir O.S. a O.S. se há duplicidade entre "Ao vivo" e
  "Referência", e cruzar contra a planilha de referência do usuário.
- Scripts descartáveis em `/tmp/.../scratchpad/` usam
  `vm.createContext` + `public/vendor/xlsx.full.min.js` pra ler .xlsx em
  Node sem depender de pacote `xlsx` instalado (não está no
  `node_modules` deste projeto). Padrão:
  ```js
  import vm from "node:vm";
  const sandbox = { console, Date, Math, JSON, Uint8Array, ArrayBuffer, Buffer, process };
  sandbox.global = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(".../public/vendor/xlsx.full.min.js","utf8"), sandbox);
  const XLSX = sandbox.XLSX;
  ```

## O que falta / está pendente

1. **13 O.S. sem correspondência na planilha de referência do usuário**
   (a maioria em julho/2026) — listadas na última mensagem da conversa
   para o usuário conferir no sistema de origem dele. Não são bug (
   conferido: nenhuma O.S. aparece com as duas origens no Excel
   exportado). **Não mexer nelas** a menos que o usuário aponte uma
   O.S. específica como errada e explique por quê — nesse caso o ajuste
   é em `appliedTermFront` (exports diários) ou `referenceTermFront`
   (planilha de referência), nunca um filtro ad-hoc por número de O.S.
2. **PR #2 nunca foi mergeado.** Se o usuário pedir para "limpar"/mergear,
   ver a nota sobre Cloudflare acima antes — mergear não muda o que já
   está em produção (que já reflete a branch), só organiza o histórico no
   GitHub.
3. Os 2 warnings de lint pré-existentes (linhas ~2214 e ~2607) nunca foram
   corrigidos — deliberado, fora do escopo de todas as rodadas até agora.
4. Sem tarefa nova em aberto além de aguardar validação do usuário sobre
   o item 1.

## Convenções obrigatórias deste repositório

- **Nunca** mude um cálculo/critério existente sem comentário explicando
  o quê e por quê (ver estilo dos comentários em `dashboard-client.tsx` —
  em português, direto, cita o número medido quando existir).
- Toda mudança de leitura/parsing de arquivo exige avaliar se
  `PARSER_VERSION` (linha ~866) precisa subir — só sobe quando o formato
  gravado no cache (IndexedDB) muda; mudanças de interpretação em tempo de
  render (dentro dos `useMemo`) **não** precisam.
- Rode `npx eslint app/dashboard-client.tsx` e `npm test` antes de
  considerar qualquer mudança pronta. `npm test` já roda `next build`.
- Todo teste novo/alterado segue o padrão dos existentes: regex contra
  `dashboard.indexOf(...)`/`dashboard.slice(...)` no texto-fonte, nunca
  execução real do componente.
- Commits e PRs em português, seguindo o tom das mensagens já no
  histórico (`git log`).
- Antes de publicar (`git push`), sempre validar com o usuário se algo
  parecer uma mudança de regra de negócio (não só um bug) — este projeto
  já teve rodadas inteiras desfeitas por assumir demais.
