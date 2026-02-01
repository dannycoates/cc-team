import {
  writeFile,
  copyFile,
  unlink,
  mkdtemp,
  rmdir,
  chmod,
  access,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { loadAgent } from './agents.js';
import { getAgentDirs } from './shared/paths.js';

// Frontmatter keys that map directly to CLI flags (not settings.json)
const CLI_FLAG_KEYS = {
  model: "--model",
  tools: "--tools",
  disallowedTools: "--disallowedTools",
  permissionMode: "--permission-mode",
};

/**
 * Check if a file exists
 * @param {string} path
 * @returns {Promise<boolean>}
 */
async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string[]} argv - process.argv.slice(2)
 * @param {{ cwd?: string }} [opts]
 */
export async function run(argv, opts = {}) {
  const cwd = opts.cwd ?? process.cwd();

  // Split on `--` separator
  const dashDashIdx = argv.indexOf("--");
  const ownArgs = dashDashIdx === -1 ? argv : argv.slice(0, dashDashIdx);
  const passthroughArgs = dashDashIdx === -1 ? [] : argv.slice(dashDashIdx + 1);

  // Extract agent name (first positional arg)
  const agentName = ownArgs.find((a) => !a.startsWith("-"));
  if (!agentName) {
    console.error(
      'Usage: cc-team <agent-name> [-p "query"] [--tasks <id>] [-- <claude-args>...]',
    );
    process.exit(1);
  }

  // Detect -p / --print mode
  const printIdx =
    ownArgs.indexOf("-p") !== -1
      ? ownArgs.indexOf("-p")
      : ownArgs.indexOf("--print");
  const printMode = printIdx !== -1;
  const printQuery = printMode ? ownArgs[printIdx + 1] : null;

  // Detect --tasks flag
  const tasksIdx = ownArgs.indexOf("--tasks");
  const taskListId = tasksIdx !== -1 ? ownArgs[tasksIdx + 1] : null;

  // Load agent using new loader
  const { agent, warning } = await loadAgent(agentName, { cwd });

  if (!agent) {
    console.error(`Agent not found: ${agentName}`);
    if (warning) {
      console.error(warning);
    } else {
      console.error("Searched:");
      for (const { path } of getAgentDirs(cwd)) {
        console.error(`  - ${join(path, `${agentName}.md`)}`);
      }
    }
    process.exit(1);
  }

  const { frontmatter, body } = agent;

  // Separate CLI-flag keys from settings keys
  const cliFlags = [];
  const settings = {};

  for (const [key, value] of Object.entries(frontmatter)) {
    if (key === "name" || key === "description" || key === "hooks") continue; // metadata only
    if (key in CLI_FLAG_KEYS) {
      cliFlags.push(CLI_FLAG_KEYS[key], String(value));
    } else {
      settings[key] = value;
    }
  }

  // Write temp settings.json
  const tmpDir = await mkdtemp(join(tmpdir(), "cc-team-"));

  // Create statusLine script showing agent name + context %
  const statusLinePath = join(tmpDir, "statusline.sh");
  await writeFile(
    statusLinePath,
    `#!/bin/bash
input=$(cat)
PCT=$(echo "$input" | jq -r '.context_window.used_percentage // 0')
echo "[${agentName}] Context: \${PCT}%"
`,
  );
  await chmod(statusLinePath, 0o755);

  settings.statusLine = { type: "command", command: statusLinePath };

  const settingsPath = join(tmpDir, "settings.json");
  await writeFile(settingsPath, JSON.stringify(settings, null, 2));

  // Cleanup helper
  const cleanup = async () => {
    try { await unlink(statusLinePath); } catch {}
    try { await unlink(settingsPath); } catch {}
    try { await rmdir(tmpDir); } catch {}
  };

  // Build spawn environment
  let spawnEnv = { ...process.env };

  // Copy cc-allow.toml if present in .config/cc-allow/
  const allowSrc = join(cwd, ".config", "cc-allow", `${agentName}.toml`);
  if (await exists(allowSrc)) {
    const allowDest = join(tmpDir, "cc-allow.toml");
    await copyFile(allowSrc, allowDest);
    spawnEnv.CC_ALLOW_CONFIG = allowDest;
  }

  // Set task list ID if --tasks flag provided
  if (taskListId) {
    spawnEnv.CLAUDE_CODE_TASK_LIST_ID = taskListId;
  }

  // Build claude args
  const claudeArgs = ["--settings", settingsPath, ...cliFlags];

  if (body) {
    claudeArgs.push("--system-prompt", body);
  }

  if (printMode) {
    claudeArgs.push("-p");
    if (printQuery) claudeArgs.push(printQuery);
  }

  claudeArgs.push(...passthroughArgs);
  // Spawn claude
  const child = spawn("claude", claudeArgs, {
    stdio: "inherit",
    cwd,
    env: spawnEnv,
  });

  process.on("SIGINT", () => {
    child.kill("SIGINT");
  });
  process.on("SIGTERM", () => {
    child.kill("SIGTERM");
  });

  child.on("close", (code) => {
    cleanup().then(() => process.exit(code ?? 0));
  });
}
