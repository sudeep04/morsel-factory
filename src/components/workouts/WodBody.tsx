import type { ReactNode } from "react";

// WOD bodies arrive as WhatsApp-markdown text from the scheduler:
// *bold*, _italic_, ~strike~, with a stamped "*18-July-2026| Saturday*"
// header line that duplicates the card's own date display.

const HEADER_RE = /^\*\d{1,2}-[A-Za-z]+-\d{4}\|\s*[A-Za-z]+\*$/;

export function stripWodHeader(body: string): string {
  const lines = body.split("\n");
  if (lines.length > 0 && HEADER_RE.test(lines[0].trim())) {
    let rest = lines.slice(1);
    while (rest.length > 0 && rest[0].trim() === "") rest = rest.slice(1);
    return rest.join("\n");
  }
  return body;
}

const SPAN_RE = /\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~/g;

// Parsed to React nodes — never dangerouslySetInnerHTML.
function formatLine(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of line.matchAll(SPAN_RE)) {
    const at = m.index ?? 0;
    if (at > last) nodes.push(line.slice(last, at));
    if (m[1] !== undefined) {
      // Coaches bold section headers (*Strength*, *Metcon*) — let them
      // carry the whiteboard hierarchy in full ink.
      nodes.push(
        <strong key={key++} className="font-semibold text-ink">
          {m[1]}
        </strong>,
      );
    } else if (m[2] !== undefined) {
      nodes.push(<em key={key++}>{m[2]}</em>);
    } else {
      nodes.push(<s key={key++}>{m[3]}</s>);
    }
    last = at + m[0].length;
  }
  if (last < line.length) nodes.push(line.slice(last));
  return nodes;
}

export function WodBody({ body }: { body: string }) {
  const text = stripWodHeader(body);
  return (
    <div className="text-sm leading-relaxed whitespace-pre-wrap text-ink-dim">
      {text.split("\n").map((line, i) => (
        <span key={i}>
          {formatLine(line)}
          {"\n"}
        </span>
      ))}
    </div>
  );
}
