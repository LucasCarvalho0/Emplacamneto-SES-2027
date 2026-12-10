import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWindows = process.platform === 'win32';

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: isWindows,
    env: process.env,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.VERCEL_ENV === 'production') {
  if (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD) {
    throw new Error('Configure SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD no ambiente Production da Vercel.');
  }

  if (process.env.SESE_APPLY_DB_CHANGES === 'true') {
    if (!process.env.DATABASE_URL_DIRECT) {
      throw new Error('DATABASE_URL_DIRECT precisa estar configurada para aplicar migrations na Vercel.');
    }
    if (process.env.SESE_RESET_DATABASE === 'true') {
      console.log('Reset autorizado: removendo os dados atuais e aplicando as migrations.');
      run('npx', ['prisma', 'migrate', 'reset', '--force', '--skip-seed']);
    } else {
      console.log('Aplicando migrations pendentes no banco de producao.');
      run('npx', ['prisma', 'migrate', 'deploy']);
    }
    console.log('Criando o administrador inicial e as regras de localizacao.');
    run('npm', ['run', 'db:seed:vercel']);
  } else {
    console.log('Pulando acesso ao banco durante o build; migrations podem ser executadas com SESE_APPLY_DB_CHANGES=true.');
  }
}

console.log('Compilando o aplicativo Next.js.');
run('npm', ['run', 'build', '-w', '@sese/web']);
