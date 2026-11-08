// Negative production checks only: no valid CAPTCHA or message is submitted.
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const values = Object.fromEntries((await readFile('.env.example', 'utf8')).split('\n')
  .filter(line => line.startsWith('NEXT_PUBLIC_')).map(line => {
    const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1).trim()];
  }));
const headers = { apikey: values.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' };
const results = [];
for (const [check, path, body, expected] of [
  ['invalid Turnstile token', '/functions/v1/contact-intake', {
    name: 'Readiness test', email: 'readiness@example.com', topic: 'question',
    message: 'Production security verification message.', elapsedMs: 5000,
    token: 'invalid-production-test-token',
  }, 403],
  ['anonymous direct RPC', '/rest/v1/rpc/send_contact_message', {
    p_name: 'Readiness test', p_email: 'readiness@example.com', p_topic: 'question',
    p_message: 'Production security verification message.', p_website: '', p_elapsed_ms: 5000,
  }, 401],
]) {
  const response = await fetch(values.NEXT_PUBLIC_SUPABASE_URL + path, {
    method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, expected, `${check}: ${await response.text()}`);
  results.push({ check, status: response.status });
}
await writeFile('reports/hosted-contact-security.json', JSON.stringify({ date: new Date().toISOString(), results }, null, 2) + '\n');
console.log('PASS hosted invalid CAPTCHA and anonymous RPC restrictions');
