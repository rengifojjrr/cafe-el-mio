// Markdown mínimo y seguro para los textos legales aprobados (content/policies/<lang>/<slug>.md):
// títulos, párrafos, listas, negrita, cursiva, código y enlaces. Nada de HTML crudo: todo se dibuja
// como texto de React (escapado) y solo se enlazan direcciones http(s), mailto, tel o rutas internas.
import { Fragment } from 'react';
import { ui } from './Layout';

type Block =
  | { kind: 'h'; level: 1 | 2 | 3; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'ul' | 'ol'; items: string[] };

export function parseMarkdown(src: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  let list: { kind: 'ul' | 'ol'; items: string[] } | null = null;
  const flushPara = () => {
    if (para.length) out.push({ kind: 'p', text: para.join(' ') });
    para = [];
  };
  const flushList = () => {
    if (list) out.push(list);
    list = null;
  };
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    let m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (m) {
      flushPara();
      flushList();
      out.push({ kind: 'h', level: Math.min(m[1]!.length, 3) as 1 | 2 | 3, text: m[2]! });
      continue;
    }
    m = /^[-*+]\s+(.*)$/.exec(line) ?? null;
    const ol = m ? null : /^\d+[.)]\s+(.*)$/.exec(line);
    if (m || ol) {
      flushPara();
      const kind = m ? 'ul' : 'ol';
      if (!list || list.kind !== kind) {
        flushList();
        list = { kind, items: [] };
      }
      list.items.push((m ?? ol)![1]!);
      continue;
    }
    if (list && /^\s{2,}/.test(raw)) {
      // Continuación sangrada del último punto de la lista.
      list.items[list.items.length - 1] += ` ${line}`;
      continue;
    }
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();
  return out;
}

const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;
const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\([^)\s]+\)|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;

function inline(text: string): React.ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) {
      return <strong key={i} className="font-semibold text-on-surface">{inline(part.slice(2, -2))}</strong>;
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const url = link[2]!;
      if (!SAFE_URL.test(url)) return <Fragment key={i}>{link[1]}</Fragment>;
      const external = /^https?:/i.test(url);
      return (
        <a key={i} className={ui.link} href={url} {...(external ? { rel: 'noopener noreferrer', target: '_blank' } : {})}>
          {link[1]}
        </a>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) return <em key={i}>{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

const HEADING = {
  1: 'font-headline-sm text-headline-sm text-on-surface pt-2',
  2: 'font-title-md text-title-md text-on-surface pt-2',
  3: 'font-title-md text-title-md text-on-surface-variant',
};

/** El documento como JSX con la tipografía de la pantalla 07 (el h1 de la página es el título). */
export function Markdown({ source }: { source: string }) {
  return (
    <div className="space-y-4">
      {parseMarkdown(source).map((b, i) => {
        if (b.kind === 'h') {
          const Tag = (['h2', 'h3', 'h4'] as const)[b.level - 1]!;
          return <Tag key={i} className={HEADING[b.level]}>{inline(b.text)}</Tag>;
        }
        if (b.kind === 'p') return <p key={i} className={ui.p}>{inline(b.text)}</p>;
        const List = b.kind;
        return (
          <List key={i} className={`${b.kind === 'ul' ? 'list-disc' : 'list-decimal'} pl-5 space-y-1 ${ui.p}`}>
            {b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}
          </List>
        );
      })}
    </div>
  );
}
