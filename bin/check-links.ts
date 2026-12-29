import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { dirname, isAbsolute, normalize, relative, resolve } from "node:path";

export interface LinkIssue {
  readonly file: string;
  readonly line: number;
  readonly level: "error" | "warning";
  readonly message: string;
}

export interface LinkCheckResult {
  readonly filesChecked: number;
  readonly issues: readonly LinkIssue[];
  readonly errorCount: number;
  readonly warningCount: number;
}

interface VisibleLine {
  readonly line: number;
  readonly text: string;
  readonly rawText: string;
}

interface FileScanResult {
  readonly issues: readonly LinkIssue[];
  readonly indexTargets: readonly string[];
}

const toPosix = (p: string): string => p.replace(/\\/g, "/");
const isMarkdownFile = (relPath: string): boolean => relPath.endsWith(".md");
const isWikiFile = (relPath: string): boolean => relPath.startsWith("wiki/");
const isTopicFile = (relPath: string): boolean => relPath.startsWith("wiki/topics/");
const isSynthesisTarget = (relPath: string): boolean => relPath.startsWith("wiki/syntheses/");
const FORBIDDEN_RELATED_HEADING_RE = /^ {0,3}#{2,6}\s+(?:相关页面|Related Pages|相关)(?:\s+#+)?\s*$/i;

const walkMarkdown = (root: string, dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) return walkMarkdown(root, full);
    return entry.isFile() && isMarkdownFile(entry.name) ? [toPosix(relative(root, full))] : [];
  });

const buildStemIndex = (allMd: readonly string[]): ReadonlyMap<string, readonly string[]> =>
  allMd.reduce((acc, rel) => {
    const stem = rel.slice(0, -3);
    const base = stem.split("/").pop() ?? stem;
    for (const key of [stem, base]) {
      acc.set(key, [...(acc.get(key) ?? []), rel]);
    }
    return acc;
  }, new Map<string, readonly string[]>());

