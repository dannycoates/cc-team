import { getSettingsPaths } from './shared/paths.js';
import { readJsonFile } from './shared/read-file.js';
import { mergeSettings } from './shared/merge.js';

/**
 * @typedef {Object} SettingsResult
 * @property {object} settings - Merged settings
 * @property {Object<string, {source: string, path: string}>} meta - Source tracking (per-item for arrays)
 * @property {Array<{path: string, error: string}>} warnings - Non-fatal errors
 */

/**
 * Load and merge all settings.json files following Claude hierarchy (async)
 * @param {Object} [options]
 * @param {string} [options.cwd] - Project directory (default: process.cwd())
 * @param {boolean} [options.includeManaged=true] - Include managed settings
 * @returns {Promise<SettingsResult>}
 */
export async function loadSettings(options = {}) {
  const { cwd = process.cwd(), includeManaged = true } = options;

  const paths = getSettingsPaths(cwd);

  // Read all files concurrently
  const layers = await Promise.all(
    paths
      .filter(({ scope }) => scope !== 'managed' || includeManaged)
      .map(async ({ scope, path }) => {
        const { data, warning } = await readJsonFile(path);
        return { scope, path, data, warning };
      })
  );

  return mergeSettings(layers);
}

/**
 * Load settings from a specific scope only (no merging, async)
 * @param {'managed'|'user'|'project'|'local'} scope
 * @param {Object} [options]
 * @param {string} [options.cwd]
 * @returns {Promise<{ data: object|null, warning: string|null }>}
 */
export async function loadSettingsScope(scope, options = {}) {
  const { cwd = process.cwd() } = options;

  const paths = getSettingsPaths(cwd);
  const entry = paths.find(p => p.scope === scope);

  if (!entry) {
    return { data: null, warning: `Unknown scope: ${scope}` };
  }

  return readJsonFile(entry.path);
}
