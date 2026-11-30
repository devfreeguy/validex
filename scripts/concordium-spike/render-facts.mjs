// Copies trimmed raw responses from out/ into docs/concordium/FACTS.md.
// Run the probe scripts first.
import { readFileSync, writeFileSync } from 'node:fs';
import * as ccd from '@x402/concordium';

const read = (f) => readFileSync(`out/${f}`, 'utf8');
const pretty = (v) => JSON.stringify(v, null, 2);
const mcp = (f) => JSON.parse(JSON.parse(read(f)).result.content[0].text);

function trim(value) {
  // Keep builder output readable: long byte arrays are collapsed.
  if (Array.isArray(value)) {
    if (value.length > 8 && value.every((x) => typeof x === 'number')) {
      return `[${value.length} bytes]`;
    }
    return value.map(trim);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, trim(v)]));
  }
  return value;
}

const out = readFileSync('FACTS.template.md', 'utf8')
  .replace(/\{\{json:([^}:]+)(?::([^}]+))?\}\}/g, (_, file, drop) => {
    const body = JSON.parse(read(file));
    if (drop) {
      delete body[drop];
      if (body.fetched) delete body.fetched[drop];
    }
    return pretty(body);
  })
  .replace(/\{\{text:([^}]+)\}\}/g, (_, file) => read(file).trim())
  .replace(/\{\{mcp:([^}]+)\}\}/g, (_, file) => pretty(trim(mcp(file))))
  .replace(/\{\{card:([^}]+)\}\}/g, (_, file) => {
    const body = mcp(file);
    return pretty({ ...body, agent_card_json: JSON.parse(body.agent_card_json) });
  })
  .replace('{{rootExports}}', Object.keys(ccd).map((k) => `\`${k}\``).join(', '));

writeFileSync('../../docs/concordium/FACTS.md', out);
console.log('wrote docs/concordium/FACTS.md', out.length, 'chars');