const parseSourceRefs = (content: string): readonly { line: number; value: string }[] => {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") return [];

  const endIdx = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l));
  const fmLines = endIdx === -1 ? [] : lines.slice(1, endIdx);

  return fmLines.reduce<{ inRefs: boolean; refs: readonly { line: number; value: string }[] }>(
    (state, line, idx) => {
      const itemMatch = line.match(/^\s+-\s+(.*)$/);
      if (itemMatch && state.inRefs) {
        const value = itemMatch[1].trim().replace(/^['"]|['"]$/g, "");
        return value
          ? { ...state, refs: [...state.refs, { line: idx + 2, value }] }
          : state;
      }
      const kvMatch = line.match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*(.*)$/);
      if (!kvMatch) return state;
      const [, key, rawVal] = kvMatch;
      if (key !== "source_refs") return { ...state, inRefs: false };
      const trimmed = rawVal.trim();
      if (trimmed === "") return { ...state, inRefs: true };
      const inlineMatch = trimmed.match(/^\[(.*)\]$/);
      if (!inlineMatch) return { ...state, inRefs: false };
      const inlineRefs = inlineMatch[1]
        .split(",")
        .map((item) => item.trim().replace(/^['"]|['"]$/g, ""))
        .filter(Boolean)
        .map((value) => ({ line: idx + 2, value }));
      return { inRefs: false, refs: [...state.refs, ...inlineRefs] };
    },
    { inRefs: false, refs: [] },
  ).refs;
};

const stripComments = (
  line: string,
  initiallyInComment: boolean,
): { visible: string; inComment: boolean } => {
  const step = (offset: number, inComment: boolean, acc: string): { visible: string; inComment: boolean } => {
    if (offset >= line.length) return { visible: acc, inComment };
    if (inComment) {
      const end = line.indexOf("-->", offset);
      return end < 0
        ? { visible: acc, inComment: true }
        : step(end + 3, false, acc);
    }
    const start = line.indexOf("<!--", offset);
    return start < 0
      ? { visible: acc + line.slice(offset), inComment: false }
      : step(start + 4, true, acc + line.slice(offset, start));
  };
  return step(0, initiallyInComment, "");
};

const extractVisibleLines = (content: string): readonly VisibleLine[] => {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const initialState = {
    frontmatter: lines[0]?.trim() === "---",
    fence: "",
    inComment: false,
    visible: [] as readonly VisibleLine[],
  };

  return lines.reduce((state, line, idx) => {
    if (state.frontmatter) {
      const closed = idx > 0 && /^(---|\.\.\.)\s*$/.test(line);
      return closed ? { ...state, frontmatter: false } : state;
    }

    const marker = line.match(/^\s*(?:[-+*]\s+|\d+[.)]\s+)?(`{3,}|~{3,})/);
    if (state.fence) {
      const closes =
        marker &&
        marker[1][0] === state.fence[0] &&
        marker[1].length >= state.fence.length &&
        line.slice(marker[0].length).trim() === "";
      return closes ? { ...state, fence: "" } : state;
    }
    if (marker && !state.inComment) {
      return { ...state, fence: marker[1] };
    }

    const listItem = /^\s*(?:[-+*]\s+|\d+[.)]\s+)/.test(line);
    if (/^( {4}|\t)/.test(line) && !listItem) return state;

    const { visible, inComment } = stripComments(line, state.inComment);
    const withoutInlineCode = visible.replace(/(`+)(.*?)\1(?!`)/g, "");
    return {
      ...state,
      inComment,
      visible: [...state.visible, { line: idx + 1, text: withoutInlineCode, rawText: visible }],
    };
  }, initialState).visible;
};

const pickStemCandidate = (candidates: readonly string[]): string | null => {
  if (candidates.length === 0) return null;
  const rank = (rel: string): number => {
    if (rel.startsWith("wiki/topics/")) return 0;
    if (rel.startsWith("wiki/comparisons/")) return 1;
    if (rel.startsWith("wiki/syntheses/")) return 2;
    if (rel.startsWith("wiki/")) return 3;
    return 4;
  };
  return [...candidates].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))[0] ?? null;
};

const resolveWikilink = (
  root: string,
  target: string,
  stemIndex: ReadonlyMap<string, readonly string[]>,
  isEmbed: boolean,
  fileDir: string,
): string | null => {
  if (isEmbed) {
    const found = [
      resolve(root, "raw/assets", target),
      resolve(fileDir, target),
      resolve(root, target),
    ].find((candidate) => existsSync(candidate));
    return found ? toPosix(relative(root, found)) : null;
  }

  const exact = [target, `${target}.md`].find((candidate) => {
    const abs = resolve(root, candidate);
    return existsSync(abs) && lstatSync(abs).isFile();
  });
  if (exact) return toPosix(relative(root, resolve(root, exact)));

  return pickStemCandidate(stemIndex.get(target) ?? []);
};

type MarkdownDestResult =
  | { readonly kind: "external" }
  | { readonly kind: "resolved"; readonly target: string }
  | { readonly kind: "missing" };

const decodeDestPath = (rawPath: string): string => {
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
};

const resolveMarkdownDest = (
  root: string,
  fileDir: string,
  dest: string,
): MarkdownDestResult => {
  const trimmed = dest.trim();
  const cleaned =
    trimmed.startsWith("<") && trimmed.includes(">")
      ? trimmed.slice(1, trimmed.indexOf(">"))
      : trimmed.split(/\s+/)[0];
  if (!cleaned || /^(https?:\/\/|mailto:|file:\/\/|#)/i.test(cleaned)) {
    return { kind: "external" };
  }
  const withoutAnchor = cleaned.split("#")[0];
  if (!withoutAnchor) return { kind: "external" };
  const decoded = decodeDestPath(withoutAnchor);
  const pathsToTry = decoded === withoutAnchor ? [withoutAnchor] : [withoutAnchor, decoded];
  const found = pathsToTry
    .flatMap((p) => [normalize(resolve(fileDir, p)), normalize(resolve(root, p))])
    .find((candidate) => existsSync(candidate));
  return found
    ? { kind: "resolved", target: toPosix(relative(root, found)) }
    : { kind: "missing" };
};

const checkSourceRefs = (root: string, relPath: string, content: string): readonly LinkIssue[] =>
  relPath.startsWith("wiki/")
    ? parseSourceRefs(content).flatMap((ref) => {
        if (/^https?:\/\//i.test(ref.value)) return [];
        const found = [resolve(root, ref.value), resolve(root, `${ref.value}.md`)].find(
          (candidate) => existsSync(candidate),
        );
        if (found) {
          const resolved = toPosix(relative(root, found));
          if (isTopicFile(relPath) && isSynthesisTarget(resolved)) {
            return [
              {
                file: relPath,
                line: ref.line,
                level: "error",
                message: `Topic 页面不得链向 Synthesis（source_refs）: ${ref.value}`,
              },
            ];
          }
          return [];
        }
        const isRepoPath = ref.value.startsWith("raw/") || ref.value.startsWith("wiki/");
        return [
          {
            file: relPath,
            line: ref.line,
            level: isRepoPath ? "error" : "warning",
            message: `source_refs 路径不存在: ${ref.value}`,
          },
        ];
      })
    : [];

const scanVisibleLine = (
  root: string,
  relPath: string,
  fileDir: string,
  stemIndex: ReadonlyMap<string, readonly string[]>,
  { line, text, rawText }: VisibleLine,
): FileScanResult => {
  const relatedHeadingIssues: readonly LinkIssue[] =
    isWikiFile(relPath) && FORBIDDEN_RELATED_HEADING_RE.test(rawText)
      ? [
          {
            file: relPath,
            line,
            level: "error" as const,
            message: `不得单设手写相关页面小节（请改为正文内嵌相对路径 Markdown 链接）: ${rawText.trim()}`,
          },
        ]
      : [];

  const wikiMatches = [...text.matchAll(/(!?)\[\[([^\]\n]+)\]\]/g)];
  const wikiResults = wikiMatches.map((m) => {
    const isEmbed = m[1] === "!";
    const rawInside = m[2];
    const target = rawInside.replace(/\\\|/g, "|").split("|")[0].split("#")[0].trim();
    if (!target) return { issue: null, indexTarget: null };

    const resolved = resolveWikilink(root, target, stemIndex, isEmbed, fileDir);
    if (resolved) {
      if (isTopicFile(relPath) && isSynthesisTarget(resolved)) {
        const prefix = isEmbed ? "!" : "";
        return {
          issue: {
            file: relPath,
            line,
            level: "error" as const,
            message: `Topic 页面不得链向 Synthesis: ${prefix}[[${rawInside}]] -> ${resolved}`,
          },
          indexTarget: null,
        };
      }
      return {
        issue: null,
        indexTarget: relPath === "index.md" && !isEmbed ? resolved : null,
      };
    }
    const isHardError = isEmbed || target.includes("/") || relPath === "index.md";
    return {
      issue: {
        file: relPath,
        line,
        level: isHardError ? ("error" as const) : ("warning" as const),
        message: isEmbed ? `嵌入资源不存在: ![[${rawInside}]]` : `断链 wikilink: [[${rawInside}]]`,
      },
      indexTarget: null,
    };
  });

  const withoutWiki = text.replace(/!?\[\[[^\]\n]+\]\]/g, "");
  const mdResults = [...withoutWiki.matchAll(/(!?)\[[^\]\n]*\]\(([^)\n]+)\)/g)].map((m) => {
    const isEmbed = m[1] === "!";
    const dest = resolveMarkdownDest(root, fileDir, m[2]);
    if (dest.kind === "missing") {
      return {
        issue: {
          file: relPath,
          line,
          level: "error" as const,
          message: `断链 Markdown 链接: (${m[2]})`,
        },
        indexTarget: null,
      };
    }
    if (dest.kind === "resolved" && isTopicFile(relPath) && isSynthesisTarget(dest.target)) {
      return {
        issue: {
          file: relPath,
          line,
          level: "error" as const,
          message: `Topic 页面不得链向 Synthesis: (${m[2]}) -> ${dest.target}`,
        },
        indexTarget: null,
      };
    }
    return {
      issue: null,
      indexTarget:
        relPath === "index.md" && !isEmbed && dest.kind === "resolved" ? dest.target : null,
    };
  });

  const refDefMatch = withoutWiki.match(/^\s*\[(?!\^)[^\]\n]+\]:\s*(<[^>\n]+>|\S+)/);
  const refDefResult = (() => {
    if (!refDefMatch) return { issue: null, indexTarget: null };
    const dest = resolveMarkdownDest(root, fileDir, refDefMatch[1]);
    if (dest.kind === "missing") {
      return {
        issue: {
          file: relPath,
          line,
          level: "error" as const,
          message: `断链引用式链接: ${refDefMatch[1]}`,
        },
        indexTarget: null,
      };
    }
    if (dest.kind === "resolved" && isTopicFile(relPath) && isSynthesisTarget(dest.target)) {
      return {
        issue: {
          file: relPath,
          line,
          level: "error" as const,
          message: `Topic 页面不得链向 Synthesis: ${refDefMatch[1]} -> ${dest.target}`,
        },
        indexTarget: null,
      };
    }
    return {
      issue: null,
      indexTarget: relPath === "index.md" && dest.kind === "resolved" ? dest.target : null,
    };
  })();

  return {
    issues: [
      ...relatedHeadingIssues,
      ...wikiResults.flatMap((r) => (r.issue ? [r.issue] : [])),
      ...mdResults.flatMap((r) => (r.issue ? [r.issue] : [])),
      ...(refDefResult.issue ? [refDefResult.issue] : []),
    ],
    indexTargets: [
      ...wikiResults.flatMap((r) => (r.indexTarget ? [r.indexTarget] : [])),
      ...mdResults.flatMap((r) => (r.indexTarget ? [r.indexTarget] : [])),
      ...(refDefResult.indexTarget ? [refDefResult.indexTarget] : []),
    ],
  };
};

const scanFile = (
  root: string,
  relPath: string,
  stemIndex: ReadonlyMap<string, readonly string[]>,
): FileScanResult => {
  const absPath = resolve(root, relPath);
  const content = readFileSync(absPath, "utf8");
  const fileDir = dirname(absPath);

  const lineResults = extractVisibleLines(content).map((vl) =>
    scanVisibleLine(root, relPath, fileDir, stemIndex, vl),
  );

  return {
    issues: [
      ...checkSourceRefs(root, relPath, content),
      ...lineResults.flatMap((r) => r.issues),
    ],
    indexTargets: lineResults.flatMap((r) => r.indexTargets),
  };
};

const resolveFilesToScan = (
  root: string,
  allMd: readonly string[],
  targetArg?: string,
): { files: readonly string[]; checkIndexCoverage: boolean } => {
  if (!targetArg) {
    return {
      files: allMd.filter((p) => !p.startsWith("raw/")),
      checkIndexCoverage: true,
    };
  }
  const absTarget = isAbsolute(targetArg) ? targetArg : resolve(root, targetArg);
  if (!existsSync(absTarget)) {
    throw new Error(`目标不存在: ${targetArg}`);
  }
  return lstatSync(absTarget).isDirectory()
    ? { files: [...walkMarkdown(root, absTarget)].sort(), checkIndexCoverage: false }
    : { files: [toPosix(relative(root, absTarget))], checkIndexCoverage: false };
};

export function checkLinks(root: string, targetArg?: string): LinkCheckResult {
  const allMd = [...walkMarkdown(root, root)].sort();
  const stemIndex = buildStemIndex(allMd);
  const { files, checkIndexCoverage } = resolveFilesToScan(root, allMd, targetArg);

  const fileResults = files.map((rel) => scanFile(root, rel, stemIndex));
  const indexTargets = new Set(fileResults.flatMap((r) => r.indexTargets));

  const coverageIssues: readonly LinkIssue[] =
    checkIndexCoverage && existsSync(resolve(root, "index.md"))
      ? allMd
          .filter((p) => p.startsWith("wiki/") && !indexTargets.has(p))
          .map((page) => ({
            file: "index.md",
            line: 1,
            level: "error" as const,
            message: `index.md 漏收页面: ${page}`,
          }))
      : [];

  const issues = [...fileResults.flatMap((r) => r.issues), ...coverageIssues];
  const errorCount = issues.filter((i) => i.level === "error").length;
  const warningCount = issues.filter((i) => i.level === "warning").length;

  return { filesChecked: files.length, issues, errorCount, warningCount };
}

export function runLinksCheck(root: string, args: string[]): void {
  const quietWarnings = args.includes("--errors-only");
  const targetArg = args.find((a) => !a.startsWith("-"));

  let result: LinkCheckResult;
  try {
    result = checkLinks(root, targetArg);
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }

  const visibleIssues = result.issues.filter((i) => !(quietWarnings && i.level === "warning"));
  const grouped = visibleIssues.reduce((acc, issue) => {
    acc.set(issue.file, [...(acc.get(issue.file) ?? []), issue]);
    return acc;
  }, new Map<string, readonly LinkIssue[]>());

  for (const [file, fileIssues] of grouped) {
    const hasError = fileIssues.some((i) => i.level === "error");
    const logHeader = hasError ? console.error : console.log;
    logHeader(`\n${hasError ? "❌" : "⚠️ "} ${file}`);
    for (const issue of fileIssues) {
      const logLine = issue.level === "error" ? console.error : console.log;
      logLine(`  [${issue.level}] L${issue.line}: ${issue.message}`);
    }
  }

  console.log(`\n---`);
  console.log(
    `链接检查完成: ${result.filesChecked} 个文件，${result.errorCount} 个错误，${result.warningCount} 个警告`,
  );
  if (result.errorCount > 0) {
    process.exit(1);
  }
}
