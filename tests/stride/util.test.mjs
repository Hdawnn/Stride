import assert from 'node:assert/strict';
import test from 'node:test';
import { GLOSSARY } from '../../js/glossary.js';
import { relTime } from '../../js/util.js';

test('temps relatif en français', () => {
  const now = 1_700_000_000_000;
  assert.equal(relTime(now - 10_000, now), 'à l’instant');
  assert.equal(relTime(now - 5 * 60_000, now), 'il y a 5 min');
  assert.equal(relTime(now - 3 * 3600_000, now), 'il y a 3 h');
  assert.equal(relTime(now - 2 * 86400_000, now), 'il y a 2 j');
  assert.equal(relTime(now + 5000, now), 'à l’instant');
});

test('glossaire : chaque terme a un titre et une définition', () => {
  const keys = Object.keys(GLOSSARY);
  assert.ok(keys.length >= 12);
  for (const k of keys) {
    const [title, text] = GLOSSARY[k];
    assert.ok(title.length > 2 && text.length > 40, k);
  }
  for (const k of ['ctl', 'atl', 'tsb', 'acwr', 'vdot', 'gap', 'drift', 'zones', 'efficiency', 'similar']) assert.ok(GLOSSARY[k], k);
});
