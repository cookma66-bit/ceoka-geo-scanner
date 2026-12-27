import type { MachineView, PageSnapshot } from '@ceoka/geo-core';
import {
  attribute,
  byTag,
  elements,
  hasToken,
  isElement,
  parseHtml,
  type HtmlElement,
  type HtmlNode,
  type HtmlParent,
} from '@ceoka/geo-crawler';
import { parseJsonLd, type JsonLdBlock, type SchemaNode } from './json-ld.js';
import { collapse, countWords, guessLanguage } from './text.js';

/** Enough for every legitimate page, small enough to keep hostile ones cheap. */
const MAX_META_VALUES = 100;

const INVISIBLE = new Set([
  'script', 'style', 'noscript', 'template', 'svg', 'iframe', 'object', 'head', 'canvas', 'datalist', 'select',
]);
const BOILERPLATE = new Set(['nav', 'header', 'footer', 'aside']);
const INLINE = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'font', 'i', 'ins', 'kbd', 'label',
  'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr',
]);

export interface Heading {
  level: number;
  text: string;
}

export interface Block {
  kind: 'heading' | 'paragraph' | 'list' | 'table' | 'definition-list' | 'quote';
  text: string;
  words: number;
  /** 1–6 for headings, otherwise 0. */
  level: number;
  element: HtmlElement;
}

export interface Section {
  heading: Heading;
  blocks: Block[];
  words: number;
}

export interface Link {
  /** Absolute URL, or the raw value for `mailto:` and `tel:`. */
  href: string;
  text: string;
  external: boolean;
  inContent: boolean;
  element: HtmlElement;
}

/** Everything the rules need from one page, derived once from the raw HTML. */
export interface PageDocument {
  root: HtmlParent;
  url: string;
  title: string | null;
  /** Meta content by lower-cased `name` or `property`. */
  meta: Map<string, string[]>;
  lang: string | null;
  /** Primary language subtag, declared or guessed from the text. */
  language: string | null;
  /** All visible text of the page. */
  text: string;
  words: number;
  main: HtmlElement | null;
  /** Visible text of the main content without navigation, header, footer and sidebars. */
  contentText: string;
  contentWords: number;
  headings: Heading[];
  blocks: Block[];
  sections: Section[];
  links: Link[];
  jsonLd: JsonLdBlock[];
  schema: SchemaNode[];
  isArticle: boolean;
}

export type DocumentResult = { document: PageDocument } | { problem: string };

const cache = new WeakMap<PageSnapshot, DocumentResult>();

export function getDocument(page: PageSnapshot): DocumentResult {
  let result = cache.get(page);
  if (!result) {
    result = build(page);
    cache.set(page, result);
  }
  return result;
}

function build(page: PageSnapshot): DocumentResult {
  if (page.error) return { problem: page.error.code };
  if (page.status === null || page.status < 200 || page.status >= 300) return { problem: `HTTP ${page.status}` };
  if (page.html === null) return { problem: 'NOT_HTML' };
  try {
    return { document: extract(page.html, page.finalUrl) };
  } catch (error) {
    return { problem: error instanceof Error ? error.name : 'PARSE_ERROR' };
  }
}

