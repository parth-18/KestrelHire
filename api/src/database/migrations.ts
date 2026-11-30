import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();
const migrationsDir = path.join(__dirname, '../../migrations');

export async function getMigrations() {
  try {
    const files = fs.readdirSync(migrationsDir);
    const migrationFiles = files
      .filter(file => file.endsWith('.sql'))
      .sort();

    const migrations = await prisma.$queryRaw`
      SELECT * FROM migrations ORDER BY version ASC
    ` as any[];

    const appliedMigrations = new Set(migrations.map((m: any) => m.version));

    return migrationFiles.map(file => {
      const version = path.parse(file).name;
      return {
        version,
        file,
        applied: appliedMigrations.has(version)
      };
    });
  } catch (error) {
    logger.error('Error getting migrations:', error);
    return [];
  }
}

export async function runMigration(version: string) {
  const migrationFile = path.join(migrationsDir, `${version}.sql`);
  const migration = await prisma.$queryRawFileUnsafe(fs.readFileSync(migrationFile, 'utf-8'));
  
  await prisma.$queryRaw`
    INSERT INTO migrations (version, hash, applied_at) VALUES (${version}, ${hash}, NOW())
  `;
}

export default prisma;
