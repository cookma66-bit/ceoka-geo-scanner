import { defaultTreeAdapter, parse, type DefaultTreeAdapterMap, type TreeAdapter } from 'parse5';

export type HtmlNode = DefaultTreeAdapterMap['node'];
export type HtmlParent = DefaultTreeAdapterMap['parentNode'];
export type HtmlElement = DefaultTreeAdapterMap['element'];

/**
 * Parsers scan the stack of open elements for almost every tag, so extreme nesting costs quadratic
 * time. Browsers cap the depth as well (Blink at 512).
 */
export const MAX_HTML_DEPTH = 1_000;

export class HtmlTooDeepError extends Error {
  constructor() {
    super(`HTML is nested deeper than ${MAX_HTML_DEPTH} elements`);
    this.name = 'HtmlTooDeepError';
  }
}

/** Parses HTML without executing or loading anything. */
export function parseHtml(html: string): HtmlParent {
  let depth = 0;
  const treeAdapter: TreeAdapter<DefaultTreeAdapterMap> = {
    ...defaultTreeAdapter,
    onItemPush: () => {
      depth += 1;
      if (depth > MAX_HTML_DEPTH) throw new HtmlTooDeepError();
    },
    onItemPop: () => {
      depth -= 1;
    },
  };
  return parse(html, { treeAdapter });
}

export function isElement(node: HtmlNode): node is HtmlElement {
  return 'tagName' in node;
}

/** Elements in document order. `skip` prunes whole subtrees. */
export function* elements(
  root: HtmlNode,
  skip?: (element: HtmlElement) => boolean,
): Generator<HtmlElement> {
  for (const node of nodes(root, skip)) if (isElement(node) && node !== root) yield node;
}

/** All nodes in document order, iteratively, so nesting depth never touches the call stack. */
export function* nodes(root: HtmlNode, skip?: (element: HtmlElement) => boolean): Generator<HtmlNode> {
  const stack: HtmlNode[] = [root];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (node !== root && isElement(node) && skip?.(node)) continue;
    yield node;
    if ('childNodes' in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index -= 1) {
        const child = node.childNodes[index];
        if (child) stack.push(child);
      }
    }
  }
}

export function byTag(root: HtmlNode, ...tags: string[]): HtmlElement[] {
  const wanted = new Set(tags);
  return [...elements(root)].filter((element) => wanted.has(element.tagName));
}

export function attribute(element: HtmlElement, name: string): string | null {
  return element.attrs.find((attr) => attr.name === name)?.value ?? null;
}

/** Whether a space-separated attribute such as `rel` contains a token. */
export function hasToken(element: HtmlElement, name: string, token: string): boolean {
  return (attribute(element, name) ?? '').toLowerCase().split(/\s+/).includes(token);
}
