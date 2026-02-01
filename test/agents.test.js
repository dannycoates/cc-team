import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadAgents, loadAgent } from '../lib/agents.js';

describe('agents.js', () => {
  let tmpDir;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'agents-test-'));
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  describe('loadAgents', () => {
    test('returns result (may include user agents)', async () => {
      const result = await loadAgents({ cwd: tmpDir });
      // May include agents from ~/.claude/agents/
      assert.ok(result.agents instanceof Map);
      assert.ok(Array.isArray(result.warnings));
    });

    test('loads agents from .claude/agents directory', async () => {
      await mkdir(join(tmpDir, '.claude', 'agents'), { recursive: true });
      await writeFile(
        join(tmpDir, '.claude', 'agents', 'test-project-agent.md'),
        `---
name: test-project-agent
model: sonnet
---
You are a test agent.`
      );

      const result = await loadAgents({ cwd: tmpDir });
      const agent = result.agents.get('test-project-agent');
      assert.ok(agent);
      assert.strictEqual(agent.name, 'test-project-agent');
      assert.strictEqual(agent.frontmatter.model, 'sonnet');
      assert.strictEqual(agent.body, 'You are a test agent.');
      assert.strictEqual(agent.source, 'project');
    });

    test('loads agents from legacy _agents directory', async () => {
      await mkdir(join(tmpDir, '_agents'), { recursive: true });
      await writeFile(
        join(tmpDir, '_agents', 'test-legacy-agent.md'),
        `---
name: test-legacy-agent
---
Review code.`
      );

      const result = await loadAgents({ cwd: tmpDir });
      const agent = result.agents.get('test-legacy-agent');
      assert.ok(agent);
      assert.strictEqual(agent.source, 'project-legacy');
    });

    test('higher precedence directory overrides lower', async () => {
      await mkdir(join(tmpDir, '.claude', 'agents'), { recursive: true });
      await mkdir(join(tmpDir, '_agents'), { recursive: true });

      await writeFile(
        join(tmpDir, '.claude', 'agents', 'planner.md'),
        `---
model: sonnet
---
From .claude/agents`
      );
      await writeFile(
        join(tmpDir, '_agents', 'planner.md'),
        `---
model: opus
---
From _agents`
      );

      const result = await loadAgents({ cwd: tmpDir });
      const agent = result.agents.get('planner');
      // _agents has higher precedence than .claude/agents
      assert.strictEqual(agent.frontmatter.model, 'opus');
      assert.strictEqual(agent.source, 'project-legacy');
    });

    test('loads multiple agents', async () => {
      await mkdir(join(tmpDir, '_agents'), { recursive: true });
      await writeFile(join(tmpDir, '_agents', 'test-multi-1.md'), '---\nname: test-multi-1\n---\nBody1');
      await writeFile(join(tmpDir, '_agents', 'test-multi-2.md'), '---\nname: test-multi-2\n---\nBody2');

      const result = await loadAgents({ cwd: tmpDir });
      assert.ok(result.agents.has('test-multi-1'));
      assert.ok(result.agents.has('test-multi-2'));
    });
  });

  describe('loadAgent', () => {
    test('returns null for missing agent', async () => {
      const result = await loadAgent('nonexistent', { cwd: tmpDir });
      assert.strictEqual(result.agent, null);
      assert.strictEqual(result.warning, null);
    });

    test('loads specific agent by name', async () => {
      await mkdir(join(tmpDir, '_agents'), { recursive: true });
      await writeFile(
        join(tmpDir, '_agents', 'planner.md'),
        `---
model: opus
---
Plan things.`
      );

      const result = await loadAgent('planner', { cwd: tmpDir });
      assert.strictEqual(result.agent.name, 'planner');
      assert.strictEqual(result.agent.frontmatter.model, 'opus');
      assert.strictEqual(result.agent.body, 'Plan things.');
    });

    test('searches highest precedence first', async () => {
      await mkdir(join(tmpDir, '.claude', 'agents'), { recursive: true });
      await mkdir(join(tmpDir, '_agents'), { recursive: true });

      await writeFile(join(tmpDir, '.claude', 'agents', 'test.md'), '---\nsource: lower\n---\nLower');
      await writeFile(join(tmpDir, '_agents', 'test.md'), '---\nsource: higher\n---\nHigher');

      const result = await loadAgent('test', { cwd: tmpDir });
      // Should find _agents version first (highest precedence)
      assert.strictEqual(result.agent.frontmatter.source, 'higher');
    });

    test('handles agent without frontmatter', async () => {
      await mkdir(join(tmpDir, '_agents'), { recursive: true });
      await writeFile(join(tmpDir, '_agents', 'simple.md'), 'Just a body without frontmatter.');

      const result = await loadAgent('simple', { cwd: tmpDir });
      assert.deepStrictEqual(result.agent.frontmatter, {});
      assert.strictEqual(result.agent.body, 'Just a body without frontmatter.');
    });
  });
});
