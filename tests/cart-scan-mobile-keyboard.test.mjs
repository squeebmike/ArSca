import fs from 'node:fs';
import assert from 'node:assert/strict';

const dashboard = fs.readFileSync('dashboard.html', 'utf8');

// Store report (with screenshot): opening SCAN TO CART on a phone popped
// the on-screen keyboard immediately, covering most of the camera view.
// Root cause: openCartScanModal unconditionally auto-focused the manual
// barcode-entry field 80ms after opening, regardless of whether a camera
// was about to take over as the actual input method. Auto-focus only
// matters for a desktop register with a USB/Bluetooth scanner gun (those
// act as a keyboard and need the field focused to type into) -- wherever
// the browser's own camera scanner is available (every phone this was
// reported from), that's the primary input and doesn't need the keyboard.

// Chrome and Edge on Windows have no built-in barcode scanner, so the
// dashboard loads a backup one (ensureBarcodeDetector). The camera can now
// start on a desktop register too, so the field is still focused there for
// a scanner gun; only touch screens skip the focus.
const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
const fnStart = app.indexOf('function openCartScanModal(mode){');
const fnEnd = app.indexOf('\nfunction openInventoryFindScanner', fnStart);
const fnBody = app.slice(fnStart, fnEnd);
assert.ok(fnStart !== -1, 'openCartScanModal must exist');
assert.match(fnBody, /ensureBarcodeDetector\(\)\.then\(canUseCamera=>\{/,
  'must find out whether the camera scanner (built-in or backup) will be used');
assert.match(fnBody, /if\(canUseCamera\) startCartScanCamera\(\);/, 'must start the camera when it can scan');
assert.match(fnBody, /if\(!canUseCamera \|\| !window\.matchMedia\?\.\('\(pointer: coarse\)'\)\.matches\) setTimeout\(\(\)=>document\.getElementById\('cart-scan-manual-input'\)\?\.focus\(\),80\);/,
  'must not pop the phone keyboard while the camera runs, but keep the field focused on a desktop');
assert.match(app, /async function ensureBarcodeDetector\(\)\{/, 'backup scanner loader must exist');
assert.match(dashboard, /BarcodeDetector:'https:\/\/cdn\.jsdelivr\.net\/npm\/barcode-detector@3\.2\.6\/dist\/iife\/polyfill\.js'/, 'backup scanner must be pinned');

console.log('Scan-to-cart mobile keyboard contract checks passed');
