/** Escapes text for HTML element content and quoted attributes. */
export function escapeHtml(value: string): string {
  return stripControl(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Removes control characters and bidirectional overrides. Website content could otherwise send
 * escape sequences to a terminal or reverse the reading direction of a report.
 */
export function stripControl(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
}

export function oneLine(value: string): string {
  return stripControl(value.replace(/\s+/g, ' ')).trim();
}

/** Escapes everything that could form Markdown or inline HTML. */
export function escapeMarkdown(value: string): string {
  return oneLine(value)
    .replace(/[\\`*_{}[\]()#+!|~<>&]/g, '\\$&')
    .replace(/^(\s*)([-=]|\d+\.)/, '$1\\$2')
    .replace(/(https?|ftp|www)(:\/\/|\.)/gi, '$1\u200b$2');
}

/** Only web addresses may become links. */
export function safeHref(value: string): string | null {
  return /^https?:\/\//i.test(value) && URL.canParse(value) ? new URL(value).href : null;
}
