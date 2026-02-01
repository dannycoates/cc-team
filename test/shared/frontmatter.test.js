import { test, describe } from 'node:test';
import assert from 'node:assert';
import { parseFrontmatter } from '../../lib/shared/frontmatter.js';

describe('frontmatter.js', () => {
  test('parses valid frontmatter', () => {
    const content = `---
name: planner
model: sonnet
---
You are a planning agent.`;

    const { frontmatter, body } = parseFrontmatter(content);
    assert.deepStrictEqual(frontmatter, { name: 'planner', model: 'sonnet' });
    assert.strictEqual(body, 'You are a planning agent.');
  });

  test('handles no frontmatter', () => {
    const content = 'Just plain content without frontmatter.';
    const { frontmatter, body } = parseFrontmatter(content);
    assert.deepStrictEqual(frontmatter, {});
    assert.strictEqual(body, content);
  });

  test('handles empty content', () => {
    const { frontmatter, body } = parseFrontmatter('');
    assert.deepStrictEqual(frontmatter, {});
    assert.strictEqual(body, '');
  });

  test('handles Windows line endings', () => {
    const content = '---\r\nname: test\r\n---\r\nBody content';
    const { frontmatter, body } = parseFrontmatter(content);
    assert.deepStrictEqual(frontmatter, { name: 'test' });
    assert.strictEqual(body, 'Body content');
  });

  test('handles frontmatter with array values', () => {
    const content = `---
tools:
  - Read
  - Write
  - Glob
---
Body`;

    const { frontmatter, body } = parseFrontmatter(content);
    assert.deepStrictEqual(frontmatter.tools, ['Read', 'Write', 'Glob']);
    assert.strictEqual(body, 'Body');
  });

  test('trims body content', () => {
    const content = `---
name: test
---

  Body with whitespace

`;
    const { frontmatter, body } = parseFrontmatter(content);
    assert.strictEqual(body, 'Body with whitespace');
  });

  test('handles empty frontmatter', () => {
    // Empty frontmatter (no content between ---) doesn't match the regex pattern
    // This matches the behavior of the original run.js implementation
    const content = `---
---
Body content`;
    const { frontmatter, body } = parseFrontmatter(content);
    assert.deepStrictEqual(frontmatter, {});
    // Since pattern doesn't match, full content is returned as body
    assert.strictEqual(body, content);
  });

  test('handles content with --- in body', () => {
    const content = `---
name: test
---
This is the body.
---
This is still the body.`;

    const { frontmatter, body } = parseFrontmatter(content);
    assert.deepStrictEqual(frontmatter, { name: 'test' });
    assert.ok(body.includes('This is still the body.'));
  });
});
