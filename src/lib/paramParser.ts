import type { ParamSpec, ParamValues } from '../types/params';

const PARAM_LINE_RE =
  /^\s*\/\/\s*@param\s+([a-zA-Z_$][\w$]*)\s*:\s*(number|boolean|select)\s*=\s*([^\[\r\n"]+|"[^"]*"|'[^']*')(?:\s*\[([^\]]+)\])?(?:\s+"([^"]+)")?\s*$/;

export function formatParamLabel(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function computeDefaultStep(min: number, max: number): number {
  const span = Math.abs(max - min);
  if (span <= 2) return 0.05;
  if (span <= 20) return 0.1;
  if (span <= 200) return 1;
  return Math.max(1, Math.round(span / 100));
}

function unquote(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseParamSpecs(code: string): ParamSpec[] {
  const byName = new Map<string, ParamSpec>();

  for (const line of code.split(/\r?\n/)) {
    const match = PARAM_LINE_RE.exec(line);
    if (!match) continue;

    const name = match[1];
    const kind = match[2];
    const rawDefault = match[3]?.trim() ?? '';
    const bracket = match[4]?.trim();
    const customLabel = match[5]?.trim();
    if (!name || !kind) continue;

    const label = customLabel && customLabel.length > 0 ? customLabel : formatParamLabel(name);

    if (kind === 'number') {
      const parsedDefault = Number(rawDefault);
      if (!Number.isFinite(parsedDefault)) continue;

      let min = Math.min(0, parsedDefault);
      let max = Math.max(100, parsedDefault * 2 || 10);
      let step: number | undefined;

      if (bracket) {
        const rangeMatch = /(-?\d+(?:\.\d+)?)\s*\.\.\s*(-?\d+(?:\.\d+)?)/.exec(
          bracket,
        );
        if (rangeMatch?.[1] !== undefined && rangeMatch[2] !== undefined) {
          min = Number(rangeMatch[1]);
          max = Number(rangeMatch[2]);
        }
        const stepMatch = /step\s*=\s*(\d+(?:\.\d+)?)/i.exec(bracket);
        if (stepMatch?.[1] !== undefined) {
          const parsedStep = Number(stepMatch[1]);
          if (Number.isFinite(parsedStep) && parsedStep > 0) {
            step = parsedStep;
          }
        }
      }

      if (min > max) {
        const tmp = min;
        min = max;
        max = tmp;
      }

      byName.set(name, {
        name,
        label,
        type: 'number',
        defaultValue: Math.min(max, Math.max(min, parsedDefault)),
        min,
        max,
        step: step ?? computeDefaultStep(min, max),
      });
    } else if (kind === 'boolean') {
      const normalized = rawDefault.toLowerCase();
      if (normalized !== 'true' && normalized !== 'false') continue;
      byName.set(name, {
        name,
        label,
        type: 'boolean',
        defaultValue: normalized === 'true',
      });
    } else if (kind === 'select') {
      const defaultValue = unquote(rawDefault);
      const options = bracket
        ? bracket
            .split(',')
            .map((part) => unquote(part))
            .filter((part) => part.length > 0)
        : [defaultValue];

      if (!options.includes(defaultValue)) {
        options.unshift(defaultValue);
      }

      byName.set(name, {
        name,
        label,
        type: 'select',
        defaultValue,
        options,
      });
    }
  }

  return Array.from(byName.values());
}

export function mergeParamValues(
  specs: ParamSpec[],
  previous: ParamValues,
): ParamValues {
  const next: ParamValues = {};

  for (const spec of specs) {
    const prev = previous[spec.name];
    if (spec.type === 'number') {
      if (typeof prev === 'number' && Number.isFinite(prev)) {
        next[spec.name] = Math.min(spec.max, Math.max(spec.min, prev));
      } else {
        next[spec.name] = spec.defaultValue;
      }
    } else if (spec.type === 'boolean') {
      next[spec.name] = typeof prev === 'boolean' ? prev : spec.defaultValue;
    } else {
      next[spec.name] =
        typeof prev === 'string' && spec.options.includes(prev)
          ? prev
          : spec.defaultValue;
    }
  }

  return next;
}

const FENCE_RE = /(`{3,})([a-zA-Z0-9_-]*)[^\r\n]*\r?\n([\s\S]*?)\1/g;
const UNCLOSED_FENCE_RE = /(`{3,})([a-zA-Z0-9_-]*)[^\r\n]*\r?\n([\s\S]+)$/;
const CODE_LANGS = new Set(['ts', 'typescript', 'tsx', 'js', 'javascript', 'jsx', '']);

export function extractCodeBlock(markdown: string): string | null {
  const candidates: Array<{ lang: string; code: string }> = [];
  let lastMatchedEnd = 0;

  for (const match of markdown.matchAll(FENCE_RE)) {
    const lang = (match[2] ?? '').toLowerCase();
    const code = (match[3] ?? '').trim();
    lastMatchedEnd = (match.index ?? 0) + match[0].length;
    if (!code) continue;
    if (CODE_LANGS.has(lang)) {
      candidates.push({ lang, code });
    }
  }

  // Also check for an unclosed trailing code fence (e.g., output truncated right before ```)
  const remainder = markdown.slice(lastMatchedEnd);
  const unclosed = UNCLOSED_FENCE_RE.exec(remainder);
  if (unclosed) {
    const lang = (unclosed[2] ?? '').toLowerCase();
    const code = (unclosed[3] ?? '').trim();
    if (code && CODE_LANGS.has(lang)) {
      candidates.push({ lang, code });
    }
  }

  if (candidates.length === 0) return null;

  const withRender = candidates
    .filter((c) => /\bfunction\s+render\b|\brender\s*=/.test(c.code))
    .sort((a, b) => b.code.length - a.code.length);
  if (withRender[0]) return withRender[0].code;

  const tsCandidates = candidates
    .filter((c) => c.lang === 'ts' || c.lang === 'typescript' || c.lang === 'tsx')
    .sort((a, b) => b.code.length - a.code.length);
  if (tsCandidates[0]) return tsCandidates[0].code;

  candidates.sort((a, b) => b.code.length - a.code.length);
  return candidates[0]?.code ?? null;
}

export function splitAgentResponse(markdown: string): {
  message: string;
  code: string | null;
} {
  const code = extractCodeBlock(markdown);
  const withoutClosed = markdown.replace(FENCE_RE, '').trim();
  const withoutUnclosed = withoutClosed.replace(UNCLOSED_FENCE_RE, '').trim();
  const message = withoutUnclosed.replace(/\n{3,}/g, '\n\n').trim();
  return { message, code };
}
