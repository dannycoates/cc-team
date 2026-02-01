import { platform, homedir } from 'node:os';
import { join } from 'node:path';

const MANAGED_DIRS = {
  darwin: '/Library/Application Support/ClaudeCode',
  linux: '/etc/claude-code',
  win32: 'C:\\Program Files\\ClaudeCode'
};

/**
 * Get managed settings directory path for current platform
 * @returns {string}
 */
export function getManagedDir() {
  return MANAGED_DIRS[platform()] ?? MANAGED_DIRS.linux;
}

/**
 * Get user config directory (~/.claude)
 * @returns {string}
 */
export function getUserDir() {
  return join(homedir(), '.claude');
}

/**
 * Get project config directory (.claude relative to cwd)
 * @param {string} [cwd=process.cwd()]
 * @returns {string}
 */
export function getProjectDir(cwd = process.cwd()) {
  return join(cwd, '.claude');
}

/**
 * Get all settings.json paths in precedence order (lowest → highest)
 * @param {string} [cwd]
 * @returns {{ scope: string, path: string }[]}
 */
export function getSettingsPaths(cwd = process.cwd()) {
  return [
    { scope: 'user', path: join(getUserDir(), 'settings.json') },
    { scope: 'project', path: join(getProjectDir(cwd), 'settings.json') },
    { scope: 'local', path: join(getProjectDir(cwd), 'settings.local.json') },
    { scope: 'managed', path: join(getManagedDir(), 'managed-settings.json') }
  ];
}

/**
 * Get all MCP config paths in precedence order (lowest → highest)
 * @param {string} [cwd]
 * @returns {{ scope: string, path: string }[]}
 */
export function getMcpPaths(cwd = process.cwd()) {
  return [
    { scope: 'user', path: join(homedir(), '.claude.json') },
    { scope: 'project', path: join(cwd, '.mcp.json') }
  ];
}

/**
 * Get all CLAUDE.md paths in precedence order (lowest → highest for concatenation)
 * @param {string} [cwd]
 * @returns {{ scope: string, path: string }[]}
 */
export function getClaudeMdPaths(cwd = process.cwd()) {
  return [
    { scope: 'user', path: join(getUserDir(), 'CLAUDE.md') },
    { scope: 'project', path: join(cwd, 'CLAUDE.md') },
    { scope: 'project-local', path: join(cwd, 'CLAUDE.local.md') },
    { scope: 'project-dir', path: join(getProjectDir(cwd), 'CLAUDE.md') },
    { scope: 'project-dir-local', path: join(getProjectDir(cwd), 'CLAUDE.local.md') }
  ];
}

/**
 * Get all agent directories in precedence order (lowest → highest)
 * Includes legacy paths (agents/, _agents/) for backward compatibility
 * @param {string} [cwd]
 * @returns {{ scope: string, path: string }[]}
 */
export function getAgentDirs(cwd = process.cwd()) {
  return [
    { scope: 'user', path: join(getUserDir(), 'agents') },
    { scope: 'project', path: join(getProjectDir(cwd), 'agents') },
    { scope: 'project-legacy', path: join(cwd, 'agents') },
    { scope: 'project-legacy', path: join(cwd, '_agents') }
  ];
}
