import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import { checkLinks } from "../bin/check-links.ts";

function makeFixture(files: Record<string, string>): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "wiki-check-links-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(join(abs, ".."), { recursive: true });
    writeFileSync(abs, content, "utf8");
  }
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("passes valid wikilinks, table-escaped aliases, anchors, assets, and index coverage", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": "# Nav\n- [[wiki/topics/ai/agent|Agent]]\n- [[wiki/topics/ai/mcp|MCP]]\n",
    "raw/assets/diagram.png": "png",
    "raw/sources/agent.md": "# Agent raw\n",
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "type: topic",
      "category: ai",
      "created: 2026-11-17",
      "updated: 2026-11-17",
      "tags: []",
      "source_refs:",
      "  - raw/sources/agent.md",
      "---",
      "| Col |",
      "| --- |",
      "| [[wiki/topics/ai/mcp\\|MCP]] |",
      "See [[mcp#Overview]] and ![[diagram.png]] and [raw](../../../raw/sources/agent.md).",
    ].join("\n"),
    "wiki/topics/ai/mcp.md": "---\ntitle: MCP\n---\n## Overview\n",
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 0);
    assert.equal(res.warningCount, 0);
  } finally {
    cleanup();
  }
});

test("reports errors for broken path links, missing assets, missing index entries, and broken repo source_refs", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": "# Nav\n- [[wiki/topics/ai/agent|Agent]]\n- [[wiki/topics/ai/ghost|Ghost]]\n",
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "source_refs:",
      "  - raw/sources/missing.md",
      "---",
      "Broken [[wiki/topics/ai/nope]], ![[missing.png]], and [bad](./nope.md).",
    ].join("\n"),
    "wiki/topics/ai/orphan.md": "---\ntitle: Orphan\n---\nHello\n",
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 6);
    const msgs = res.issues.map((i) => i.message);
    assert.ok(msgs.some((m) => m.includes("raw/sources/missing.md")));
    assert.ok(msgs.some((m) => m.includes("[[wiki/topics/ai/nope]]")));
    assert.ok(msgs.some((m) => m.includes("![[missing.png]]")));
    assert.ok(msgs.some((m) => m.includes("(./nope.md)")));
    assert.ok(msgs.some((m) => m.includes("[[wiki/topics/ai/ghost|Ghost]]")));
    assert.ok(msgs.some((m) => m.includes("wiki/topics/ai/orphan.md")));
  } finally {
    cleanup();
  }
});

test("treats bare concept stubs and non-repo source_refs as warnings only", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": "# Nav\n- [[wiki/topics/ai/agent|Agent]]\n",
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "source_refs:",
      "  - memory/2026-04-23.md",
      "---",
      "See [[Uncreated Concept]].",
    ].join("\n"),
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 0);
    assert.equal(res.warningCount, 2);
  } finally {
    cleanup();
  }
});

test("skips fenced code blocks, list-indented fences, indented code, inline code, and HTML comments", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": "# Nav\n- [[wiki/topics/ai/agent|Agent]]\n",
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "---",
      "Inline `[[wiki/missing]]` and `[x](./missing.md)`.",
      "<!-- [[wiki/missing-comment]] -->",
      "```md",
      "[[wiki/missing-fence]]",
      "```",
      "- ```cpp",
      "  int a = f[0](vector<int>);",
      "  ```",
      "\t[indented](nope.md)",
    ].join("\n"),
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 0);
    assert.equal(res.warningCount, 0);
  } finally {
    cleanup();
  }
});

