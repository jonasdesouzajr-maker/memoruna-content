import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// Public verification material only. Keep in step with the reader shipped on Android.
const key = createPublicKey({
  format: 'jwk',
  key: {"kty":"EC","x":"WjI1CDBDBZ_EcyQPuuFAb-b6eROsEStnxyjcNBamodQ","y":"IcAlU6euz8896vuMOPPeqLlfhUoSwKh5sE0Im4aHPlk","crv":"P-256"}
});

const decode = new TextDecoder('utf-8', { fatal: true });
const validId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value);
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const words = (text, max) => ['en', 'pt', 'es'].every(lang =>
  typeof text?.[lang] === 'string' && text[lang].trim() && text[lang].length <= max);
const uniqueIds = rows => Array.isArray(rows) && rows.every(row => validId(row.id)) &&
  new Set(rows.map(row => row.id)).size === rows.length;

function read(path, limit) {
  const file = lstatSync(path);
  assert(file.isFile() && file.size <= limit, 'Invalid file or byte limit exceeded at ' + path);
  return readFileSync(path);
}

function catalog(bytes) {
  const envelope = JSON.parse(decode.decode(bytes));
  const payload = Buffer.from(envelope.payload, 'base64');
  const signature = Buffer.from(envelope.signature, 'base64');
  assert.equal(payload.toString('base64'), envelope.payload);
  assert.equal(signature.toString('base64'), envelope.signature);
  assert(verify('sha256', payload, { key, dsaEncoding: 'ieee-p1363' }, signature),
    'Catalog signature did not verify');
  const data = JSON.parse(decode.decode(payload));
  assert(data.schema === 1 && data.reader === 1 && integer(data.revision, 1, 100_000_000));
  assert(uniqueIds(data.packs) && data.packs.length <= 100);
  return data;
}

function checkPack(ref) {
  assert(integer(ref.revision, 1, 99_999_999) && words(ref.title, 80) && words(ref.description, 220));
  assert(integer(ref.faces, 2, 40) && integer(ref.boards, 1, 240));
  const path = 'packs/' + ref.id + '-' + ref.revision + '.json';
  const bytes = read(path, 4 * 1024 * 1024);
  assert.equal(bytes.length, ref.bytes, 'Byte count mismatch in ' + path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), ref.sha256, 'Digest mismatch in ' + path);
  const pack = JSON.parse(decode.decode(bytes));
  assert(pack.schema === 1 && pack.id === ref.id && pack.revision === ref.revision);
  assert.deepEqual(pack.title, ref.title);
  assert.deepEqual(pack.description, ref.description);
  assert(uniqueIds(pack.faces) && pack.faces.length === ref.faces);
  const ids = new Set(pack.faces.map(face => face.id));
  for (const { name, image } of pack.faces) {
    assert(words(name, 64) && typeof image === 'string' && image.length <= 280_000);
    const prefix = 'data:image/webp;base64,';
    assert(image.startsWith(prefix));
    const data = Buffer.from(image.slice(prefix.length), 'base64');
    assert.equal(prefix + data.toString('base64'), image);
    assert(data.length > 30 && data.toString('ascii', 0, 4) === 'RIFF' &&
      data.toString('ascii', 8, 12) === 'WEBP' && data.readUInt32LE(4) + 8 === data.length);
  }
  assert(uniqueIds(pack.boards) && pack.boards.length === ref.boards);
  for (const { faces, seed } of pack.boards) {
    assert(integer(seed, 1, 2147483647));
    assert(Array.isArray(faces) && [2, 3, 4, 6, 8, 10].includes(faces.length));
    assert(new Set(faces).size === faces.length && faces.every(id => ids.has(id)));
  }
  console.log('Verified', ref.id, ref.faces, 'faces and', ref.boards, 'boards');
}

const current = catalog(read('catalog.json', 256_000));
const base = process.env.BASE_COMMIT;
if (base && !/^0+$/.test(base)) {
  assert(/^[a-f0-9]{40}$/.test(base), 'Expected a full base commit hash');
  // Older clients can request a path long after the latest catalog stops listing it.
  // Treat renames as delete + add so a moved file cannot slip through this check.
  const changed = execFileSync('git', [
    'diff', '--name-only', '--no-renames', '--diff-filter=MDT', base, '--', 'packs/*.json'
  ], { encoding: 'utf8' }).trim();
  assert(!changed, 'Published packs are immutable. Restore ' + changed);
  const before = catalog(execFileSync('git', ['show', base + ':catalog.json']));
  assert(current.revision >= before.revision, 'Catalog revision went backwards');
  if (current.revision === before.revision) assert.deepEqual(current, before);
  for (const pack of current.packs) {
    const previous = before.packs.find(item => item.id === pack.id);
    if (!previous) continue;
    assert(pack.revision >= previous.revision, 'Pack revision went backwards');
    if (pack.revision === previous.revision) assert.equal(pack.sha256, previous.sha256);
  }
}
assert(lstatSync('packs').isDirectory());
for (const ref of current.packs) checkPack(ref);
console.log('Verified signed catalog revision', current.revision);
