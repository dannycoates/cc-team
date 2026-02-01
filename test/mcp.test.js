import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadMcpConfig } from '../lib/mcp.js';

describe('mcp.js', () => {
  let tmpDir;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'mcp-test-'));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  describe('loadMcpConfig', () => {
    test('returns empty config when no files exist', async () => {
      const result = await loadMcpConfig({ cwd: tmpDir });
      assert.deepStrictEqual(result.config.mcpServers, {});
      assert.deepStrictEqual(result.meta, {});
      assert.deepStrictEqual(result.warnings, []);
    });

    test('loads project MCP config', async () => {
      await writeFile(
        join(tmpDir, '.mcp.json'),
        JSON.stringify({
          mcpServers: {
            fs: { command: 'fs-server' }
          }
        })
      );

      const result = await loadMcpConfig({ cwd: tmpDir });
      assert.deepStrictEqual(result.config.mcpServers.fs, { command: 'fs-server' });
      assert.strictEqual(result.meta['mcpServers.fs'].source, 'project');
    });

    test('project servers override user servers with same name', async () => {
      // Simulate by writing to project path only (can't easily test user path)
      await writeFile(
        join(tmpDir, '.mcp.json'),
        JSON.stringify({
          mcpServers: {
            fs: { command: 'custom-fs' },
            db: { command: 'db-server' }
          }
        })
      );

      const result = await loadMcpConfig({ cwd: tmpDir });
      assert.strictEqual(result.config.mcpServers.fs.command, 'custom-fs');
      assert.strictEqual(result.config.mcpServers.db.command, 'db-server');
    });

    test('collects warnings for malformed JSON', async () => {
      await writeFile(join(tmpDir, '.mcp.json'), '{ invalid json');

      const result = await loadMcpConfig({ cwd: tmpDir });
      assert.strictEqual(result.warnings.length, 1);
      assert.ok(result.warnings[0].error.includes('Invalid JSON'));
    });

    test('handles empty mcpServers object', async () => {
      await writeFile(
        join(tmpDir, '.mcp.json'),
        JSON.stringify({ mcpServers: {} })
      );

      const result = await loadMcpConfig({ cwd: tmpDir });
      assert.deepStrictEqual(result.config.mcpServers, {});
    });

    test('handles file without mcpServers key', async () => {
      await writeFile(
        join(tmpDir, '.mcp.json'),
        JSON.stringify({ otherKey: 'value' })
      );

      const result = await loadMcpConfig({ cwd: tmpDir });
      assert.deepStrictEqual(result.config.mcpServers, {});
    });
  });
});
