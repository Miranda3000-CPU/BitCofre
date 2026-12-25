<div align="center">
  <img src="public/assets/bitcofre-logo.svg" alt="BitCofre Logo" width="140" />
  <h1>BitCofre — Bitcoin, DCA &amp; Fisco BR</h1>
  <p>
    <strong>Painel local-first para acumulação de Bitcoin, conferência de carteiras via xpub/endereço e conformidade fiscal brasileira (IRPF Anual, DARF 4600, Lei 14.754/2023 e DeCripto).</strong>
  </p>
</div>

---

## Visão Geral

O **BitCofre** foi construído para quem acumula Bitcoin ao longo do tempo em múltiplas corretoras e carteiras próprias, reunindo controle patrimonial, estratégia de compras nas quedas e obrigações fiscais brasileiras em um único painel — **com seus dados salvos apenas localmente no navegador e exportáveis em JSON**.

### Principais Recursos

- **Painel de Patrimônio & Evolução vs. CDI**: saldo total em BTC/sats, valor em BRL e USD, preço médio ponderado, lucro/valorização e gráfico comparativo entre a carteira, o custo de aquisição do saldo atual e um cenário equivalente no CDI.
- **Aportes & Plano Mensal de DCA**: lançamento rápido de compras e vendas, importação em lote (CSV/JSON), plano mensal configurável (ex.: 80% Bitcoin / 20% colchão) e relatórios.
- **Carteiras Somente Leitura (`xpub`, `ypub`, `zpub` ou endereço `bc1...`)**: derivação local via BIP32/BIP84 e consulta em tempo real nas APIs públicas **Mempool.space** e **Blockstream** para auditar se os recebimentos on-chain já estão lançados — sua seed nunca entra no aplicativo.
- **Colchão de Liquidez & Estratégia dos Baldes**: acompanhamento automático de quedas desde a máxima histórica (faixas padrão editáveis de `-15%` a `-50%`) para comprar com método.
- **Números Reais & Metas em Bitcoin**: retorno anual vs. CDI, preço médio em dólar, constância de DCA mês a mês e projeção de tempo para atingir suas metas em BTC.
- **Diferencial Fiscal Brasileiro**:
  - **IRPF Anual**: consolidação de saldo e custo de aquisição (Grupo 08 / Código 01) para declaração anual.
  - **DARF Mensal (Código 4600) & Lei 14.754/2023**: acompanhamento mensal de vendas e apuração de ganho de capital com foco na tributação de ativos no exterior/autocustódia.
  - **DeCripto / IN RFB 1.888 e 2.291/2025**: termômetro de movimentações mensais e alertas para reporte obrigatório quando aplicável.

---

## Demonstração (Capturas Reais da Aplicação)

### 1. Painel Principal, Patrimônio e Evolução vs. CDI

![Painel do BitCofre](public/assets/demos/painel.png)

### 2. Aportes, Plano Mensal de DCA e Histórico

![Aportes do BitCofre](public/assets/demos/aportes.png)

### 3. Conferência de Carteiras On-Chain (Somente Leitura)

![Carteiras do BitCofre](public/assets/demos/carteiras.png)

### 4. Conformidade Fiscal Brasileira (IRPF, DARF 4600 & DeCripto)

![Módulo Fiscal do BitCofre](public/assets/demos/fiscal.png)

---

## Como Executar Localmente

### Pré-requisitos

- Node.js `20+` (recomendado `22 LTS`)
- npm `10+`

### Instalação e Execução

```bash
# Instalar dependências
npm install

# Iniciar servidor de desenvolvimento (http://localhost:3000)
npm run dev
```

### Scripts Disponíveis

| Script                 | Descrição                                                     |
| ---------------------- | ------------------------------------------------------------- |
| `npm run dev`          | Inicia o app em modo desenvolvimento na porta `3000`          |
| `npm run build`        | Gera o bundle de produção em `dist/`                          |
| `npm run format`       | Formata todos os arquivos suportados com **Prettier**         |
| `npm run format:check` | Verifica se todos os arquivos estão formatados                |
| `npm run lint`         | Executa **ESLint** e checagem de tipos (`tsc --noEmit`)       |
| `npm run test`         | Executa a suíte de testes unitários com **Jest**              |
| `npm run validate`     | Executa `format:check`, `lint`, `test` e `build` em sequência |

## SEO público e conteúdo para agentes de IA

O HTML inicial inclui uma apresentação pública do BitCofre, metadados em português e dados estruturados básicos. O conteúdo descreve o produto, não inclui histórico, endereços de carteiras ou dados salvos no navegador. O aplicativo possui abas internas em uma única URL; elas não são páginas públicas independentes.

O arquivo `public/llms.txt` oferece um índice informativo opcional para agentes de IA. Ele não é um padrão universal de ranqueamento nem garante citação. O `index.html` traz canonical e metadados Open Graph/Twitter absolutos de `https://bitcofre.jeielmiranda.com.br/` com o banner `public/assets/bitcofre-social.png` (1200×630), para o link compartilhado exibir título, descrição e imagem. Para gerar também `sitemap.xml` e `robots.txt` com a origem pública, configure `SITE_URL` com a origem HTTPS real no ambiente de build.

O BitCofre é um **PWA instalável**: `public/manifest.webmanifest` + service worker (`public/sw.js`, registrado só em produção) com cache do app shell para abertura offline; APIs de preço/on-chain e o Analytics nunca são cacheados. Os ícones PNG são gerados em `predev`/`build` por `scripts/generate-pwa-icons.mjs` a partir da geometria do logo. A medição de audiência usa o **Vercel Analytics** (`@vercel/analytics/react`, variante React do projeto Vite) apenas com pageviews — nenhum dado financeiro ou de carteira sai do navegador.

