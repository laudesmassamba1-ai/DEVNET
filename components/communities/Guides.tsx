"use client";

import { useMemo } from "react";
import { CodeBlock } from "@/components/CodeBlock";
import { InlineExternalLink } from "@/components/InlineExternalLink";
import { parseDoc } from "@/lib/doc";
import { splitContent } from "@/lib/text";

/** Un texte écrit par l'équipe : titres, listes, citations, code et liens. */
export function GuideText({ body }: { body: string }) {
  const blocks = useMemo(() => parseDoc(body), [body]);
  return (
    <div className="cm-doc">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "heading": return <h3 key={i} data-level={block.level}>{block.text}</h3>;
          case "code": return <CodeBlock key={i} code={block.code} lang={block.lang} variant="paper" />;
          case "quote": return <blockquote key={i}><Line text={block.text} /></blockquote>;
          case "list": {
            const items = block.items.map((item, j) => <li key={j}><Line text={item} /></li>);
            return block.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
          }
          default: return <p key={i}><Line text={block.text} /></p>;
        }
      })}
    </div>
  );
}
function Line({ text }: { text: string }) {
  return <>{splitContent(text).map((part, i) => (part.href ? <InlineExternalLink key={i} href={part.href} text={part.text} /> : <span key={i}>{part.text}</span>))}</>;
}
