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
5. Ao mesclar em `main`, o painel publicado é atualizado sozinho em poucos
   minutos (`.github/workflows/deploy-pages.yml`).

Isso é o que muda **para melhor** em relação à cópia anterior: não é mais
necessário reabrir o projeto em uma conta específica para publicar uma
correção — qualquer alteração aprovada em um Pull Request já sai publicada.

## Onde o painel fica publicado

- **GitHub Pages** (padrão deste repositório): publicado automaticamente a
  cada push em `main`. Configuração única, feita uma vez em **Settings →
  Pages → Build and deployment → Source: GitHub Actions**.
- **Alternativas** (opcionais, sem configuração extra): Vercel, Netlify ou
  Cloudflare Pages, apontando o serviço para este repositório — o build já é
  um export estático (`next.config.ts`), compatível com qualquer um deles.

Para compartilhar o painel com alguém, basta enviar o endereço publicado. A
pessoa abre o link e escolhe a pasta de bases no próprio computador; nenhum
caminho local fica gravado no repositório ou no painel.

## O que está no repositório

- Código completo do painel (Next.js) e o design/componentes visuais.
- Regras de leitura, consolidação e deduplicação das planilhas.
- Abas Resumo executivo, Vendas e Implantação, Termos, VCG e Auditoria.
- Exportações em PDF e Excel.
- Testes automatizados (`npm test`) e workflows de CI/CD (`.github/workflows`).
- O leitor de Excel (`public/vendor/xlsx.full.min.js`), vendorizado para não
  depender de CDN.

## O que **não** está no repositório

- As planilhas operacionais do OneDrive.
- Dados guardados no cache do navegador de quem usa o painel.
- Credenciais, senhas ou permissões de qualquer conta.
