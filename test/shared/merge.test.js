import { test, describe } from 'node:test';
import assert from 'node:assert';
import { mergeSettings, getKeyPaths } from '../../lib/shared/merge.js';

describe('merge.js', () => {
  describe('getKeyPaths', () => {
    test('returns paths for flat object', () => {
      const paths = getKeyPaths({ a: 1, b: 'two' });
      assert.deepStrictEqual(paths.sort(), ['a', 'b']);
    });

    test('returns paths for nested object', () => {
      const paths = getKeyPaths({ a: { b: { c: 1 } } });
      assert.deepStrictEqual(paths, ['a.b.c']);
    });

    test('returns indexed paths for arrays', () => {
      const paths = getKeyPaths({ items: ['a', 'b', 'c'] });
      assert.deepStrictEqual(paths, ['items[0]', 'items[1]', 'items[2]']);
    });

    test('handles nested arrays', () => {
      const paths = getKeyPaths({ permissions: { allow: ['Read(*)', 'Write(*)'] } });
      assert.deepStrictEqual(paths, ['permissions.allow[0]', 'permissions.allow[1]']);
    });
  });

  describe('mergeSettings', () => {
    test('returns empty result for empty layers', () => {
      const result = mergeSettings([]);
      assert.deepStrictEqual(result.settings, {});
      assert.deepStrictEqual(result.meta, {});
      assert.deepStrictEqual(result.warnings, []);
    });

    test('returns empty result for layers with null data', () => {
      const result = mergeSettings([
        { scope: 'user', path: '/path/user.json', data: null, warning: null }
      ]);
      assert.deepStrictEqual(result.settings, {});
    });

    test('primitive values are overwritten by higher precedence', () => {
      const result = mergeSettings([
        { scope: 'user', path: '/user.json', data: { model: 'sonnet' }, warning: null },
        { scope: 'project', path: '/project.json', data: { model: 'opus' }, warning: null }
      ]);
      assert.strictEqual(result.settings.model, 'opus');
      assert.deepStrictEqual(result.meta.model, { source: 'project', path: '/project.json' });
    });

    test('objects are deep merged', () => {
      const result = mergeSettings([
        { scope: 'user', path: '/user.json', data: { a: { b: 1, c: 2 } }, warning: null },
        { scope: 'project', path: '/project.json', data: { a: { c: 3, d: 4 } }, warning: null }
      ]);
      assert.deepStrictEqual(result.settings.a, { b: 1, c: 3, d: 4 });
    });

    test('arrays are concatenated', () => {
      const result = mergeSettings([
        { scope: 'user', path: '/user.json', data: { items: ['a', 'b'] }, warning: null },
        { scope: 'project', path: '/project.json', data: { items: ['c'] }, warning: null }
      ]);
      assert.deepStrictEqual(result.settings.items, ['a', 'b', 'c']);
    });

    test('array items track per-item source', () => {
      const result = mergeSettings([
        { scope: 'user', path: '/user.json', data: { permissions: { allow: ['Bash(npm *)'] } }, warning: null },
        { scope: 'project', path: '/project.json', data: { permissions: { allow: ['Read(*)'] } }, warning: null }
      ]);
      assert.deepStrictEqual(result.meta['permissions.allow[0]'], { source: 'user', path: '/user.json' });
      assert.deepStrictEqual(result.meta['permissions.allow[1]'], { source: 'project', path: '/project.json' });
    });

    test('warnings are aggregated from layers', () => {
      const result = mergeSettings([
        { scope: 'user', path: '/user.json', data: { a: 1 }, warning: null },
        { scope: 'project', path: '/project.json', data: null, warning: 'Invalid JSON' },
        { scope: 'local', path: '/local.json', data: null, warning: 'Permission denied' }
      ]);
      assert.strictEqual(result.warnings.length, 2);
      assert.deepStrictEqual(result.warnings[0], { path: '/project.json', error: 'Invalid JSON' });
      assert.deepStrictEqual(result.warnings[1], { path: '/local.json', error: 'Permission denied' });
    });

    test('null/undefined values do not overwrite', () => {
      const result = mergeSettings([
        { scope: 'user', path: '/user.json', data: { model: 'sonnet', temp: 0.5 }, warning: null },
        { scope: 'project', path: '/project.json', data: { model: null, temp: undefined }, warning: null }
      ]);
      assert.strictEqual(result.settings.model, 'sonnet');
      assert.strictEqual(result.settings.temp, 0.5);
    });

    test('full integration example from plan', () => {
      const layers = [
        {
          scope: 'user', path: '/home/user/.claude/settings.json',
          data: { permissions: { allow: ['Bash(npm *)'] }, model: 'sonnet' },
          warning: null
        },
        {
          scope: 'project', path: '/project/.claude/settings.json',
          data: { permissions: { allow: ['Read(*)'], deny: ['Bash(rm *)'] } },
          warning: null
        },
        {
          scope: 'local', path: '/project/.claude/settings.local.json',
          data: null,
          warning: 'Invalid JSON: Unexpected token at position 5'
        }
      ];

      const result = mergeSettings(layers);

      assert.deepStrictEqual(result.settings.permissions.allow, ['Bash(npm *)', 'Read(*)']);
      assert.deepStrictEqual(result.settings.permissions.deny, ['Bash(rm *)']);
      assert.strictEqual(result.settings.model, 'sonnet');

      assert.deepStrictEqual(result.meta['permissions.allow[0]'], { source: 'user', path: '/home/user/.claude/settings.json' });
      assert.deepStrictEqual(result.meta['permissions.allow[1]'], { source: 'project', path: '/project/.claude/settings.json' });
      assert.deepStrictEqual(result.meta['permissions.deny[0]'], { source: 'project', path: '/project/.claude/settings.json' });
      assert.deepStrictEqual(result.meta.model, { source: 'user', path: '/home/user/.claude/settings.json' });

      assert.strictEqual(result.warnings.length, 1);
      assert.strictEqual(result.warnings[0].path, '/project/.claude/settings.local.json');
    });
  });
});
