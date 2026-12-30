// Runs deploy.sh against a local git repository and a stand-in for docker that records its calls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('deploys once, saves the database first, goes back when the new version fails', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'automemo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-C', join(dir, 'src'), ...a]).toString().trim();
  execFileSync('git', ['init', '-q', '-b', 'main', join(dir, 'src')]);
  const commit = () => { git('commit', '-q', '--allow-empty', '-m', 'x'); return git('rev-parse', 'HEAD'); };
  const first = commit();
  execFileSync('git', ['clone', '-q', join(dir, 'src'), join(dir, 'repo')]);
  cpSync(new URL('../deploy/deploy.sh', import.meta.url), join(dir, 'deploy.sh'));
  execFileSync('mkdir', [join(dir, 'bin')]);
  writeFileSync(join(dir, 'bin/docker'), `#!/bin/bash
echo "\${TAG:-} $*" >> ${dir}/calls
case "$*" in
  build*) [ ! -e ${dir}/nobuild ];;
  *pg_dump*) echo dump;;
  *" up "*) [ "$TAG" != "$(cat ${dir}/broken 2>/dev/null)" ];;
  images*) printf 'old1\\n${first}\\n';;
esac
`);
  chmodSync(join(dir, 'bin/docker'), 0o755);
  const run = () => {
    writeFileSync(join(dir, 'calls'), '');
    const r = spawnSync('bash', [join(dir, 'deploy.sh')], { env: { ...process.env, AUTOMEMO_ROOT: dir, PATH: `${dir}/bin:${process.env.PATH}` } });
    return { code: r.status, out: r.stdout.toString() + r.stderr, calls: readFileSync(join(dir, 'calls'), 'utf8') };
  };
  const live = () => readFileSync(join(dir, '.deployed'), 'utf8').trim();

  let r = run();
  assert.equal(r.code, 0, r.out);
  assert.equal(live(), first);
  assert.match(r.calls, /rmi -f automemo:old1/);
  assert.doesNotMatch(r.calls, /pg_dump/);
  assert.equal(run().calls, '', 'nothing new, nothing done');

  const second = commit();
  r = run();
  assert.equal(live(), second);
  assert.ok(r.calls.indexOf('pg_dump') < r.calls.indexOf(' up '), 'saved before starting');
  assert.ok(existsSync(join(dir, `backup/before-${second.slice(0, 12)}.dump`)));
  assert.doesNotMatch(r.calls, new RegExp(`rmi -f automemo:${first}`), 'the previous image is kept');

  const bad = commit();
  writeFileSync(join(dir, 'broken'), bad);
  r = run();
  assert.equal(r.code, 1);
  assert.equal(live(), second);
  assert.match(r.calls, new RegExp(`${bad} compose up[^]*${second} compose up`));
  assert.equal(run().calls, '', 'a broken version is not tried again');

  commit();
  writeFileSync(join(dir, 'nobuild'), '');
  r = run();
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.calls, / up /);
  assert.equal(live(), second);
});
