/**
 * @typedef {Object} MergeResult
 * @property {object} settings - Merged settings object
 * @property {Object<string, {source: string, path: string}>} meta - Source tracking for each key path
 * @property {Array<{path: string, error: string}>} warnings - Non-fatal issues encountered
 */

/**
 * @typedef {Object} Layer
 * @property {string} scope - Scope name ('user', 'project', 'local', 'managed')
 * @property {string} path - File path
 * @property {object|null} data - Parsed data (null if file missing/invalid)
 * @property {string|null} warning - Warning message if data is null due to error
 */

/**
 * Get all key paths from an object (dot-notation, with array indices)
 * @param {object} obj
 * @param {string} [prefix='']
 * @returns {string[]}
 */
export function getKeyPaths(obj, prefix = '') {
  const paths = [];

  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (Array.isArray(value)) {
      value.forEach((_, i) => {
        paths.push(`${path}[${i}]`);
      });
    } else if (value !== null && typeof value === 'object') {
      paths.push(...getKeyPaths(value, path));
    } else {
      paths.push(path);
    }
  }

  return paths;
}

/**
 * Deep merge two objects, concatenating arrays
 * @param {object} target
 * @param {object} source
 * @returns {object}
 */
function deepMerge(target, source) {
  const result = { ...target };

  for (const [key, value] of Object.entries(source)) {
    if (value === null || value === undefined) {
      continue;
    }

    if (Array.isArray(value)) {
      result[key] = Array.isArray(result[key])
        ? [...result[key], ...value]
        : [...value];
    } else if (typeof value === 'object') {
      result[key] = typeof result[key] === 'object' && !Array.isArray(result[key])
        ? deepMerge(result[key] || {}, value)
        : value;
    } else {
      result[key] = value;
    }
  }

  return result;
}

/**
 * Track source info for all paths in an object
 * @param {object} obj
 * @param {string} scope
 * @param {string} filePath
 * @param {object} existingMeta - Existing meta to merge into
 * @param {object} existingSettings - Existing settings to check array lengths
 * @param {string} [prefix='']
 * @returns {Object<string, {source: string, path: string}>}
 */
function trackSources(obj, scope, filePath, existingMeta, existingSettings, prefix = '') {
  const meta = { ...existingMeta };

  for (const [key, value] of Object.entries(obj)) {
    if (value === null || value === undefined) {
      continue;
    }

    const path = prefix ? `${prefix}.${key}` : key;

    if (Array.isArray(value)) {
      // Get the current array length in existing settings to determine starting index
      const existingArray = getNestedValue(existingSettings, path);
      const startIdx = Array.isArray(existingArray) ? existingArray.length : 0;

      value.forEach((_, i) => {
        meta[`${path}[${startIdx + i}]`] = { source: scope, path: filePath };
      });
    } else if (typeof value === 'object') {
      Object.assign(meta, trackSources(value, scope, filePath, {}, existingSettings, path));
    } else {
      meta[path] = { source: scope, path: filePath };
    }
  }

  return meta;
}

/**
 * Get nested value from object by dot-notation path
 * @param {object} obj
 * @param {string} path
 * @returns {any}
 */
function getNestedValue(obj, path) {
  return path.split('.').reduce((o, k) => o?.[k], obj);
}

/**
 * Deep merge settings with source tracking
 * - Arrays are concatenated (with per-item source tracking)
 * - Objects are recursively merged
 * - Primitives are overwritten by higher precedence
 *
 * @param {Layer[]} layers - Settings from lowest to highest precedence
 * @returns {MergeResult}
 */
export function mergeSettings(layers) {
  let settings = {};
  let meta = {};
  const warnings = [];

  for (const layer of layers) {
    if (layer.warning) {
      warnings.push({ path: layer.path, error: layer.warning });
    }

    if (layer.data === null) {
      continue;
    }

    // Track sources before merging (to get correct array indices)
    meta = trackSources(layer.data, layer.scope, layer.path, meta, settings);

    // Deep merge
    settings = deepMerge(settings, layer.data);
  }

  return { settings, meta, warnings };
}
