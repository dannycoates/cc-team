import { test, describe } from 'node:test';
import assert from 'node:assert';
import { join } from 'node:path';
import { readTextFile, readJsonFile } from '../../lib/shared/read-file.js';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures', 'settings');

describe('read-file.js', () => {
  describe('readTextFile', () => {
    test('reads existing text file', async () => {
      const { data, warning } = await readTextFile(join(FIXTURES, 'user-settings.json'));
      assert.ok(data !== null);
      assert.strictEqual(warning, null);
      assert.ok(data.includes('sonnet'));
    });

    test('returns null for missing file without warning', async () => {
      const { data, warning } = await readTextFile(join(FIXTURES, 'nonexistent.json'));
      assert.strictEqual(data, null);
      assert.strictEqual(warning, null);
    });
  });

  describe('readJsonFile', () => {
    test('reads and parses valid JSON file', async () => {
      const { data, warning } = await readJsonFile(join(FIXTURES, 'user-settings.json'));
      assert.strictEqual(warning, null);
      assert.strictEqual(data.model, 'sonnet');
      assert.deepStrictEqual(data.permissions.allow, ['Bash(npm *)']);
    });

    test('returns null for missing file without warning', async () => {
      const { data, warning } = await readJsonFile(join(FIXTURES, 'nonexistent.json'));
      assert.strictEqual(data, null);
      assert.strictEqual(warning, null);
    });

    test('returns warning for malformed JSON', async () => {
      const { data, warning } = await readJsonFile(join(FIXTURES, 'malformed.json'));
      assert.strictEqual(data, null);
      assert.ok(warning !== null);
      assert.ok(warning.includes('Invalid JSON'));
    });

    test('reads empty JSON object', async () => {
      const { data, warning } = await readJsonFile(join(FIXTURES, 'empty.json'));
      assert.strictEqual(warning, null);
      assert.deepStrictEqual(data, {});
    });
  });
});
