import { readFile } from 'node:fs/promises';

/**
 * @typedef {Object} ReadResult
 * @property {string|object|null} data - File content or null if not found
 * @property {string|null} warning - Error message if file exists but couldn't be read/parsed
 */

/**
 * Read a text file (async)
 * - Returns { data: string, warning: null } on success
 * - Returns { data: null, warning: null } if file doesn't exist
 * - Returns { data: null, warning: string } if file exists but is unreadable
 *
 * @param {string} filePath
 * @returns {Promise<ReadResult>}
 */
export async function readTextFile(filePath) {
  try {
    const data = await readFile(filePath, 'utf-8');
    return { data, warning: null };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { data: null, warning: null };
    }
    return { data: null, warning: `${err.code || 'Error'}: ${err.message}` };
  }
}

/**
 * Read and parse a JSON file (async)
 * - Returns { data: object, warning: null } on success
 * - Returns { data: null, warning: null } if file doesn't exist
 * - Returns { data: null, warning: string } if file exists but is invalid/unreadable
 *
 * @param {string} filePath
 * @returns {Promise<ReadResult>}
 */
export async function readJsonFile(filePath) {
  const { data, warning } = await readTextFile(filePath);

  if (warning !== null) {
    return { data: null, warning };
  }

  if (data === null) {
    return { data: null, warning: null };
  }

  try {
    return { data: JSON.parse(data), warning: null };
  } catch (err) {
    return { data: null, warning: `Invalid JSON: ${err.message}` };
  }
}
