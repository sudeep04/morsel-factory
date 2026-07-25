// Normalized score values for trends. Only unambiguous shapes are parsed;
// everything else stays display-only (null).

export function parseScore(
  resultType: string,
  score: string,
): { scoreSeconds: number | null; reps: number | null } {
  const s = score.trim();
  if (resultType === "time") {
    const m = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)$/.exec(s);
    if (m) {
      const h = m[1] ? Number(m[1]) : 0;
      return { scoreSeconds: h * 3600 + Number(m[2]) * 60 + Number(m[3]), reps: null };
    }
    return { scoreSeconds: null, reps: null };
  }
  if (resultType === "reps") {
    const m = /^\d{1,5}$/.exec(s);
    return { scoreSeconds: null, reps: m ? Number(s) : null };
  }
  return { scoreSeconds: null, reps: null };
}

// Benchmark values are free text ("140", "3:15", "2:00 /500m", "4:55 Rx");
// extract a numeric twin for trends when the shape is unambiguous. Only the
// first whitespace token is considered — suffixes like "/500m" are context.
export function parseBenchmarkValue(valueText: string): number | null {
  const first = valueText.trim().split(/\s+/)[0];
  const time = /^(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)$/.exec(first);
  if (time) {
    const h = time[1] ? Number(time[1]) : 0;
    return h * 3600 + Number(time[2]) * 60 + Number(time[3]);
  }
  // Colon-shaped but not a valid time ("3:99") — ambiguous, don't guess.
  if (first.includes(":")) return null;
  const num = /^(\d+(?:\.\d+)?)/.exec(first);
  return num ? Number(num[1]) : null;
}
