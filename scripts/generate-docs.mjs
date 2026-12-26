// Writes the rule catalogue and the MCP schemas from the code, so documentation cannot drift.
import { readFile, writeFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpServer } from '@ceoka/geo-mcp';
import { AI_CRAWLERS, CATEGORIES, DEFAULT_RULE_SET, listRules } from '@ceoka/geo-scanner';

const check = process.argv.includes('--check');
const LABELS = {
  en: { title: 'Audit rules', intro: `Generated from rule set ${DEFAULT_RULE_SET.version}. Do not edit by hand, run \`npm run docs:generate\`.`, points: 'points', weight: 'Weight', scope: 'Scope', site: 'whole website', page: 'every page', critical: 'critical', experimental: 'experimental', logic: 'Evaluation', recommendation: 'Recommendation', crawlers: 'Known AI crawlers', operator: 'Operator', purpose: 'Purpose', docs: 'Documentation', search: 'search', user: 'user-initiated', training: 'training' },
  de: { title: 'Prüfregeln', intro: `Erzeugt aus Regelwerk ${DEFAULT_RULE_SET.version}. Nicht von Hand ändern, sondern \`npm run docs:generate\` ausführen.`, points: 'Punkte', weight: 'Gewicht', scope: 'Bereich', site: 'gesamte Website', page: 'jede Seite', critical: 'kritisch', experimental: 'experimentell', logic: 'Bewertung', recommendation: 'Empfehlung', crawlers: 'Bekannte KI-Crawler', operator: 'Betreiber', purpose: 'Zweck', docs: 'Dokumentation', search: 'Suche', user: 'nutzerinitiiert', training: 'Training' },
};

function rules(language) {
  const l = LABELS[language];
  const lines = [`# ${l.title}`, '', l.intro];
  for (const category of CATEGORIES) {
    lines.push('', `## ${category.title[language]} (${category.maxPoints} ${l.points})`);
    for (const rule of listRules().filter((candidate) => candidate.category === category.id)) {
      const flags = [rule.critical && l.critical, rule.experimental && l.experimental].filter(Boolean);
      lines.push('', `### ${rule.id}: ${rule.title[language]}`, '', rule.description[language], '',
        `- ${l.weight}: ${rule.weight}${flags.length > 0 ? ` (${flags.join(', ')})` : ''}`,
        `- ${l.scope}: ${l[rule.scope]}`,
        `- ${l.logic}: ${rule.logic[language].replaceAll('<', '&lt;')}`,
        `- ${l.recommendation}: ${rule.recommendation[language]}`);
    }
  }
  lines.push('', `## ${l.crawlers}`, '', `| Token | ${l.operator} | ${l.purpose} | ${l.docs} |`, '| --- | --- | --- | --- |',
    ...AI_CRAWLERS.map((c) => `| \`${c.token}\` | ${c.operator} | ${l[c.purpose]} | <${c.documentation}> |`));
  return `${lines.join('\n')}\n`;
}

async function mcpTools() {
  const client = new Client({ name: 'docs', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createMcpServer().connect(a);
  await client.connect(b);
  const { tools } = await client.listTools();
  await client.close();
  const lines = ['# MCP tool schemas', '', 'Generated from the server. Do not edit by hand, run `npm run docs:generate`. See [mcp.md](mcp.md) for setup and security notes.'];
  for (const tool of tools) {
    lines.push('', `## ${tool.name}`, '', tool.description, '', 'Input', '', '```json', JSON.stringify(tool.inputSchema, null, 2), '```', '', 'Output (`structuredContent`)', '', '```json', JSON.stringify(tool.outputSchema, null, 2), '```');
  }
  return `${lines.join('\n')}\n`;
}

for (const [path, content] of [['docs/rules.md', rules('en')], ['docs/de/regeln.md', rules('de')], ['docs/mcp-tools.md', await mcpTools()]]) {
  const url = new URL(`../${path}`, import.meta.url);
  if (!check) await writeFile(url, content);
  else if ((await readFile(url, 'utf8').catch(() => '')).replaceAll('\r\n', '\n') !== content) {
    console.error(`${path} is outdated, run npm run docs:generate`);
    process.exitCode = 1;
  }
}
