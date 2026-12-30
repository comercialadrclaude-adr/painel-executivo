# Arquitetura do Painel Executivo — em palavras simples

Este arquivo existe para responder, sem jargão, às perguntas que costumam
aparecer sobre o painel: em que ele foi feito, onde os dados ficam, quem
consegue ver o quê e o que acontece quando alguém clica em "Atualizar".

Se você é da área técnica e quer o detalhe fino, o `README.md` tem as regras
de leitura das planilhas e os arquivos de teste em `tests/` documentam cada
decisão de cálculo.

---

## A ideia central, em um parágrafo

O painel é **uma página de internet que lê as planilhas direto do computador
de quem abre**. Ele não tem banco de dados e não tem servidor guardando
dados de planilha. Você aponta uma vez para a pasta do OneDrive, o navegador lê os
arquivos ali mesmo, faz as contas na própria máquina e desenha a tela.
Nenhuma linha de planilha é enviada para lugar nenhum. (O servidor guarda só
um aviso de atualização e as trocas de matrícula provisória, veja mais abaixo.)

É por isso que ele é rápido, é por isso que não precisa de senha para os
dados, e é também por isso que só funciona no Chrome ou no Edge.

---

## O que é a "VCG" que aparece no painel

**VCG significa "Vem Com A Gente"**: um projeto de varredura da Águas do Rio que visa levar
saneamento básico à população do estado do Rio de Janeiro. No painel, a VCG é a frente que
faz as implantações desse projeto; a outra frente, "Serviços", faz as implantações de ligação
de água comuns.

---

## Perguntas frequentes

### Qual é a linguagem de programação?

**TypeScript.** É o JavaScript — a linguagem que roda dentro de todo
navegador — com uma camada de tipagem por cima, que avisa o programador
quando um campo foi trocado por outro antes mesmo de o código rodar.

Num painel que cruza planilhas, esse aviso vale muito: trocar "data de
notificação" por "data de negociação" não dá erro na tela, dá **número
errado**, que é bem pior.

### E o resto das ferramentas?

| Para quê | O que é usado |
|---|---|
| Montar as telas | **React** com **Next.js** |
| Aparência dos cards e tabelas | **Tailwind CSS** e **shadcn/ui** |
| Gráficos | **Recharts** |
| Ler arquivos `.xlsx` e `.csv` | **SheetJS** |
| Publicar na internet | **Cloudflare Workers** |
| Guardar o código e testar | **GitHub** e **GitHub Actions** |

### Onde ficam os dados?

**No computador de quem abre o painel.** Em dois lugares, os dois dentro do
navegador:

1. **A autorização da pasta** — a pasta é conectada uma vez, na Central de
   links, e vale para todos os painéis (este lê nela a pasta
   `Dashboard Executivo Interior`); o navegador guarda essa
   permissão. É por isso que nas vezes seguintes basta clicar em
   "Atualizar dashboard".
2. **As planilhas já lidas** — ficam num armazenamento do próprio navegador
   para o painel não precisar reler tudo toda vez que você abre.

Os dois somem se você limpar os dados do navegador. Nesse caso é só
reconectar a pasta na Central de links: nada se perde de verdade, porque a fonte continua sendo
o OneDrive.

### Funciona sem internet?

**Sim, desde 30/10/2026.** O navegador guarda uma cópia da última versão do
painel (a página e os arquivos dela, nunca as planilhas). Com internet, o
painel vem sempre da rede, como antes, e a versão nova aparece na hora. Sem
internet, ele abre pela cópia guardada, lê a pasta do OneDrive do computador
normalmente e mostra no cabeçalho "Sem internet · usando a cópia guardada do
painel". Para isso, o painel precisa ter sido aberto uma vez com internet
naquele computador.

Sem internet ficam parados só o aviso de atualização para os colegas e o envio
das trocas de matrícula (a troca fica pendente e vai sozinha quando a internet
volta). Arquivos novos dos colegas só chegam quando o OneDrive sincroniza. Vale
marcar a pasta do OneDrive como **"Sempre manter neste dispositivo"**, para
nenhuma planilha ficar só na nuvem. No Chrome e no Edge dá também para
**instalar o painel como aplicativo** (ícone na barra de endereço), e ele ganha
um atalho próprio no computador.

### Algum dado sai da minha máquina?

**Não.** As planilhas não saem.

O painel conversa com a internet em três ocasiões, e vale saber quais são:

- **Para carregar a própria página** (o HTML, o visual, os gráficos). Isso é
  o site em si, e não tem nada de dado seu.
- **Para avisar que alguém atualizou o painel.** Quando uma pessoa clica em
  "Atualizar dashboard" — ou quando o painel percebe sozinho um arquivo novo
  na pasta dela —, o painel registra três informações num servidor da
  Cloudflare: um código aleatório, a data e hora, e o e-mail de quem
  atualizou. Só isso — serve para os outros painéis abertos perceberem que
  há dado novo e conferirem a própria pasta.
- **Para compartilhar a troca de matrícula provisória.** Na aba Cadastro - VCG
  há uma caixa para trocar a matrícula provisória de venda (a que começa com
  926) pela matrícula real. Para a troca valer para todos que abrirem o painel,
  o par de números ("926… vira 1xxxxxxxx"), a data e o e-mail de quem trocou
  ficam no mesmo servidor da Cloudflare. Autorizado pelo usuário em 21/10/2026.

