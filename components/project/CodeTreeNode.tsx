import { Icon } from "@/components/Icon";
import type { FileNode } from "@/lib/git/paths";
import type { CommentStyle } from "@/lib/code-comments";


/** La ligne concernée par une mention, et ce qu’il faut y écrire. */
interface MentionTarget {
  path: string;
  line: number;
  /** Renseigné quand la mention a déjà été tapée dans le code. */
  pseudo?: string;
  /** Faut-il inscrire `@pseudo` après l’envoi ? */
  insertPseudo?: boolean;
  /** Le commentaire vide a-t-il été ajouté par nous ? */
  prepared?: boolean;
  /** La ligne avant préparation, pour pouvoir l’annuler. */
  originalLine?: string;
  style: CommentStyle;
}

/** Position écran du curseur, pour ancrer la bulle sous la bonne ligne. */
interface MentionAnchor {
  top: number;
  left: number;
  height: number;
  line: number;
}
export type { MentionTarget, MentionAnchor };


export function TreeNode({
  node,
  open,
  onOpen,
  depth,
}: {
  node: FileNode;
  open: string | null;
  onOpen: (path: string) => void;
  depth: number;
}) {
  const pad = { paddingLeft: `${0.35 + depth * 0.7}rem` };

  if (node.dir) {
    return (
      <li>
        <span
          className="flex items-center gap-1.5 py-1 font-mono text-12 text-chalk-4"
          style={pad}
        >
          <Icon name="layers" size={11} className="shrink-0" />
          <span className="truncate">{node.name}/</span>
          <span className="tnum ml-auto text-12 text-chalk-4">{node.count}</span>
        </span>
        <ul>
          {node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              open={open}
              onOpen={onOpen}
              depth={depth + 1}
            />
          ))}
        </ul>
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(node.path)}
        aria-current={open === node.path ? "true" : undefined}
        style={pad}
        className={`group relative flex w-full items-center gap-1.5 rounded-(--radius-chip) py-1.5 pr-1.5 text-left font-mono text-12
          transition-colors duration-(--d-fast)
          ${open === node.path
            ? "bg-signal/10 text-signal"
            : "text-chalk-3 hover:bg-surface-2/70 hover:text-chalk"}`}
      >
        {open === node.path && (
          <span aria-hidden="true" className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-signal" />
        )}
        <Icon name="file" size={11} className="shrink-0" />
        <span className="truncate">{node.name}</span>
      </button>
    </li>
  );
}