function extract(html: string, url: string): PageDocument {
  const root = parseHtml(html);
  const all = [...elements(root)];
  const first = (tag: string): HtmlElement | undefined => all.find((el) => el.tagName === tag);
  const body = first('body') ?? root;

  const meta = new Map<string, string[]>();
  for (const el of all) {
    if (el.tagName !== 'meta') continue;
    const name = (attribute(el, 'name') ?? attribute(el, 'property'))?.trim().toLowerCase();
    const content = collapse(attribute(el, 'content') ?? '');
    if (!name || !content) continue;
    const values = meta.get(name);
    if (!values) meta.set(name, [content]);
    else if (values.length < MAX_META_VALUES) values.push(content);
  }

  const articles = all.filter((el) => el.tagName === 'article');
  const main =
    all.find((el) => el.tagName === 'main' || attribute(el, 'role') === 'main') ??
    (articles.length === 1 ? articles[0] : undefined) ??
    null;
  const contentRoot = main ?? body;
  const skipContent = (el: HtmlElement): boolean =>
    isInvisible(el) || (BOILERPLATE.has(el.tagName) && !(main && el.tagName === 'header'));
  const text = visibleText(body);
  const contentText = visibleText(contentRoot, skipContent);
  const contentElements = new Set(elements(contentRoot, skipContent));

  const headings = [...elements(body, isInvisible)].flatMap((el) => {
    const level = headingLevel(el);
    const content = level ? headingText(el) : '';
    return level && content ? [{ level, text: content }] : [];
  });
  const blocks = collectBlocks(contentRoot, skipContent);

  const base = resolve(attribute(first('base') ?? ({ attrs: [] } as unknown as HtmlElement), 'href') ?? '', url) ?? url;
  const origin = new URL(url).origin;
  const links = [...elements(body, isInvisible)].flatMap((el): Link[] => {
    if (el.tagName !== 'a') return [];
    const raw = attribute(el, 'href')?.trim();
    if (!raw) return [];
    const special = /^(?:mailto|tel):/i.test(raw);
    const href = special ? raw : resolve(raw, base);
    if (!href || (!special && !/^https?:/i.test(href))) return [];
    return [
      {
        href,
        text: visibleText(el) || collapse(attribute(el, 'aria-label') ?? attribute(el, 'title') ?? ''),
        external: !special && !sameSite(new URL(href).hostname, new URL(origin).hostname),
        inContent: contentElements.has(el),
        element: el,
      },
    ];
  });

  const jsonLd = all
    .filter((el) => el.tagName === 'script' && /^application\/ld\+json\b/i.test(attribute(el, 'type')?.trim() ?? ''))
    .map((el) => parseJsonLd(rawText(el)));
  const schema = jsonLd.flatMap((block) => block.nodes);

  const lang = collapse(attribute(first('html') ?? ({ attrs: [] } as unknown as HtmlElement), 'lang') ?? '') || null;
  const titleElement = all.find((el) => el.tagName === 'title' && el.namespaceURI.endsWith('xhtml'));
  return {
    root,
    url,
    title: titleElement ? collapse(rawText(titleElement)) || null : null,
    meta,
    lang,
    language: lang?.split(/[-_]/)[0]?.toLowerCase() ?? guessLanguage(contentText),
    text,
    words: countWords(text),
    main,
    contentText,
    contentWords: countWords(contentText),
    headings,
    blocks,
    sections: toSections(blocks),
    links,
    jsonLd,
    schema,
    isArticle:
      schema.some((node) => node.types.some((type) => ARTICLE_TYPES.has(type))) ||
      // SEO plugins set og:type=article on ordinary pages too. Only posts get a publication time.
      ((meta.get('og:type') ?? []).some((type) => type.toLowerCase() === 'article') && meta.has('article:published_time')) ||
      (articles.length === 1 && byTag(articles[0] as HtmlElement, 'h1').length > 0 && byTag(articles[0] as HtmlElement, 'time').length > 0),
  };
}

export const ARTICLE_TYPES = new Set([
  'Article', 'NewsArticle', 'BlogPosting', 'TechArticle', 'ScholarlyArticle', 'Report', 'AnalysisNewsArticle',
  'OpinionNewsArticle', 'ReportageNewsArticle', 'ReviewNewsArticle', 'SocialMediaPosting', 'LiveBlogPosting',
]);

export function isInvisible(el: HtmlElement): boolean {
  return (
    INVISIBLE.has(el.tagName) ||
    attribute(el, 'hidden') !== null ||
    /(?:^|;)\s*display\s*:\s*none/i.test(attribute(el, 'style') ?? '')
  );
}

/** Visible text with spaces between blocks, computed without recursion. */
export function visibleText(root: HtmlNode, skip: (el: HtmlElement) => boolean = isInvisible): string {
  const parts: string[] = [];
  const stack: (HtmlNode | ' ')[] = [root];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (node === ' ') {
      parts.push(' ');
    } else if (node.nodeName === '#text') {
      parts.push((node as unknown as { value: string }).value);
    } else if ('childNodes' in node) {
      if (node !== root && isElement(node) && skip(node)) continue;
      const block = isElement(node) && !INLINE.has(node.tagName);
      if (block) {
        parts.push(' ');
        stack.push(' ');
      }
      for (let index = node.childNodes.length - 1; index >= 0; index -= 1) {
        const child = node.childNodes[index];
        if (child) stack.push(child);
      }
    }
  }
  return collapse(parts.join(''));
}

