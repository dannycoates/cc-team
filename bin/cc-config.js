#!/usr/bin/env node
import { resolve } from "node:path";
import { loadSettings, loadMcpConfig, loadClaudeMd } from "../lib/index.js";

const COLORS = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  yellow: "\x1b[33m",
  green: "\x1b[32m",
  magenta: "\x1b[35m",
  red: "\x1b[31m",
};

function header(text) {
  console.log(`\n${COLORS.bold}${COLORS.cyan}═══ ${text} ═══${COLORS.reset}\n`);
}

function subheader(text) {
  console.log(`${COLORS.bold}${text}${COLORS.reset}`);
}

function printMeta(meta) {
  if (!Object.keys(meta).length) return;
  console.log(`${COLORS.dim}Sources:${COLORS.reset}`);
  for (const [key, { source, path }] of Object.entries(meta)) {
    console.log(`  ${COLORS.yellow}${key}${COLORS.reset} ← ${COLORS.dim}${source}${COLORS.reset} (${path})`);
  }
}

function printWarnings(warnings) {
  if (!warnings.length) return;
  console.log(`${COLORS.red}Warnings:${COLORS.reset}`);
  for (const { path, error } of warnings) {
    console.log(`  ${COLORS.red}✗${COLORS.reset} ${path}: ${error}`);
  }
}

function printJson(obj) {
  const json = JSON.stringify(obj, null, 2);
  // Simple syntax highlighting
  const highlighted = json
    .replace(/"([^"]+)":/g, `${COLORS.green}"$1"${COLORS.reset}:`)
    .replace(/: "([^"]+)"/g, `: ${COLORS.yellow}"$1"${COLORS.reset}`)
    .replace(/: (\d+)/g, `: ${COLORS.magenta}$1${COLORS.reset}`)
    .replace(/: (true|false)/g, `: ${COLORS.cyan}$1${COLORS.reset}`);
  console.log(highlighted);
}

async function main() {
  const pathArg = process.argv[2];
  const cwd = pathArg ? resolve(pathArg) : process.cwd();

  console.log(`${COLORS.dim}Configuration for: ${cwd}${COLORS.reset}`);

  // Load all configs concurrently
  const [settings, mcp, claudeMd] = await Promise.all([
    loadSettings({ cwd }),
    loadMcpConfig({ cwd }),
    loadClaudeMd({ cwd }),
  ]);

  // Settings
  header("Settings");
  if (Object.keys(settings.settings).length) {
    printJson(settings.settings);
    console.log();
    printMeta(settings.meta);
  } else {
    console.log(`${COLORS.dim}(no settings found)${COLORS.reset}`);
  }
  printWarnings(settings.warnings);

  // MCP
  header("MCP Servers");
  if (Object.keys(mcp.config.mcpServers).length) {
    printJson(mcp.config);
    console.log();
    printMeta(mcp.meta);
  } else {
    console.log(`${COLORS.dim}(no MCP servers configured)${COLORS.reset}`);
  }
  printWarnings(mcp.warnings);

  // CLAUDE.md
  header("CLAUDE.md Files");
  if (claudeMd.sources.length) {
    for (const { scope, path, content } of claudeMd.sources) {
      subheader(`${scope}: ${path}`);
      // Show first few lines as preview
      const lines = content.split("\n").slice(0, 10);
      for (const line of lines) {
        console.log(`  ${COLORS.dim}${line}${COLORS.reset}`);
      }
      if (content.split("\n").length > 10) {
        console.log(`  ${COLORS.dim}... (${content.split("\n").length - 10} more lines)${COLORS.reset}`);
      }
      console.log();
    }
  } else {
    console.log(`${COLORS.dim}(no CLAUDE.md files found)${COLORS.reset}`);
  }
  printWarnings(claudeMd.warnings);

  console.log();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
