import assert from 'node:assert/strict';
import fs from 'node:fs';
// Store, 2027-01-03: "Add the cost-first checkbox to the editor. I want a Shawn Warner checkbox that makes it my item
// when it sells. It lets me know to get paid."
const ui = fs.readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
assert.ok(html.includes('id="edit-mine" onchange="inventoryMineToggle()"') && html.includes('id="edit-cost-first" onchange="inventoryCostFirstNote()"'));
assert.ok(ui.includes("const INVENTORY_MINE_NAME='Shawn Warner';"));
assert.ok(ui.includes("if(on){if(type)type.value='consignor';inventoryEnsureOwnerOption(INVENTORY_MINE_NAME);if(cf)cf.checked=true;}"), 'checking it makes Shawn the cost-first consignor');
assert.ok(ui.includes("if(wantCf&&c.costBasis>0){c.split=100;c.ownerFirst=c.costBasis;}"), 'cost-first saves the owner-first payout');
assert.ok(ui.includes("toast_dash('Enter the cost: that is what the owner gets back when it sells')"), 'cost-first needs a cost');
assert.ok(ui.includes("return el&&document.getElementById('edit-modal')?.classList.contains('on')?!!el.checked:null;"));
console.log('Inventory editor: mine + cost-first checkboxes: passed');
