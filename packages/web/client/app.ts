import type { Language, MachineView, Report, RuleResult, RuleStatus } from '@ceoka/geo-core';
import { AREAS, MESSAGES, type Messages } from './i18n.js';

interface Job {
  id: string;
  state: 'running' | 'done' | 'failed' | 'cancelled';
  progress: { phase: string; completed: number; total: number } | null;
  report: Report | null;
  priorities: string[];
  error: { code: string; message: string } | null;
}
type Filter = 'all' | 'open' | 'unknown' | 'pass';
type Child = Node | string | null | false;

const LANGUAGE_KEY = 'ceoka-geo-language';
const form = byId<HTMLFormElement>('scan-form');
const input = byId<HTMLInputElement>('url');
const pagesSelect = byId<HTMLSelectElement>('max-pages');
const startButton = byId<HTMLButtonElement>('start');
const cancelButton = byId<HTMLButtonElement>('cancel');
const statusLine = byId('status');
const errorLine = byId('form-error');
const progressBar = byId<HTMLProgressElement>('progress');
const output = byId('output');

let language: Language = initialLanguage();
let job: Job | null = null;
let failure: { code: string; message: string } | null = null;
let filter: Filter = 'open';
let machinePage = 0;

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

/** Builds elements from text nodes only, so website content can never become markup. */
function h(tag: string, attributes: Record<string, string | number | boolean | EventListener> = {}, ...children: Child[]): HTMLElement {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (typeof value === 'function') element.addEventListener(name, value);
    else if (value === true) element.setAttribute(name, '');
    else if (value !== false) element.setAttribute(name, String(value));
  }
  element.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return element;
}

function initialLanguage(): Language {
  const requested = new URLSearchParams(location.search).get('lang') ?? readStored() ?? navigator.language;
  return requested.toLowerCase().startsWith('de') ? 'de' : 'en';
}

function readStored(): string | null {
  try {
    return localStorage.getItem(LANGUAGE_KEY);
  } catch {
    return null;
  }
}

function messages(): Messages {
  return MESSAGES[language];
}

function format(value: number): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value);
}

function setLanguage(next: Language): void {
  language = next;
  try {
    localStorage.setItem(LANGUAGE_KEY, next);
  } catch {
    // Storage may be disabled. The choice then lasts for this visit.
  }
  renderAll();
}

function renderAll(): void {
  const m = messages();
  document.documentElement.lang = language;
  document.title = `ceoka GEO Scanner: ${m.title}`;
  for (const element of document.querySelectorAll<HTMLElement>('[data-text]')) {
    const value = m[element.dataset['text'] as keyof Messages];
    if (typeof value === 'string') element.textContent = value;
  }
  byId('languages').setAttribute('aria-label', m.language);
  input.placeholder = m.addressExample;
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset['language'] === language));
  }
  renderState();
  renderOutput();
}

function renderState(): void {
  const m = messages();
  const running = job?.state === 'running';
  startButton.disabled = running;
  cancelButton.hidden = !running;
  progressBar.hidden = !running;
  errorLine.textContent = failure ? describeFailure(failure) : '';
  input.setAttribute('aria-invalid', String(failure !== null && /URL|SCHEME|PORT/.test(failure.code)));
  if (running) {
    const progress = job?.progress;
    if (progress && progress.phase !== 'robots') {
      progressBar.max = Math.max(1, progress.total);
      progressBar.value = progress.completed;
      statusLine.textContent = m.progress(progress.completed, progress.total);
    } else {
      progressBar.removeAttribute('value');
      statusLine.textContent = m.connecting;
    }
  } else {
    statusLine.textContent = job?.state === 'done' ? m.finished : job?.state === 'cancelled' ? m.cancelled : '';
  }
}

function describeFailure({ code, message }: { code: string; message: string }): string {
  const { errors } = messages();
  return errors[code] ?? `${errors['default'] ?? ''} (${message})`;
}

function renderOutput(): void {
  const report = job?.report;
  output.replaceChildren(...(report && job ? renderReport(report, job) : [renderAreas()]));
}

/** Empty state: the same scale that later carries the result. */
function renderAreas(): HTMLElement {
  const m = messages();
  return h(
    'section',
    { class: 'preview', 'aria-labelledby': 'rated-title' },
    h('h2', { id: 'rated-title' }, m.rated),
    h('p', { class: 'soft measure' }, m.ratedText),
    h('ul', { class: 'areas' }, ...AREAS.map((area) => {
      const scale = h('span', { class: 'scale', 'aria-hidden': 'true' });
      scale.style.setProperty('--size', String(area.points));
      return h('li', {}, h('span', { class: 'area-name' }, area.title[language]), scale, h('span', { class: 'area-value' }, String(area.points)));
    })),
  );
}

