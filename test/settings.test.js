import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadSettings, loadSettingsScope } from '../lib/settings.js';

describe('settings.js', () => {
  let tmpDir;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'settings-test-'));
    await mkdir(join(tmpDir, '.claude'), { recursive: true });
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  describe('loadSettings', () => {
    test('returns result (may include user settings)', async () => {
      const result = await loadSettings({ cwd: tmpDir });
      // May include user settings from ~/.claude/settings.json
      assert.ok(typeof result.settings === 'object');
      assert.ok(typeof result.meta === 'object');
      assert.ok(Array.isArray(result.warnings));
    });

    test('loads single settings file', async () => {
      await writeFile(
        join(tmpDir, '.claude', 'settings.json'),
        JSON.stringify({ model: 'sonnet' })
      );

      const result = await loadSettings({ cwd: tmpDir });
      assert.strictEqual(result.settings.model, 'sonnet');
      assert.strictEqual(result.meta.model.source, 'project');
    });

    test('merges project and local settings', async () => {
      await writeFile(
        join(tmpDir, '.claude', 'settings.json'),
        JSON.stringify({ model: 'sonnet', permissions: { allow: ['Read(*)'] } })
      );
      await writeFile(
        join(tmpDir, '.claude', 'settings.local.json'),
        JSON.stringify({ model: 'opus', permissions: { deny: ['Bash(rm *)'] } })
      );

      const result = await loadSettings({ cwd: tmpDir });
      assert.strictEqual(result.settings.model, 'opus');
      assert.deepStrictEqual(result.settings.permissions.allow, ['Read(*)']);
      assert.deepStrictEqual(result.settings.permissions.deny, ['Bash(rm *)']);
    });

    test('arrays are concatenated with per-item meta', async () => {
      await writeFile(
        join(tmpDir, '.claude', 'settings.json'),
        JSON.stringify({ permissions: { allow: ['Read(*)'] } })
      );
      await writeFile(
        join(tmpDir, '.claude', 'settings.local.json'),
        JSON.stringify({ permissions: { allow: ['Write(*)'] } })
      );

      const result = await loadSettings({ cwd: tmpDir });
      assert.deepStrictEqual(result.settings.permissions.allow, ['Read(*)', 'Write(*)']);
      assert.strictEqual(result.meta['permissions.allow[0]'].source, 'project');
      assert.strictEqual(result.meta['permissions.allow[1]'].source, 'local');
    });

    test('collects warning for malformed JSON', async () => {
      await writeFile(join(tmpDir, '.claude', 'settings.json'), '{ invalid json');

      const result = await loadSettings({ cwd: tmpDir });
      assert.strictEqual(result.warnings.length, 1);
      assert.ok(result.warnings[0].error.includes('Invalid JSON'));
    });

    test('includeManaged option excludes managed settings', async () => {
      // Can't test managed path directly, but ensure option doesn't error
      const result = await loadSettings({ cwd: tmpDir, includeManaged: false });
      // Result may include user settings, just verify no errors
      assert.ok(typeof result.settings === 'object');
    });
  });

  describe('loadSettingsScope', () => {
    test('loads specific scope', async () => {
      await writeFile(
        join(tmpDir, '.claude', 'settings.json'),
        JSON.stringify({ model: 'sonnet' })
      );

      const result = await loadSettingsScope('project', { cwd: tmpDir });
      assert.strictEqual(result.data.model, 'sonnet');
      assert.strictEqual(result.warning, null);
    });

    test('returns null for missing file', async () => {
      const result = await loadSettingsScope('project', { cwd: tmpDir });
      assert.strictEqual(result.data, null);
      assert.strictEqual(result.warning, null);
    });

    test('returns warning for unknown scope', async () => {
      const result = await loadSettingsScope('invalid', { cwd: tmpDir });
      assert.strictEqual(result.data, null);
      assert.ok(result.warning.includes('Unknown scope'));
    });
  });
});
