import assert from "node:assert/strict";
import { buildCommentThreads } from "../lib/comment-threads";
import type { CommentWithAuthor } from "../lib/types";

function comment(id: string, parent_id: string | null, minute: number): CommentWithAuthor {
  return {
    id, post_id: "post-1", author_id: `user-${id}`, text: id,
    parent_id, created_at: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
    author: null,
  };
}

const rows = [
  comment("root", null, 0),
  comment("reply", "root", 1),
  comment("nested", "reply", 2),
  comment("deep", "nested", 3),
  comment("orphan", "missing-parent", 4),
  // Cycle mal formé dans un ancien store local : le rendu doit rester fini.
  comment("cycle-a", "cycle-b", 5),
  comment("cycle-b", "cycle-a", 6),
  comment("child-of-cycle", "cycle-a", 7),
];

const tree = buildCommentThreads(rows);
assert.equal(tree.length, 3, "les racines, orphelins et cycles doivent rester visibles");
const root = tree.find((node) => node.comment.id === "root");
assert.ok(root);
assert.equal(root.children[0]?.comment.id, "reply");
assert.equal(root.children[0]?.children[0]?.comment.id, "nested");
assert.equal(root.children[0]?.children[0]?.children[0]?.comment.id, "deep");
assert.ok(tree.some((node) => node.comment.id === "orphan"));
assert.ok(tree.some((node) => node.comment.id === "cycle-a"));
assert.equal(tree.find((node) => node.comment.id === "cycle-a")?.children[0]?.comment.id, "cycle-b");
assert.equal(tree.find((node) => node.comment.id === "cycle-a")?.children[0]?.children[0]?.comment.id, "child-of-cycle");

const ordered = buildCommentThreads([
  comment("root", null, 0),
  comment("later", "root", 8),
  comment("earlier", "root", 2),
]);
assert.deepEqual(ordered[0]?.children.map((node) => node.comment.id), ["earlier", "later"]);

console.log("✓ Fils imbriqués — 9 assertions.");
