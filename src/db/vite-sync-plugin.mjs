import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

function computeSchemaHash(rootDir) {
  const hash = crypto.createHash('sha256');
  const files = [
    path.join(rootDir, 'src/db/schema.ts'),
    path.join(rootDir, 'src/db/sync.ts'),
  ];

  for (const file of files) {
    if (fs.existsSync(file)) {
      hash.update(fs.readFileSync(file));
    }
  }

  return hash.digest('hex');
}

function hasDatabaseUrl(rootDir) {
  dotenv.config({ path: path.join(rootDir, '.env.local') });
  dotenv.config({ path: path.join(rootDir, '.env') });
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function supabaseAutoSyncPlugin() {
  let rootDir = process.cwd();
  let running = false;
  let queued = false;

  const runSync = (reason) => {
    if (!hasDatabaseUrl(rootDir)) {
      return;
    }

    const cacheDir = path.join(rootDir, 'node_modules/.cache');
    const hashFile = path.join(cacheDir, 'bryna-kos-db-sync.hash');
    const currentHash = computeSchemaHash(rootDir);
    const previousHash = fs.existsSync(hashFile)
      ? fs.readFileSync(hashFile, 'utf8').trim()
      : '';

    if (currentHash === previousHash) {
      return;
    }

    if (running) {
      queued = true;
      return;
    }

    running = true;
    console.log(`\n[db-sync] ${reason} Menyinkronkan skema ke Supabase...`);

    const tsxCli = path.join(rootDir, 'node_modules/tsx/dist/cli.mjs');
    const syncEntry = path.join(rootDir, 'src/db/auto-sync.ts');

    const child = spawn(process.execPath, [tsxCli, syncEntry, '--force'], {
      cwd: rootDir,
      stdio: 'inherit',
      env: process.env,
    });

    child.on('close', (code) => {
      running = false;
      if (code === 0) {
        fs.mkdirSync(cacheDir, { recursive: true });
        fs.writeFileSync(hashFile, currentHash, 'utf8');
        console.log('[db-sync] ✓ Skema & data Supabase tersinkron otomatis.\n');
      } else {
        console.warn(
          `[db-sync] Sinkronisasi otomatis gagal (exit code ${code}). Cek koneksi/DATABASE_URL.\n`,
        );
      }

      if (queued) {
        queued = false;
        runSync('Perubahan skema terdeteksi.');
      }
    });
  };

  return {
    name: 'supabase-auto-sync',
    configResolved(config) {
      rootDir = config.root;
    },
    configureServer(server) {
      const schemaPath = path.join(rootDir, 'src/db/schema.ts');
      const syncPath = path.join(rootDir, 'src/db/sync.ts');

      runSync('Memeriksa skema database...');

      server.watcher.add([schemaPath, syncPath]);
      server.watcher.on('change', (changedPath) => {
        const normalized = path.resolve(changedPath);
        if (normalized === schemaPath || normalized === syncPath) {
          runSync('Perubahan pada src/db/schema.ts terdeteksi.');
        }
      });
    },
  };
}
