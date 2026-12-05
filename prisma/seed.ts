import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? '').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? '';
  if (!email || password.length < 8) throw new Error('Defina SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD (mín. 8 caracteres)');

  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const activeAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN', active: true }, select: { id: true } });
    if (!activeAdmin) {
      await prisma.user.create({
        data: {
          name: process.env.SEED_ADMIN_NAME ?? 'Administrador',
          email,
          role: 'ADMIN',
          passwordHash: await bcrypt.hash(password, 12),
        },
      });
      console.log(`Administrador criado: ${email}`);
    } else {
      console.log('Administrador inicial não criado; já existe um administrador ativo.');
    }
  } else {
    console.log('Administrador já existe; nada a fazer.');
  }

  // Regras de localização INICIAIS (exemplos do enunciado). Ajuste em Configurações.
  if ((await prisma.locationRule.count()) === 0) {
    await prisma.locationRule.createMany({
      data: [
        { pattern: '^BL\\d+$', zone: 'EXTERNAL', priority: 10, description: 'Áreas externas (BL10, BL127...)' },
        { pattern: '^[A-Z]\\d+$', zone: 'INTERNAL', priority: 20, description: 'Pátio interno (A01, B01, C127...)' },
      ],
    });
    console.log('Regras de localização padrão criadas (revise em Configurações).');
  }
}

main().finally(() => prisma.$disconnect());
