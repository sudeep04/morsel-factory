import * as path from "node:path";
import * as sandcastle from "@ai-hero/sandcastle";
import { noSandbox } from "@ai-hero/sandcastle/sandboxes/no-sandbox";

// The implementer run. The workflow (.github/workflows/agent-implement.yml)
// has already checked the repo out on a fresh branch, set up and seeded the
// database, and written the Jira ticket to /tmp/ticket.md. The agent builds
// the ticket and commits. It does not push or open the pull request, and it
// holds no GitHub or Jira token to do either: the workflow steps after this
// one do that.

const token = process.env.CLAUDE_CODE_OAUTH_TOKEN;
if (!token) {
  console.error("Missing required env var: CLAUDE_CODE_OAUTH_TOKEN");
  process.exit(1);
}

await sandcastle.run({
  name: "implement",
  agent: sandcastle.claudeCode("claude-opus-5-5", {
    env: { CLAUDE_CODE_OAUTH_TOKEN: token },
    // The runner is a disposable GitHub Actions VM, so the agent may use any
    // tool without asking, as in the course's factory. Sandcastle's
    // no-sandbox provider leaves permissions to us, so we say so explicitly.
    permissionMode: "bypassPermissions",
    // The Actions run page is our log; nothing needs the session file.
    captureSessions: false,
  }),
  sandbox: noSandbox(),
  // Work on the branch the workflow already checked out.
  branchStrategy: { type: "head" },
  logging: { type: "stdout" },
  promptFile: path.join(import.meta.dirname, "prompt.md"),
});
