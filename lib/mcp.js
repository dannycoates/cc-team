import { getMcpPaths } from './shared/paths.js';
import { readJsonFile } from './shared/read-file.js';

/**
 * @typedef {Object} McpResult
 * @property {object} config - Merged MCP configuration
 * @property {Object<string, {source: string, path: string}>} meta - Per-server source tracking
 * @property {Array<{path: string, error: string}>} warnings
 */

/**
 * Load and merge MCP configurations (async)
 * MCP servers are merged by name - project overrides user for same-named servers.
 *
 * @param {Object} [options]
 * @param {string} [options.cwd]
 * @returns {Promise<McpResult>}
 */
export async function loadMcpConfig(options = {}) {
  const { cwd = process.cwd() } = options;

  const paths = getMcpPaths(cwd);
  const warnings = [];

  // Read all files concurrently
  const results = await Promise.all(
    paths.map(async ({ scope, path }) => {
      const { data, warning } = await readJsonFile(path);
      if (warning) {
        warnings.push({ path, error: warning });
      }
      return { scope, path, data };
    })
  );

  // Merge MCP servers - later scopes override earlier for same server name
  const mcpServers = {};
  const meta = {};

  for (const { scope, path, data } of results) {
    if (!data || !data.mcpServers) continue;

    for (const [serverName, serverConfig] of Object.entries(data.mcpServers)) {
      mcpServers[serverName] = serverConfig;
      meta[`mcpServers.${serverName}`] = { source: scope, path };
    }
  }

  return {
    config: { mcpServers },
    meta,
    warnings
  };
}
