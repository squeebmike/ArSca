import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 16: mana-lane cards.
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
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};

const plains=land('Plains','Plains'),swamp=land('Swamp','Swamp');

// (bot 16) The Belligerent: after it attacks, you may play the top card of your library this turn.
{
 const bel={name:'The Belligerent',type_line:'Legendary Artifact — Vehicle',mana_cost:'{2}{U}{R}',power:'5',toughness:'6',oracle_text:'Whenever The Belligerent attacks, create a Treasure token. Until end of turn, you may look at the top card of your library any time, and you may play lands and cast spells from the top of your library.\nCrew 3'};
 auto(bel);const s=table(),x=s.players[0];const v=put(s,0,bel);x.library.unshift(E.clone(forest));x.library[0].id='top1';
 assert.equal(E.topPermission(s,0,x.library[0]),null,'no top play before it attacks');
 v.attackedTurn=s.turn;assert(E.topPermission(s,0,x.library[0]),'the top card is playable after it attacked');
}

// (bot 16) Dawn-Blessed Pennant: a type from the printed list; regrow a card of that type.
{
 const pen={name:'Dawn-Blessed Pennant',type_line:'Artifact',mana_cost:'{1}',oracle_text:'As this artifact enters, choose Elemental, Elf, Faerie, Giant, Goblin, Kithkin, Merfolk, or Treefolk.\nWhenever a permanent you control of the chosen type enters, you gain 1 life.\n{2}, {T}, Sacrifice this artifact: Return target card of the chosen type from your graveyard to your hand.'};
 auto(pen);const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);put(s,0,forest);put(s,0,creature('Elf A','{G}',1,1),'hand');
 const p=put(s,0,pen,'hand');E.cast(s,0,p.id);while(s.stack.length)both(s);
 assert.equal(p.chosenType,'Elf');const life=x.life;
 const e=put(s,0,creature('Elf B','{G}',1,1),'hand');E.cast(s,0,e.id);while(s.stack.length)both(s);assert.equal(x.life,life+1,'an Elf entering gains 1 life');
 const dead=put(s,0,creature('Elf C','{G}',2,2),'graveyard');put(s,0,creature('Goblin','{R}',2,2,'','Creature — Goblin'),'graveyard');
 for(const l of x.field)l.tapped=false;const i=ab(p,/Sacrifice/);
 E.activate(s,0,p.id,i,dead.id);while(s.stack.length)both(s);assert(x.hand.some(c=>c.id===dead.id),'the Elf returns to hand');
}

