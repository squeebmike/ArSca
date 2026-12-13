import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanSignup, signupConfirmEmail, signupPage, articleBookIndex } from '../scripts/new-arrivals-signup.mjs';

assert.deepEqual(cleanSignup({ email: ' Sam@Example.com ', name: '  Sam  ', consent: true }), { email: 'sam@example.com', name: 'Sam' });
assert.match(cleanSignup({ email: 'sam@example.com' }).error, /Tick the box/);
assert.match(cleanSignup({ email: 'nope', consent: true }).error, /valid email/);
assert.equal(cleanSignup({ email: 'a@b.co', consent: true, company: 'x' }).error, 'spam');

const mail = signupConfirmEmail({ confirmUrl: 'https://w.example/public/new-arrivals/confirm?token=abc', address: '1 Main St' });
assert.match(mail.text, /confirm\?token=abc/);
assert.match(mail.text, /ignore this email/);
assert.match(mail.text, /1 Main St/);
assert.ok(!signupPage('<b>', 'x').includes('<b>'));

const idx = articleBookIndex([{ slug: 'a', title: 'A', books: ['Barbie #1'], bodyHtml: 'secret' }, { slug: 'b', title: 'B', books: [] }]);
assert.deepEqual(idx, [{ slug: 'a', title: 'A', image: '', books: ['Barbie #1'] }]);

const worker = readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
const route = worker.slice(worker.indexOf("'/public/new-arrivals/signup'"), worker.indexOf("'/public/new-arrivals/confirm'"));
assert.ok(route.includes('ITEM_DETAIL_STORE_ID'), 'sign-up is for this store only');
assert.ok(!route.includes('new_arrivals_email:true'), 'the form itself never adds anyone to the list');
const confirm = worker.slice(worker.indexOf("'/public/new-arrivals/confirm'"), worker.indexOf("'/public/article-books'"));
assert.ok(confirm.includes('new_arrivals_email:true') && confirm.includes('LBA_KV.delete'));
console.log('new-arrivals-signup tests passed');
