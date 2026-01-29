import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  existsSync,
  unlinkSync,
  mkdtempSync,
  rmdirSync,
  chmodSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir, homedir } from "node:os";
import { spawn } from "node:child_process";
import { parse as parseYaml } from "../vendor/yaml/dist/index.js";

// Frontmatter keys that map directly to CLI flags (not settings.json)
const CLI_FLAG_KEYS = {
  model: "--model",
  tools: "--tools",
  disallowedTools: "--disallowedTools",
  permissionMode: "--permission-mode",
};

/**
 * Parse YAML frontmatter and body from a markdown string.
 * @param {string} content
 * @returns {{ frontmatter: Record<string, any>, body: string }}
 */
function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: content };
  }
  return {
    frontmatter: parseYaml(match[1]) ?? {},
    body: match[2].trim(),
  };
}

/**
 * @param {string[]} argv - process.argv.slice(2)
 * @param {{ cwd?: string }} [opts]
 */
export function run(argv, opts = {}) {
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

  // Load agent.md - search in priority order
  const searchPaths = [
    join(cwd, "_agents", `${agentName}.md`),
    join(cwd, "agents", `${agentName}.md`),
    join(cwd, ".claude", "agents", `${agentName}.md`),
    join(homedir(), ".claude", "agents", `${agentName}.md`),
  ];

  let agentPath;
  let content;
  for (const path of searchPaths) {
    if (existsSync(path)) {
      agentPath = path;
      content = readFileSync(path, "utf-8");
      break;
    }
  }

  if (!content) {
    console.error(`Agent not found: ${agentName}`);
    console.error("Searched:");
    for (const path of searchPaths) {
      console.error(`  - ${path}`);
    }
    process.exit(1);
  }

  const { frontmatter, body } = parseFrontmatter(content);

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
  const tmpDir = mkdtempSync(join(tmpdir(), "cc-team-"));

  // Create statusLine script showing agent name + context %
  const statusLinePath = join(tmpDir, "statusline.sh");
  writeFileSync(
    statusLinePath,
    `#!/bin/bash
input=$(cat)
PCT=$(echo "$input" | jq -r '.context_window.used_percentage // 0')
echo "[${agentName}] Context: \${PCT}%"
`,
  );
  chmodSync(statusLinePath, 0o755);

  settings.statusLine = { type: "command", command: statusLinePath };

  const settingsPath = join(tmpDir, "settings.json");
  writeFileSync(settingsPath, JSON.stringify(settings, null, 2));

  // Cleanup helper
  const cleanup = () => {
    try {
      unlinkSync(statusLinePath);
    } catch {}
    try {
      unlinkSync(settingsPath);
    } catch {}
    try {
      rmdirSync(tmpDir);
    } catch {}
  };

  // Build spawn environment
  let spawnEnv = { ...process.env };

  // Copy cc-allow.toml if present in .config/cc-allow/
  const allowSrc = join(cwd, ".config", "cc-allow", `${agentName}.toml`);
  if (existsSync(allowSrc)) {
    const allowDest = join(tmpDir, "cc-allow.toml");
    copyFileSync(allowSrc, allowDest);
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
    cleanup();
    process.exit(code ?? 0);
  });
}