// (bot 16) Braided Net: the tapped permanent can't use activated abilities while it stays tapped; Quipu goes third from the top.
{
 const net={name:'Braided Net',type_line:'Artifact',mana_cost:'{2}{U}',oracle_text:'This artifact enters with three net counters on it.\n{T}, Remove a net counter from this artifact: Tap another target nonland permanent. Its activated abilities can\'t be activated for as long as it remains tapped.'};
 auto(net);const s=table();const n=put(s,0,net,'field',{counters:{net:3}});
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{1}: You gain 1 life.'});put(s,1,swamp);
 s.priority=1;assert(E.canActivate(s,1,rock,0),'usable before');s.priority=0;
 E.activate(s,0,n.id,ab(n,/net counter/),rock.id);while(s.stack.length)both(s);s.priority=1;
 assert(rock.tapped);assert.equal(n.counters.net,2);assert(!E.canActivate(s,1,rock,0),'locked while tapped');
 rock.tapped=false;delete rock.b16TapLock;assert(E.canActivate(s,1,rock,0));
 const quipu={name:'Braided Quipu',type_line:'Artifact',mana_cost:'',oracle_text:"{3}{U}, {T}: Draw a card for each artifact you control, then put this artifact into its owner's library third from the top."};
 auto(quipu);const u=table(),x=u.players[0];for(let k=0;k<4;k++)put(u,0,island);const q=put(u,0,quipu);put(u,0,{name:'Bauble',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 const hand=x.hand.length;E.activate(u,0,q.id,ab(q,/third from the top/));while(u.stack.length)both(u);
 assert.equal(x.hand.length,hand+2,'two artifacts: two cards');assert.equal(x.library[2].id,q.id,'third from the top');
}

// (bot 16) Sorcerous Spyglass / Skyseer's Chariot / Petrified Hamlet: a chosen card name.
{
 const glass={name:'Sorcerous Spyglass',type_line:'Artifact',mana_cost:'{2}',oracle_text:"As this artifact enters, look at an opponent's hand, then choose any card name.\nActivated abilities of sources with the chosen name can't be activated unless they're mana abilities."};
 auto(glass);const s=table();put(s,0,forest);put(s,0,forest);
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{1}: You gain 1 life.'});put(s,1,{name:'Pebble',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});put(s,1,swamp);
 s.priority=1;assert(E.canActivate(s,1,rock,0));s.priority=0;const g=put(s,0,glass,'hand');E.cast(s,0,g.id);while(s.stack.length)both(s);s.priority=1;
 assert.equal(g.b16Name,'Rock','names the permanent with an activated ability');assert(!E.canActivate(s,1,rock,0),'Rock is shut off');
 const chariot={name:"Skyseer's Chariot",type_line:'Artifact — Vehicle',mana_cost:'{1}{W}',power:'2',toughness:'3',oracle_text:'Flying\nAs this Vehicle enters, choose a nonland card name.\nActivated abilities of sources with the chosen name cost {2} more to activate.\nCrew 2'};
 auto(chariot);const t=table();put(t,0,plains);put(t,0,plains);
 const r2=put(t,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{1}: You gain 1 life.'});
 const c=put(t,0,chariot,'hand');E.cast(t,0,c.id);while(t.stack.length)both(t);
 assert.equal(c.b16Name,'Rock');assert.equal(E.activationCost(t,1,r2,E.support(r2).abilities[0]),'{3}','{2} more');
 const hamlet={name:'Petrified Hamlet',type_line:'Land',mana_cost:'',oracle_text:"When this land enters, choose a land card name.\nActivated abilities of sources with the chosen name can't be activated unless they're mana abilities.\nLands with the chosen name have \"{T}: Add {C}.\"\n{T}: Add {C}."};
 auto(hamlet);const u=table();const den=put(u,1,{name:'Lair',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {B}.\n{3}: You gain 1 life.'});
 const h=put(u,0,hamlet,'hand');E.land(u,0,h.id);while(u.stack.length)both(u);
 u.priority=1;for(let k=0;k<4;k++)put(u,1,swamp);
 assert.equal(h.b16Name,'Lair');assert(!E.canActivate(u,1,den,0),'its ability is shut off');
 E.pass(u,u.priority);assert(E.manaColors(den).includes('C')&&E.manaColors(den).includes('B'),'the named land also taps for {C}');
}

// (bot 16) With Great Power . . .: damage to you goes to the enchanted creature; it gets +2/+2 per Aura and Equipment.
{
 const wgp={name:'With Great Power . . .',type_line:'Enchantment — Aura',mana_cost:'{3}{W}',oracle_text:'Enchant creature you control\nEnchanted creature gets +2/+2 for each Aura and Equipment attached to it.\nAll damage that would be dealt to you is dealt to enchanted creature instead.'};
 auto(wgp);const s=table(),y=s.players[1];const hero=put(s,1,creature('Hero','{1}',1,1));put(s,1,wgp,'field',{attachedTo:hero.id});
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));const life=y.life;both(s);assert.equal(E.pw(hero),3,'+2/+2 for the one Aura');
 fight(s,[bear.id]);assert.equal(y.life,life,'no damage to the player');assert.equal(hero.damage,2,'the Hero takes it');
}

// (bot 16) The Soul Stone: "Exile a creature you control" as an activation cost; once harnessed it reanimates each upkeep.
{
 const stone={name:'The Soul Stone',type_line:'Legendary Artifact — Infinity Stone',mana_cost:'{1}{B}',oracle_text:'Indestructible\n{T}: Add {B}.\n{6}{B}, {T}, Exile a creature you control: Harness The Soul Stone. (Once harnessed, its ∞ ability is active.)\n∞ — At the beginning of your upkeep, return target creature card from your graveyard to the battlefield.'};
 auto(stone);const s=table(),x=s.players[0];for(let k=0;k<7;k++)put(s,0,swamp);const st=put(s,0,stone);const fodder=put(s,0,creature('Fodder','{1}',1,1));
 const dead=put(s,0,creature('Dead Giant','{5}',5,5),'graveyard');
 E.activate(s,0,st.id,ab(st,/Harness/),null,null,[fodder.id]);if(s.pending)E.lookDone?.(s,0,[fodder.id]);while(s.stack.length)both(s);
 assert(x.exile.some(c=>c.id===fodder.id),'the creature is exiled as a cost');assert(!x.field.includes(fodder));
 assert.notEqual(st.harnessed,undefined,'harnessed');
 s.active=s.priority=1;s.phase='end';s.passes=0;
 for(let k=0;k<40&&!(s.active===0&&['draw','main1'].includes(s.phase));k++){if(s.pending?.kind==='target'||s.pending?.ids){E.targetDone(s,0,dead.id);continue;}both(s);}
 while(s.stack.length)both(s);assert(x.field.some(c=>c.id===dead.id),'upkeep: the creature card returns');
}

// (bot 16) Twists and Turns: a creature you control scries 1 before it explores; "When a land you control enters" transforms it.
{
 const tt={name:'Twists and Turns // Mycoid Maze',layout:'transform',type_line:'Enchantment // Land — Cave',mana_cost:'{G}',card_faces:[
  {name:'Twists and Turns',type_line:'Enchantment',mana_cost:'{G}',oracle_text:'If a creature you control would explore, instead you scry 1, then that creature explores.\nWhen this enchantment enters, target creature you control explores.\nWhen a land you control enters, if you control seven or more lands, transform this enchantment.'},
  {name:'Mycoid Maze',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {G}.\n{3}{G}, {T}: Look at the top four cards of your library. You may reveal a creature card from among them and put that card into your hand. Put the rest on the bottom of your library in a random order.'}]};
 auto(tt);const s=table(),x=s.players[0];put(s,0,forest);const elf=put(s,0,creature('Elf','{G}',1,1));
 x.library.unshift({...E.clone(forest),id:'topA'},{...E.clone(creature('Big','{5}',5,5)),id:'topB'});
 const card=put(s,0,tt,'hand');E.cast(s,0,card.id);
 const seen=[];for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending){if(s.pending.kind==='target'){E.targetDone(s,0,elf.id);continue;}seen.push(s.pending.mode);E.lookDone(s,0,s.pending.mode==='scry'?['topA']:[]);continue;}both(s);}
 assert.equal(seen[0],'scry','scry first');assert.equal(x.library.at(-1).id,'topA','the scried card goes to the bottom');
 assert.equal(elf.counters?.['+1/+1'],1,'then the Elf explores a nonland card');
}

// (bot 16) Iron Man Armor: {2} makes it a 0/0 flier that gets +1/+1 for each artifact you control, off its creature.
{
 const armor={name:'Iron Man Armor',type_line:'Artifact — Equipment',mana_cost:'{3}',oracle_text:'When this Equipment enters, attach it to target creature you control.\nEquipped creature gets +2/+1 and has flying.\n{2}: If this Equipment isn\'t a creature, it becomes a 0/0 Construct Hero artifact creature with flying and "This creature gets +1/+1 for each artifact you control" until end of turn.\nEquip {2}'};
 auto(armor);const s=table();put(s,0,mountain);put(s,0,mountain);const host=put(s,0,creature('Host','{1}',1,1));
 const a=put(s,0,armor,'field',{attachedTo:host.id});put(s,0,{name:'Bauble',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});both(s);
 assert.equal(E.pw(host),3,'+2/+1 while attached');assert(!E.isCreature(a));
 E.activate(s,0,a.id,ab(a,/becomes a 0\/0/));while(s.stack.length)both(s);
 assert(E.isCreature(a),'it is a creature');assert(!a.attachedTo,'unattached');assert.equal(E.pw(a),2,'two artifacts: 2/2');assert(E.has(a,'flying'));assert.equal(E.pw(host),1);
}

console.log('deck-lab bot 16 ok');
