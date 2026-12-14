# AGENTS.md — Guia de Desenvolvimento e Qualidade (BitCofre)

Este documento define as convenções, fluxos e comandos obrigatórios para trabalhar no repositório do **BitCofre**.

## 1. Stack do Projeto

- **Frontend**: React 19, TypeScript (`5.9.x`), Vite 8, Tailwind CSS v4
- **Gráficos & UI**: Recharts, Lucide React, `usehooks-ts` (tema claro/escuro), `driver.js` (tour guiado)
- **Bitcoin On-Chain**: `@scure/bip32`, `@scure/btc-signer`, `@scure/base`, `@noble/hashes` (derivação `xpub`/`ypub`/`zpub` e consulta somente leitura em Mempool.space e Blockstream)
- **Qualidade & Automação**: Jest (`ts-jest` + `jest-environment-jsdom`), ESLint (Flat Config), Prettier, Husky e Commitlint

## 2. Desenvolvimento Local

Instale as dependências:

```bash
npm install --legacy-peer-deps
```

Inicie o servidor de desenvolvimento na porta `3000`:

```bash
npm run dev
```

Build de produção:

```bash
npm run build
```

## 3. Formatação (Prettier)

As regras estão definidas em `.prettierrc` e os arquivos ignorados em `.prettierignore`.

- Verificar formatação sem alterar arquivos:
  ```bash
  npm run format:check
  ```
- Formatar todo o projeto automaticamente:
  ```bash
  npm run format
  ```

## 4. Lint e Verificação de Tipos (ESLint + TypeScript)

As regras do ESLint estão em `eslint.config.js`, integradas ao `eslint-config-prettier`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` e `typescript-eslint`.

- Rodar ESLint + `tsc --noEmit`:
  ```bash
  npm run lint
  ```
- Rodar apenas o ESLint:
  ```bash
  npm run lint:eslint
  ```
- Rodar apenas a checagem de tipos:
  ```bash
  npm run typecheck
  ```

## 5. Testes Unitários (Jest)

A suíte utiliza Jest em modo ESM (`jest.config.cjs`, `tsconfig.jest.json`, `jest.setup.ts`) com ambiente `jsdom`. Os arquivos de teste ficam em `src/__tests__/**/*.test.ts(x)`.

- Executar toda a suíte de testes:
  ```bash
  npm test
  ```
- Executar em modo watch durante o desenvolvimento:
  ```bash
  npm run test:watch
  ```

## 6. Validação Completa (CI Local)

Antes de abrir um Pull Request, execute o pipeline completo localmente:

```bash
npm run validate
```

Este comando executa em sequência: `format:check` -> `lint` -> `test` -> `build`.

## 7. Git Hooks (Husky) e Conventional Commits

O repositório utiliza **Husky** com dois hooks ativos em `.husky/`:

1. **`.husky/pre-commit`**: executa `npm run format:check`, `npm run lint` e `npm test` antes de concluir o commit.
2. **`.husky/commit-msg`**: valida a mensagem usando **Commitlint** (`commitlint.config.cjs` com `@commitlint/config-conventional`).

### Padrão de Mensagens (Conventional Commits)

Formato obrigatório:

```text
<tipo>[escopo opcional]: <descrição curta no imperativo>
```

Tipos permitidos:

- `feat`: nova funcionalidade
- `fix`: correção de bug
- `docs`: alterações apenas de documentação
- `style`: formatação/estilo sem alteração de lógica
- `refactor`: refatoração de código sem mudar comportamento
- `perf`: melhoria de performance
- `test`: adição ou ajuste de testes
- `build`: alterações no build ou dependências
- `ci`: ajustes de pipeline/CI/CD (ex.: Gitea Actions)
- `chore`: tarefas de manutenção

Exemplos válidos:

- `feat(fiscal): adicionar cálculo de faixa DeCripto mensal`
- `fix(carteiras): tratar timeout da API Blockstream`
- `ci: configurar workflow de validação e deploy no Gitea Actions`

## 8. Privacidade, Segurança e Deploy

- **Zero segredos no código**: nunca comitar chaves privadas, tokens, credenciais SSH, seeds ou endereços pessoais de carteiras.
- **Deploy protegido**: alterações só devem chegar à branch `main` via **Pull Request assinado e aprovado**, após passar por todos os checks de CI em `.gitea/workflows/ci-deploy.yml`.
