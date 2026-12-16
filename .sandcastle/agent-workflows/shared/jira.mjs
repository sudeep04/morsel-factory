// The factory's only door into Jira. Workflow steps call it; the agent never
// does, and never holds the Jira token.
//
//   node jira.mjs read <KEY>             prints the ticket as Markdown
//   node jira.mjs comment <KEY> <file>   posts the file as a comment
//   node jira.mjs move <KEY> <status>    moves the ticket to that status
//
// Needs JIRA_BASE_URL (https://<site>.atlassian.net), JIRA_EMAIL and
// JIRA_API_TOKEN. Uses REST API v2, whose comment bodies are plain text.
import { readFileSync } from "node:fs";

// Every comment the factory posts ends with this line. `read` drops those
// comments, so the agent sees the humans' words and not the factory's
// status updates.
export const STATUS_MARKER = "(posted by the software factory)";

const [command, key, arg] = process.argv.slice(2);

if (!/^[A-Z][A-Z0-9]+-\d+$/.test(key ?? "")) {
  fail(`Not a Jira ticket key: ${JSON.stringify(key)}`);
}

const base = required("JIRA_BASE_URL").replace(/\/+$/, "");
const auth = Buffer.from(
  `${required("JIRA_EMAIL")}:${required("JIRA_API_TOKEN")}`,
).toString("base64");

if (command === "read") {
  const issue = await jira(
    "GET",
    `/rest/api/2/issue/${key}?fields=summary,description,comment`,
  );
  const { summary, description, comment } = issue.fields;
  const comments = (comment?.comments ?? []).filter(
    (c) => !String(c.body ?? "").includes(STATUS_MARKER),
  );
  let out = `# ${key}: ${summary}\n\n${description ?? "(no description)"}\n`;
  if (comments.length > 0) {
    out += "\n## Comments\n";
    for (const c of comments) {
      out += `\n### ${c.author?.displayName ?? "unknown"} (${c.created})\n\n${c.body}\n`;
    }
  }
  process.stdout.write(out);
} else if (command === "comment") {
  const body = `${readFileSync(arg, "utf8").trim()}\n\n${STATUS_MARKER}`;
  await jira("POST", `/rest/api/2/issue/${key}/comment`, { body });
  console.log(`Commented on ${key}`);
} else if (command === "move") {
  const { transitions } = await jira(
    "GET",
    `/rest/api/2/issue/${key}/transitions`,
  );
  const match = transitions.find(
    (t) => t.to?.name?.toLowerCase() === String(arg).toLowerCase(),
  );
  if (!match) {
    const names = transitions.map((t) => t.to?.name).join(", ");
    fail(`${key} cannot move to "${arg}". It can move to: ${names}`);
  }
  await jira("POST", `/rest/api/2/issue/${key}/transitions`, {
    transition: { id: match.id },
  });
  console.log(`Moved ${key} to ${match.to.name}`);
} else {
  fail(`Unknown command: ${command}`);
}

async function jira(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    fail(`Jira ${method} ${path} failed: ${res.status} ${await res.text()}`);
  }
  return res.status === 204 ? {} : res.json();
}

function required(name) {
  const value = process.env[name];
  if (!value) fail(`Missing required env var: ${name}`);
  return value;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
