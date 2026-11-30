import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-30: "the reset email loops him to login again" -- the SDK reports PASSWORD_RECOVERY just after the code is
// exchanged, so the page checked too soon and showed the normal login. It now waits for it, and the link says it's a reset.
const src = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
const fn = src.slice(src.indexOf('async function handleAuthRecoveryRedirect(){'), src.indexOf('function selectPickedStore(){'));
assert.ok(fn.indexOf("for(let waited = 0; !urlIsRecovery && window.__walkoffPasswordRecovery !== true && waited < 3000; waited += 100)") > fn.indexOf('await sb.auth.getSession()'), 'waits after the exchange');
assert.ok(fn.indexOf('waited < 3000') < fn.indexOf('const isRecovery ='), 'before deciding');
// Run it: the event arrives 300 ms after the code is exchanged -- the new-password form shows.
globalThis.window = {}; let shown = '';
const run = new Function('getSupabaseClient', 'showAuthMode', 'location', fn + '; return handleAuthRecoveryRedirect;')(
  () => ({ auth: { getSession: async () => { setTimeout(() => { window.__walkoffPasswordRecovery = true; }, 300); return {}; } } }),
  mode => { shown = mode; }, { search: '?code=abc', hash: '' });
assert.equal(await run(), true); assert.equal(shown, 'update-password');
assert.ok(fs.readFileSync('admin.html', 'utf8').includes("dashboard.html?auth=recovery'"));
console.log('Password reset link opens the new-password form (no login loop): passed');