Nenhum valor, nenhum nome de cliente, nenhuma linha de planilha passa por
servidor nenhum. As únicas matrículas que o servidor guarda são essas trocas.

### Onde o painel está hospedado?

Na **Cloudflare**. O painel é publicado como um site estático — arquivos
prontos, sem programa rodando no servidor para processar dados.

Existe um programinha lá (o `worker.js`), e ele faz só três coisas: entrega os
arquivos do site, guarda aquele aviso de "fulano atualizou às 14h" e guarda as
trocas de matrícula provisória. Ele não lê nem toca em planilha.

### Por que só funciona no Chrome e no Edge?

Porque o painel usa um recurso do navegador chamado **File System Access
API**, que é o que permite a uma página pedir acesso a uma pasta do seu
computador e lembrar dessa permissão depois.

Firefox e Safari ainda não têm esse recurso. Não é uma escolha de
preferência — sem ele, o painel simplesmente não teria como ler as
planilhas sem que alguém subisse os arquivos para algum servidor, que é
justamente o que se quis evitar.

### Como o painel sabe qual planilha é qual?

**Pelas colunas, não pelo nome do arquivo.** Cada tipo de base tem uma
combinação de colunas que a identifica. Se o nome do arquivo mudar, o painel
continua reconhecendo.

São doze tipos reconhecidos: Atividades, Forms VCG, Faturamento Implantação,
Faturamento Termos, Status Termos, Comissão Termos, Acompanhamento Termos,
Atendimento, Cadastro, Termos Referência, Consulta Cliente e Metas.

Dois deles — Faturamento Termos e Status Termos — têm colunas parecidas
demais para se distinguirem sozinhos. Nesses dois casos é **a subpasta** que
decide qual é qual. Por isso a estrutura de pastas precisa ser mantida:

```
Dashboard Executivo Interior/
├── Faturamento Termos/   ← data de negociação e valor
├── Status Termos/        ← situação e data de notificação
├── Consulta Cliente/     ← a situação real de cada matrícula
└── Metas/                ← Metas.xlsx
```

As outras pastas podem ter qualquer nome: o que vale é a combinação de
colunas do arquivo.

### Como o painel mostra as metas na tela inicial?

Na aba **Resumo executivo** as metas aparecem primeiro numa **tabela de metas**:
uma linha por frente (Realizado, Meta, A realizar e % da meta) e, ao fim de
cada indicador, a linha do **Total**. A meta continua vindo só do `Metas.xlsx`.
Logo abaixo ficam o gráfico geral e, recolhida (é só clicar), a evolução mês a
mês de cada frente. Os gráficos mensais usam linhas retas e o mês que ainda não
terminou aparece como "(parcial)". Os PDFs não mudaram.

### Um número parece errado. Como eu descubro o porquê?

Abra a aba **Auditoria** (o link fica no cabeçalho do painel). Ela mostra,
arquivo por arquivo, qual base foi reconhecida, quantas linhas tinha e o que
foi ignorado.

Na maioria das vezes a resposta está ali: um arquivo que não foi reconhecido,
uma pasta fora do lugar, ou um mês que ainda não foi baixado do sistema.

### O painel demorou muito para abrir. É normal?

Em duas situações, sim:

- **Na primeira leitura de uma pasta grande.** Ele está processando tudo pela
  primeira vez. Se forem muitos meses de histórico de uma vez só, o mais
  seguro é importar em etapas — um grupo de meses, clicar em "Atualizar
  dashboard", depois o próximo grupo.
- **Depois de uma atualização do painel que muda a forma de ler as
  planilhas.** Nesse caso o material já lido é descartado de propósito e tudo
  é reprocessado, para o número novo não sair misturado com leitura antiga.
  Acontece uma vez só.

### Quem pode mexer no painel?

O código está no GitHub. Toda mudança passa por um **Pull Request**, e todo
Pull Request roda uma bateria automática de verificações: o código precisa
compilar e os testes precisam passar.

Hoje são **864 testes**. Eles não testam a aparência — testam as contas.
Cada regra de negócio que já causou confusão virou um teste, justamente para
não voltar a causar.

Uma ressalva honesta: hoje essa verificação **avisa, mas não impede**. Não há
uma trava configurada no GitHub barrando um Pull Request com teste vermelho —
até agora isso foi respeitado por disciplina. Ativar essa trava é um ajuste de
configuração pendente.

### O que acontece quando o código é atualizado?

A publicação é automática: a cada envio de código, a Cloudflare reconstrói o
site e coloca no ar. Não há botão de publicar nem etapa manual.

Vale saber o outro lado disso: **não existe ambiente de teste separado**.
Toda publicação é em produção. É o motivo de os testes automáticos serem
levados a sério aqui.

---

## Resumo em cinco linhas, se alguém tiver pressa

1. É uma página de internet feita em **TypeScript**, com React e Next.js.
2. Ela lê as planilhas **direto do OneDrive da sua máquina**, pelo navegador.
3. **Nenhuma linha de planilha sai do seu computador** (só o par "matrícula
   provisória → matrícula real" da caixa de troca vai ao servidor).
4. Funciona no **Chrome e no Edge**, porque só eles têm o recurso necessário.
5. Está hospedada na **Cloudflare** e o código vive no **GitHub**, com
   864 testes automáticos protegendo as contas.
