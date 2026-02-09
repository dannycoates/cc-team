import { readdir } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { getAgentDirs, getUserDir } from './shared/paths.js';
import { readTextFile, readJsonFile } from './shared/read-file.js';
import { parseFrontmatter } from './shared/frontmatter.js';

/**
 * @typedef {Object} AgentDef
 * @property {string} name - Agent name (filename without .md)
 * @property {object} frontmatter - Parsed YAML frontmatter
 * @property {string} body - Markdown content after frontmatter
 * @property {string} source - 'user' or 'project' or 'project-legacy'
 * @property {string} path - Absolute file path
 */

/**
 * @typedef {Object} AgentsResult
 * @property {Map<string, AgentDef>} agents - Keyed by agent name, higher precedence wins
 * @property {Array<{path: string, error: string}>} warnings - Parse errors, etc.
 */

/**
 * Get agent directories from enabled plugins
 * @param {Object} enabledPlugins - e.g. { "plugin-dev@claude-plugins-official": true }
 * @returns {Promise<{ scope: string, path: string }[]>}
 */
async function getPluginAgentDirs(enabledPlugins = {}) {
  const pluginsFile = join(getUserDir(), 'plugins', 'installed_plugins.json');
  const { data } = await readJsonFile(pluginsFile);
  if (!data?.plugins) return [];

  const dirs = [];
  for (const [pluginId, entries] of Object.entries(data.plugins)) {
    if (!enabledPlugins[pluginId]) continue;
    const entry = entries[0];
    if (entry?.installPath) {
      dirs.push({ scope: 'plugin', path: join(entry.installPath, 'agents') });
    }
  }
  return dirs;
}

/**
 * List .md files in a directory
 * @param {string} dir
 * @returns {Promise<string[]>} Array of filenames
 */
async function listMdFiles(dir) {
  try {
    const entries = await readdir(dir);
    return entries.filter(f => f.endsWith('.md'));
  } catch {
    return [];
  }
}

/**
 * Load all agent definitions (async)
 * Later directories override earlier for same-named agents.
 *
 * @param {Object} [options]
 * @param {string} [options.cwd]
 * @returns {Promise<AgentsResult>}
 */
export async function loadAgents(options = {}) {
  const { cwd = process.cwd(), enabledPlugins } = options;

  const pluginDirs = enabledPlugins ? await getPluginAgentDirs(enabledPlugins) : [];
  const dirs = [...pluginDirs, ...getAgentDirs(cwd)];
  const agents = new Map();
  const warnings = [];

  // Process directories in order (lowest to highest precedence)
  for (const { scope, path: dirPath } of dirs) {
    const files = await listMdFiles(dirPath);

    for (const file of files) {
      const name = basename(file, '.md');
      const filePath = join(dirPath, file);

      const { data, warning } = await readTextFile(filePath);

      if (warning) {
        warnings.push({ path: filePath, error: warning });
        continue;
      }

      if (data === null) continue;

      const { frontmatter, body } = parseFrontmatter(data);

      agents.set(name, {
        name,
        frontmatter,
        body,
        source: scope,
        path: filePath
      });
    }
  }

  return { agents, warnings };
}

/**
 * Load a specific agent by name (searches highest precedence first)
 *
 * @param {string} name
 * @param {Object} [options]
 * @param {string} [options.cwd]
 * @returns {Promise<{ agent: AgentDef|null, warning: string|null }>}
 */
export async function loadAgent(name, options = {}) {
  const { cwd = process.cwd(), enabledPlugins } = options;

  const pluginDirs = enabledPlugins ? await getPluginAgentDirs(enabledPlugins) : [];
  const dirs = [...pluginDirs, ...getAgentDirs(cwd)];

  // Search in reverse order (highest precedence first)
  for (const { scope, path: dirPath } of [...dirs].reverse()) {
    const filePath = join(dirPath, `${name}.md`);
    const { data, warning } = await readTextFile(filePath);

    if (warning) {
      return { agent: null, warning };
    }

    if (data !== null) {
      const { frontmatter, body } = parseFrontmatter(data);
      return {
        agent: {
          name,
          frontmatter,
          body,
          source: scope,
          path: filePath
        },
        warning: null
      };
    }
  }

  return { agent: null, warning: null };
}
