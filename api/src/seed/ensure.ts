import { PrismaClient } from '@prisma/client';
import { seed } from './init';

async function ensureSeeded() {
  const prisma = new PrismaClient();
  try {
    const organisations = await prisma.organisation.count();
    if (organisations > 0) {
      console.log('Seed data already exists; skipping demo seed.');
      return;
    }
  } finally {
    await prisma.$disconnect();
  }

  await seed();
}

ensureSeeded().catch((error) => {
  console.error('Database setup failed:', error);
  process.exit(1);
});