test("rejects links from wiki/topics/ to wiki/syntheses/ across wikilinks, embeds, table aliases, markdown links, reference links, and source_refs", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": [
      "# Nav",
      "- [[wiki/topics/ai/agent|Agent]]",
      "- [[wiki/syntheses/ai/agent-guide|Agent Guide]]",
    ].join("\n"),
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "source_refs:",
      "  - wiki/syntheses/ai/agent-guide.md",
      "---",
      "Full path [[wiki/syntheses/ai/agent-guide|Guide]] and bare [[agent-guide#Sec]].",
      "Relative [md](../../syntheses/ai/agent-guide.md#top) and [ref][g].",
      "| [[wiki/syntheses/ai/agent-guide\\|Escaped]] | ![[wiki/syntheses/ai/agent-guide.md]] |",
      "Inline `[[wiki/syntheses/ai/agent-guide]]` and <!-- [[agent-guide]] --> are ignored.",
      "```md",
      "[[wiki/syntheses/ai/agent-guide]]",
      "```",
      "",
      "[g]: ../../syntheses/ai/agent-guide.md",
    ].join("\n"),
    "wiki/syntheses/ai/agent-guide.md": "---\ntitle: Agent Guide\n---\nSee [[wiki/topics/ai/agent|Agent]].\n",
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 7);
    assert.deepEqual(
      res.issues.map((i) => ({ file: i.file, line: i.line })),
      [
        { file: "wiki/topics/ai/agent.md", line: 4 },
        { file: "wiki/topics/ai/agent.md", line: 6 },
        { file: "wiki/topics/ai/agent.md", line: 6 },
        { file: "wiki/topics/ai/agent.md", line: 7 },
        { file: "wiki/topics/ai/agent.md", line: 8 },
        { file: "wiki/topics/ai/agent.md", line: 8 },
        { file: "wiki/topics/ai/agent.md", line: 14 },
      ],
    );
    assert.ok(res.issues.every((i) => i.level === "error" && i.message.includes("Topic 页面不得链向 Synthesis")));

    // Single-file check must still resolve bare stems via full-repo stemIndex.
    const single = checkLinks(dir, "wiki/topics/ai/agent.md");
    assert.equal(single.errorCount, 7);
  } finally {
    cleanup();
  }
});

test("handles inline source_refs arrays and resolves bare stem collisions without false negatives or false positives", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": [
      "# Nav",
      "- [[wiki/topics/ai/agent|Agent]]",
      "- [[wiki/topics/ai/shared-name|Shared Topic]]",
      "- [[wiki/syntheses/ai/shared-name|Shared Synthesis]]",
      "- [[wiki/syntheses/ai/raw-shadowed|Raw Shadowed Synthesis]]",
    ].join("\n"),
    "raw/sources/raw-shadowed.md": "# Raw copy\n",
    "wiki/topics/ai/shared-name.md": "---\ntitle: Shared Topic\n---\nTopic\n",
    "wiki/syntheses/ai/shared-name.md": "---\ntitle: Shared Synthesis\n---\nSynthesis\n",
    "wiki/syntheses/ai/raw-shadowed.md": "---\ntitle: Raw Shadowed Synthesis\n---\nSynthesis\n",
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "source_refs: [raw/sources/raw-shadowed.md, wiki/syntheses/ai/raw-shadowed.md]",
      "---",
      "Allowed topic collision: [[shared-name]].",
      "Disallowed synthesis shadowed by raw: [[raw-shadowed]].",
    ].join("\n"),
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 2);
    assert.deepEqual(
      res.issues.map((i) => ({ file: i.file, line: i.line })),
      [
        { file: "wiki/topics/ai/agent.md", line: 3 },
        { file: "wiki/topics/ai/agent.md", line: 6 },
      ],
    );
    assert.ok(res.issues.every((i) => i.message.includes("Topic 页面不得链向 Synthesis")));
  } finally {
    cleanup();
  }
});

test("allows synthesis-to-topic, topic-to-comparison, and comparison-to-synthesis links", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": [
      "# Nav",
      "- [[wiki/topics/ai/agent|Agent]]",
      "- [[wiki/syntheses/ai/agent-guide|Agent Guide]]",
      "- [[wiki/comparisons/ai/a-vs-b|A vs B]]",
    ].join("\n"),
    "wiki/topics/ai/agent.md": "---\ntitle: Agent\n---\nCompare [[wiki/comparisons/ai/a-vs-b|A vs B]].\n",
    "wiki/syntheses/ai/agent-guide.md": "---\ntitle: Agent Guide\n---\nSee [[wiki/topics/ai/agent|Agent]] and [[agent]].\n",
    "wiki/comparisons/ai/a-vs-b.md": "---\ntitle: A vs B\n---\nSee [[wiki/syntheses/ai/agent-guide|Guide]] and [[wiki/topics/ai/agent|Agent]].\n",
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 0);
    assert.equal(res.warningCount, 0);
  } finally {
    cleanup();
  }
});