function renderReport(report: Report, current: Job): HTMLElement[] {
  return [
    renderSummary(report),
    renderPriorities(report, current.priorities),
    renderMachineView(report),
    renderChecks(report),
    renderExport(report, current.id),
  ];
}

function renderSummary(report: Report): HTMLElement {
  const m = messages();
  const { score, coverage, possibleRange } = report.summary;
  return h(
    'section',
    { class: 'summary', 'aria-labelledby': 'result-title' },
    h('h2', { id: 'result-title', tabindex: '-1' }, m.score),
    h('p', { class: 'target' }, report.target.startUrl),
    h('div', { class: 'headline' },
      score === null
        ? h('p', { class: 'no-score' }, m.noScore)
        : h('p', { class: 'score' }, format(score), h('span', { class: 'of' }, ' / 100')),
      h('div', { class: 'coverage' },
        h('p', { class: 'coverage-value' }, `${m.coverage}: ${format(coverage)} %`),
        h('p', { class: 'soft' }, coverage >= 100 || !possibleRange ? m.complete : m.coverageText(format(possibleRange.min), format(possibleRange.max))),
      ),
    ),
    h('h3', {}, m.areas),
    h('ul', { class: 'areas' }, ...report.categories.map((category) => {
      const scale = h('span', { class: 'scale', 'aria-hidden': 'true' });
      scale.style.setProperty('--size', String(category.maxPoints));
      if (category.shares) {
        for (const part of ['earned', 'lost', 'unknown'] as const) {
          const segment = h('i', { class: part });
          segment.style.flexGrow = String(category.shares[part]);
          if (category.shares[part] > 0) scale.append(segment);
        }
      }
      const value = category.score === null ? (category.shares ? m.states.unknown : m.notApplicable) : `${format(category.score)} %`;
      return h('li', {}, h('span', { class: 'area-name' }, category.title[language]), scale, h('span', { class: 'area-value' }, value));
    })),
    h('ul', { class: 'legend' }, ...(['earned', 'lost', 'unknown'] as const).map((part) => h('li', {}, h('i', { class: part, 'aria-hidden': 'true' }), m.legend[part]))),
    h('p', { class: 'soft measure' }, report.disclaimer[language]),
  );
}

function renderPriorities(report: Report, ids: string[]): HTMLElement {
  const m = messages();
  const items = ids.flatMap((id) => report.results.find((result) => result.ruleId === id) ?? []);
  return h(
    'section',
    { 'aria-labelledby': 'priorities-title' },
    h('h2', { id: 'priorities-title' }, m.improvements),
    items.length === 0
      ? h('p', {}, m.noImprovements)
      : h('ol', { class: 'priorities' }, ...items.map((result) => h('li', {},
          h('h3', {}, result.title[language], report.summary.blockers.includes(result.ruleId) && h('span', { class: 'blocker' }, m.blocker)),
          h('p', {}, result.recommendation?.[language] ?? ''),
        ))),
  );
}

function renderMachineView(report: Report): HTMLElement {
  const m = messages();
  machinePage = Math.min(machinePage, report.pages.length - 1);
  const content = h('div', { class: 'machine' });
  const show = (): void => {
    const page = report.pages[machinePage];
    content.replaceChildren(...(page?.machineView ? machineLines(page.machineView) : [h('p', { class: 'missing' }, `${m.noMachine} ${page?.error?.message ?? (page?.status ? `HTTP ${page.status}` : '')}`)]));
  };
  const select = h('select', { id: 'machine-page', change: (event) => {
    machinePage = Number((event.target as HTMLSelectElement).value);
    show();
  } }, ...report.pages.map((page, index) => h('option', { value: index, selected: index === machinePage }, page.url)));
  show();
  return h(
    'section',
    { 'aria-labelledby': 'machine-title' },
    h('h2', { id: 'machine-title' }, m.machine),
    h('p', { class: 'soft measure' }, m.machineText),
    h('label', { for: 'machine-page' }, m.page),
    select,
    content,
    report.skipped.length > 0 && h('p', { class: 'soft' }, m.skipped(report.skipped.length)),
  );
}

function machineLines(view: MachineView): HTMLElement[] {
  const m = messages();
  const line = (value: string | null, missing: string, className: string): HTMLElement =>
    h('p', { class: value ? className : `${className} missing` }, value ?? missing);
  return [
    line(view.title, m.noTitle, 'machine-name'),
    line(view.description, m.noDescription, 'soft'),
    view.headings.length === 0
      ? h('p', { class: 'missing' }, m.noHeadings)
      : h('ul', { class: 'outline' }, ...view.headings.map((heading) => h('li', { class: `level-${heading.level}` }, h('span', { class: 'tag' }, `h${heading.level}`), heading.text))),
    h('p', { class: 'excerpt' }, view.excerpt),
    h('p', { class: 'soft' }, `${format(view.wordCount)} ${m.words}${view.language ? `, ${m.language}: ${view.language}` : ''}`),
    ...(view.schemaTypes.length > 0 ? [h('p', { class: 'soft' }, `${m.data}: ${view.schemaTypes.join(', ')}`)] : []),
  ];
}

