// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/traversal.ts
// Safe, performance-aware traversal of the Figma scenegraph. Skips locked or
// hidden subtrees on request, batches work, and offers async breadth-first
// iteration so we never freeze the UI on huge files.
// ─────────────────────────────────────────────────────────────────────────────

export interface TraversalOptions {
  skipLocked?: boolean;
  skipHidden?: boolean;
  maxNodes?: number;
  maxDepth?: number;
  yieldEvery?: number; // yield to the event loop after N nodes
  filter?: (node: SceneNode) => boolean;
}

const DEFAULTS: Required<Omit<TraversalOptions, "filter">> = {
  skipLocked: true,
  skipHidden: true,
  maxNodes: 5000,
  maxDepth: 32,
  yieldEvery: 250,
};

function shouldDescend(node: SceneNode, opts: TraversalOptions): boolean {
  if (opts.skipLocked && (node as any).locked) return false;
  if (opts.skipHidden && node.visible === false) return false;
  return true;
}

export function* walk(
  root: SceneNode | (BaseNode & ChildrenMixin),
  opts: TraversalOptions = {}
): Generator<{ node: SceneNode; depth: number }> {
  const o = { ...DEFAULTS, ...opts };
  const stack: Array<{ node: SceneNode; depth: number }> = [];
  if ("children" in root && !(root as any).type) {
    for (const c of (root as ChildrenMixin).children) stack.push({ node: c, depth: 0 });
  } else {
    stack.push({ node: root as SceneNode, depth: 0 });
  }
  let count = 0;
  while (stack.length) {
    const { node, depth } = stack.pop()!;
    if (++count > o.maxNodes) return;
    if (!shouldDescend(node, o)) continue;
    if (!o.filter || o.filter(node)) yield { node, depth };
    if (depth + 1 > o.maxDepth) continue;
    if ("children" in node) {
      const kids = (node as ChildrenMixin).children;
      for (let i = kids.length - 1; i >= 0; i--) {
        stack.push({ node: kids[i], depth: depth + 1 });
      }
    }
  }
}

export async function walkAsync(
  root: SceneNode | (BaseNode & ChildrenMixin),
  visit: (node: SceneNode, depth: number) => void | Promise<void>,
  opts: TraversalOptions = {}
): Promise<void> {
  const o = { ...DEFAULTS, ...opts };
  let processed = 0;
  for (const { node, depth } of walk(root, o)) {
    await visit(node, depth);
    if (++processed % o.yieldEvery === 0) await defer();
  }
}

export function defer(): Promise<void> {
  return new Promise((res) => setTimeout(res, 0));
}

export function safeRemove(node: BaseNode | null | undefined): void {
  if (!node) return;
  try { if (!node.removed) node.remove(); } catch { /* read-only or already gone */ }
}

export function isReadOnly(node: BaseNode): boolean {
  if (!node) return true;
  if ((node as any).locked) return true;
  let p: BaseNode | null = node.parent;
  while (p) {
    if ((p as any).locked) return true;
    p = p.parent;
  }
  return false;
}

export function findFirst(
  root: SceneNode,
  pred: (n: SceneNode) => boolean,
  opts?: TraversalOptions
): SceneNode | null {
  for (const { node } of walk(root, opts)) if (pred(node)) return node;
  return null;
}

export function collect(
  root: SceneNode,
  pred: (n: SceneNode) => boolean,
  opts?: TraversalOptions
): SceneNode[] {
  const out: SceneNode[] = [];
  for (const { node } of walk(root, opts)) if (pred(node)) out.push(node);
  return out;
}

export function selectionRoots(): SceneNode[] {
  const sel = figma.currentPage.selection;
  return sel.filter((n) => !!n) as SceneNode[];
}

export function topMostFrame(node: SceneNode): SceneNode {
  let p: BaseNode | null = node;
  let last: SceneNode = node;
  while (p && p.type !== "PAGE") {
    if ((p as SceneNode).type === "FRAME" || (p as SceneNode).type === "COMPONENT" || (p as SceneNode).type === "INSTANCE" || (p as SceneNode).type === "SECTION") {
      last = p as SceneNode;
    }
    p = p.parent;
  }
  return last;
}

export function bbox(nodes: SceneNode[]): { x: number; y: number; w: number; h: number } {
  if (!nodes.length) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of nodes) {
    const x = n.x, y = n.y, w = (n as any).width ?? 0, h = (n as any).height ?? 0;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x + w > maxX) maxX = x + w;
    if (y + h > maxY) maxY = y + h;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
