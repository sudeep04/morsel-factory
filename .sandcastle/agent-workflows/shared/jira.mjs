// The factory's only door into Jira. Workflow steps call it; the agents never
// do, and never hold the Jira token.
//
//   node jira.mjs read <KEY>                   the ticket as Markdown
//   node jira.mjs others <KEY>                 the project's other tickets, for
//                                              the explorer's duplicate check
//   node jira.mjs comment <KEY> <file>         posts the file as a status comment
//   node jira.mjs findings <KEY> <file>        posts the file as the explorer's
//                                              findings, which later agents read
//   node jira.mjs move <KEY> <status>          moves the ticket to that status
//   node jira.mjs duplicate <KEY> <ORIGINAL>   links KEY as a duplicate of ORIGINAL
//
// Needs JIRA_BASE_URL (https://<site>.atlassian.net), JIRA_EMAIL and
// JIRA_API_TOKEN. Comments go through REST API v2, whose bodies are plain text.
import { readFileSync } from "node:fs";

// Every status comment the factory posts ends with this line. `read` drops
// those, so the agents see the humans' words and not the factory's chatter.
export const STATUS_MARKER = "(posted by the software factory)";
// The explorer's findings end with this one instead. `read` keeps them: the
// implementer, tester and reviewer all start from what the explorer found.
export const FINDINGS_MARKER = "(explore findings from the software factory)";

const KEY_RE = /^[A-Z][A-Z0-9]+-\d+$/;
const [command, key, arg] = process.argv.slice(2);

if (!KEY_RE.test(key ?? "")) {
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
      const who = String(c.body).includes(FINDINGS_MARKER)
        ? "The explorer (an agent)"
        : (c.author?.displayName ?? "unknown");
      out += `\n### ${who} (${c.created})\n\n${c.body}\n`;
    }
  }
  process.stdout.write(out);
} else if (command === "others") {
  const project = key.split("-")[0];
  const jql = `project = ${project} AND key != ${key} ORDER BY key ASC`;
  const data = await jira(
    "GET",
    `/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}` +
      "&fields=summary,status,description,created&maxResults=50",
  );
  const issues = data.issues ?? [];
  let out = `# The other tickets in ${project}\n`;
  if (issues.length === 0) out += "\n(none)\n";
  for (const i of issues) {
    const text = adfToText(i.fields.description).trim() || "(no description)";
    out +=
      `\n## ${i.key}: ${i.fields.summary}\n\n` +
      `Status: ${i.fields.status?.name}. Created: ${i.fields.created}.\n\n` +
      `${text.length > 800 ? `${text.slice(0, 800)}…` : text}\n`;
  }
  process.stdout.write(out);
} else if (command === "comment" || command === "findings") {
  const marker = command === "findings" ? FINDINGS_MARKER : STATUS_MARKER;
  const body = `${readFileSync(arg, "utf8").trim()}\n\n${marker}`;
  await jira("POST", `/rest/api/2/issue/${key}/comment`, { body });
  console.log(`Commented on ${key}`);
} else if (command === "move") {
  const issue = await jira("GET", `/rest/api/2/issue/${key}?fields=status`);
  if (issue.fields.status?.name?.toLowerCase() === String(arg).toLowerCase()) {
    console.log(`${key} is already in ${issue.fields.status.name}`);
    process.exit(0);
  }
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
} else if (command === "duplicate") {
  if (!KEY_RE.test(arg ?? "") || arg === key) {
    fail(`Not a ticket ${key} can duplicate: ${JSON.stringify(arg)}`);
  }
  // Jira's "Duplicate" link: inwardIssue "duplicates" outwardIssue.
  await jira("POST", "/rest/api/2/issueLink", {
    type: { name: "Duplicate" },
    inwardIssue: { key },
    outwardIssue: { key: arg },
  });
  console.log(`Linked ${key} as a duplicate of ${arg}`);
} else {
  fail(`Unknown command: ${command}`);
}

// Search results come from API v3, whose descriptions are Atlassian Document
// Format. Plain text is all the explorer needs.
function adfToText(node) {
  if (!node) return "";
  if (typeof node === "string") return node;
  if (node.type === "text") return node.text ?? "";
  const inner = (node.content ?? []).map(adfToText).join("");
  return ["paragraph", "heading", "listItem", "codeBlock"].includes(node.type)
    ? `${inner}\n`
    : inner;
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
  // Some writes (transitions, issue links) answer with an empty body.
  const text = await res.text();
  return text ? JSON.parse(text) : {};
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
