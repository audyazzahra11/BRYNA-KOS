import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { getDatabaseUrl, syncGrantsAndSeed } from './sync.js';

async function main() {
  // Validate DATABASE_URL early with actionable guidance.
  getDatabaseUrl();

  const passThroughArgs = process.argv.slice(2);
  if (!process.stdin.isTTY && !passThroughArgs.includes('--force')) {
    passThroughArgs.push('--force');
  }
  const drizzleKitBin = path.resolve('node_modules/drizzle-kit/bin.cjs');

  console.log('1/2 Menyinkronkan skema Drizzle ke Supabase Postgres...');
  const pushResult = spawnSync(
    process.execPath,
    [drizzleKitBin, 'push', ...passThroughArgs],
    {
      stdio: 'inherit',
    },
  );

  if (pushResult.error) {
    throw pushResult.error;
  }

  if (pushResult.status !== 0) {
    process.exit(pushResult.status ?? 1);
  }

  console.log('2/2 Menerapkan hak akses Data API & seed data kamar...');
  await syncGrantsAndSeed();
  console.log('✓ Sinkronisasi database selesai.');
}

main().catch((err) => {
  console.error('Sinkronisasi database gagal:', err instanceof Error ? err.message : err);
  process.exit(1);
});
