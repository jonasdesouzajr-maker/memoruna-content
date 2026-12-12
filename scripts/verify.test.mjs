import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const verifier = fileURLToPath(new URL('./verify.mjs', import.meta.url));

test('cached catalogs can still fetch earlier pack revisions', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'grove-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  copyFileSync('catalog.json', join(cwd, 'catalog.json'));
  cpSync('packs', join(cwd, 'packs'), { recursive: true });

  // An older pack can still be requested even after it leaves the current catalog.
  const old = join(cwd, 'packs/retired-set-1.json');
  writeFileSync(old, '{}');
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('add', 'catalog.json', 'packs');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Published catalog');
  const env = { ...process.env, BASE_COMMIT: git('rev-parse', 'HEAD') };
  const verify = () => spawnSync(process.execPath, [verifier], { cwd, env, encoding: 'utf8' });

  writeFileSync(join(cwd, 'packs/retired-set-2.json'), '{}');
  git('add', 'packs');
  const added = verify();
  assert.equal(added.status, 0, added.stderr);
  writeFileSync(old, '{"changed":true}');
  const changed = verify();
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /Published packs are immutable.*retired-set-1.json/);
  rmSync(old);
  const removed = verify();
  assert.equal(removed.status, 1);
  assert.match(removed.stderr, /Published packs are immutable.*retired-set-1.json/);
});
