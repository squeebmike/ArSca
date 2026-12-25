import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bots: Standard card text, worker 4.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain'),island=land('Island','Island'),swamp=land('Swamp','Swamp'),plains=land('Plains','Plains');
const creature=(name,cost,p,t,text='',type='Creature — Elf')=>({name,type_line:type,mana_cost:cost,power:String(p),toughness:String(t),cmc:(cost.match(/\{/g)||[]).length,oracle_text:text});
function table(){
 const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);
 for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}
 s.phase='main1';s.active=0;s.priority=0;return s;
}
let serial=0;
const put=(s,p,c,zone='field',extra={})=>{const card={...E.clone(c),id:'t'+(++serial),owner:p,tapped:false,sick:false,damage:0,boost:0,...extra};s.players[p][zone].push(card);return card;};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};
const settle=s=>{for(let i=0;i<20&&s.stack.length&&!s.pending;i++)both(s);};
const auto=c=>assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const elf=(n='Elf',p=2,t=2)=>creature(n,'{1}{G}',p,t);
const toEnd=s=>{s.phase='main2';both(s);settle(s);};
const toUpkeep=s=>{s.active=s.priority=1;s.phase='end';both(s);if(!s.pending)both(s);settle(s);};
const toBeginCombat=s=>{both(s);settle(s);};
const fight=(s,ids,blocks={})=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,blocks);else both(s);}};
const sorc=(name,text,cost='{0}',type='Sorcery')=>({name,type_line:type,mana_cost:cost,cmc:0,oracle_text:text});

// Warp Speed / Suus Mahna Practitioner: "costs {X} less to activate, where X is the number of differently named lands you control."
{
 const suus=creature('Suus Mahna Practitioner','{2}{U}',2,2,'Strange new worlds — {4}{U}, {T}: Tap target creature. This ability costs {X} less to activate, where X is the number of differently named lands you control.','Creature — Vulcan Officer');
 auto(suus);
 const s=table(),x=s.players[0];
 put(s,0,island);put(s,0,forest);put(s,0,mountain);
 const sm=put(s,0,suus),bear=put(s,1,elf('Bear'));
 E.activate(s,0,sm.id,ab(sm,/Tap target/),bear.id);settle(s);
 assert.ok(bear.tapped,'three differently named lands pay {4}{U} minus 3');
 assert.equal(x.field.filter(c=>c.type_line.includes('Land')&&c.tapped).length,2,'{1}{U} is paid');
}

// Zurgo, Thunder's Decree: mobilized Warrior tokens survive your end step.
{
 const zurgo=creature("Zurgo, Thunder's Decree",'{R}{W}{B}',2,4,'Mobilize 2\nDuring your end step, Warrior tokens you control have "This token can\'t be sacrificed."','Legendary Creature — Orc Warrior');
 auto(zurgo);
 const s=table(),x=s.players[0],z=put(s,0,zurgo);
 fight(s,[z.id]);settle(s);
 assert.equal(x.field.filter(c=>c.token).length,2);
 toEnd(s);settle(s);
 assert.equal(x.field.filter(c=>c.token).length,2,'the Warriors stay');
 const t=table(),y=t.players[0],z2=put(t,0,creature('Plain Mobilizer','{R}',2,2,'Mobilize 2','Creature — Orc Warrior'));
 fight(t,[z2.id]);settle(t);toEnd(t);settle(t);
 assert.equal(y.field.filter(c=>c.token).length,0,'without Zurgo they are sacrificed');
}

// Consuming Aberration: each opponent reveals until a land and mills those cards.
{
 const ab2=creature('Consuming Aberration','{3}{U}{B}',0,0,"CARDNAME's power and toughness are each equal to the number of cards in your opponents' graveyards.\nWhenever you cast a spell, each opponent reveals cards from the top of their library until they reveal a land card, then puts those cards into their graveyard.",'Creature — Horror');
 auto(ab2);
 const s=table(),y=s.players[1];put(s,0,ab2);
 y.library=[elf('A'),elf('B'),mountain,elf('C')].map(c=>({...E.clone(c),id:'L'+(++serial),owner:1}));
 const sp=put(s,0,sorc('Nothing','You gain 1 life.'),'hand');E.cast(s,0,sp.id);settle(s);
 assert.equal(y.graveyard.length,3,'two spells and the land');assert.equal(y.library.length,1);
}

