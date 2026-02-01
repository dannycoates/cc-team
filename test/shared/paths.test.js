import { test, describe } from 'node:test';
import assert from 'node:assert';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  getManagedDir,
  getUserDir,
  getProjectDir,
  getSettingsPaths,
  getMcpPaths,
  getClaudeMdPaths,
  getAgentDirs
} from '../../lib/shared/paths.js';

describe('paths.js', () => {
  test('getManagedDir returns platform-specific path', () => {
    const dir = getManagedDir();
    assert.ok(typeof dir === 'string');
    assert.ok(dir.length > 0);
    // Should be one of the known paths
    assert.ok(
      dir === '/Library/Application Support/ClaudeCode' ||
      dir === '/etc/claude-code' ||
      dir === 'C:\\Program Files\\ClaudeCode'
    );
  });

  test('getUserDir returns ~/.claude', () => {
    const dir = getUserDir();
    assert.strictEqual(dir, join(homedir(), '.claude'));
  });

  test('getProjectDir returns .claude relative to cwd', () => {
    const cwd = '/some/project';
    const dir = getProjectDir(cwd);
    assert.strictEqual(dir, join(cwd, '.claude'));
  });

  test('getProjectDir uses process.cwd() by default', () => {
    const dir = getProjectDir();
    assert.strictEqual(dir, join(process.cwd(), '.claude'));
  });

  test('getSettingsPaths returns paths in precedence order', () => {
    const cwd = '/project';
    const paths = getSettingsPaths(cwd);

    assert.strictEqual(paths.length, 4);
    assert.deepStrictEqual(paths.map(p => p.scope), ['user', 'project', 'local', 'managed']);

    assert.strictEqual(paths[0].path, join(homedir(), '.claude', 'settings.json'));
    assert.strictEqual(paths[1].path, join(cwd, '.claude', 'settings.json'));
    assert.strictEqual(paths[2].path, join(cwd, '.claude', 'settings.local.json'));
    assert.ok(paths[3].path.includes('managed-settings.json'));
  });

  test('getMcpPaths returns user and project paths', () => {
    const cwd = '/project';
    const paths = getMcpPaths(cwd);

    assert.strictEqual(paths.length, 2);
    assert.deepStrictEqual(paths.map(p => p.scope), ['user', 'project']);

    assert.strictEqual(paths[0].path, join(homedir(), '.claude.json'));
    assert.strictEqual(paths[1].path, join(cwd, '.mcp.json'));
  });

  test('getClaudeMdPaths returns all CLAUDE.md locations', () => {
    const cwd = '/project';
    const paths = getClaudeMdPaths(cwd);

    assert.strictEqual(paths.length, 5);
    assert.deepStrictEqual(
      paths.map(p => p.scope),
      ['user', 'project', 'project-local', 'project-dir', 'project-dir-local']
    );
  });

  test('getAgentDirs returns agent directories including legacy paths', () => {
    const cwd = '/project';
    const paths = getAgentDirs(cwd);

    assert.strictEqual(paths.length, 4);
    assert.strictEqual(paths[0].scope, 'user');
    assert.strictEqual(paths[1].scope, 'project');
    assert.strictEqual(paths[2].scope, 'project-legacy');
    assert.strictEqual(paths[3].scope, 'project-legacy');

    assert.ok(paths[2].path.endsWith('/agents'));
    assert.ok(paths[3].path.endsWith('/_agents'));
  });
});
