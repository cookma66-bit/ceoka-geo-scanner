export interface SchemaNode {
  types: string[];
  data: Record<string, unknown>;
  /** Not nested inside a property of another node. */
  topLevel: boolean;
}

export interface JsonLdBlock {
  raw: string;
  error: string | null;
  /** Whether a schema.org context is declared for every top-level object. */
  schemaOrgContext: boolean;
  nodes: SchemaNode[];
  /** Top-level objects without `@type`. */
  untyped: number;
}

const MAX_VISITED = 20_000;

export function parseJsonLd(raw: string): JsonLdBlock {
  const block: JsonLdBlock = { raw, error: null, schemaOrgContext: false, nodes: [], untyped: 0 };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    block.error = error instanceof Error ? error.message : String(error);
    return block;
  }
  const roots = Array.isArray(value) ? value : [value];
  if (roots.length === 0 || !roots.every(isRecord)) {
    block.error = 'JSON-LD must be an object or an array of objects';
    return block;
  }
  block.schemaOrgContext = roots.every((root) => mentionsSchemaOrg((root)['@context']));

  const stack: { value: unknown; topLevel: boolean }[] = roots
    .flatMap((root) => {
      const graph = (root)['@graph'];
      return Array.isArray(graph) ? (graph as unknown[]) : [root];
    })
    .map((item) => ({ value: item, topLevel: true }))
    .toReversed();

  let visited = 0;
  for (let item = stack.pop(); item && visited < MAX_VISITED; item = stack.pop()) {
    visited += 1;
    if (Array.isArray(item.value)) {
      for (const entry of item.value.toReversed()) stack.push({ value: entry, topLevel: item.topLevel });
    } else if (isRecord(item.value)) {
      const types = strings(item.value['@type']).map(shortType);
      if (types.length > 0) block.nodes.push({ types, data: item.value, topLevel: item.topLevel });
      else if (item.topLevel) block.untyped += 1;
      for (const [key, child] of Object.entries(item.value).toReversed()) {
        if (key !== '@context' && typeof child === 'object' && child !== null) {
          stack.push({ value: child, topLevel: false });
        }
      }
    }
  }
  return block;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** All string values of a property that may hold one value or a list. */
export function strings(value: unknown): string[] {
  const list: unknown[] = Array.isArray(value) ? value : [value];
  return list.flatMap((item) =>
    typeof item === 'string' && item.trim() !== '' ? [item.trim()] : typeof item === 'number' ? [String(item)] : [],
  );
}

/** Text of a property that may be a string or a node with a `name`. */
export function names(value: unknown): string[] {
  const list: unknown[] = Array.isArray(value) ? value : [value];
  return list.flatMap((item) => (isRecord(item) ? strings(item['name']) : strings(item)));
}

export function hasValue(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasValue);
  if (isRecord(value)) return Object.keys(value).length > 0;
  return typeof value === 'string' ? value.trim() !== '' : value !== undefined && value !== null;
}

function mentionsSchemaOrg(context: unknown): boolean {
  if (typeof context === 'string') return /^https?:\/\/(?:www\.)?schema\.org(?:\/|$)/i.test(context.trim());
  if (Array.isArray(context)) return context.some(mentionsSchemaOrg);
  return isRecord(context) && mentionsSchemaOrg(context['@vocab']);
}

function shortType(type: string): string {
  return type.replace(/^https?:\/\/(?:www\.)?schema\.org\//i, '').replace(/^schema:/i, '');
}