// Raphael, Ninja Destroyer: add that much {R} when dealt damage, kept until end of turn.
{
 const raph=creature('Raphael, Ninja Destroyer','{2}{R}{R}',4,4,'CARDNAME must be blocked if able.\nEnrage — Whenever CARDNAME is dealt damage, add that much {R}. Until end of turn, you don\'t lose this mana as steps and phases end.','Legendary Creature — Mutant Ninja Turtle');
 auto(raph);
 const s=table(),x=s.players[0],r=put(s,0,raph);
 const shock=put(s,0,sorc('Shock','CARDNAME deals 2 damage to any target.','{0}','Instant'),'hand');
 E.cast(s,0,shock.id,r.id);settle(s);
 assert.equal((x.pool||[]).filter(u=>u.cols.join('')==='R').length,2,'two red mana');
}
// Stalwart Successor: the first counters on a creature each turn bring one more +1/+1 counter.
{
 const st=creature('Stalwart Successor','{1}{B}{G}',3,2,"Menace\nWhenever one or more counters are put on a creature you control, if it's the first time counters have been put on that creature this turn, put a +1/+1 counter on that creature.",'Creature — Human Warrior');
 auto(st);
 const s=table();put(s,0,st);const bear=put(s,0,elf('Bear'));
 const grow=()=>{const g=put(s,0,sorc('Grow','Put two +1/+1 counters on target creature.','{0}','Instant'),'hand');E.cast(s,0,g.id,bear.id);settle(s);};
 grow();assert.equal(bear.counters['+1/+1'],3,'two plus one');
 grow();assert.equal(bear.counters['+1/+1'],5,'only the first time each turn');
}

// Reptil, Dinomorpher: becomes a 3/5 Dinosaur with reach and vigilance until end of turn.
{
 const rep=creature('Reptil, Dinomorpher','{G}',1,1,'Brontosaurus — {3}: Until end of turn, CARDNAME becomes a Dinosaur Hero with base power and toughness 3/5 and gains reach and vigilance.\nTyrannosaurus Rex — {6}: Until end of turn, CARDNAME becomes a Dinosaur Hero with base power and toughness 6/6 and gains trample.','Legendary Creature — Human Hero');
 auto(rep);
 const s=table();put(s,0,forest);put(s,0,forest);put(s,0,forest);const r=put(s,0,rep);
 E.activate(s,0,r.id,ab(r,/3\/5/));settle(s);E.check(s);
 assert.equal(E.pw(r),3);assert.equal(E.tg(r),5);assert.ok(E.has(r,'reach')&&E.has(r,'vigilance'));
 assert.ok((r.tempSubtypes||[]).includes('Dinosaur'));
}

// The Water Crystal: opponents mill four more; its ability mills by your hand size.
{
 const wc={name:'The Water Crystal',type_line:'Legendary Artifact',mana_cost:'{2}{U}{U}',oracle_text:'Blue spells you cast cost {1} less to cast.\nIf an opponent would mill one or more cards, they mill that many cards plus four instead.\n{4}{U}{U}, {T}: Each opponent mills cards equal to the number of cards in your hand.'};
 auto(wc);
 const s=table(),x=s.players[0],y=s.players[1];const w=put(s,0,wc);
 const m=put(s,0,sorc('Peek','Each opponent mills two cards.'),'hand');E.cast(s,0,m.id);settle(s);
 assert.equal(y.graveyard.length,6,'two plus four');
 for(let k=0;k<6;k++)put(s,0,island);put(s,0,elf('H1'),'hand');put(s,0,elf('H2'),'hand');
 E.activate(s,0,w.id,ab(w,/hand/));settle(s);assert.equal(y.graveyard.length,12,'two from hand size plus four');
 const t=table();put(t,1,wc);const sm=put(t,0,sorc('Self Mill','You mill two cards.'),'hand');E.cast(t,0,sm.id);settle(t);
 assert.equal(t.players[0].graveyard.filter(c=>c.name!=='Self Mill').length,6,'its controller\'s opponent is player 0');
}

