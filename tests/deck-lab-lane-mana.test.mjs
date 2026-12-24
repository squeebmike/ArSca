import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab lane: mana, lands, Auras and Equipment.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain'),island=land('Island','Island');
const creature=(name,cost,p,t,text='',type='Creature — Elf')=>({name,type_line:type,mana_cost:cost,power:String(p),toughness:String(t),cmc:(cost.match(/\{/g)||[]).length,oracle_text:text});
function table(){
 const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);
 for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}
 s.phase='main1';s.active=0;s.priority=0;return s;
}
let serial=0;
const put=(s,p,c,zone='field',extra={})=>{const card={...E.clone(c),id:'t'+(++serial),owner:p,tapped:false,sick:false,damage:0,boost:0,...extra};s.players[p][zone].push(card);return card;};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};
const auto=c=>assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const pool=x=>(x.pool||[]).map(u=>u.cols.join('')).sort();

// Storage lands: "{1}, Remove X storage counters from CARDNAME: Add X mana in any combination of {G} and/or {W}."
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const steppe=put(s,0,{name:'Saltcrusted Steppe',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{1}, {T}: Put a storage counter on CARDNAME.\n{1}, Remove X storage counters from CARDNAME: Add X mana in any combination of {G} and/or {W}.'},'field',{counters:{storage:3}});
 auto(steppe);const i=ab(steppe,/Remove X storage/);assert(i>=0);
 E.activate(s,0,steppe.id,i,null,null,null,3);
 assert.equal(steppe.counters.storage,0);assert.deepEqual(pool(x),['GW','GW','GW']);
}

// Depletion lands: two mana per counter; the last counter sacrifices the land.
{
 const s=table(),x=s.players[0];
 const lot=put(s,0,{name:'Hickory Woodlot',type_line:'Land',mana_cost:'',oracle_text:'CARDNAME enters tapped with two depletion counters on it.\n{T}, Remove a depletion counter from CARDNAME: Add {G}{G}. If there are no depletion counters on CARDNAME, sacrifice it.'},'field',{counters:{depletion:2}});
 auto(lot);const i=ab(lot,/depletion/);
 E.activate(s,0,lot.id,i);assert.deepEqual(pool(x),['G','G']);assert(x.field.includes(lot));assert.equal(lot.counters.depletion,1);
 lot.tapped=false;x.pool=[];E.activate(s,0,lot.id,i);assert.deepEqual(pool(x),['G','G']);
 assert(!x.field.includes(lot),'the empty Woodlot is sacrificed');assert(x.graveyard.some(c=>c.name==='Hickory Woodlot'));
}

// Mana batteries: one mana plus one more for each charge counter removed.
{
 const s=table(),x=s.players[0];
 const bat=put(s,0,{name:'Blue Mana Battery',type_line:'Artifact',mana_cost:'{4}',oracle_text:'{2}, {T}: Put a charge counter on CARDNAME.\n{T}, Remove any number of charge counters from CARDNAME: Add {U}, then add an additional {U} for each charge counter removed this way.'},'field',{counters:{charge:2}});
 auto(bat);E.activate(s,0,bat.id,ab(bat,/any number of charge/),null,null,null,2);
 assert.deepEqual(pool(x),['U','U','U']);assert.equal(bat.counters.charge,0);
}

// Wards: "Enchanted creature has protection from green. This effect doesn't remove CARDNAME."
{
 const ward={name:'Green Ward',type_line:'Enchantment — Aura',mana_cost:'{W}',oracle_text:"Enchant creature\nEnchanted creature has protection from green. This effect doesn't remove CARDNAME."};
 auto(ward);assert(E.support(ward).bonus.kw.includes('pro:G'));
}

// Lairs: return a non-Lair land, or sacrifice the Lair.
{
 const caldera={name:"Darigaaz's Caldera",type_line:'Land — Lair',mana_cost:'',oracle_text:"When CARDNAME enters, sacrifice it unless you return a non-Lair land you control to its owner's hand.\n{T}: Add {B}, {R}, or {G}."};
 const s=table(),x=s.players[0];const f=put(s,0,forest);const c=put(s,0,caldera,'hand');auto(c);
 E.land(s,0,c.id);while(s.stack.length)both(s);
 assert(x.field.includes(c));assert(x.hand.some(h=>h.id===f.id),'the Forest returns');
 const t=table(),y=t.players[0];put(t,0,{...caldera,name:'Old Lair'});const c2=put(t,0,caldera,'hand');
 E.land(t,0,c2.id);while(t.stack.length)both(t);
 assert(!y.field.some(h=>h.id===c2.id),'no non-Lair land: the Lair is sacrificed');
}
// Coral Atoll: only an untapped Island can be returned.
{
 const atoll={name:'Coral Atoll',type_line:'Land',mana_cost:'',oracle_text:"CARDNAME enters tapped.\nWhen CARDNAME enters, sacrifice it unless you return an untapped Island you control to its owner's hand.\n{T}: Add {C}{U}."};
 const s=table(),x=s.players[0];put(s,0,forest);const isl=put(s,0,island,'field',{tapped:true});const c=put(s,0,atoll,'hand');auto(c);
 E.land(s,0,c.id);while(s.stack.length)both(s);
 assert(!x.field.some(h=>h.id===c.id),'tapped Island cannot be returned');assert(x.field.includes(isl));
}

// Abundant Growth / Multani's Harmony: the enchanted land or creature taps for any color.
{
 const s=table(),x=s.players[0];const m=put(s,0,mountain);
 const g=put(s,0,{name:'Abundant Growth',type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:'Enchant land\nWhen CARDNAME enters, draw a card.\nEnchanted land has "{T}: Add one mana of any color."'},'field',{attachedTo:m.id});auto(g);
 E.check(s);assert.deepEqual(E.payment(x,'{U}'),[m.id]);
 const elf=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const h=put(s,0,{name:"Multani's Harmony",type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:'Enchant creature\nEnchanted creature has "{T}: Add one mana of any color."'},'field',{attachedTo:elf.id});auto(h);
 E.check(s);assert(E.payment(x,'{U}{B}'),'Mountain and Bear pay {U}{B}');
}

// Market Festival: the enchanted land adds two more mana of any colors.
{
 const s=table(),x=s.players[0];const f=put(s,0,forest);
 const mf=put(s,0,{name:'Market Festival',type_line:'Enchantment — Aura',mana_cost:'{3}{G}',oracle_text:'Enchant land\nWhenever enchanted land is tapped for mana, its controller adds an additional two mana in any combination of colors.'},'field',{attachedTo:f.id});auto(mf);
 E.check(s);assert.deepEqual(E.payment(x,'{G}{U}{B}'),[f.id]);
}

// Mana Flare: every player's lands make one more mana of a type they make.
{
 const s=table(),x=s.players[0],y=s.players[1];const f=put(s,0,forest);const m=put(s,1,mountain);
 put(s,0,{name:'Mana Flare',type_line:'Enchantment',mana_cost:'{2}{R}',oracle_text:'Whenever a player taps a land for mana, that player adds one mana of any type that land produced.'});
 E.check(s);assert.deepEqual(E.payment(x,'{G}{G}'),[f.id]);assert.deepEqual(E.payment(y,'{R}{R}'),[m.id]);assert(!E.payment(x,'{G}{R}'));
}
console.log('deck-lab lane mana ok');
