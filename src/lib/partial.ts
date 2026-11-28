/**
 * Read string values out of a JSON object that is still being streamed.
 * For each key whose value has started, returns the text so far (decoded),
 * and whether the string has closed.
 */
export function readPartialStrings<K extends string>(
  text: string,
  keys: readonly K[],
): Partial<Record<K, { value: string; complete: boolean }>> {
  const out: Partial<Record<K, { value: string; complete: boolean }>> = {};
  for (const key of keys) {
    const needle = `"${key}"`;
    let idx = text.indexOf(needle);
    if (idx === -1) continue;
    idx += needle.length;
    // skip whitespace, colon, whitespace
    while (idx < text.length && /\s/.test(text[idx])) idx++;
    if (text[idx] !== ":") continue;
    idx++;
    while (idx < text.length && /\s/.test(text[idx])) idx++;
    if (text[idx] !== '"') continue;
    idx++;
    let value = "";
    let complete = false;
    while (idx < text.length) {
      const ch = text[idx];
      if (ch === '"') {
        complete = true;
        break;
      }
      if (ch === "\\") {
        const next = text[idx + 1];
        if (next === undefined) break; // escape not finished yet
        if (next === "u") {
          const hex = text.slice(idx + 2, idx + 6);
          if (hex.length < 4) break;
          const code = parseInt(hex, 16);
          if (!Number.isNaN(code)) value += String.fromCharCode(code);
          idx += 6;
          continue;
        }
        const map: Record<string, string> = { n: "\n", t: "\t", r: "", b: "", f: "", '"': '"', "\\": "\\", "/": "/" };
        value += map[next] ?? next;
        idx += 2;
        continue;
      }
      value += ch;
      idx++;
    }
    out[key] = { value, complete };
  }
  return out;
}
