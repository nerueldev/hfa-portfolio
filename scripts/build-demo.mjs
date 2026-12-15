// Builds a pure static GitHub Pages-ready interactive demo bundle into out/.
// Temporarily moves src/app/api outside src/app during Next.js static export
// and always restores it in finally, leaving the real service untouched.
import { spawnSync } from 'node:child_process';
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const apiDir = join('src', 'app', 'api');
const backupDir = join('src', '.api-demo-export-backup');
const nextTypesDir = join('.next', 'types');

let movedApi = false;

function restoreApi() {
  if (movedApi && existsSync(backupDir)) {
    renameSync(backupDir, apiDir);
    movedApi = false;
  }
}

process.on('SIGINT', () => {
  restoreApi();
  process.exit(130);
});
process.on('SIGTERM', () => {
  restoreApi();
  process.exit(143);
});
process.on('uncaughtException', (err) => {
  restoreApi();
  console.error(err);
  process.exit(1);
});

try {
  if (existsSync(backupDir)) {
    throw new Error(`Unexpected backup directory exists: ${backupDir}`);
  }
  if (existsSync(apiDir)) {
    renameSync(apiDir, backupDir);
    movedApi = true;
  }
  if (existsSync(nextTypesDir)) {
    rmSync(nextTypesDir, { recursive: true, force: true });
  }

  const nextBin = join('node_modules', 'next', 'dist', 'bin', 'next');
  const result = spawnSync(process.execPath, [nextBin, 'build'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_DEMO_MODE: 'true',
      NEXT_DEMO_EXPORT: 'true',
    },
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  // Disable Jekyll processing on GitHub Pages so _next/ assets are served properly.
  writeFileSync(join('out', '.nojekyll'), '');
  console.log('Static demo export complete: out/ (ready for GitHub Pages)');
} finally {
  restoreApi();
}
