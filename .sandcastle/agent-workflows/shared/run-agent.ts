// Runs one factory agent: `npx tsx run-agent.ts <task>` hands
// .sandcastle/agent-workflows/<task>/prompt.md to Claude Code, once.
//
// Every agent gets the same harness. What differs is the prompt, and what the
// workflow around it checks afterwards. The agent holds the Claude token and
// nothing else.
import * as path from "node:path";
import * as sandcastle from "@ai-hero/sandcastle";
import { noSandbox } from "@ai-hero/sandcastle/sandboxes/no-sandbox";

const TASKS = ["explore", "implement", "test", "review"];

const task = process.argv[2] ?? "";
if (!TASKS.includes(task)) {
  console.error(`Usage: run-agent.ts <${TASKS.join("|")}>`);
  process.exit(1);
}

const token = process.env.CLAUDE_CODE_OAUTH_TOKEN;
if (!token) {
  console.error("Missing required env var: CLAUDE_CODE_OAUTH_TOKEN");
  process.exit(1);
}

await sandcastle.run({
  name: task,
  agent: sandcastle.claudeCode("claude-opus-5-5", {
    env: { CLAUDE_CODE_OAUTH_TOKEN: token },
    // The runner is a disposable GitHub Actions machine, and nobody is there
    // to approve a tool call. The workflow checks the agent's work instead.
    permissionMode: "bypassPermissions",
    captureSessions: false,
  }),
  sandbox: noSandbox(),
  branchStrategy: { type: "head" },
  logging: { type: "stdout" },
  promptFile: path.join(import.meta.dirname, "..", task, "prompt.md"),
});