---

## Qualidade de Código, Husky e Conventional Commits

Este repositório aplica validação automática via **Husky**:

- **`pre-commit`** (`.husky/pre-commit`): bloqueia o commit caso `npm run format:check`, `npm run lint` ou `npm test` falhem.
- **`commit-msg`** (`.husky/commit-msg`): valida a mensagem com **Commitlint** (`@commitlint/config-conventional`).

Exemplos de mensagens aceitas:

```bash
git commit -S -m "feat(carteiras): adicionar suporte a derivação zpub"
git commit -S -m "fix(fiscal): ajustar cálculo de custo médio em vendas parciais"
git commit -S -m "docs: atualizar instruções de deploy no README"
```

---

## CI/CD com Gitea Actions e Deploy em Produção

O workflow em [`.gitea/workflows/ci-deploy.yml`](.gitea/workflows/ci-deploy.yml) utiliza sintaxe compatível com **Gitea Actions** / **GitHub Actions** e possui dois estágios:

1. **`validate`** (executa em todo `pull_request` para `main` e em `push` para `main`):
   - `npm run format:check`
   - `npm run lint`
   - `npm test`
   - `npm run build` (gera e envia o artefato `bitcofre-dist`)
2. **`deploy-production`** (executa **somente** quando `github.event_name == 'push' && github.ref == 'refs/heads/main'` e `validate` passa):
   - Baixa o artefato `bitcofre-dist` validado e publica via `rsync` sobre SSH usando exclusivamente **Secrets**.

### Condições Obrigatórias para o Deploy em Produção

Para garantir que nenhum código chegue à produção sem revisão e aprovação, configure **Branch Protection** na branch `main` no Gitea (ou GitHub):

- **Require a pull request before merging** (`main` bloqueada para push direto)
- **Required approvals**: mínimo `1` aprovação de revisor autorizado
- **Require status checks to pass before merging**: marcar o job `validate` (`Validar Formatação, Lint, Testes e Build`) como obrigatório
- **Require signed commits**: exigir assinatura GPG ou SSH válida nos commits do PR
- **Dismiss stale approvals on new commits**: invalidar aprovações antigas caso novos commits sejam enviados

Assim, o job `deploy-production` só é disparado após o **merge aprovado** do PR na branch `main`.

### Infraestrutura e Secrets Pendentes de Configuração

Nenhum endereço de servidor, usuário, caminho ou chave foi presumido ou gravado no repositório. Antes de ativar o deploy em produção, defina os seguintes **Secrets** nas configurações do repositório (**Settings -> Secrets -> Actions** no Gitea/GitHub) e crie o environment `production`:

| Secret                | Obrigatório | Descrição                                                                                        |
| --------------------- | ----------- | ------------------------------------------------------------------------------------------------ |
| `DEPLOY_HOST`         | Sim         | Domínio ou IP do servidor de produção que receberá os arquivos estáticos de `dist/`              |
| `DEPLOY_USER`         | Sim         | Usuário SSH com permissão de escrita no diretório de destino                                     |
| `DEPLOY_SSH_KEY`      | Sim         | Chave privada SSH dedicada ao deploy (sem senha/passphrase para uso no runner)                   |
| `DEPLOY_TARGET_PATH`  | Sim         | Caminho absoluto no servidor onde o site estático será publicado (ex.: servido pelo Nginx/Caddy) |
| `DEPLOY_PORT`         | Não         | Porta SSH (padrão `22` se omitido)                                                               |
| `DEPLOY_KNOWN_HOSTS`  | Não         | Impressão digital `ssh-keyscan` pré-validada para evitar TOFU em produção                        |
| `DEPLOY_POST_COMMAND` | Não         | Comando pós-deploy opcional no servidor (ex.: recarregar servidor web ou limpar cache CDN)       |

> **O que falta definir para o deploy rodar**: informar e cadastrar os segredos de infraestrutura acima (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_TARGET_PATH`) e garantir que o runner do Gitea Actions tenha acesso de rede ao servidor de destino com `rsync` e `ssh` instalados.

---

## Como Preparar um Pull Request Assinado para Revisão e Merge

1. **Configure sua chave de assinatura (GPG ou SSH)**:

   Exemplo usando chave SSH existente:

   ```bash
   git config --global gpg.format ssh
   git config --global user.signingkey ~/.ssh/id_ed25519.pub
   git config --global commit.gpgsign true
   ```

   Em seguida, cadastre sua chave pública como **Signing Key** nas configurações da sua conta no Gitea (ou GitHub) para que o selo **Verified** apareça nos commits.

2. **Crie uma branch a partir da `main` atualizada**:

   ```bash
   git checkout main
   git pull origin main
   git checkout -b feat/sua-alteracao
   ```

3. **Execute a validação completa antes do commit**:

   ```bash
   npm run validate
   ```

4. **Faça commits assinados seguindo Conventional Commits**:

   ```bash
   git add .
   git commit -S -m "feat(painel): descrever alteração realizada"
   ```

   Verifique se a assinatura está válida localmente:

   ```bash
   git log -1 --show-signature
   ```

5. **Envie a branch e abra o Pull Request para `main`**:
   ```bash
   git push -u origin feat/sua-alteracao
   ```
   No Gitea, abra o Pull Request direcionado à branch `main`, aguarde o job `validate` ficar verde e solicite revisão. Somente após a aprovação e o merge em `main` o deploy de produção será executado.

---

<div align="center">
  Feito por um entusiasta — <a href="https://jeielmiranda.com.br">jeielmiranda.com.br</a>
</div>
