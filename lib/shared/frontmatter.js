import { parse as parseYaml } from '../../vendor/yaml/dist/index.js';

/**
 * @typedef {Object} FrontmatterResult
 * @property {object} frontmatter - Parsed YAML frontmatter (empty object if none)
 * @property {string} body - Content after frontmatter (trimmed)
 */

/**
 * Parse YAML frontmatter and body from a markdown string.
 * Frontmatter must be delimited by --- at start and end.
 *
 * @param {string} content - Raw markdown content
 * @returns {FrontmatterResult}
 */
export function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: content };
  }
  return {
    frontmatter: parseYaml(match[1]) ?? {},
    body: match[2].trim(),
  };
}
