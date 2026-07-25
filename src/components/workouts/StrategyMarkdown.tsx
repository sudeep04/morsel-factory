import type { ReactNode } from "react";

// Gemini's briefs use a small markdown dialect (## sections, **bold**,
// - bullets). Parsed to React nodes — no markdown dependency, no HTML.

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) nodes.push(text.slice(last, at));
    nodes.push(
      <strong key={key++} className="font-semibold text-ink">
        {m[1]}
      </strong>,
    );
    last = at + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function StrategyMarkdown({ content }: { content: string }) {
  const blocks: ReactNode[] = [];
  let bullets: ReactNode[] = [];
  let key = 0;

  const flushBullets = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={key++} className="flex flex-col gap-1">
        {bullets}
      </ul>,
    );
    bullets = [];
  };

  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (!line) {
      flushBullets();
      continue;
    }
    // Gemini sometimes wraps sections in ```markdown fences — drop the
    // fence markers themselves, keep what's inside.
    if (/^```/.test(line)) {
      flushBullets();
      continue;
    }
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    if (heading) {
      flushBullets();
      blocks.push(
        <h3
          key={key++}
          className="mt-4 mb-1 text-[11px] font-semibold tracking-[0.16em] text-apricot uppercase first:mt-0"
        >
          {heading[1].replace(/\*\*/g, "")}
        </h3>,
      );
      continue;
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(line) ?? /^(\d+[.)])\s+(.*)$/.exec(line);
    if (bullet) {
      const text = bullet.length === 3 ? `${bullet[1]} ${bullet[2]}` : bullet[1];
      bullets.push(
        <li key={key++} className="flex gap-2 text-sm leading-relaxed text-ink-dim">
          <span aria-hidden className="mt-[7px] h-px w-3 shrink-0 bg-apricot/60" />
          <span className="min-w-0">{inline(text)}</span>
        </li>,
      );
      continue;
    }
    flushBullets();
    blocks.push(
      <p key={key++} className="text-sm leading-relaxed text-ink-dim">
        {inline(line)}
      </p>,
    );
  }
  flushBullets();

  return <div className="flex flex-col gap-2">{blocks}</div>;
}