// Yuriko, Blade of the Mighty: no spells during combat; a lone attacker gets double strike.
{
 const yur=creature('Yuriko, Blade of the Mighty','{3}{W}',3,3,"During combat, players can't cast spells or activate abilities that aren't mana abilities.\nWhenever a creature you control attacks a player alone, it gains double strike until end of turn.",'Legendary Creature — Human Samurai');
 auto(yur);
 const s=table(),y=s.players[1];put(s,0,yur);const a=put(s,0,elf('Attacker',2,2));
 const shock=put(s,1,sorc('Shock','CARDNAME deals 2 damage to any target.','{0}','Instant'),'hand');
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);settle(s);
 assert.ok(E.has(a,'double strike'));
 assert.throws(()=>E.cast(s,1,shock.id,a.id));
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,16,'double strike');
}
// Kutzil's Flanker: a counter for each creature that left the battlefield under your control this turn.
{
 const kf=creature("Kutzil's Flanker",'{0}',2,1,"Flash\nWhen CARDNAME enters, choose one —\n• Put a +1/+1 counter on CARDNAME for each creature that left the battlefield under your control this turn.\n• You gain 2 life and scry 2.\n• Exile target player's graveyard.",'Creature — Cat Warrior');
 auto(kf);
 const s=table(),x=s.players[0];const a=put(s,0,elf('A')),b=put(s,0,elf('B'));
 const kill=put(s,0,sorc('Wipe','Destroy all creatures.'),'hand');E.cast(s,0,kill.id);settle(s);
 const f=put(s,0,kf,'hand');E.cast(s,0,f.id);both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['0']);settle(s);
 const me=x.field.find(c=>c.name==="Kutzil's Flanker");assert.equal(me.counters?.['+1/+1'],2);
}

// Mister Hyde, Monster Within: remove a counter from a creature you control to draw.
{
 const mh=creature('Mister Hyde, Monster Within','{2}{G}',3,3,'At the beginning of your upkeep, choose one —\n• Put a +1/+1 counter on CARDNAME.\n• Remove a counter from a creature you control. If you do, draw a card.','Legendary Creature — Human Villain');
 auto(mh);
 const s=table(),x=s.players[0];const h=put(s,0,mh,'field',{counters:{'+1/+1':2}});
 s.active=s.priority=1;s.phase='end';both(s);if(!s.pending)both(s);
 for(let k=0;k<20&&!s.pending&&!(s.active===0&&s.phase==='main1');k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');const hand=x.hand.length;E.lookDone(s,0,['1']);settle(s);
 assert.equal(h.counters['+1/+1'],1);assert.ok(x.hand.length>=hand+1,'drew a card');
}

// Charming Prince: the blink mode returns your creature at the next end step.
{
 const cp=creature('Charming Prince','{0}',2,2,"When CARDNAME enters, choose one —\n• Scry 2.\n• You gain 3 life.\n• Exile another target creature you own. Return it to the battlefield under your control at the beginning of the next end step.",'Creature — Human Noble');
 auto(cp);
 const s=table(),x=s.players[0];const bear=put(s,0,elf('Bear'));
 const c=put(s,0,cp,'hand');E.cast(s,0,c.id);both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['2']);
 assert.equal(s.pending?.kind,'target');assert.deepEqual(s.pending.ids,[bear.id],'only another creature');E.targetDone(s,0,bear.id);settle(s);
 assert.ok(x.field.every(f=>f.name!=='Bear'),'Bear is exiled');
 toEnd(s);settle(s);assert.ok(x.field.some(f=>f.name==='Bear'),'Bear returns');
}
// Secret Tunnel: two target creatures you control can't be blocked this turn.
{
 const st={name:'Secret Tunnel',type_line:'Land — Cave',mana_cost:'',oracle_text:"CARDNAME can't be blocked.\n{T}: Add {C}.\n{4}, {T}: Two target creatures you control that share a creature type can't be blocked this turn."};
 auto(st);assert.ok(E.support(st).kw?.includes('unblockable')||JSON.stringify(E.support(st)).includes('unblockable'));
 const s=table();for(let k=0;k<4;k++)put(s,0,forest);const tun=put(s,0,st),a=put(s,0,elf('A')),b=put(s,0,elf('B'));
 E.activate(s,0,tun.id,ab(tun,/can't be blocked this turn/),[a.id,b.id]);settle(s);
 assert.ok(E.has(a,'unblockable')&&E.has(b,'unblockable'));
}

// Luxurious Locomotive: a Treasure for each creature that crewed it this turn.
{
 const ll={name:'Luxurious Locomotive',type_line:'Artifact — Vehicle',mana_cost:'{5}',power:'6',toughness:'5',oracle_text:'Whenever CARDNAME attacks, create a Treasure token for each creature that crewed it this turn.\nCrew 1. Activate only once each turn.'};
 auto(ll);
 const s=table(),x=s.players[0];const v=put(s,0,ll),a=put(s,0,elf('A',1,1)),b=put(s,0,elf('B',1,1));
 E.crew(s,0,v.id,[a.id,b.id]);
 assert.throws(()=>E.crew(s,0,v.id,[a.id]),'only once each turn');
 fight(s,[v.id]);settle(s);
 assert.equal(x.field.filter(c=>c.name==='Treasure token'||/Treasure/.test(c.name)&&c.token).length,2);
}
console.log('deck-lab bot 4 ok');
