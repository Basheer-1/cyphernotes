import test from 'node:test';
import assert from 'node:assert/strict';
import { R2Media, boundedBytes, mediaStores, validateObject } from '../supabase/functions/note-media/storage.ts';
const id = '11111111-1111-4111-8111-111111111111';
const config = { accountId: 'a'.repeat(32), bucket: 'private-media', accessKeyId: 'test-key', secretAccessKey: 'test-secret' };
test('canonical private paths reject traversal, foreign buckets and page overflow', () => {
  validateObject('notes', `${id}/document.pdf`);
  validateObject('note-pages', `${id}/${id}/60.webp`);
  for (const [bucket, path] of [['notes', '../document.pdf'], ['avatars', `${id}/document.pdf`], ['note-pages', `${id}/${id}/61.webp`]]) assert.throws(() => validateObject(bucket, path));
});
test('R2 upload capabilities bind size, MIME, no-overwrite and 60-second expiry', async () => {
  const r2 = new R2Media(config);
  const ticket = await r2.ticket('notes', `${id}/document.pdf`, 1234);
  const url = new URL(ticket.url);
  assert.equal(url.pathname, `/private-media/notes/${id}/document.pdf`);
  assert.equal(url.searchParams.get('X-Amz-Expires'), '60');
  const signed = url.searchParams.get('X-Amz-SignedHeaders');
  for (const header of ['content-length', 'content-type', 'if-none-match']) assert.ok(signed.split(';').includes(header));
  assert.equal(ticket.headers['If-None-Match'], '*');
  assert.equal(ticket.headers['Content-Type'], 'application/pdf');
  assert.equal(ticket.headers['Content-Length'], undefined);
  await assert.rejects(r2.ticket('notes', `${id}/document.pdf`, 20971521));
  await assert.rejects(r2.signedRead('notes', `${id}/document.pdf`, 61));
});
test('bounded downloads reject oversized streams without relying on Content-Length', async () => {
  await assert.rejects(boundedBytes(new Response(new Uint8Array(11)), 10));
  assert.equal((await boundedBytes(new Response(new Uint8Array(10)), 10)).length, 10);
  await assert.rejects(boundedBytes(new Response('x', { status: 403 }), 10));
});
test('partial setup leaves Supabase active; explicit incomplete R2 fails closed', () => {
  const env = { R2_ACCOUNT_ID: config.accountId };
  assert.equal(mediaStores({}, key => env[key]).active.provider, 'supabase');
  env.NOTE_STORAGE_PROVIDER = 'r2';
  assert.throws(() => mediaStores({}, key => env[key]));
});
test('copy never overwrites existing objects and signed private reads expire', async () => {
  let saved;
  const fetcher = async request => {
    assert.ok(request.headers.get('authorization'));
    if (request.method === 'PUT') {
      assert.equal(request.headers.get('if-none-match'), '*');
      if (saved) return new Response(null, { status: 412 });
      saved = new Uint8Array(await request.arrayBuffer());
      return new Response(null);
    }
    return new Response(saved);
  };
  const r2 = new R2Media(config, fetcher);
  await r2.putIfAbsent('notes', `${id}/document.pdf`, new Uint8Array([1,2,3]));
  await r2.putIfAbsent('notes', `${id}/document.pdf`, new Uint8Array([9]));
  assert.deepEqual(await r2.read('notes', `${id}/document.pdf`, 10), new Uint8Array([1,2,3]));
  assert.equal(new URL(await r2.signedRead('notes', `${id}/document.pdf`, 60)).searchParams.get('X-Amz-Expires'), '60');
});