const FILTERS: Record<Filter, (status: RuleStatus) => boolean> = {
  open: (status) => status === 'fail' || status === 'warning',
  unknown: (status) => status === 'unknown',
  pass: (status) => status === 'pass',
  all: () => true,
};

function renderChecks(report: Report): HTMLElement {
  const m = messages();
  const list = h('div', { class: 'checks' });
  const buttons = h('div', { class: 'filters', role: 'group', 'aria-labelledby': 'checks-title' });
  const show = (): void => {
    for (const button of buttons.children) button.setAttribute('aria-pressed', String((button as HTMLElement).dataset['filter'] === filter));
    const groups = report.categories.flatMap((category) => {
      const results = report.results.filter((result) => result.category === category.id && FILTERS[filter](result.status));
      return results.length === 0 ? [] : [h('h3', {}, category.title[language]), ...results.map((result) => renderCheck(result))];
    });
    list.replaceChildren(...(groups.length > 0 ? groups : [h('p', {}, m.nothing)]));
  };
  buttons.append(...(['open', 'unknown', 'pass', 'all'] as const).map((id) => {
    const count = report.results.filter((result) => FILTERS[id](result.status)).length;
    return h('button', { type: 'button', 'data-filter': id, click: () => {
      filter = id;
      show();
    } }, `${m.filter[id]} (${count})`);
  }));
  show();
  return h('section', { 'aria-labelledby': 'checks-title' }, h('h2', { id: 'checks-title' }, m.checks), buttons, list);
}

function renderCheck(result: RuleResult): HTMLElement {
  const m = messages();
  const points = result.weight === 0 ? m.informational : result.earned === null ? '' : `${format(result.earned)} / ${format(result.weight)}`;
  return h(
    'details',
    { class: 'check' },
    h('summary', {}, h('span', { class: `state ${result.status}` }, m.states[result.status]), h('span', { class: 'check-title' }, result.title[language]), h('span', { class: 'points soft' }, points)),
    h('div', { class: 'check-body' },
      h('p', {}, result.description[language]),
      ...(result.recommendation ? [h('h4', {}, m.recommendation), h('p', {}, result.recommendation[language])] : []),
      h('h4', {}, m.evidence),
      h('ul', {}, ...result.evidence.map((item) => h('li', {}, item.message[language],
        item.excerpt ? h('q', {}, item.excerpt) : null,
        item.url ? h('span', { class: 'source soft' }, item.url) : null))),
      h('h4', {}, `${m.logic} (${result.ruleId})`),
      h('p', { class: 'soft' }, result.logic[language]),
    ),
  );
}

function renderExport(report: Report, id: string): HTMLElement {
  const m = messages();
  const link = (kind: string, label: string): HTMLElement =>
    h('a', { class: 'button', href: `/api/v1/scans/${id}/report?format=${kind}&lang=${language}`, download: true }, label);
  return h(
    'section',
    { class: 'export', 'aria-labelledby': 'export-title' },
    h('h2', { id: 'export-title' }, m.export),
    h('div', { class: 'export-links' }, link('html', m.exportHtml), link('markdown', m.exportMarkdown), link('json', m.exportJson)),
    h('p', { class: 'soft' }, `${report.generator.name} ${report.generator.version}, ${report.generator.ruleSet} ${report.generator.ruleSetVersion}`),
  );
}

class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function api(path: string, init?: RequestInit): Promise<Job> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError('OFFLINE', '');
  }
  const body = (await response.json()) as Job & { error?: { code: string; message: string } };
  if (!response.ok) throw new ApiError(body.error?.code ?? 'default', body.error?.message ?? String(response.status));
  return body;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  void scan();
});

async function scan(): Promise<void> {
  failure = null;
  machinePage = 0;
  filter = 'open';
  try {
    job = await api('/api/v1/scans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: input.value, maxPages: Number(pagesSelect.value), language }),
    });
    renderState();
    while (job.state === 'running') {
      await new Promise((resolve) => setTimeout(resolve, 400));
      job = await api(`/api/v1/scans/${job.id}`);
      renderState();
    }
    if (job.state === 'failed') failure = job.error;
  } catch (error) {
    job = null;
    failure = error instanceof ApiError ? error : { code: 'default', message: String(error) };
  }
  renderState();
  renderOutput();
  if (job?.report) document.getElementById('result-title')?.focus();
  else input.focus();
}

cancelButton.addEventListener('click', () => {
  if (job) void fetch(`/api/v1/scans/${job.id}`, { method: 'DELETE' });
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-language]')) {
  button.addEventListener('click', () => setLanguage(button.dataset['language'] === 'de' ? 'de' : 'en'));
}
renderAll();