function rawText(el: HtmlElement): string {
  return el.childNodes.map((node) => ('value' in node ? node.value : '')).join('');
}

function headingLevel(el: HtmlElement): number | null {
  if (/^h[1-6]$/.test(el.tagName)) return Number(el.tagName[1]);
  if (attribute(el, 'role') !== 'heading') return null;
  const level = Number(attribute(el, 'aria-level') ?? '2');
  return Number.isInteger(level) && level >= 1 && level <= 6 ? level : 2;
}

/** Image-only headings are read through their alternative text. */
function headingText(el: HtmlElement): string {
  return visibleText(el) || collapse(byTag(el, 'img').map((img) => attribute(img, 'alt') ?? '').join(' '));
}

const BLOCK_KINDS: Record<string, Block['kind']> = {
  p: 'paragraph', ul: 'list', ol: 'list', table: 'table', dl: 'definition-list', blockquote: 'quote',
};

function collectBlocks(root: HtmlNode, skip: (el: HtmlElement) => boolean): Block[] {
  const blocks: Block[] = [];
  const consumed = new Set<HtmlElement>();
  const skipConsumed = (el: HtmlElement): boolean =>
    skip(el) || (el.parentNode !== null && isElement(el.parentNode) && consumed.has(el.parentNode));
  for (const el of elements(root, skipConsumed)) {
    const level = headingLevel(el) ?? 0;
    const kind = level > 0 ? 'heading' : (BLOCK_KINDS[el.tagName] ?? (hasOwnText(el) ? 'paragraph' : null));
    if (!kind) continue;
    consumed.add(el);
    const text = level > 0 ? headingText(el) : visibleText(el, skip);
    if (text) blocks.push({ kind, text, words: countWords(text), level, element: el });
  }
  return blocks;
}

/** Page builders often place prose directly in a `div`. */
function hasOwnText(el: HtmlElement): boolean {
  if (el.tagName !== 'div' && el.tagName !== 'section') return false;
  const own = el.childNodes.map((node) => (node.nodeName === '#text' ? (node as { value: string }).value : ' ')).join('');
  return countWords(own) >= 8;
}

function toSections(blocks: Block[]): Section[] {
  const sections: Section[] = [];
  for (const block of blocks) {
    if (block.kind === 'heading') {
      sections.push({ heading: { level: block.level, text: block.text }, blocks: [], words: 0 });
    } else {
      const current = sections.at(-1);
      if (current) {
        current.blocks.push(block);
        current.words += block.words;
      }
    }
  }
  return sections.filter((section) => section.blocks.length > 0);
}

function resolve(value: string, base: string): string | null {
  try {
    return new URL(value, base).href;
  } catch {
    return null;
  }
}

function sameSite(a: string, b: string): boolean {
  const strip = (host: string): string => host.replace(/^www\./, '');
  const left = strip(a);
  const right = strip(b);
  return left === right || left.endsWith(`.${right}`) || right.endsWith(`.${left}`);
}

export function metaValue(document: PageDocument, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = document.meta.get(key)?.[0];
    if (value) return value;
  }
  return null;
}

export function linkElements(document: PageDocument, rel: string): HtmlElement[] {
  return byTag(document.root, 'link').filter((el) => hasToken(el, 'rel', rel));
}

export function describePage(page: PageSnapshot): MachineView | null {
  const result = getDocument(page);
  if ('problem' in result) return null;
  const { document } = result;
  return {
    title: document.title,
    description: metaValue(document, 'description'),
    language: document.lang,
    wordCount: document.words,
    headings: document.headings.slice(0, 60).map(({ level, text }) => ({ level, text: text.slice(0, 200) })),
    excerpt: document.contentText.slice(0, 600),
    schemaTypes: [...new Set(document.schema.flatMap((node) => node.types))].slice(0, 30),
  };
}
