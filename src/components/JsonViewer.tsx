import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface JsonViewerProps {
  value: unknown;
  maxHeightClass?: string;
  compact?: boolean;
}

interface Token {
  type: 'key' | 'string' | 'number' | 'boolean' | 'null' | 'punct';
  text: string;
}

function tokenizeJson(json: string): Token[] {
  const tokens: Token[] = [];
  const regex = /("(\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(json)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'punct', text: json.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('"')) {
      if (raw.endsWith(':')) {
        tokens.push({ type: 'key', text: raw.slice(0, -1) });
        tokens.push({ type: 'punct', text: ':' });
      } else {
        tokens.push({ type: 'string', text: raw });
      }
    } else if (raw === 'true' || raw === 'false') {
      tokens.push({ type: 'boolean', text: raw });
    } else if (raw === 'null') {
      tokens.push({ type: 'null', text: raw });
    } else {
      tokens.push({ type: 'number', text: raw });
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < json.length) {
    tokens.push({ type: 'punct', text: json.slice(lastIndex) });
  }
  return tokens;
}

export function JsonViewer({ value, maxHeightClass = 'max-h-72', compact = false }: JsonViewerProps) {
  const [copied, setCopied] = useState(false);
  const formatted = useMemo(() => JSON.stringify(value, null, 2), [value]);
  const tokens = useMemo(() => tokenizeJson(formatted), [formatted]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  return (
    <div className="relative rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/90">
      <button
        type="button"
        onClick={handleCopy}
        className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 px-2 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:border-cyan-500/50 hover:text-cyan-600 dark:hover:text-cyan-300 transition"
        title="Copy JSON payload"
      >
        {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
      <pre
        className={`overflow-auto ${maxHeightClass} ${compact ? 'p-2.5 text-[11px]' : 'p-3.5 text-xs'} leading-relaxed font-mono`}
      >
        <code>
          {tokens.map((tok, i) => {
            const cls =
              tok.type === 'key'
                ? 'text-cyan-700 dark:text-cyan-300'
                : tok.type === 'string'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : tok.type === 'number'
                    ? 'text-amber-700 dark:text-amber-300'
                    : tok.type === 'boolean'
                      ? 'text-violet-700 dark:text-violet-300'
                      : tok.type === 'null'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-zinc-500 dark:text-zinc-400';
            return (
              <span key={i} className={cls}>
                {tok.text}
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}
