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
C:\Users\fabio.passos\OneDrive - AEGEA Saneamento e Participações S.A\DashBoard - Interior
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

Use, em vez disso, **Vercel, Netlify ou Cloudflare Pages** — as três
publicam sites estáticos a partir de um repositório privado de graça, e o
projeto já está pronto para qualquer uma delas (`next.config.ts` já gera um
export estático em `out/`). Passo a passo (idêntico nas três, só muda a
plataforma):

1. Crie uma conta na plataforma escolhida com o mesmo login do GitHub (ou
   conecte sua conta do GitHub a ela).
2. **Import Project** / **Add new site** → escolha
   `analistafjp-design/painel-executivo`.
3. Configuração do build (a plataforma costuma detectar Next.js sozinha):
   - Build command: `npm run build`
   - Output/publish directory: `out`
4. Confirme. O primeiro deploy sai em 1–2 minutos, com um endereço do tipo
   `painel-executivo.vercel.app` (ou `.netlify.app` / `.pages.dev`).

A partir daí, todo push em `main` publica uma nova versão automaticamente —
a plataforma escuta o repositório diretamente, sem depender do
`.github/workflows/ci.yml` (que continua existindo só para validar PRs antes
do merge).

Quer usar um domínio próprio, ou publicar em outro lugar (ex.: um servidor
interno da AEGEA)? Qualquer host de arquivos estáticos serve: é só copiar o
conteúdo gerado por `npm run build` (pasta `out/`).

Para compartilhar o painel com alguém, basta enviar o endereço publicado. A
pessoa abre o link e escolhe a pasta de bases no próprio computador; nenhum
caminho local fica gravado no repositório ou no painel.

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
