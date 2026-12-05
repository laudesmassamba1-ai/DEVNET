import assert from "node:assert/strict";
import { countUnreadByChannel } from "../lib/groups/channels";

const result = countUnreadByChannel(
  ["general", "help", "jobs"],
  new Map([
    ["general", "2026-12-01T10:00:00.000Z"],
    ["help", null],
    ["jobs", "2026-12-01T10:00:00.000Z"],
  ]),
  [
    { channel_id: "general", author_id: "peer", created_at: "2026-12-01T10:01:00.000Z" },
    { channel_id: "general", author_id: "me", created_at: "2026-12-01T10:02:00.000Z" },
    { channel_id: "general", author_id: "peer", created_at: "2026-12-01T09:59:00.000Z" },
    { channel_id: "help", author_id: "peer", created_at: "2026-12-01T10:01:00.000Z" },
    { channel_id: "jobs", author_id: "peer", created_at: "2026-12-01T09:59:00.000Z" },
    { channel_id: null, author_id: "peer", created_at: "2026-12-01T10:03:00.000Z" },
    { channel_id: "unknown", author_id: "peer", created_at: "2026-12-01T10:03:00.000Z" },
  ],
  "me",
);

assert.deepEqual(result, { general: 1, help: 1, jobs: 0 });
console.log("Compteurs non lus par canal : cas vérifiés.");
