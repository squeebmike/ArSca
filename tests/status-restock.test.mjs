import assert from 'node:assert/strict';
import fs from 'node:fs';
// Store, 2027-01-02: "I clicked to put this thing in stock, and it doesn't actually look like it's in stock. It says
// we have one available even when it's put into sold status." The status menu only changed a label.
const ui = fs.readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
assert.ok(ui.includes("if(soldItem && LIFECYCLE_FOR_SALE.includes(state)) { restockSoldItem(soldItem, state); return; }"), 'a for-sale status on a sold item restocks it');
const fn = ui.slice(ui.indexOf('async function restockSoldItem('), ui.indexOf('function setLifecycle('));
assert.ok(fn.includes("status:'in_stock', qty, quantity:qty, soldAt:''"), 'real status and quantity, not just the label');
assert.ok(fn.includes('window.prompt(') && fn.includes("if(answer === null){ renderAll(); return false; }"), 'asks how many; cancel changes nothing');
assert.ok(ui.includes("const current = item.status === 'sold' ? 'sold' : (item.lifecycle || 'in_stock');"), 'a sold item never shows In stock in the menu');
assert.ok(ui.includes("i.status==='sold'?'<span style=\"color:var(--red)\">0 · SOLD</span>'"), 'a sold item shows 0 on hand');
console.log('Status menu restock: passed');