test("rejects handwritten related-pages headings in wiki/ files", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": [
      "# Nav",
      "- [[wiki/topics/ai/agent|Agent]]",
      "- [[wiki/syntheses/ai/guide|Guide]]",
      "- [[wiki/comparisons/ai/a-vs-b|A vs B]]",
    ].join("\n"),
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "---",
      "## 摘要",
      "Body",
      "## 相关页面",
      "- [[wiki/comparisons/ai/a-vs-b|A vs B]]",
    ].join("\n"),
    "wiki/syntheses/ai/guide.md": [
      "---",
      "title: Guide",
      "---",
      "## Related Pages",
      "- [[wiki/topics/ai/agent|Agent]]",
      "### related pages",
    ].join("\n"),
    "wiki/comparisons/ai/a-vs-b.md": [
      "---",
      "title: A vs B",
      "---",
      "## 相关",
      "- [[wiki/topics/ai/agent|Agent]]",
    ].join("\n"),
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 4);
    assert.deepEqual(
      res.issues.map((i) => ({ file: i.file, line: i.line, level: i.level })),
      [
        { file: "wiki/comparisons/ai/a-vs-b.md", line: 4, level: "error" },
        { file: "wiki/syntheses/ai/guide.md", line: 4, level: "error" },
        { file: "wiki/syntheses/ai/guide.md", line: 6, level: "error" },
        { file: "wiki/topics/ai/agent.md", line: 6, level: "error" },
      ],
    );
    assert.ok(res.issues.every((i) => i.message.includes("相关页面")));

    const single = checkLinks(dir, "wiki/topics/ai/agent.md");
    assert.equal(single.errorCount, 1);
    assert.equal(single.issues[0]?.line, 6);
  } finally {
    cleanup();
  }
});

test("ignores related-pages headings outside wiki/, in code fences/comments, or in non-matching headings", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": "# Nav\n- [[wiki/topics/ai/agent|Agent]]\n",
    "SCHEMA.md": "## 相关页面\n\nDocs outside wiki/ are not flagged.\n",
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "---",
      "## 相关工作",
      "## `MCP` 相关",
      "<!-- ## 相关页面 -->",
      "```md",
      "## 相关页面",
      "## Related Pages",
      "## 相关",
      "```",
      "\t## 相关页面",
      " \t## 相关页面",
    ].join("\n"),
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 0);
    assert.equal(res.warningCount, 0);
  } finally {
    cleanup();
  }
});

test("counts markdown and reference links toward index.md coverage and validates relative paths", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": [
      "# Nav",
      "- [Agent](wiki/topics/ai/agent.md)",
      "- [MCP][mcp]",
      "![Cover](raw/assets/cover.png)",
      "",
      "[mcp]: wiki/topics/ai/mcp.md",
    ].join("\n"),
    "raw/assets/cover.png": "png",
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "---",
      "See [MCP](mcp.md#Overview%20Section), [Spaced](my%20note.md), [Bracket](<./my note.md>), [Ref][spaced], and [Self](#Details).",
      "",
      "[spaced]: <./my note.md>",
    ].join("\n"),
    "wiki/topics/ai/mcp.md": "---\ntitle: MCP\n---\n## Overview Section\n",
    "wiki/topics/ai/my note.md": "---\ntitle: My Note\n---\nBody\n",
  });
  try {
    const res = checkLinks(dir);
    // my note.md is intentionally absent from index.md to verify markdown-mode coverage reporting.
    assert.equal(res.errorCount, 1);
    assert.equal(res.warningCount, 0);
    assert.equal(res.issues[0]?.file, "index.md");
    assert.ok(res.issues[0]?.message.includes("wiki/topics/ai/my note.md"));
  } finally {
    cleanup();
  }
});

test("reports broken reference-style links across all files while ignoring external URLs and footnotes", () => {
  const { dir, cleanup } = makeFixture({
    "index.md": [
      "# Nav",
      "- [Agent](wiki/topics/ai/agent.md)",
      "- [Guide](wiki/syntheses/ai/agent-guide.md)",
      "",
      "[broken-idx]: wiki/topics/ai/missing.md",
    ].join("\n"),
    "wiki/topics/ai/agent.md": [
      "---",
      "title: Agent",
      "---",
      "See [ext][ext], [bad][bad], and footnote[^1].",
      "",
      "[ext]: https://example.com/docs",
      "[bad]: ./nope.md",
      "[^1]: Footnote text should not be checked as a file path.",
    ].join("\n"),
    "wiki/syntheses/ai/agent-guide.md": [
      "---",
      "title: Agent Guide",
      "---",
      "See [good][good] and [missing][missing].",
      "",
      "[good]: ../../topics/ai/agent.md",
      "[missing]: ../../topics/ai/gone.md",
    ].join("\n"),
  });
  try {
    const res = checkLinks(dir);
    assert.equal(res.errorCount, 3);
    assert.deepEqual(
      res.issues.map((i) => ({ file: i.file, line: i.line, level: i.level })),
      [
        { file: "index.md", line: 5, level: "error" },
        { file: "wiki/syntheses/ai/agent-guide.md", line: 7, level: "error" },
        { file: "wiki/topics/ai/agent.md", line: 7, level: "error" },
      ],
    );
    assert.ok(res.issues.every((i) => i.message.includes("断链引用式链接")));
  } finally {
    cleanup();
  }
});
