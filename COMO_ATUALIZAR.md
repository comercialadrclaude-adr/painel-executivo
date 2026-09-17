# Como atualizar o Painel Executivo Interior Lagos

Este projeto vive no repositório Git `analistafjp-design/painel-executivo`.
Isso substitui a antiga cópia presa a uma conta do ChatGPT: agora o código,
o histórico de alterações e a publicação do painel são independentes de
qualquer conta pessoal, e qualquer pessoa com acesso ao repositório consegue
rodar, revisar e publicar uma nova versão.

Existem duas coisas bem separadas que podem ser "atualizadas":

1. **Os dados** exibidos no painel — isso é feito por quem usa o painel, no
   navegador, e não depende deste repositório.
2. **O código/visual** do painel — isso é feito por quem desenvolve, via Git.

## 1. Atualizar os dados (mesma fonte de sempre)

Nada muda aqui. O painel continua lendo os arquivos Excel/CSV diretamente do
navegador, pela mesma pasta de sempre:

```text
C:\Users\fabio.passos\OneDrive - AEGEA Saneamento e Participações S.A\Dashboard Executivo Interior
```

Consulte a seção **"Como atualizar"** do [README.md](README.md) para o passo
a passo completo (Conectar pasta, Atualizar dashboard, Auditoria). Cada
navegador/computador autoriza essa pasta separadamente — nenhuma planilha é
enviada para o repositório ou para um servidor.

## 2. Atualizar o código e publicar uma nova versão (fluxo recomendado)

O repositório já vem pronto para isso, sem depender de nenhuma conta externa:

```bash
git clone https://github.com/analistafjp-design/painel-executivo.git
cd painel-executivo
npm install
npm run dev          # http://localhost:3000, para conferir a alteração
```

Antes de editar qualquer regra de cálculo, leia
[PROMPT_PARA_CONTINUAR.md](PROMPT_PARA_CONTINUAR.md) — ele reúne as regras de
negócio e as precauções que já valem para este painel.

Fluxo de uma alteração:

1. Crie uma branch a partir de `main`.
2. Faça a alteração e valide localmente:
   ```bash
   npm run lint
   npm test        # build de produção + testes automatizados
   ```
3. Faça commit e push da branch.
4. Abra um Pull Request. O GitHub Actions roda lint, build e testes
   automaticamente (`.github/workflows/ci.yml`) — só mescle com o resultado
   verde.
5. Ao mesclar em `main`, a plataforma de publicação (veja abaixo) detecta o
   push e atualiza o painel publicado sozinha, em poucos minutos.

Isso é o que muda **para melhor** em relação à cópia anterior: não é mais
necessário reabrir o projeto em uma conta específica para publicar uma
correção — qualquer alteração aprovada em um Pull Request já sai publicada.

## Onde o painel fica publicado

Este repositório é **privado** (contém regras de negócio internas da AEGEA),
e o **GitHub Pages não publica repositórios privados** a menos que a conta
tenha um plano pago (Pro/Team/Enterprise) — em um plano gratuito, a página de
configuração só oferece "tornar público" ou "fazer upgrade". Por isso a
publicação deste painel não usa GitHub Pages.

A plataforma usada é o **Cloudflare** (Workers, com assets estáticos):
publica sites estáticos a partir de um repositório privado de graça (o
projeto já está pronto — `next.config.ts` gera um export estático em `out/`,
e o `wrangler.jsonc` na raiz diz ao Cloudflare para servir essa pasta como
arquivos estáticos) **e** é a única das opções gratuitas que também protege
o link publicado por e-mail. Vercel e Netlify fazem o deploy do repositório
privado de graça também, mas hoje cobram (plano Pro ou superior) para
restringir quem pode ver o site publicado — por isso não são a opção padrão
aqui.

**Não apague o `wrangler.jsonc` da raiz do projeto.** Sem ele, o Cloudflare
tenta adivinhar sozinho como fazer o deploy e configura o projeto como um
servidor Next.js completo (via `@opennextjs/cloudflare`) em vez de um site
estático — o build quebra procurando arquivos que este app nunca gera,
porque ele é 100% estático de propósito.

### Publicar no Cloudflare (Workers) e travar o acesso por e-mail

A interface atual do Cloudflare já junta as duas coisas num único
assistente:

1. Crie uma conta em [dash.cloudflare.com](https://dash.cloudflare.com).
2. No menu lateral, **Workers & Pages** (ou **Compute**) → **Create** →
   conecte ao GitHub e escolha `analistafjp-design/painel-executivo`
   (funciona com repositório privado).
3. Configuração do build (o Cloudflare detecta Next.js e já preenche isso
   sozinho — pode deixar como veio):
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
4. Ainda nessa tela, **"Protect with Cloudflare Access"**: ative o toggle,
   mude o **Scope** de "Previews only" para **"All traffic"** (senão só as
   prévias ficam protegidas, e o site principal fica aberto) e clique em
   **"+ Add policy"**:
   - Se pedir para ativar o **Zero Trust**, escolha o plano **Free** (grátis
     até 50 pessoas). Exige cartão cadastrado mesmo no plano gratuito —
     aceita PayPal como alternativa.
   - Escolha **"Email domain"** uma vez para cada domínio corporativo que
     deve ter acesso (ex.: `aguasdorio.com.br`, `aegea.com.br` — cada
     clique em "Email domain" cria uma política nova; apague as que
     sobrarem vazias e a de "Cloudflare account" se aparecer, ela libera
     mais gente do que o pretendido).
5. Clique em **Deploy**. Acompanhe em **Deployments** — se o build falhar,
   abra o deploy da lista (não o aviso "Latest build failed" do topo) para
   ver o log completo.

A partir do primeiro deploy bem-sucedido, todo push na branch conectada
publica uma nova versão automaticamente — o Cloudflare escuta o repositório
diretamente, sem depender do `.github/workflows/ci.yml` (que continua
existindo só para validar PRs antes do merge). **Confira em Settings qual
branch está conectada** e ajuste para `main` depois que a PR de configuração
for mesclada, se ainda estiver apontando para uma branch de trabalho.

Para conferir se a proteção pegou: abra o link publicado numa **janela
anônima/privada** do navegador — deve pedir um e-mail antes de mostrar
qualquer coisa do painel. Se abrir direto, o Scope provavelmente ainda está
em "Previews only".

Quer usar um domínio próprio, ou publicar em outro lugar (ex.: um servidor
interno da AEGEA)? Qualquer host de arquivos estáticos serve: é só copiar o
conteúdo gerado por `npm run build` (pasta `out/`) — mas confira se esse
outro lugar também tem alguma forma de restringir o acesso, já que o painel
em si não tem login embutido.

Para compartilhar o painel com alguém já autorizada, basta enviar o endereço
publicado. A pessoa abre o link, confirma o e-mail (se o Access estiver
ativo) e escolhe a pasta de bases no próprio computador; nenhum caminho
local fica gravado no repositório ou no painel.

## O que está no repositório

- Código completo do painel (Next.js) e o design/componentes visuais.
- Regras de leitura, consolidação e deduplicação das planilhas.
- Abas Resumo executivo, Vendas e Implantação, Termos, VCG e Auditoria.
- Exportações em PDF e Excel.
- Testes automatizados (`npm test`) e o workflow de CI (`.github/workflows/ci.yml`).
- O leitor de Excel (`public/vendor/xlsx.full.min.js`), vendorizado para não
  depender de CDN.

## O que **não** está no repositório

- As planilhas operacionais do OneDrive.
- Dados guardados no cache do navegador de quem usa o painel.
- Credenciais, senhas ou permissões de qualquer conta.
