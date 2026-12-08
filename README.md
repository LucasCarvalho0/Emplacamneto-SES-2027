# Emplacamento SESE

Sistema de controle de emplacamento com painel administrativo e painel individual para cada operador.

## Tecnologias

- Next.js, React, TypeScript e Tailwind CSS para o frontend responsivo e as rotas de backend.
- Node.js para executar o Next.js no servidor.
- PostgreSQL com Prisma ORM, migrations versionadas e seed inicial.
- `packages/shared` concentra validacoes e regras usadas pelas telas e pelas rotas de backend.

## Desenvolvimento local

Requisitos: Node.js 20.6 ou superior e acesso a um banco PostgreSQL.

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Configure `DATABASE_URL`, `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` no `.env`. A senha do administrador deve ter pelo menos 8 caracteres. Para PostgreSQL local, rode `docker compose up -d db`. Para PostgreSQL hospedado, use a URL do provedor em `DATABASE_URL`.

Crie/atualize as tabelas e cadastre o administrador inicial:

```powershell
npm run db:migrate
npm run db:seed
```

Inicie frontend e backend juntos:

```powershell
npm run dev
```

Acesse `http://localhost:3000`. O Next.js atende as paginas e as rotas `/api/*` no mesmo servidor. Cada operador autenticado ve somente os veiculos atribuidos a sua propria conta.

## Aplicativo instalavel (PWA)

O sistema pode ser instalado como **Emplacamento SESÉ** em celulares Android e iPhone. Em producao, publique o sistema em um dominio HTTPS; o navegador exige HTTPS para habilitar a instalacao e o service worker (localhost funciona no desenvolvimento). No Android/Chrome, use **Instalar app** na tela do operador ou a opcao de instalacao do navegador. No iPhone, use **Compartilhar → Adicionar à Tela de Início**.

O coletor funciona como teclado: ao bipar, o leitor envia Enter e o VIN e consultado automaticamente. A primeira leitura abre a confirmacao de inicio; depois do servico, uma nova leitura abre a confirmacao de conclusao. Em falha de conexao, o reenvio usa o mesmo identificador para evitar registrar a leitura duas vezes. O PWA mantem apenas o invólucro offline e os icones em cache; nao guarda dados privados das OS nem confirma leituras sem conexao. O administrativo pode encerrar uma OS com justificativa; os emplacados permanecem, e os nao concluidos saem da OS e ficam arquivados como cancelados para auditoria.

## Banco de dados

O schema esta em `prisma/schema.prisma`. A migration inicial cria tabelas, relacoes, enums, indices, triggers e regras de imutabilidade. `npm run db:migrate` aplica migrations pendentes sem apagar dados existentes.

Para alteracoes futuras, edite o schema e crie uma migration com `npx prisma migrate dev --name nome-da-alteracao`. Revise e versione os arquivos em `prisma/migrations`.

## Producao com Docker

Configure `.env` com os dados do banco e as credenciais do administrador. Compose usa `DATABASE_URL_DOCKER` para a conexao a partir dos containers. Depois rode:

```powershell
docker compose up -d --build
```

O container Next.js aplica migrations, cria o administrador inicial e atende o sistema pela porta 3000.

## Deploy na Vercel

Este repositorio e um monorepo npm. Ao importar no Vercel, selecione `apps/web` como **Root Directory**, mantenha **Next.js** como Framework Preset e habilite **Include source files outside of the Root Directory** para que o build acesse `packages/shared` e `prisma`, que ficam na raiz. Deixe Build Command, Install Command e Output Directory nos valores automaticos do Next.js.

Configure no projeto Vercel as variaveis de ambiente `DATABASE_URL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD`. Use um PostgreSQL hospedado e uma senha forte e exclusiva. Configure tambem `VIN_MODE=STRICT` (ou o modo acordado com a operacao). O app nao cria o banco nem aplica migrations automaticamente na Vercel: antes de liberar o link, aplique `npm run db:migrate` apontando para esse banco e execute `npm run db:seed` com as credenciais iniciais. Depois teste login, atribuicao de OS, separacao e leitura dos chassis no aparelho do operador.
