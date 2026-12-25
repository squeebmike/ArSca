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
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};
// Deck Lab bot 12 cards.
const mana=(s,p,n,l=mountain)=>{for(let i=0;i<n;i++)put(s,p,l);};
const shock={name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'};
const settle=s=>{for(let k=0;k<20&&s.stack.length;k++)both(s);};

// Hawkeye: noncombat damage to an opponent plus its power.
{
 const s=table(),y=s.players[1];mana(s,0,1);
 const h=put(s,0,creature('Hawkeye, Young Avenger','{3}{R}',3,3,"Reach\nIf a source you control would deal noncombat damage to an opponent or a permanent an opponent controls, instead it deals that much damage plus X, where X is Hawkeye's power.",'Legendary Creature — Human Archer Hero'));auto(h);
 const b=put(s,0,shock,'hand');const life=y.life;E.cast(s,0,b.id,'player1');settle(s);
 assert.equal(y.life,life-5,'2 plus Hawkeye power 3');
}

// Ojer Axonil: red noncombat damage to an opponent becomes its power; the land side counts red noncombat damage.
{
 const s=table(),y=s.players[1];mana(s,0,1);
 const o=put(s,0,creature('Ojer Axonil, Deepest Might','{2}{R}{R}',4,4,"Trample\nIf a red source you control would deal an amount of noncombat damage less than Ojer Axonil's power to an opponent, that source deals damage equal to Ojer Axonil's power instead.",'Legendary Creature — God'));auto(o);
 const b=put(s,0,shock,'hand');const life=y.life;E.cast(s,0,b.id,'player1');settle(s);
 assert.equal(y.life,life-4,'Shock deals 4');assert.equal(s.players[0].redNoncombat.n,4);
 const temple={name:'Temple of Power',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {R}.\n{2}{R}, {T}: Transform this land. Activate only if red sources you controlled dealt 4 or more noncombat damage this turn and only as a sorcery.'};auto(temple);
}

// Ketramose: combat only with seven cards in exile; exiling from a graveyard during your turn draws.
{
 const s=table(),x=s.players[0];
 const k=put(s,0,creature('Ketramose, the New Dawn','{1}{W}{B}',4,4,"Menace, lifelink, indestructible\nKetramose can't attack or block unless there are seven or more cards in exile.\nWhenever one or more cards are put into exile from graveyards and/or the battlefield during your turn, you draw a card and lose 1 life.",'Legendary Creature — God'));auto(k);
 assert(!E.canAttack(k,null,s),'no exile: cannot attack');
 for(let i=0;i<7;i++)put(s,1,creature('Exiled '+i,'{1}',1,1),'exile');
 E.check(s);const g=put(s,1,creature('Dead','{1}',1,1),'graveyard');E.check(s);
 const hand=x.hand.length,life=x.life;
 s.players[1].graveyard=s.players[1].graveyard.filter(c=>c!==g);s.players[1].exile.push(g);E.check(s);settle(s);
 assert.equal(x.hand.length,hand+1);assert.equal(x.life,life-1);
 E.check(s);settle(s);assert.equal(x.hand.length,hand+1,'only once');
 k.sick=false;assert(E.canAttack(k,null,s),'eight cards in exile');
}

// Quina: tokens plus a Frog; Draconic Visitor: artifact tokens are Dragons instead.
{
 const s=table(),x=s.players[0];mana(s,0,2,forest);
 put(s,0,creature('Quina, Qu Gourmet','{2}{G}',2,3,'If one or more tokens would be created under your control, those tokens plus a 1/1 green Frog creature token are created instead.\n{2}, Sacrifice a Frog: Put a +1/+1 counter on Quina.','Legendary Creature — Qu'));
 const sp=put(s,0,{name:'Raise',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Create two 1/1 white Soldier creature tokens.'},'hand');
 E.cast(s,0,sp.id);settle(s);
 assert.equal(x.field.filter(c=>/Soldier/.test(c.name)).length,2);assert.equal(x.field.filter(c=>/Frog/.test(c.name)).length,1,'one Frog');
 const t=table(),y=t.players[0];mana(t,0,1);
 put(t,0,creature('Draconic Visitor','{3}{R}{R}',4,4,'Flying\nIf one or more artifact tokens would be created under your control, that many 5/5 red Dragon creature tokens with flying are created instead.','Creature — Dragon'));
 const tr=put(t,0,{name:'Loot',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Create two Treasure tokens.'},'hand');E.cast(t,0,tr.id);settle(t);
 const dragons=y.field.filter(c=>c.token&&/Dragon/.test(c.name));assert.equal(dragons.length,2);assert.equal(E.pw(dragons[0]),5);assert(E.has(dragons[0],'flying'));
 assert(!y.field.some(c=>/Treasure/.test(c.type_line||'')));
}

// Kira Nerys: a creature entering while you attack enters tapped and attacking.
{
 const s=table(),x=s.players[0];mana(s,0,1);
 const kira=put(s,0,creature('Kira Nerys, Firebrand','{1}{R}{W}',3,3,'Trample\nIf a creature you control would enter while you control an attacking creature, instead it enters tapped and attacking.\nWhenever another creature you control enters, it gets +1/+1 until end of turn.','Legendary Creature — Bajoran Soldier'));auto(kira);
 while(s.phase!=='attack')both(s);E.attack(s,0,[kira.id]);
 for(let k=0;k<5&&s.phase!=='attack-priority';k++)both(s);
 const fake=put(s,0,{name:'Rally',type_line:'Instant',mana_cost:'{R}',oracle_text:'Create a 1/1 white Soldier creature token.'},'hand');
 const before=(s.attackers||[]).length;E.cast(s,0,fake.id);settle(s);
 const sold=x.field.find(c=>/Soldier/.test(c.name));assert(sold&&s.attackers.includes(sold.id)&&sold.tapped,'the token is attacking');assert(s.attackers.length>before);
}

// Georgiou: no loss at 0 life; the end step makes ten Officers at 0 or less.
{
 const g=creature('Georgiou, Terran Emperor','{4}{B}{B}',4,4,"You don't lose the game for having 0 or less life.\nAt the beginning of your end step, you lose 3 life and draw a card. Then if your life total is 0 or less, create ten 1/1 red Officer creature tokens.",'Legendary Creature — Human Rogue Noble');
 auto(g);const s=table(),x=s.players[0];put(s,0,g);x.life=2;
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}settle(s);
 assert.equal(x.life,-1);assert(!s.result,'no loss');assert.equal(x.field.filter(c=>/Officer/.test(c.name)).length,10);
}

// Famished Worldsire: devour land; the top X cards (X is its power) put lands onto the battlefield.
{
 const w=creature('Famished Worldsire','{5}{G}{G}{G}',0,0,'Ward {3}\nDevour land 3\nWhen CARDNAME enters, look at the top X cards of your library, where X is this creature’s power. Put any number of land cards from among them onto the battlefield tapped, then shuffle.','Creature — Leviathan');
 auto(w);const sp=E.support(w);assert(sp.arrivalChoices.some(o=>o.kind==='devour'&&o.what==='land'&&o.multiplier===3));
 const fx=JSON.stringify(sp.etb||sp.etbT);assert(/selfPower/.test(fx));
}

// Old Fat Spider Can't See Me: hexproof and prevented damage while the Saga remains.
{
 const saga={name:"Old Fat Spider Can't See Me",type_line:'Enchantment — Saga',mana_cost:'{2}{U}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after IV.)\nI — Target creature you control gains hexproof for as long as this Saga remains on the battlefield.\nII — Prevent all damage that would be dealt by up to one target creature for as long as this Saga remains on the battlefield.\nIII, IV — Draw a card."};
 auto(saga);const ch=E.support(saga).saga.chapters;assert.equal(ch[1].effects[0].t,'whileLink');assert(ch[2].effects[0].preventBy);
 const s=table(),x=s.players[0];mana(s,0,3,island);const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const sg=put(s,0,saga,'hand');E.cast(s,0,sg.id);settle(s);
 for(let k=0;k<6&&s.pending?.kind==='target';k++)E.targetDone(s,0,bear.id);settle(s);
const linked=bear.whileLinks?.length;assert(linked,'the Bear is linked');{E.check(s);assert(E.has(bear,'hexproof'));const on=x.field.find(c=>c.name===saga.name);x.field.splice(x.field.indexOf(on),1);E.check(s);assert(!E.has(bear,'hexproof'),'gone with the Saga');}
}

// Bonny Pall: Beau counts lands; attacking puts a land from hand or graveyard.
{
 const b=creature('Bonny Pall, Clearcutter','{3}{G}{U}{U}',6,5,'Reach\nWhen Bonny Pall enters, create Beau, a legendary blue Ox creature token with "Beau\'s power and toughness are each equal to the number of lands you control."\nWhenever you attack, draw a card, then you may put a land card from your hand or graveyard onto the battlefield.','Legendary Creature — Giant Scout');
 auto(b);const s=table(),x=s.players[0];mana(s,0,4,forest);mana(s,0,2,island);
 const c=put(s,0,b,'hand');put(s,0,island);E.cast(s,0,c.id);settle(s);
 const beau=x.field.find(f=>f.name==='Beau');assert(beau);E.check(s);assert.equal(E.pw(beau),7);
 const gl=put(s,0,mountain,'graveyard');const bonny=x.field.find(f=>f.id===c.id);bonny.sick=false;
 while(s.phase!=='attack')both(s);E.attack(s,0,[bonny.id]);for(let k=0;k<10&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'handland');assert(s.pending.ids.includes(gl.id));
}

// Mondo Gecko (approximation: plain hexproof); Dire Blunderbuss's granted attack trigger.
{
 auto(creature('Mondo Gecko','{1}{U}{U}',2,2,'{1}, Discard a card: Until end of turn, Mondo Gecko becomes the color of your choice and gains hexproof from that color.\nWhenever Mondo Gecko deals combat damage to a player, draw a card for each color among permanents you control.','Legendary Creature — Lizard Mutant'));
 auto({name:'Dire Blunderbuss',type_line:'Artifact — Equipment',mana_cost:'',oracle_text:'Equipped creature gets +3/+0 and has "Whenever this creature attacks, you may sacrifice an artifact other than Dire Blunderbuss. When you do, this creature deals damage equal to its power to target creature."\nEquip {1}'});
}
console.log('deck-lab bot 12 ok');
