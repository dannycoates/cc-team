import { getClaudeMdPaths } from './shared/paths.js';
import { readTextFile } from './shared/read-file.js';

/**
 * @typedef {Object} ClaudeMdSource
 * @property {string} scope - 'user', 'project', 'project-local', 'project-dir', 'project-dir-local'
 * @property {string} path - Absolute file path
 * @property {string} content - File content
 */

/**
 * @typedef {Object} ClaudeMdResult
 * @property {string} content - Combined markdown content (concatenated with separators)
 * @property {ClaudeMdSource[]} sources - Individual sources in load order
 * @property {Array<{path: string, error: string}>} warnings - Read errors
 */

/**
 * Load all CLAUDE.md files and combine them (async)
 * Files are concatenated in precedence order (user first, most specific last).
 *
 * @param {Object} [options]
 * @param {string} [options.cwd]
 * @param {string} [options.separator='\n\n---\n\n'] - Separator between files
 * @returns {Promise<ClaudeMdResult>}
 */
export async function loadClaudeMd(options = {}) {
  const { cwd = process.cwd(), separator = '\n\n---\n\n' } = options;

  const paths = getClaudeMdPaths(cwd);
  const sources = [];
  const warnings = [];

  // Read all files concurrently
  const results = await Promise.all(
    paths.map(async ({ scope, path }) => {
      const { data, warning } = await readTextFile(path);
      return { scope, path, data, warning };
    })
  );

  // Collect found files and warnings
  for (const { scope, path, data, warning } of results) {
    if (warning) {
      warnings.push({ path, error: warning });
    } else if (data !== null) {
      sources.push({ scope, path, content: data });
    }
    // Missing files (data === null, warning === null) are silently skipped
  }

  // Combine content
  const content = sources.map(s => s.content).join(separator);

  return { content, sources, warnings };
}
