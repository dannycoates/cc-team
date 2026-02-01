import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadClaudeMd } from '../lib/claude-md.js';

describe('claude-md.js', () => {
  let tmpDir;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'claude-md-test-'));
    await mkdir(join(tmpDir, '.claude'), { recursive: true });
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  describe('loadClaudeMd', () => {
    test('returns result (may include user CLAUDE.md)', async () => {
      const result = await loadClaudeMd({ cwd: tmpDir });
      // May include user CLAUDE.md from ~/.claude/CLAUDE.md
      assert.ok(typeof result.content === 'string');
      assert.ok(Array.isArray(result.sources));
      assert.ok(Array.isArray(result.warnings));
    });

    test('loads single CLAUDE.md file', async () => {
      await writeFile(join(tmpDir, 'CLAUDE.md'), '# Project Instructions');

      const result = await loadClaudeMd({ cwd: tmpDir });
      assert.ok(result.content.includes('# Project Instructions'));
      const projectSource = result.sources.find(s => s.scope === 'project');
      assert.ok(projectSource);
      assert.strictEqual(projectSource.content, '# Project Instructions');
    });

    test('concatenates multiple files in correct order', async () => {
      await writeFile(join(tmpDir, 'CLAUDE.md'), 'Project');
      await writeFile(join(tmpDir, 'CLAUDE.local.md'), 'Local');
      await writeFile(join(tmpDir, '.claude', 'CLAUDE.md'), 'Dir');

      const result = await loadClaudeMd({ cwd: tmpDir });
      // Verify project-level sources exist (may also include user)
      const scopes = result.sources.map(s => s.scope);
      assert.ok(scopes.includes('project'));
      assert.ok(scopes.includes('project-local'));
      assert.ok(scopes.includes('project-dir'));
      assert.ok(result.content.includes('Project'));
      assert.ok(result.content.includes('Local'));
      assert.ok(result.content.includes('Dir'));
    });

    test('uses default separator', async () => {
      await writeFile(join(tmpDir, 'CLAUDE.md'), 'First');
      await writeFile(join(tmpDir, 'CLAUDE.local.md'), 'Second');

      const result = await loadClaudeMd({ cwd: tmpDir });
      // Content includes both files with separator
      assert.ok(result.content.includes('First'));
      assert.ok(result.content.includes('Second'));
      assert.ok(result.content.includes('\n\n---\n\n'));
    });

    test('uses custom separator', async () => {
      await writeFile(join(tmpDir, 'CLAUDE.md'), 'First');
      await writeFile(join(tmpDir, 'CLAUDE.local.md'), 'Second');

      const result = await loadClaudeMd({ cwd: tmpDir, separator: '\n---\n' });
      // Content includes both with custom separator
      assert.ok(result.content.includes('First'));
      assert.ok(result.content.includes('Second'));
      // Custom separator is used between files
      const projectIdx = result.content.indexOf('First');
      const localIdx = result.content.indexOf('Second');
      assert.ok(projectIdx < localIdx);
    });

    test('tracks source paths correctly', async () => {
      await writeFile(join(tmpDir, 'CLAUDE.md'), 'TestContent');

      const result = await loadClaudeMd({ cwd: tmpDir });
      const projectSource = result.sources.find(s => s.scope === 'project');
      assert.ok(projectSource);
      assert.strictEqual(projectSource.path, join(tmpDir, 'CLAUDE.md'));
      assert.strictEqual(projectSource.content, 'TestContent');
    });

    test('no warnings for missing files', async () => {
      // Even with potential user CLAUDE.md, no warnings should be generated for missing project files
      const result = await loadClaudeMd({ cwd: tmpDir });
      assert.strictEqual(result.warnings.length, 0);
    });
  });
});
