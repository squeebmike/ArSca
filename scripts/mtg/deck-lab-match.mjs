// Shared browser/Node rules core. Unknown text never receives guessed behavior.
export const deckLabEngineSource=String.raw`const Engine=(()=>{
 // RULES COVERAGE (2026-12-04, step 3: "all cards ... play just like mtg Arena"). Cards are read from their rules
 // text: a card runs automatically only when EVERY line of it is understood (lands that tap for mana, creatures with
 // keywords and simple "enters" effects, instants and sorceries built from common effects). Anything else stays on the
 // freeform table -- nothing is guessed.
 const basics={Plains:'W',Island:'U',Swamp:'B',Mountain:'R',Forest:'G',Wastes:'C'};
 const KEYWORDS=['training','ascend','storm','ingest','ward-discard','gy-lands','no-untap','optional-untap','skip-draw','flash-all','uncounterable-all','uncounterable-mine','silence-my-turn','double-gain','no-max-hand','extra-land','fear','intimidate','shadow','flanking','melee','dethrone','myriad','shroud','wither','undying','persist','horsemanship','split second','infect','exalted','swampwalk','islandwalk','forestwalk','mountainwalk','plainswalk','evolve','skulk','flying','reach','trample','deathtouch','lifelink','haste','vigilance','first strike','double strike','menace','defender','flash','hexproof','indestructible','prowess','devoid','changeling','daybound','nightbound'];
 // Keywords with a number ("Ward {2}", "Toxic 1") are stored as 'ward:2'. Scryfall's keyword list is a second check:
 // a card naming any keyword outside HANDLED is never automated, even if its text happened to parse.
 const HANDLED=new Set([...KEYWORDS,'job select','graft','goad','ravenous','blitz','recruit','alliance','flurry','constellation','rally','enrage','survival','revolt','corrupted','coven','exploit','empower jace','eerie','adamant','detain','waterbend','partner','partner with','choose a background','friends forever','doctor\'s companion','squad','strange new worlds','phalanx commander','benediction of the omnissiah','suppressing fire','grav-cannon','endurant','sunburst','converge','collect evidence','blight','prepared','endure','offspring','bargain','gift','overload','ward','toxic','landfall','scry','surveil','mill','cycling','flashback','transmute','channel','bloodrush','learn','phasing','riot','unleash','devour','suspect','role token','embalm','eternalize','scavenge','reinforce','outlast','entwine','strive','casualty','replicate','conspire','battle cry','support','saddle','raid','kicker','equip','enchant','treasure','food','morbid','threshold','convoke','explore','transform','disturb','read ahead','investigate','compleated','crew','buyback','landwalk','bolster','protection','bushido','bloodthirst','regenerate','proliferate','annihilator','magecraft','afflict','monstrosity','spree','affinity','heroic','adapt','amass','improvise','delve','renown','mobilize','firebending','earthbend','airbend','evolve','connive','basic landcycling','plainscycling','islandcycling','swampcycling','mountaincycling','forestcycling','landcycling','typecycling','afterlife','skulk']);
 const COST='((?:\\{(?:\\d+|[WUBRGC]|[WUBRG]/[WUBRG])\\})+)';
 const ANY_COLOR=['W','U','B','R','G'],COLOR_OF={white:'W',blue:'U',black:'B',red:'R',green:'G'};
 const NUM={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
  eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20};
 // "{2}{G}, {T}: CARDNAME deals 1 damage to any target." -> an activated ability, or null.
 function abilityLine(line,onceMana=false,xParsed=false){
  const text=line;
  if(/\. Activate only during (?:your turn|an opponent['’]s turn|combat) and only once each turn\.$/.test(line)){
   const ability=abilityLine(line.replace(' and only once each turn',''),onceMana,xParsed);
   if(ability)return {...ability,once:true,text};
  }
  const discount=/\. This ability costs \{(\d+)\} less to activate for each (.+)\.$/.exec(line);
  if(discount){
   const count=countSpec(discount[2]),ability=count&&abilityLine(line.slice(0,discount.index+1),onceMana,xParsed);
   if(ability)return {...ability,discount:{n:Number(discount[1]),count},text};
  }
  if(/\. Activate only if .+ and only once each turn\.$/.test(line)){
   const a=abilityLine(line.replace(/ and only once each turn\.$/,'.'),true,xParsed);
   if(a)return {...a,once:true,text};
  }
  const check=/^(.*)\. Activate only if (.+?)\.(?: Activate only as a sorcery\.)?$/.exec(line);
  const requirement=check&&readCondition(check[2].replace(/ and only as a sorcery$/,''));
  if(check&&!requirement)return null;
  if(check)line=check[1];
  const sorcery=/\. Activate only as a sorcery\.$/.test(line);
  if(sorcery)line=line.replace(/\. Activate only as a sorcery\.$/,'.');
  line=line.replace(/^(?:Threshold|Delirium|Survival|Smear Campaign|Teleport|Astral Projection|Blow Up) — (?=\{)/,'');
  const variable=!xParsed&&/^([^:]*\{(?:X|9999)\}[^:]*): (.+)$/.exec(line);
  if(variable){
   const ability=abilityLine(variable[1].replace(/\{X\}/g,'{'+XMARK+'}')+': '+variable[2].replace(/\bX\b/g,String(XMARK)),onceMana,true);
   if(!ability||String(JSON.stringify(ability.target)||'').includes(String(XMARK)))return null;
   return {...ability,cost:ability.cost.replaceAll('{'+XMARK+'}','{X}'),x:true,cond:requirement||ability.cond,sorcery:sorcery||ability.sorcery,text};
  }
  if(/^\{T\}, Tap (?:an|another) untapped creature you control: Add one mana of any color\.$/.test(line))
   return {cond:requirement||null,sorcery,cost:'',tap:true,tapHelper:true,text:line,effects:[{t:'addMana',units:[ANY_COLOR]}],target:null};
  const water=/^Waterbend \{(\d+)\}(, \{T\})?: (.+?)( Activate only during your turn\.)?$/.exec(line);
  if(water){
   const n=Number(water[1]),r=effects(water[3]);
   if(r)return {cond:water[4]?{kind:'yourTurn'}:requirement||null,
    sorcery,waterbend:true,cost:'{'+n+'}{waterbend:'+n+'}',tap:!!water[2],text:line,...r};
  }
  const energy=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?Pay ((?:\\{E\\})+|\\w+ \\{E\\})(, Sacrifice CARDNAME)?: (.+)$','i').exec(line);
  if(energy){
   const n=energyAmount(energy[3]),r=effects(energy[5]);
   if(Number.isFinite(n)&&r)return {cond:requirement||null,sorcery,cost:energy[1]||'',tap:!!energy[2],
    energy:n,sac:!!energy[4],text:line,...r};
  }
  const timing=/\. Activate only (during your turn(?:, before attackers are declared)?|during an opponent['’]s turn|during combat)\.$/.exec(line);
  if(timing){
   const ability=abilityLine(line.slice(0,timing.index+1),onceMana,xParsed);
   if(ability)return {...ability,timing:timing[1],text};
  }
  const storage=/^\{T\}, Remove any number of storage counters from CARDNAME: Add \{([WUBRGC])\} for each storage counter removed this way\.$/.exec(line);
  if(storage)return {cost:'',tap:true,x:true,sorcery,cond:requirement||null,text,
   removeCounters:{kind:'storage',n:0,variable:true},target:null,effects:[{t:'addMana',units:[[storage[1]]],n:XMARK}]};
  const variableCounters=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?Remove any number of ([+-]1/[+-]1|[a-z][a-z -]*?) counters from CARDNAME: (.+)$').exec(line);
  if(variableCounters){
   const r=effects(variableCounters[4].replace(/\bthat many\b/gi,String(XMARK)));
   if(r&&r.effects.some(e=>countFields.some(key=>Math.abs(e[key])===XMARK)))return {cond:requirement||null,sorcery,x:true,
    cost:variableCounters[1]||'',tap:!!variableCounters[2],text,removeCounters:{kind:variableCounters[3],n:0,variable:true},...r};
  }
  const counterCost=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?Remove (a|one|two|three|four|five|\\d+) (?:([+-]1/[+-]1|[a-z][a-z -]*?) )?counters? from (CARDNAME|among (?:creatures|artifacts) you control|an? (?:creature|artifact) you control): (.+)$').exec(line);
  if(counterCost&&(!counterCost[4]||counterCost[5]!=='CARDNAME')){
   const r=effects(counterCost[6].replace(/^It (gets|deals) /,'CARDNAME $1 ')),n=num(counterCost[3]);
   if(r&&n>0)return {cond:requirement||null,sorcery,cost:counterCost[1]||'',tap:!!counterCost[2],text:line,
    counterCost:{n,kind:counterCost[4],team:counterCost[5]==='CARDNAME'?null:counterCost[5].includes('artifact')?'artifact':'creature',
     same:/^an? /.test(counterCost[5])},...r};
  }
  const remove=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?Remove (a|one|two|three|four|\\d+) (\\+1/\\+1|-1/-1|[a-z][a-z -]*?) counters? from CARDNAME: (.+)$').exec(line);
  if(remove){
   const r=effects(remove[5].replace(/^It (gets|deals) /,'CARDNAME $1 '));
   if(r)return {cond:requirement||null,sorcery,cost:remove[1]||'',tap:!!remove[2],
    removeCounters:{kind:remove[4],n:num(remove[3])},text:line,...r};
  }
  const putCounter=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?Put (.+?) on CARDNAME: (.+)$').exec(line);
  if(putCounter){
   const counters=readCounters(putCounter[3]),r=counters&&effects(putCounter[4]);
   if(r)return {cond:requirement||null,sorcery,cost:putCounter[1]||'',tap:!!putCounter[2],text:line,putCounters:counters,...r};
  }
  const evidence=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?Collect evidence (\\d+): (.+)$').exec(line);
  if(evidence){
   const r=effects(evidence[4]);
   if(r)return {cond:requirement||null,sorcery,cost:evidence[1]||'',tap:!!evidence[2],evidenceN:Number(evidence[3]),text:line,...r};
  }
  const discard=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?Discard a card(, Sacrifice CARDNAME)?: (.+)$').exec(line);
  if(discard){
   const r=effects(discard[4]);
   if(r)
    return {cond:requirement||null,sorcery,cost:discard[1]||'',tap:!!discard[2],discardCost:true,sac:!!discard[3],text:line,...r};
  }
  const selection=new RegExp('^(?:'+COST+', )?(\\{T\\}, )?(Sacrifice|Discard|Exile|Tap) (a|an|another|one|two|three|four|five|\\d+) (.+?): (.+)$','i').exec(line);
  if(selection){
   const [,cost,tap,verb,amount,noun,body]=selection,action=verb.toLowerCase(),other=amount.toLowerCase()==='another',n=other?1:num(amount);
   const zone=action==='discard'?'hand':action==='exile'?'graveyard':'field';
   const exile=zone!=='graveyard'||/ from your graveyard$/i.test(noun);
   const normalized=noun.replace(/ from your graveyard$/i,'').replace(/\b(creatures|artifacts|enchantments|lands|permanents|tokens|Treasures|Foods|Clues)\b/g,w=>w.slice(0,-1));
   const raw=zone==='field'?permanentTarget((other?'other ':'')+normalized):cardSpec(normalized);
   const spec=zone==='field'&&raw?JSON.parse(raw.slice(12)):raw;
   const legacy=action==='sacrifice'&&n===1&&/^(?:creature|artifact|enchantment|land|permanent|token|Food)$/.test(noun);
   const r=exile&&!legacy&&n>0&&n<=20&&spec&&(action!=='tap'||/^untapped /i.test(normalized))&&effects(body);
   if(r)return {cond:requirement||null,sorcery,cost:cost||'',tap:!!tap,text:line,
    selectionCost:{action,zone,n,spec},...r};
  }
  const m=/^((?:\{(?:\d+|[WUBRGC]|[WUBRG]\/[WUBRG])\})*)(?:,? ?(\{T\}))?(?:,? ?Pay (\d+) life)?(,? ?Sacrifice CARDNAME)?(?:,? ?Sacrifice (an?|another) (creature|artifact|enchantment|land|permanent|token|Food))?: (.+)$/.exec(line);if(!m||!m[1]&&!m[2]&&!m[3]&&!m[4]&&!m[5])return null;
  const body=m[4]?m[7].replace(/^It deals /,'CARDNAME deals '):m[7];
  const rider=m[5]&&/^(.+?\.) If (the sacrificed creature was suspected|a[n]? [\w'-]+ was sacrificed this way|you sacrificed a[n]? [\w'-]+ this way), (.+)$/i.exec(body);
  const r=effects(rider?rider[1]:body);
  if(!r)return null;
  let sacrificeBonus;
  if(rider){
   const kind=rider[2].match(/(?:a[n]? )([\w'-]+) (?:was sacrificed )?this way/i)?.[1]||'suspected';
   const replace=/ instead\.?$/i.test(rider[3]),extra=effects(rider[3].replace(/ instead\.?$/i,'.'));
   if(!extra||extra.target||replace&&(r.target||r.effects.length!==1))return null;
   sacrificeBonus={kind,replace,effects:extra.effects};
  }if(r.effects.some(e=>e.t==='addMana')&&(!m[1]||m[2])&&!m[3]&&!m[4]&&!m[5]&&!onceMana)return null;// free ordinary mana production is handled by the mana-source rules
  return {cond:requirement||null,sorcery:sorcery||!!(check&&/as a sorcery/.test(text)),cost:m[1],tap:!!m[2],sac:!!m[4],...(m[3]?{life:Number(m[3])}:{}),...(m[5]?{sacKind:{kind:m[6].toLowerCase(),other:m[5]==='another'}}:{}),text:line,effects:r.effects,target:r.target,sacrificeBonus};}
 function energyAmount(text){
  const literal=/^(?:\{E\})+$/.exec(text.trim());
  if(literal)return literal[0].length/3;
  const quantity=/^(\w+) \{E\}$/.exec(text.trim());
  return quantity?num(quantity[1]):NaN;
 }
 const num=w=>NUM[String(w).toLowerCase()]??(/^\d+$/.test(w)?Number(w):NaN);
 const clone=x=>JSON.parse(JSON.stringify(x));
 const profiles=new Map();
 function kwList(text){const parts=String(text).toLowerCase().replace(/\.$/,'').replace(/^you have no maximum hand size$/,'no-max-hand').replace(/^you may play an additional land on each of your turns$/,'extra-land').replace(/^you may play two additional lands on each of your turns$/,'extra-land, extra-land').replace(/^you may cast spells as though they had flash$/,'flash-all').replace(/^spells can['’]t be countered$/,'uncounterable-all').replace(/^spells you control can['’]t be countered$/,'uncounterable-mine').replace(/^your opponents can['’]t cast spells during your turn$/,'silence-my-turn').replace(/^if you would gain life, you gain twice that much life instead$/,'double-gain').replace(/^you may play lands from your graveyard$/,'gy-lands').replace(/^cardname doesn['’]t untap during your untap step$/,'no-untap')
 .replace(/protection from (artifacts|creatures|enchantments|instants|sorceries|planeswalkers) and (?:from )?(artifacts|creatures|enchantments|instants|sorceries|planeswalkers)/,'protection from $1, protection from $2').replace(/^you may choose not to untap cardname during your untap step$/,'optional-untap').replace(/^skip your draw step$/,'skip-draw').replace(/protection from (?:each color|all colors)/,'protection from white, protection from blue, protection from black, protection from red, protection from green').replace(/hexproof from (white|blue|black|red|green) and (?:from )?(white|blue|black|red|green)/,'hexproof from $1, hexproof from $2').replace(/protection from (white|blue|black|red|green) and from (white|blue|black|red|green)/,'protection from $1, protection from $2').split(/,\s*(?:and\s+)?|\s+and\s+/).map(x=>x.trim()).filter(Boolean).map(k=>{const pc=/^protection from (white|blue|black|red|green)$/.exec(k),hex=/^hexproof from (white|blue|black|red|green)$/.exec(k);if(hex)return 'hexproof:'+COLOR_OF[hex[1]];if(k==='ward—discard a card')return 'ward-discard';if(k==='protection from everything')return 'pro:all';const type=/^protection from (artifacts|creatures|enchantments|instants|sorceries|planeswalkers)$/.exec(k);
  if(type)return 'pro:'+(type[1]==='sorceries'?'sorcery':type[1].slice(0,-1));if(pc)return 'pro:'+{white:'W',blue:'U',black:'B',red:'R',green:'G'}[pc[1]];const m=/^(ward) \{(\d+)\}$|^(toxic|renown|mobilize|firebending|bushido|bloodthirst|annihilator) (\d+)$|^ward—pay (\d+) life$/.exec(k);return m?m[5]?'wardlife:'+m[5]:(m[1]||m[3])+':'+(m[2]||m[4]):k;});return parts.length&&parts.every(k=>KEYWORDS.includes(k)||/^(ward|toxic|wardlife|renown|mobilize|firebending|bushido|bloodthirst|annihilator):\d+$/.test(k)||/^hexproof:[WUBRG]$/.test(k)||/^pro:(?:[WUBRG]|artifact|creature|enchantment|instant|sorcery|planeswalker|all)$/.test(k))?parts:null;}
 // "{T}: Add {G}.", "{T}: Add {R} or {G}.", "{T}: Add one mana of any color." -> the colors; null otherwise.
 function damagingManaLine(line){
  const m=/^\{T\}: Add \{([WUBRGC])\}\. CARDNAME deals (\d+) damage to you\.$/.exec(line);
  return m?{color:m[1],n:Number(m[2])}:null;
 }
 function unitsLine(line){const m=/^\{T\}: Add ((?:\{[WUBRGC]\}){2,3})\.$/.exec(line);return m?[...m[1].matchAll(/\{([WUBRGC])\}/g)].map(x=>[x[1]]):null;}
 function manaLine(line){let m;if(/^\{T\}: Add one mana of the chosen color\.$/.test(line))return ['*color'];if(/^\{T\}: Add one mana of any color in your commander['’]s color identity\.$/.test(line))return ['*'];if(/^\{T\}(?:, Sacrifice CARDNAME)?: Add one mana of any color\.$/.test(line))return ANY_COLOR;if(m=/^\{T\}: Add (\{[WUBRGC]\})(?:,? (?:or )?(\{[WUBRGC]\}))?(?:,? or (\{[WUBRGC]\}))?\.$/.exec(line))return [m[1],m[2],m[3]].filter(Boolean).map(x=>x[1]);return null;}
 const spendRe=/^\{T\}: Add (one mana of any color|\{[WUBRGC]\}|\{[WUBRGC]\}\{[WUBRGC]\})\. Spend this mana only to cast (a creature spell of the chosen type|a creature spell|an artifact spell|a legendary spell)(?: or activate an ability of an artifact source)?(, and that spell can['’]t be countered)?\.$/;
 // "Spend this mana only to cast …": which spells it can pay for, and whether they can't be countered.
 function spendLine(line){
  if(/^\{T\}: Add \{C\}\. This mana can['’]t be spent to cast a nonartifact spell\.$/.test(line))return {cols:['C'],only:'powerstone'};
  const tribal=/^\{T\}: Add (\{[WUBRGC]\}|one mana of any color)\. Spend this mana only to cast an? ([A-Z][\w'-]+) spell( or (?:to )?activate an ability of an? \2 source)?\.$/.exec(line);
  const anyCols=c=>c==='one mana of any color'?ANY_COLOR:[c[1]];
  if(tribal)return {cols:anyCols(tribal[1]),only:(tribal[3]?'typesrc:':'type:')+tribal[2]};
  // Card types: "Spend this mana only to cast a planeswalker spell." / "… instant and sorcery spells." (2026-12-15)
  const typed=/^\{T\}: Add (\{[WUBRGC]\}|one mana of any color)\. Spend this mana only to cast (?:a planeswalker spell|(?:an )?instant (?:and|or) sorcery spells?)\.$/.exec(line);
  if(typed)return {cols:anyCols(typed[1]),only:/planeswalker/.test(line)?'cardtype:Planeswalker':'cardtype:Instant|Sorcery'};
  const m=spendRe.exec(line);if(!m)return null;const cols=m[1]==='one mana of any color'?ANY_COLOR:[...m[1].matchAll(/\{([WUBRGC])\}/g)].map(x=>x[1]);const k=/chosen/.test(m[2])?'chosen':/artifact/.test(m[2])?'artifact':/creature/.test(m[2])?'creature':'legendary';return {cols,only:m[3]?k+'-cavern':k};}
 // One sentence of an effect; null when it isn't understood.
 const COUNTER_KW=new Set(['flying','first strike','double strike','deathtouch','haste','hexproof','indestructible','lifelink','menace','reach','trample','vigilance']);
 function readCounters(text){
  const out={};
  for(const part of text.split(/,\s*(?:and )?|\s+and\s+/)){
   const m=/^(a|an|one|two|three|four|five|\d+) ([a-z -]+|\+1\/\+1|-1\/-1) counters?$/i.exec(part);
   if(!m)return null;
   const kind=m[2].toLowerCase();
   if(!COUNTER_KW.has(kind)&&!['+1/+1','-1/-1','stun','shield','finality','charge','lore','unlock','spore','time','rally','age','ki','soul','level','quest','growth','storage','divinity','verse','gem','hour','bait','bore','conqueror','landmark','net','promotion','revival','wish','plan','page','flood','blight','loot','hone','stash','impostor','film','supply','invasion','fellowship','bloodstain','rev','point','incubation','dream','ingenuity','chorus','peace','skewer','nest','possession','fire','coin'].includes(kind))return null;
   out[kind]=(out[kind]||0)+num(m[1]);
  }
  return out;
 }
 function permanentTarget(text){
  // Outlaws are Assassins, Mercenaries, Pirates, Rogues and Warlocks (2026-12-15).
  if(/^(?:other )?outlaws? (?:creatures? )?(?:you control|you don['’]t control|an opponent controls)?$|^(?:other )?outlaws?(?: creatures?)?$/i.test(text.trim()))
   text=text.trim().replace(/outlaws?(?: creatures?)?/i,'Assassin, Mercenary, Pirate, Rogue, or Warlock');
  if(/^non-aura permanent you control$/i.test(text.trim()))return 'perm-own:non-aura';
  const s=text.toLowerCase(),spec={};
  const subtypes=new Map([...text.matchAll(/\b([A-Z][A-Za-z'-]+)\b/g)].map(([,name])=>[name.toLowerCase(),name]));
  let body=s.replace(/\band\/or\b/g,'or').replace(/\s{2,}/g,' ')
   .replace(/^non(artifact|enchantment|white|blue|black|red|green|snow|human) /,'non-$1 ').replace(/\b(you control|you don['’]t control|an opponent controls)\b/,owner=>{
   spec.owner=owner==='you control'?'own':'opp';return '';
  }).replace(/\s{2,}/g,' ').trim();
  body=body.replace(/\b(noncreature|non-saga), nonland permanent\b/g,'$1 nonland permanent')
   .replace(/\bcreature token\b/g,'token creature');
  if(/^(?:other|another) /.test(body)){spec.other=true;body=body.replace(/^(?:other|another) /,'');}
  body=body.replace(/\s+with (mana value|power|toughness) (\d+) or (less|greater)$/,(_,stat,n,cmp)=>{
   spec.value={stat,n:Number(n),max:cmp==='less'};return '';
  }).trim();
  if(!/ or |, /.test(body)){
   body=body.replace(/ with (mana value|power|toughness) (greater than|less than|equal to) (-?\d+)$/,(_,stat,op,n)=>{
    spec.value={stat,n:Number(n),op};return '';
   });
   body=body.replace(/ (with|without) (flying|reach|defender|vigilance|haste|trample|menace|lifelink|deathtouch|hexproof|indestructible|first strike|double strike)$/,(_,verb,key)=>{
    spec.keyword={key,present:verb==='with'};return '';
   });
   body=body.replace(/ with (?:a|an|one or more) ([\w+/-]+) counters? on (?:it|them)$/,(_,key)=>{
    spec.counter={key,present:true};return '';
   }).replace(/ with ((?:\+1\/\+1|-1\/-1)|[a-z-]+) counters on (?:it|them)$/,(_,key)=>{
    spec.counter={key,present:true};return '';
   }).replace(/ (with one or more counters on (?:it|them)|with no counters on (?:it|them)|without counters)$/,(_,value)=>{
    spec.counter={present:value.startsWith('with one')};return '';
   });
   body=body.replace(/ (?:that attacked or blocked this turn|that was dealt damage this turn)$/,value=>{
    spec.event=/damage/.test(value)?'damaged':'combat';return '';
   });
  }
  const coloredKinds=/^(white|blue|black|red|green) or (white|blue|black|red|green) (creature|artifact|enchantment|planeswalker) or (creature|artifact|enchantment|planeswalker)$/.exec(body);
  if(coloredKinds)body=coloredKinds.slice(1,3).flatMap(color=>coloredKinds.slice(3).map(kind=>color+' '+kind)).join(' or ');
  const sharedType=/^((?:(?:white|blue|black|red|green|colorless)(?:,? or |, ))+)(white|blue|black|red|green|colorless) (creature|artifact|enchantment|planeswalker|permanent|land)$/.exec(body);
  if(sharedType)body=(sharedType[1]+sharedType[2]).split(/,? or |, /).map(color=>color+' '+sharedType[3]).join(' or ');
  const parts=body.split(/,? or |, /).map(part=>{
   if(part==='non-saga nonland permanent')return {qualifier:'non-saga nonland',type:'permanent'};
   if(/^noncreature nonland permanent$/.test(part))return {qualifier:'noncreature nonland',type:'permanent'};
   const m=/^(?:(tapped|untapped|basic|nontoken|attacking|blocking|artifact|enchantment|nonbasic|nonland|noncreature|non-[a-z]+|white|blue|black|red|green) )?(creature|artifact|enchantment|planeswalker|battle|permanent|land|room|vehicle|equipment|aura|token)$/.exec(part)||
    /^(nonbasic)(land)$/.exec(part)||/^(nonland) (permanent)$/.exec(part)||/^(noncreature) (artifact|enchantment|permanent)$/.exec(part);
   if(m)return {qualifier:m[1],type:m[2]};
   const typed=/^(?:(nontoken|tapped|untapped|attacking|blocking|legendary|nonlegendary|modified|equipped|enchanted|historic|snow|multicolored|monocolored|token|artifact|enchantment|white|blue|black|red|green|colorless) )?(?:([a-z'-]+) )?(creature|land|artifact|enchantment|permanent|planeswalker|battle|token)$/.exec(part);
   if(typed&&(!typed[2]||subtypes.has(typed[2])))return {qualifier:typed[1],type:typed[3],subtype:subtypes.get(typed[2])};
   const named=/^(?:(nontoken|legendary|nonlegendary|attacking|blocking|tapped|untapped) )?([a-z'-]+)$/.exec(part);
   return named&&subtypes.has(named[2])&&!/^(?:card|player|opponent|spell|ability|cardname)$/.test(named[2])?
    {qualifier:named[1],type:'permanent',subtype:subtypes.get(named[2])}:null;
  });
  if(!parts.length||parts.some(x=>!x))return null;
  spec.parts=parts;
  return 'perm-filter:'+JSON.stringify(spec);
 }
 function blockingKeyword(text){
  const m=/^can['’]t be blocked (except )?by (.+?)(?: this turn)?$/i.exec(text);
  if(!m)return null;
  const body=m[2].replace(/\bWalls\b/g,'Wall creature').replace(/\bcreatures\b/gi,'creature');
  const filter=permanentTarget(body),spec=filter&&JSON.parse(filter.slice(12));
  if(!spec||spec.owner||spec.other||spec.event||spec.parts.some(k=>
   !['creature','permanent','artifact'].includes(k.type)||['attacking','blocking','modified','enchanted','equipped'].includes(k.qualifier)))return null;
  return (m[1]?'block-only-filter:':'evade-filter:')+JSON.stringify(spec);
 }
 function cardSpec(text){
  let body=text.trim().replace(/\bcard with \{X\} in its mana cost\b/gi,'x-mana card'),limit;
  const value=/ with mana value (X|\d+)( or less| or greater| or \d+)?$/i.exec(body);
  if(value){
   body=body.slice(0,value.index);
   const other=/^ or (\d+)$/.exec(value[2]||'');
   limit={n:value[1]==='X'?XMARK:Number(value[1]),comparison:other?'equal':value[2]?.trim()||'equal',...(other?{other:Number(other[1])}:{})};
  }
  if(!/\bcards?$/i.test(body))return null;
  body=body.replace(/\bcards?(?=(?:,| or | and\/or ))/gi,'').replace(/,? (or|and\/or) an? /gi,' $1 ');
  body=body.replace(/\bcards?$/i,'').trim();
  if(!body)return {any:true,limit};
  const parts=body.split(/,?\s+(?:and\/or|or)\s+|,\s+/i),allBasic=parts.length>1&&/^basic (?:Plains|Island|Swamp|Mountain|Forest)\b/i.test(parts[0]);
  const alternatives=parts.map(part=>{
   if(part==='x-mana')return {withX:true};
   const words=part.trim().replace(/\bnon(white|blue|black|red|green)\b/gi,'non-$1').split(/\s+/),raw=words.pop(),type=raw.toLowerCase();
   const descriptive=/^(?:historic|multicolored|monocolored|colorless|nonland|noncreature|nonartifact|nonenchantment|legendary|snow|(?:non-)?(?:white|blue|black|red|green))$/i.test(raw);
   const common=/^(?:permanent|creature|land|artifact|enchantment|planeswalker|instant|sorcery|instant\/sorcery|battle)$/i.test(raw)?type:null;
   if(descriptive)words.push(raw);
   const lead=common&&words.length&&/^[A-Z][A-Za-z'-]+$/.test(words.at(-1))&&!/^(?:Plains|Island|Swamp|Mountain|Forest)$/.test(words.at(-1))?words.pop():null;
   const subtype=lead||(common||descriptive?null:/^[A-Z][A-Za-z'-]+$/.test(raw)?raw:null);
   const flags=words.map(w=>w.toLowerCase());
   if(allBasic&&!flags.includes('basic'))flags.push('basic');
   if(!common&&!subtype&&!descriptive||flags.some(w=>!['basic','nonbasic','legendary','nonlegendary','nonland','noncreature','nonartifact','nonenchantment','snow','artifact','enchantment','historic','multicolored','monocolored','colorless',...Object.keys(COLOR_OF),...Object.keys(COLOR_OF).map(color=>'non-'+color)].includes(w)))return null;
   return {type:common,subtype,flags};
  });
  return alternatives.every(Boolean)?{alternatives,limit}:null;
 }
 function cardMatchesSpec(c,spec,n){
  if(!spec)return false;
  if(spec.limit){
   const limit=n??spec.limit.n,value=Number(c.cmc??manaValueOfCost(costOf(c)));
   if(spec.limit.comparison==='or less'?value>limit:spec.limit.comparison==='or greater'?value<limit:value!==limit&&value!==spec.limit.other)return false;
  }
  if(spec.any)return true;
  const [types,subtypes='']=String(c.card_faces?.[0]?.type_line||c.type_line||'').split('—');
  const typeSet=types.trim().toLowerCase().split(/\s+/);
  return spec.alternatives.some(a=>{
   if(a.withX)return (c.layout==='split'?c.card_faces:[c.card_faces?.[0]||c]).some(face=>/\{X\}/.test(face?.mana_cost||''));
   if(a.type==='permanent'?!permanentCard(c):a.type&&!typeSet.includes(a.type))return false;
   if(a.subtype&&!subtypes.trim().split(/\s+/).includes(a.subtype)&&!(isCreature(c)&&subtype(c,a.subtype)))return false;
   return a.flags.every(w=>COLOR_OF[w]?colorsOf(c).includes(COLOR_OF[w]):w.startsWith('non-')?!colorsOf(c).includes(COLOR_OF[w.slice(4)]):w==='multicolored'?colorsOf(c).length>1:
    w==='monocolored'?colorsOf(c).length===1:w==='colorless'?colorsOf(c).length===0:
    w==='historic'?typeSet.includes('legendary')||typeSet.includes('artifact')||/\bSaga\b/.test(subtypes):
    w.startsWith('non')?!typeSet.includes(w.slice(3)):typeSet.includes(w));
  });
 }
 function effect(sentence){
  const t=sentence.trim().replace(/\.$/,'').trim().replace(/^you (?=create |scry |surveil |investigate\b|goad all |goad each )/i,'').replace(/target (creature|permanent|artifact|nonland permanent) defending player controls/gi,'target $1 an opponent controls');let m;
  // "You may have it fight …" / "You may have target creature get …": the same effect with the target left optional.
  if(m=/^you may have (?:it|CARDNAME) fight (target .+)$/i.exec(t)){const r=effect('CARDNAME fights '+m[1]);if(r?.e.t==='fight'&&typeof r.target==='string')return {...r,optional:true};}
  if(m=/^you may have (it|CARDNAME|target .+?) get (\+\d+\/\+\d+ until end of turn)$/i.exec(t)){
   const self=/^(?:it|CARDNAME)$/i.test(m[1]),r=effect((self?'CARDNAME':m[1])+' gets '+m[2]);
   if(r?.e.t==='pump'&&(self?r.e.self&&!r.target:typeof r.target==='string'))return self?r:{...r,optional:true};
  }
  if(/^return all attacking creatures to their owners?['’]s? hands?$/i.test(t))
   return {e:{t:'mass',how:'bounce',ts:['creature'],spec:JSON.parse(permanentTarget('attacking creature').slice(12))}};
  if(m=/^put (a|one|two|three|\d+) \+1\/\+1 counters? on each creature target player controls$/i.exec(t))
   return {target:'player',e:{t:'targetDoes',effect:{t:'countersAll',n:num(m[1])}}};
  if(m=/^(CARDNAME|it|(?:up to one )?target .+?) becomes (saddled|an artifact creature) until end of turn$/i.exec(t)){
   const self=/^(?:CARDNAME|it)$/i.test(m[1]),optional=/^up to one /i.test(m[1]);
   const target=self?null:permanentTarget(m[1].replace(/^(?:up to one )?target /i,''));
   if(self||target)return {target,optional,e:{t:'mountVehicle',self,mount:m[2].toLowerCase()==='saddled',vehicle:/artifact/i.test(m[2])}};
  }
  if(m=/^(CARDNAME|(?:another )?target .+?) gains your choice of (.+) until end of turn$/i.exec(t)){
   const words=m[2].split(/,? or |, /),choices=words.map(kwList),self=m[1]==='CARDNAME',
    target=self?null:permanentTarget(m[1].replace(/\btarget /i,''));
   if((self||target)&&choices.length>=2&&choices.every(k=>k?.length===1))
    return {target,e:{t:'chooseKeyword',self,choices:choices.map(([k])=>k)}};
  }
  if(m=/^each (player|opponent) creates (.+)$/i.exec(t)){
   const token=effect('Create '+m[2]);
   if(token&&['tokens','artifactTokens'].includes(token.e.t))
    return {e:{t:'teamTokens',opponents:m[1].toLowerCase()==='opponent',token:token.e}};
  }
  if(m=/^(?:you )?get ((?:\{E\})+|\w+ \{E\})$/i.exec(t)){
   const n=energyAmount(m[1]);if(Number.isFinite(n))return {e:{t:'playerCounter',key:'energy',n}};
  }
  if(m=/^(you|target player|target opponent|each player|each opponent) get(?:s)? (a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+) (experience|rad) counters?$/i.exec(t)){
   const who=m[1].toLowerCase(),key=m[3].toLowerCase();
   return {target:who.startsWith('target ')?who.slice(7):null,e:{t:'playerCounter',key,n:num(m[2]),who}};
  }
  if(m=/^(?:you )?draw (\w+) cards?, then discard (\w+) of them$/i.exec(t)){
   const n=num(m[1]),discard=num(m[2]);if(n>=discard&&discard>0)return {e:{t:'drawThenDiscard',n,discard}};
  }
  if(m=/^airbend (up to one )?(other )?target (.+?)$/i.exec(t)){
   const target=m[3].toLowerCase()==='spell'&&!m[2]?'spell':permanentTarget((m[2]||'')+m[3]);
   if(target)return {target,optional:!!m[1],e:{t:'airbend'}};
  }
  if(m=/^earthbend (\d+)$/i.exec(t))return {target:permanentTarget('land you control'),e:{t:'earthbend',n:Number(m[1])}};
  if(/^recruit$/i.test(t))return {e:{t:'recruit'}};
  if(/^you become the monarch$/i.test(t))return {e:{t:'becomeMonarch'}};
  if(/^CARDNAME can attack this turn as though it didn['’]t have defender$/i.test(t))
   return {e:{t:'pump',p:0,q:0,kw:['ignore-defender'],self:true}};
  if(m=/^(CARDNAME|(?:(up to one) )?target (.+?)) (can['’]t be blocked .+?) this turn$/i.exec(t)){
   const rule=blockingKeyword(m[4]),target=m[3]&&permanentTarget(m[3]);
   if(rule&&(!m[3]||target))return {target,optional:!!m[2],e:{t:'pump',self:!m[3],p:0,q:0,kw:[rule]}};
  }
  if(/^the next spell you cast this turn can['’]t be countered$/i.test(t))return {e:{t:'protectNextSpell'}};
  if(m=/^(each opponent|that player) draws (\w+|\d+) cards?$/i.exec(t)){
   const n=num(m[2]);if(n>0)return {e:{t:'drawSeats',who:m[1].toLowerCase()==='that player'?'that':'opponents',n}};
  }
  if(m=/^(?:CARDNAME|it) deals damage (?:to target (player|opponent) equal to the number of cards in (?:that player['’]s|their) hand|equal to the number of cards in (?:that player['’]s|their) hand to target (player|opponent))$/i.exec(t))
   return {target:(m[1]||m[2]).toLowerCase(),e:{t:'damage',targetHand:true}};
  if(m=/^if this is the (second|third) time this ability has resolved this turn, (.+)$/i.exec(t)){const r=effects(m[2]);if(r&&!r.target){let k=0;for(const ch of m[2])k=(k*31+ch.charCodeAt(0))%1000003;return {e:{t:'nthResolve',n:num(m[1]==='second'?'two':'three'),k,effects:r.effects}};}}
  if(m=/^CARDNAME loses (defender|flying|haste|trample|menace) (?:and gains (.+?) )?until end of turn$/i.exec(t)){const gain=m[2]?kwList(m[2]):[];if(gain)return {e:{t:'loseKwSelf',lose:[m[1].toLowerCase()],gain}};}
  if(m=/^after this (?:phase|main phase), there (?:is an|are (two|three)) additional combat phases?$/i.exec(t))return {e:{t:'extraCombat',n:m[1]?num(m[1]):1}};
  if(m=/^(?:that player|they) gets? (a|one|two|three|\d+) poison counters?$/i.exec(t))return {e:{t:'poisonSeat',n:num(m[1])}};
  if(m=/^target (opponent|player) gets? (a|one|two|three|\d+) poison counters?$/i.exec(t))return {target:m[1].toLowerCase(),e:{t:'targetDoes',effect:{t:'poisonSelf',n:num(m[2])}}};
  if(m=/^(?:that player|they) (gains?|loses?) (\d+) life$/i.exec(t))
   return {e:{t:'lifeSeat',gain:/^gain/i.test(m[1]),n:Number(m[2])}};
  if(m=/^(?:CARDNAME|it) deals (\d+) damage to (?:that player|them)$/i.exec(t))
   return {e:{t:'damage',who:'that',n:Number(m[1])}};
  // MANA POOL (2026-12-10): rituals and sacrifice outlets add mana that floats until the step ends.
  if(m=/^add (two|three|four|five|six|\d+) mana in any combination of colors$/i.exec(t))
   return {e:{t:'addMana',units:Array.from({length:num(m[1])},()=>[...ANY_COLOR])}};
  if(m=/^add \{([WUBRGC])\} for each (basic Swamp|Swamp|creature|artifact|land) you control$/i.exec(t))return {e:{t:'addCount',color:m[1].toUpperCase(),type:m[2]}};
  if(/^choose a color\. add an amount of mana of that color equal to your devotion to that color$/i.test(t))return {e:{t:'addCount',devotion:true}};
  if(m=/^add ((?:\{[WUBRGC]\})+)$/i.exec(t))return {e:{t:'addMana',units:[...m[1].matchAll(/\{([WUBRGC])\}/g)].map(x=>[x[1]])}};
  if(m=/^add (\{[WUBRGC]\})(?:, (\{[WUBRGC]\}),)? or (\{[WUBRGC]\})$/i.exec(t))
   return {e:{t:'addMana',units:[[m[1],m[2],m[3]].filter(Boolean).map(k=>k[1].toUpperCase())]}};
  if(/^add one mana of any color$/i.test(t))return {e:{t:'addMana',units:[ANY_COLOR]}};
  if(/^target creature you control fights target creature (?:you don['’]t control|an opponent controls)$/i.test(t))return {e:{t:'fight',both:true},target:['creature-own','creature-opp']};
  if(/^target creature you control deals damage equal to its power to target creature or planeswalker$/i.test(t))
   return {e:{t:'fight',both:false},target:['creature-own','=perm:creature,planeswalker']};
  if(/^target creature you control deals damage equal to twice its power to target creature (?:you don['’]t control|an opponent controls)$/i.test(t))
   return {e:{t:'fight',both:false,times:2},target:['creature-own','creature-opp']};
  if(m=/^target creature you control deals damage equal to its power to target (creature or planeswalker|creature) (?:you don['’]t control|an opponent controls)$/i.exec(t))return {e:{t:'fight',both:false},target:['creature-own',m[1].includes('planeswalker')?'perm-opp:creature,planeswalker':'creature-opp']};
  if(m=/^CARDNAME deals (\d+) damage to (target|each) creature without flying you don['’]t control$/i.exec(t)){
   const all=m[2].toLowerCase()==='each';
   return {e:{t:'damage',n:Number(m[1]),who:all?'their-creatures':undefined,grounded:true},target:all?null:'creature-opp-grounded'};
  }
  if(m=/^CARDNAME deals (\d+) damage to each creature without flying$/i.exec(t))
   return {e:{t:'damage',n:Number(m[1]),who:'creatures',grounded:true}};
  if(m=/^CARDNAME deals (\d+) damage to (any target|target creature|target creature or planeswalker|target player or planeswalker|target player|target opponent or planeswalker|target opponent|each opponent)$/i.exec(t)){const w=m[2].toLowerCase();return {e:{t:'damage',n:Number(m[1]),who:w==='each opponent'?'opponents':undefined},target:w==='any target'?'any':w==='target creature or planeswalker'?'perm:creature,planeswalker':w==='target player or planeswalker'?'player-or-walker':w==='target opponent or planeswalker'?'opponent-or-walker':/^target creature/.test(w)?'creature':/opponent/.test(w)&&w!=='each opponent'?'opponent':/player/.test(w)?'player':null};}
  if(/^CARDNAME deals damage equal to the number of cards in your hand to target creature an opponent controls$/i.test(t))return {e:{t:'damage',n:0,handSize:true},target:'creature-opp'};
  if(/^CARDNAME deals damage to target creature equal to the number of lands you control$/i.test(t))
   return {e:{t:'damage',landCount:true},target:'creature'};
  if(m=/^CARDNAME deals (\d+) damage to you$/i.exec(t))return {e:{t:'damage',n:Number(m[1]),who:'you'}};
  if(m=/^CARDNAME deals (\d+) damage to target creature (?:an opponent controls|you don't control)$/i.exec(t))return {e:{t:'damage',n:Number(m[1])},target:'creature-opp'};
  if(m=/^CARDNAME deals (\d+) damage to each (creature|player|creature your opponents control|creature you don't control)$/i.exec(t))return {e:{t:'damage',n:Number(m[1]),who:/^player/i.test(m[2])?'players':/opponents|don't/i.test(m[2])?'their-creatures':'creatures'}};
  if(/^target creature deals damage (?:to itself equal to its power|equal to its power to itself)$/i.test(t))return {e:{t:'selfPowerDamage'},target:'creature'};
  if(m=/^CARDNAME deals damage equal to its power to (any target|target creature(?: or planeswalker)?|each opponent)$/i.exec(t)){
   const target=m[1]==='any target'?'any':m[1].startsWith('target')?permanentTarget(m[1].slice(7)):null;
   return {target,e:{t:'damage',n:COUNT,countSpec:{measure:'source-stat',value:'power'},...(target?{}:{who:'opponents'})}};
  }
  if(m=/^each (other )?(.+?) you control deals damage equal to its power to target (creature(?: or planeswalker)?(?: an opponent controls| you don['’]t control)?)$/i.exec(t)){
   const from=permanentTarget(m[2]),target=permanentTarget(m[3]);
   if(from&&target)return {target,e:{t:'powerStrike',dealers:JSON.parse(from.slice(12)),other:!!m[1]}};
  }
  if(m=/^CARDNAME deals (\d+) damage to each creature with flying$/i.exec(t))return {e:{t:'damage',n:Number(m[1]),who:'creatures',flying:true}};
  if(m=/^CARDNAME deals (\d+) damage to each attacking creature$/i.exec(t))return {e:{t:'damage',n:Number(m[1]),who:'attacking-creatures'}};
  if(/^destroy all nonland creatures$/i.test(t))return {e:{t:'mass',how:'destroy',ts:['creature'],nonland:true}};
  if(/^destroy all creatures that entered this turn$/i.test(t))return {e:{t:'mass',how:'destroy',ts:['creature'],entered:true}};
  if(m=/^CARDNAME deals (\d+) damage to each creature defending player controls$/i.exec(t))return {e:{t:'damage',n:Number(m[1]),who:'defending-creatures'}};
  if(m=/^CARDNAME deals (\d+) damage to each creature( without flying)? and each player$/i.exec(t))
   return {e:{t:'damage',n:Number(m[1]),who:'creatures-and-players',...(m[2]?{grounded:true}:{})}};
  if(m=/^(?:it|CARDNAME) (?:also )?deals (\d+) damage to that creature['’]s controller$/i.exec(t))return {e:{t:'damageController',n:Number(m[1])}};
  if(m=/^prevent (?:the next (\d+)|all) damage that would be dealt to (any target|target (?:creature|player|creature or player)|you|CARDNAME) this turn$/i.exec(t)){
   const aim=m[2].toLowerCase();
   const target=aim==='target creature'?'creature':aim==='target player'?'player':aim==='target creature or player'?'creature-or-player':aim==='any target'?'any':null;
   return {target,e:{t:'preventDamage',n:m[1]?Number(m[1]):null,who:aim==='you'?'you':aim==='cardname'?'source':'target'}};
  }
  if(m=/^target land you control becomes an? (\d+)\/(\d+) ([A-Z][a-z]+) creature with haste that['’]s still a land$/i.exec(t))
   return {e:{t:'animateLand',p:Number(m[1]),q:Number(m[2]),type:m[3],colors:[],kw:['haste'],targeted:true,persistent:true},target:'perm-own:land'};
  if(m=/^attach CARDNAME to target creature (you control|an opponent controls)$/i.exec(t))
   return {e:{t:'attach'},target:m[1].toLowerCase()==='you control'?'creature-own':'creature-opp'};
  // "When this Equipment enters, attach it to target Pirate you control." (2026-12-15)
  if(m=/^attach (?:CARDNAME|it) to target ([a-z]+) you control$/i.exec(t)){const target=!/^creature$/i.test(m[1])&&permanentTarget(cap(m[1])+' creature you control');if(target)return {e:{t:'attach'},target};}
  if(/^attach it to target creature you control$/i.test(t))return {e:{t:'attach'},target:'creature-own'};
  if(/^you may cast sorcery spells this turn as though they had flash$/i.test(t))return {e:{t:'sorceryFlash'}};
  if(m=/^target (spell or permanent|permanent|creature) becomes (white|blue|black|red|green|the color(?: or colors)? of your choice)( in addition to its other colors)?(?: and (gets ([+-]\d+)\/([+-]\d+)|gains (.+?)))?( until end of turn)?$/i.exec(t)){
   const type=m[1].toLowerCase(),picked=m[2].toLowerCase(),kw=m[7]?kwList(m[7]):[];
   if(kw)return {e:{t:'colorChange',color:COLOR_OF[picked],many:picked.includes('or colors'),add:!!m[3],temporary:!!m[8],
    p:Number(m[5]||0),q:Number(m[6]||0),kw},target:type==='spell or permanent'?'either:spell|perm:permanent':type==='creature'?'creature':'perm:permanent'};
  }
  if(m=/^switch (target creature|CARDNAME)['’]s power and toughness until end of turn$/i.exec(t))
   return {e:{t:'switchStats',self:/^CARDNAME$/i.test(m[1])},target:/^target/i.test(m[1])?'creature':null};
  if(m=/^CARDNAME can['’]t be blocked by creatures with power (\d+) or less this turn$/i.exec(t))
   return {e:{t:'pump',self:true,p:0,q:0,kw:['evade:'+m[1]]}};
  if(m=/^attacking creatures get ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))
   return {e:{t:'pumpAll',who:'all',p:Number(m[1]),q:Number(m[2]),kw:[],attacking:true}};
  if(m=/^attacking creatures you control get ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))return {e:{t:'pumpAll',who:'mine',p:Number(m[1]),q:Number(m[2]),kw:[],attacking:true}};
  if(m=/^(CARDNAME|it|target (creature or enchantment|permanent|creature|merfolk)( you control)?) gains protection from the color of your choice until end of turn$/i.exec(t)){
   const type=m[2]?.toLowerCase(),own=!!m[3],target=type?(own?'perm-own:':'perm:')+type.replace(' or ',','):null;
   if(!type||target)return {e:{t:'chooseProtection',self:/^CARDNAME$/i.test(m[1])},...(target?{target}:{})};
  }
  if(m=/^detain (up to two|target) (target )?(nonland permanent|creature)s? (an opponent controls|your opponents control)$/i.exec(t)){
   const spec=permanentTarget(m[3]+' an opponent controls');
   return m[1].toLowerCase()==='target'?{e:{t:'detain'},target:spec}:{e:{t:'detain',swarm:true},target:['?'+spec,'?'+spec]};
  }
  if(m=/^detain each nonland permanent your opponents control with mana value (\d+) or less$/i.exec(t))
   return {e:{t:'detain',all:true,max:Number(m[1])}};
  if(m=/^((?:up to one )?(?:another )?target .+?) gains (.+?) until end of turn and can['’]t be blocked this turn$/i.exec(t)){
   const r=effect(m[1]+' gains '+m[2]+' until end of turn');if(r?.e.t==='pump'&&r.target)return {...r,e:{...r.e,kw:[...r.e.kw,'unblockable']}};
  }
  if(m=/^(up to one )?(another )?target (.+?) can['’]t be blocked this turn$/i.exec(t)){
   const target=permanentTarget((m[2]?'other ':'')+m[3]);
   if(target)return {target,optional:!!m[1],e:{t:'pump',p:0,q:0,kw:['unblockable']}};
  }
  if(m=/^target attacking creature without flying gains (.+?) until end of turn$/i.exec(t)){
   const kw=kwList(m[1]);if(kw)return {e:{t:'pump',p:0,q:0,kw},target:'creature-attacking-grounded'};
  }
  if(m=/^target attacking creature gains (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[1]);return kw?{e:{t:'pump',p:0,q:0,kw},target:'creature-attacking'}:null;}
  if(m=/^(?:until end of turn, )?(target .+?|CARDNAME) (?:has|have) base power and toughness (\d+)\/(\d+)(?: and gains (.+?))?(?: until end of turn)?$/i.exec(t)){
   const self=m[1]==='CARDNAME',target=self?null:permanentTarget(m[1].replace(/^target /i,'')),kw=m[4]?kwList(m[4]):[];
   if((self||target)&&kw&&/until end of turn/i.test(t))return {target,e:{t:'setBase',self,p:Number(m[2]),q:Number(m[3]),kw}};
  }
  if(m=/^CARDNAME has base power and toughness (\d+)\/(\d+) until end of turn$/i.exec(t))
   return {e:{t:'setBase',self:true,p:Number(m[1]),q:Number(m[2])}};
  if(m=/^target creature has base power and toughness (\d+)\/(\d+) until end of turn$/i.exec(t))
   return {e:{t:'setBase',p:Number(m[1]),q:Number(m[2])},target:'creature'};
  if(m=/^target blocking creature gets ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))
   return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw:[]},target:'creature-blocking'};
  if(m=/^target attacking creature gets ([+-]\d+)\/([+-]\d+)(?: and gains (.+?))? until end of turn$/i.exec(t)){
   const kw=m[3]?kwList(m[3]):[];if(kw)return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw},target:'creature-attacking'};
  }
  if(m=/^each creature you control gains firebending (\d+) until end of turn$/i.exec(t)){
   return {e:{t:'firebendingTeam',n:Number(m[1])}};
  }
  if(m=/^put (a|one|two|three|\d+) \+1\/\+1 counters? on target attacking creature$/i.exec(t))return {e:{t:'counters',n:num(m[1])},target:'creature-attacking'};
  if(m=/^other creatures you control get ([+-]\d+)\/([+-]\d+)(?: and gain (.+?))? until end of turn$/i.exec(t)){
   const kw=m[3]?kwList(m[3]):[];
   if(kw)return {e:{t:'pumpAll',who:'mine',other:true,p:Number(m[1]),q:Number(m[2]),kw}};
  }
  if(m=/^all other creatures get ([+-]\d+)\/([+-]\d+)(?: and gain (.+?))? until end of turn$/i.exec(t)){
   const kw=m[3]?kwList(m[3]):[];
   if(kw)return {e:{t:'pumpAll',who:'all',other:true,p:Number(m[1]),q:Number(m[2]),kw}};
  }
  if(m=/^creatures (you control|your opponents control) get ([+-]\d+)\/([+-]\d+)(?: and gain (.+?))? until end of turn$/i.exec(t)){const kw=m[4]?kwList(m[4]):[];return kw?{e:{t:'pumpAll',who:/opponents/i.test(m[1])?'theirs':'mine',p:Number(m[2]),q:Number(m[3]),kw}}:null;}
  if(m=/^each creature you control with power (\d+) or greater gets \+(\d+)\/\+(\d+)(?: and gains (.+?))? until end of turn$/i.exec(t)){const kw=m[4]?kwList(m[4]):[];return kw?{e:{t:'pumpAll',who:'mine',pow:Number(m[1]),p:Number(m[2]),q:Number(m[3]),kw}}:null;}
  if(m=/^(creatures|permanents) you control gain (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[2]);return kw?{e:{t:'pumpAll',who:'mine',p:0,q:0,kw}}:null;}
  if(m=/^gain control of target (.+?)( until end of turn)?$/i.exec(t)){
   const spec=permanentTarget(m[1]);
   if(spec)return {e:{t:'controlUntilEnd',permanent:!m[2]},target:spec};
  }
  if(m=/^return target (nonland permanent|artifact or creature|creature or enchantment|permanent|artifact|enchantment)( you don['’]t control| an opponent controls)? to its owner's hand$/i.exec(t))return {e:{t:'bounce'},target:(m[2]?'perm-opp:':'perm:')+m[1].toLowerCase().replace(' permanent','').replace(' or ',',')};
  if(m=/^(target|each) creature (you control|you don['’]t control) (?:gets ([+-]\d+)\/([+-]\d+)(?: and gains (.+?))?|gains (.+?)) until end of turn$/i.exec(t)){
   const kw=m[5]||m[6]?kwList(m[5]||m[6]):[],own=m[2].toLowerCase()==='you control',all=m[1].toLowerCase()==='each';
   if(kw)return {e:{t:all?'pumpAll':'pump',p:Number(m[3]||0),q:Number(m[4]||0),kw,who:own?'mine':'theirs'},
    target:all?null:own?'creature-own':'creature-opp'};
  }
  if(m=/^(target|each) creature you control gets ([+-]\d+)\/([+-]\d+) until end of turn and can['’]t be blocked this turn$/i.exec(t)){
   const all=m[1].toLowerCase()==='each';
   return {e:{t:all?'pumpAll':'pump',p:Number(m[2]),q:Number(m[3]),kw:['unblockable'],who:'mine'},target:all?null:'creature-own'};
  }
  if(m=/^other creatures you control get ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))
   return {e:{t:'pumpAll',who:'mine',other:true,p:Number(m[1]),q:Number(m[2]),kw:[]}};
  if(m=/^target creature gets ([+-]\d+)\/([+-]\d+) and gains (.+?) until end of turn$/i.exec(t)){
   const kw=kwList(m[3]);if(kw)return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw},target:'creature'};
  }
  if(m=/^target creature gets ([+-]\d+)\/([+-]\d+) until end of turn(?: and gains (.+?) until end of turn)?$/i.exec(t)){const kw=m[3]?kwList(m[3]):[];if(!kw)return null;return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw},target:'creature'};}
  if(m=/^target creature gains (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[1]);return kw?{e:{t:'pump',p:0,q:0,kw},target:'creature'}:null;}
  if(m=/^(destroy|exile) target (creature|creature an opponent controls|creature you don't control|tapped creature|attacking creature)$/i.exec(t))return {e:{t:m[1].toLowerCase()},target:/opponent|don't control/i.test(m[2])?'creature-opp':/tapped/i.test(m[2])?'creature-tapped':/attacking/i.test(m[2])?'creature-attacking':'creature'};
  if(/^return target creature to its owner's hand$/i.test(t))return {e:{t:'bounce'},target:'creature'};
  if(/^return target creature (?:an opponent controls|you don['’]t control) to its owner's hand$/i.test(t))return {e:{t:'bounce'},target:'creature-opp'};
  if(m=/^(?:you )?draw (a|one|two|three|four|\d+) cards?$/i.exec(t))return {e:{t:'draw',n:num(m[1])}};
  if(/^double the number of \+1\/\+1 counters on CARDNAME$/i.test(t))return {e:{t:'doubleCreatureCounters',self:true}};
  if(/^double the number of \+1\/\+1 counters on each creature you control$/i.test(t))return {e:{t:'doubleCreatureCounters',mine:true}};
  if(/^CARDNAME deals damage equal to the number of charge counters on it to any target$/i.test(t))
   return {e:{t:'chargeDamage'},target:'any'};
  if(/^draw a card for each age counter on CARDNAME$/i.test(t))return {e:{t:'draw',perAge:1}};
  if(m=/^you (gain|lose) (\d+) life for each age counter on CARDNAME$/i.exec(t))
   return {e:{t:m[1].toLowerCase(),perAge:Number(m[2])}};
  if(m=/^CARDNAME deals damage equal to the number of age counters on it to target (attacking or blocking creature)$/i.exec(t))
   return {e:{t:'damage',perAge:1},target:'creature-combat'};
  if(m=/^you gain (\d+) life$/i.exec(t))return {e:{t:'gain',n:Number(m[1])}};
  if(m=/^each opponent loses (\d+) life$/i.exec(t))return {e:{t:'drain',n:Number(m[1])}};
  if(/^each opponent loses X life, where X is the number of creature cards in your graveyard$/i.test(t))return {e:{t:'drainGraveCreatures'}};
  if(/^draw a card for each creature that died under your control this turn$/i.test(t))return {e:{t:'drawCount',what:'died'}};
  if(/^draw cards equal to the greatest power among creatures you control$/i.test(t))return {e:{t:'drawCount',what:'power'}};
  if(m=/^(?:then )?discover (\d+)$/i.exec(t))return {e:{t:'revealCast',kind:'discover',cap:Number(m[1])}};
  if(m=/^its controller draws (a|one|two|three|\d+) cards?$/i.exec(t))return {e:{t:'ctlDo',e:{t:'draw',n:num(m[1])}}};
  if(m=/^target player gains (\d+) life$/i.exec(t))return {target:'player',e:{t:'targetDoes',effect:{t:'gain',n:Number(m[1])}}};
  if(m=/^(each player|target player|target opponent) draws ([a-z]+|\d+) cards?$/i.exec(t)){
   const n=num(m[2]),who=m[1].toLowerCase();
   if(n>0)return who==='each player'?{e:{t:'eachDraw',n}}:{e:{t:'targetDoes',effect:{t:'draw',n}},target:who.split(' ')[1]};
  }
  if(/^return each nonland, nontoken permanent to its owner['’]s hand$/i.test(t))return {e:{t:'mass',how:'bounce',ts:['nonland'],nontoken:true}};
  if(m=/^target (player|opponent) creates (.+)$/i.exec(t)){
   const r=effect('create '+m[2]);
   if(r&&['tokens','artifactTokens'].includes(r.e.t))return {e:{t:'targetDoes',effect:r.e},target:m[1].toLowerCase()};
  }
  if(m=/^target opponent sacrifices a nontoken (artifact|creature|enchantment|nonland permanent) of their choice$/i.exec(t)){
   return {target:'opponent',e:{t:'edict',who:'target',n:1,ts:[m[1].toLowerCase().replace(' permanent','')],nontoken:true}};
  }
  if(m=/^(?:the )?defending player loses (\d+) life$/i.exec(t))return {e:{t:'defendLose',n:Number(m[1])}};
  if(m=/^create an X\/X (white|blue|black|red|green) ([A-Z][a-z]+) creature token(?: with (.+?))?, where X is the number of cards in your hand$/i.exec(t)){
   const kw=m[3]?kwList(m[3]):[];
   if(kw)return {e:{t:'tokens',n:1,handSize:true,kw,name:m[2],color:m[1].toLowerCase()}};
  }
  if(m=/^create ([\p{L}\p{N}'’ .-]+), (a|an) (legendary (?:tapped )?\d+\/\d+ .+? creature token)(?: with (.+))?$/iu.exec(t)){
   const stats=m[3].replace(/^legendary tapped /i,'tapped legendary ');
   return effect('Create '+m[2]+' '+stats+' named '+m[1]+(m[4]?' with '+m[4]:''));
  }
  if(m=/^create (a|an|one|two|three|four|five|six|seven|eight|\d+) (tapped )?(legendary )?(\d+)\/(\d+) ([a-z ,]+?) (?:(artifact|enchantment) )?creature tokens?(?: named ([\p{L}\p{N}'’ .-]+?))?(?: with (.+))?$/iu.exec(t)){
   const [,amount,tapped,legendary,p,q,description,extraType,named,rulesText]=m;
   const words=description.replace(/,/g,'').split(/\s+/),types=words.filter(w=>/^[A-Z]/.test(w)).join(' ')||'Token';
   const token={t:'tokens',n:num(amount),p:Number(p),q:Number(q),kw:[],name:named||types,
    ...(named?{named,types}:{}),...(tapped?{tapped:true}:{}),...(legendary?{legendary:true}:{}),
    ...(extraType?{extraType}:{}),color:words.filter(w=>/^[a-z]/.test(w)&&w!=='and').join(' ')};
   if(rulesText?.includes('"')){
    const rules=[...rulesText.matchAll(/"([^"]+)"/g)];
    const plain=rulesText.replace(/"[^"]+"/g,'').replace(/(?:,|\band\b|\s)+$/g,'').trim();
    const validRemainder=rules.length&&rulesText.slice(rules[0].index).replace(/"[^"]+"|,|\band\b|\s+/g,'')==='';
    const kw=plain?kwList(plain):[];
    if(!validRemainder||!kw)return null;
    token.oracle=[...(plain?[plain]:[]),...rules.map(([,rule])=>rule.replace(/\bthis token\b/gi,'this creature'))]
     .map(line=>line.endsWith('.')?line:line+'.').join('\n');
    if(support(tokenCard(token)).kind!=='creature')return null;
   }else{
    token.kw=rulesText?kwList(rulesText):[];
    if(!token.kw)return null;
   }
   if(token.n>0)return {e:token};
  }
  if(m=/^create (a|an|one|two|three|four|\d+) (tapped )?(legendary )?(?:([A-Z][a-z]+) )?(land|artifact|enchantment) tokens? named ([\w'’ -]+?) with "([^"]+)"$/i.exec(t)){
   const [,amount,tapped,legendary,subtype,type,named,oracle]=m;
   const token={t:'tokens',n:num(amount),name:named,named,types:subtype,tapped:!!tapped,legendary:!!legendary,baseType:cap(type.toLowerCase()),
    oracle:oracle.replace(/\bthis token\b/gi,'this '+type.toLowerCase())};
   if(token.n>0&&support(tokenCard(token)).kind===type.toLowerCase())return {e:token};
  }
  if(m=/^(you may )?goad (up to one )?(other )?target (.+)$/i.exec(t)){
   const target=permanentTarget((m[3]||'')+m[4]);
   if(target)return {e:{t:'goad',may:!!m[1]},target:m[2]?['?'+target]:target,optional:!!m[2]};
  }
  if(m=/^goad (?:each|all) (other )?creatures (you control|you don['’]t control|your opponents control|target player controls|target opponent controls)$/i.exec(t)){
   const owner=m[2].toLowerCase();
   return {e:{t:'goadAll',other:!!m[1],who:owner.startsWith('target ')?'target':owner==='you control'?'own':'opp'},
    target:owner.startsWith('target ')?owner.split(' ')[1]:null};
  }
  if(m=/^(scry|surveil) (\d+)$/i.exec(t))return {e:{t:m[1].toLowerCase(),n:Number(m[2])}};
  if(m=/^(each opponent|target player|target opponent) exiles the top (card|(?:two|three|four|\d+) cards) of their library$/i.exec(t))
   return {e:{t:'exileTop',n:m[2].toLowerCase()==='card'?1:num(m[2].split(' ')[0])},
    target:m[1].toLowerCase()==='each opponent'?null:m[1].toLowerCase()==='target player'?'player':'opponent'};
  if(m=/^exile the top (card|two cards|three cards) of your library to play (until your next turn ends|this turn)$/i.exec(t))return {e:{t:'impulse',n:m[1]==='card'?1:num(m[1].split(' ')[0]),now:m[2]==='this turn'}};
  if(m=/^(?:you )?mill (a|one|two|three|four|five|\d+) cards?$/i.exec(t))return {e:{t:'mill',n:num(m[1])}};
  if(m=/^each opponent mills (a|one|two|three|four|five|\d+) cards?$/i.exec(t))return {e:{t:'mill',n:num(m[1]),who:'opponents'}};
  if(m=/^target player mills (a|one|two|three|four|five|\d+) cards?$/i.exec(t))return {e:{t:'mill',n:num(m[1])},target:'player'};
  if(m=/^(target player|target opponent|each opponent) mills ([a-z]+|\d+) cards?$/i.exec(t)){
   const n=num(m[2]),who=m[1].toLowerCase();
   if(n>0)return {e:{t:'mill',n,who:who==='each opponent'?'opponents':undefined},target:who.startsWith('target ')?who.slice(7):undefined};
  }
  if(m=/^(?:enchanted|equipped) creature gets ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))return {e:{t:'attachedEffect',p:Number(m[1]),q:Number(m[2]),kw:[]}};
  if(m=/^(?:enchanted|equipped) creature gains (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[1]);if(kw)return {e:{t:'attachedEffect',p:0,q:0,kw}};}
  if(/^regenerate enchanted creature$/i.test(t))return {e:{t:'attachedEffect',regen:true}};
  if(/^exile enchanted creature$/i.test(t))return {e:{t:'attachedEffect',exile:true}};
  if(m=/^put (a|one|two|three) \+1\/\+1 counters? on (?:enchanted|equipped) creature$/i.exec(t))return {e:{t:'attachedEffect',counters:num(m[1])}};
  if(m=/^you may put (a|an|one|two|three|\d+) \+1\/\+1 counters? on CARDNAME$/i.exec(t))return {e:{t:'counterOffer',n:num(m[1])}};
  if(m=/^CARDNAME gets ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw:[],self:true}};
  if(m=/^CARDNAME gains (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[1]);return kw?{e:{t:'pump',p:0,q:0,kw,self:true}}:null;}
  if(m=/^put (a|an|one|two|three|four|five|\d+) \+1\/\+1 counters? on CARDNAME$/i.exec(t))return {e:{t:'counters',n:num(m[1]),self:true}};
  if(m=/^put (a|an|one|two|three|\d+) \+1\/\+1 counters? on (?:up to one )?target creature$/i.exec(t))return {e:{t:'counters',n:num(m[1])},target:'creature'};
  if(m=/^target creature (you control )?gets ([+-]\d+)\/([+-]\d+) and gains (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[4]);return kw?{e:{t:'pump',p:Number(m[2]),q:Number(m[3]),kw},target:m[1]?'creature-own':'creature'}:null;}
  if(m=/^target creature you control gets ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw:[]},target:'creature-own'};
  if(m=/^another target creature you control (gets|gains) (.+)$/i.exec(t)){const a=effect('target creature you control '+m[1]+' '+m[2]);if(a)return {...a,target:'creature-own-other'};}
  if(m=/^target creature you control gains (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[1]);return kw?{e:{t:'pump',p:0,q:0,kw},target:'creature-own'}:null;}
  if(m=/^put (a|an|one|two|three|\d+) \+1\/\+1 counters? on (?:up to one )?another target creature you control$/i.exec(t))return {e:{t:'counters',n:num(m[1])},target:'creature-own-other'};
  if(m=/^target creature with power (\d+) or less can['’]t be blocked this turn$/i.exec(t))return {e:{t:'pump',p:0,q:0,kw:['unblockable']},target:'creature-pow<='+m[1]};
  if(/^destroy target artifact, enchantment, or creature with flying$/i.test(t))return {e:{t:'destroy'},target:'perm:artifact,enchantment,flier'};
  if(/^put its counters on target creature you control$/i.test(t))
   return {e:{t:'transferCounters'},target:'creature-own'};
  if(m=/^put (a|an|one|two|three|\d+) \+1\/\+1 counters? on (?:up to one )?target creature you control$/i.exec(t))return {e:{t:'counters',n:num(m[1])},target:'creature-own'};
  if(m=/^put (a|an|one|two|three|\d+) \+1\/\+1 counters? on it$/i.exec(t))return {e:{t:'counters',n:num(m[1]),self:true}};
  // "Destroy target artifact or enchantment", "Exile target creature or enchantment", "Destroy target nonland permanent".
  if(m=/^(destroy|exile) target (artifact|enchantment|planeswalker|creature|nonland permanent|permanent)(?:,? (?:or )?(artifact|enchantment|creature|planeswalker))?(?:,? or (artifact|enchantment|creature|planeswalker))? (?:an opponent controls|you don't control)$/i.exec(t))return {e:{t:m[1].toLowerCase()},target:'perm-opp:'+[m[2],m[3],m[4]].filter(Boolean).map(x=>x.toLowerCase().replace(' permanent','')).join(',')};
  if(m=/^(destroy|exile) target (artifact|enchantment|creature|planeswalker|nonland permanent|permanent)(?:,? (?:or )?(artifact|enchantment|creature|planeswalker))?(?:,? or (artifact|enchantment|creature|planeswalker))?$/i.exec(t))return {e:{t:m[1].toLowerCase()},target:'perm:'+[m[2],m[3],m[4]].filter(Boolean).map(x=>x.toLowerCase().replace(' permanent','')).join(',')};
  if(m=/^(you may )?tap or untap target (artifact or creature|artifact|creature|permanent|nonland permanent)$/i.exec(t)){
   const target=permanentTarget(m[2]);if(target)return {e:{t:'tapOrUntap',may:!!m[1]},target};
  }
  // Searches use the same card characteristics as graveyard targets.
  if(m=/^(you may )?search your library for (a|an|one|two|three|four|up to (?:one|two|three|four|\d+)) (.+?), (?:(reveal (?:it|them|that card|those cards), )?(?:then )?put (?:it|them|that card|those cards) (into your (?:hand|graveyard)|onto the battlefield(?: tapped)?), then shuffle|(reveal (?:it|that card), )?then shuffle and put (?:it|that card) on top)$/i.exec(t)){
   const names=/ with different names$/i.test(m[3]),criterion=m[3].replace(/ with different names$/i,'');
   const self=criterion==='card named CARDNAME',flash=/^instant card or a card with flash$/i.test(criterion),
    subtypes=/^(Spider Hero) card$/i.exec(criterion)?.[1].split(' ');
   const spec=cardSpec(flash?'instant card':criterion),n=num(m[2].replace(/^up to /i,''));
   if((spec||self||subtypes)&&Number.isFinite(n))return {e:{t:'search',n,cardSpec:spec,bySourceName:self,subtypes,flash,names,reveal:!!(m[4]||m[6]),
    exactMV:spec?.limit?.n,to:!m[5]?'top':/graveyard/i.test(m[5])?'gy':/hand/i.test(m[5])?'hand':'field',tapped:/tapped/i.test(m[5]||''),
    may:!!m[1],required:!m[1]&&spec?.any&&!spec.limit&&!/^up to /i.test(m[2])}};
  }
  if(m=/^(you may )?return (up to one )?(another )?target (.+?) from (your graveyard|a graveyard) to (your hand|its owner['’]s hand|the battlefield(?: tapped)?)( under (?:your|its owner['’]s) control)?$/i.exec(t)){
   const spec=cardSpec(m[4]);
   if(spec&&spec.limit?.n!==XMARK){
    const target='gy-spec:'+JSON.stringify({spec,own:m[5].toLowerCase().startsWith('your'),other:!!m[3]});
    return {e:{t:/hand$/i.test(m[6])?'regrow':'reanimate',tapped:/tapped/i.test(m[6]),
     owner:/owner/i.test(m[7]||''),may:!!m[1]},target,optional:!!m[2]};
   }
  }
  if(m=/^(destroy|exile) target creature with (flying|power (\d+) or greater|power (\d+) or less|mana value (\d+) or less)$/i.exec(t))return {e:{t:m[1].toLowerCase()},target:/flying/i.test(m[2])?'creature-flying':m[3]?'creature-pow>='+m[3]:m[4]?'creature-pow<='+m[4]:'creature-mv<='+m[5]};
  if(m=/^(destroy|exile|tap|untap|return) (up to one )?target (.+?)(?: to its owner['’]s hand)?$/i.exec(t)){
   const action=m[1].toLowerCase(),spec=permanentTarget(m[3].replace(/^noncreature, nonland /i,'noncreature nonland '));
   if(spec&&(action!=='return'||/ to its owner['’]s hand$/i.test(t)))
    return {e:{t:action==='return'?'bounce':action==='untap'?'untapTarget':action},target:spec,optional:!!m[2]};
  }
  if(/^(?:untap|tap) (?:it|that (?:creature|permanent|land|artifact))$/i.test(t))
   return {e:{t:/^untap/i.test(t)?'untapTarget':'tap',ref:true}};
  if(m=/^return each creature that isn['’]t an? ((?:[A-Z][\w'-]+, )+(?:or )?[A-Z][\w'-]+) to its owner['’]s hand$/.exec(t.replace(/^Return /,'return ')))
   return {e:{t:'mass',how:'bounce',ts:['creature'],except:m[1].split(/, (?:or )?/)}};
  if(m=/^(destroy|exile) (?:all|each) (artifacts?|creatures?|enchantments?|planeswalkers?|nonland permanents?) with mana value equal to (.+)$/i.exec(t)){
   const noun=m[2].toLowerCase().replace(/s$/,''),spec=countSpec(m[3].replace(/^the number of /i,''));
   if(spec)return {e:{t:'mass',how:m[1].toLowerCase(),ts:[noun==='nonland permanent'?'permanent':noun],
    nonland:noun==='nonland permanent',exactMV:COUNT,countSpec:spec}};
  }
  if(m=/^(destroy|exile) (?:all|each) (artifacts?|creatures?|enchantments?|planeswalkers?|nonland permanents?) with mana value (\d+)$/i.exec(t)){
   const noun=m[2].toLowerCase().replace(/s$/,'');
   return {e:{t:'mass',how:m[1].toLowerCase(),ts:[noun==='nonland permanent'?'permanent':noun],nonland:noun==='nonland permanent',exactMV:Number(m[3])}};
  }
  if(m=/^(destroy|exile) all (.+?) (?:that (?:aren['’]t|are not) legendary|with mana value (\d+) or less)$/i.exec(t)){
   const kind=m[2].replace(/\b(creatures|artifacts|enchantments|permanents|lands|planeswalkers)\b/gi,k=>k.slice(0,-1));
   const spec=permanentTarget(kind);
   if(spec)return {e:{t:'mass',how:m[1].toLowerCase(),spec:JSON.parse(spec.slice(12)),ts:['permanent'],
    ...(m[3]?{mvMax:Number(m[3])}:{nonlegendary:true})}};
  }
  // Land search, graveyard returns, shrinking an opponent's creature.
  if(/^search your library for a land card with a basic land type, (?:reveal it, )?put it into your hand, then shuffle$/i.test(t))
   return {e:{t:'search',n:1,to:'hand',type:'(?:Plains|Island|Swamp|Mountain|Forest)'}};
  if(m=/^search your library for a basic (Plains|Island|Swamp|Mountain|Forest) card, (?:reveal it, )?put it (into your hand|onto the battlefield(?: tapped)?), then shuffle$/i.exec(t))
   return {e:{t:'search',n:1,type:cap(m[1].toLowerCase()),basic:true,to:/hand/.test(m[2])?'hand':'field',tapped:/tapped/.test(m[2])}};
  if(/^(?:you may )?search your library for a basic land card, reveal it, then shuffle and put that card on top$/i.test(t))return {e:{t:'search',n:1,to:'top'}};
  if(m=/^(?:you may )?search your library for (a|up to two) basic land cards?, (?:reveal (?:it|them), )?(?:then )?put (?:it|them|that card) (into your hand|onto the battlefield(?: tapped)?), then shuffle$/i.exec(t))return {e:{t:'search',n:num(m[1]==='a'?'a':'two'),to:/hand/.test(m[2])?'hand':'field',tapped:/tapped/.test(m[2])}};
  if(m=/^(?:you may )?return (?:up to one )?target (instant or sorcery card|card|artifact card|enchantment card|land card|creature card) from your graveyard to your hand$/i.exec(t)){const k=m[1].toLowerCase();return {e:{t:'regrow'},target:'gy-own-'+(k==='card'?'any':k==='instant or sorcery card'?'spell':k.replace(' card',''))};}
  if(/^return another target creature card from your graveyard to your hand$/i.test(t))return {e:{t:'regrow'},target:'gy-own-other-creature'};
  if(/^you may choose a creature card in your graveyard\. If you do, return it to the battlefield with an additional \+1\/\+1 counter on it$/i.test(t))
   return {e:{t:'recoverCreature',battlefield:true}};
  if(/^you may return a creature card from your graveyard to your hand$/i.test(t))return {e:{t:'recoverCreature'}};
  if(/^target player mills half their library, rounded down$/i.test(t))return {e:{t:'millHalf'},target:'player'};
  if(m=/^return (up to one )?target (creature|artifact|enchantment|permanent|nonland permanent) card with mana value (\d+) or less from your graveyard to (your hand|the battlefield)( tapped)?$/i.exec(t)){
   const kinds={permanent:'perm','nonland permanent':'nonlandperm'},type=m[2].toLowerCase();
   return {e:{t:m[4].toLowerCase()==='your hand'?'regrow':'reanimate',tapped:!!m[5]},
    target:'gy-own-'+(kinds[type]||type)+':mv<='+m[3],optional:!!m[1]};
  }
  if(m=/^return (up to one )?target (creature|permanent|nonland permanent) card from your graveyard to (your hand|the battlefield)$/i.exec(t))return {e:{t:/hand/.test(m[3])?'regrow':'reanimate'},target:'gy-own-'+(m[2].toLowerCase()==='creature'?'creature':m[2].toLowerCase()==='permanent'?'perm':'nonlandperm'),optional:!!m[1]};
  if(m=/^exile (?:up to one )?target card from a graveyard$/i.exec(t))return {e:{t:'exileCard'},target:'gy-any'};
  if(/^target opponent exiles a card from their hand$/i.test(t))
   return {e:{t:'exileOwnHandCard'},target:'opponent'};
  if(m=/^exile target player's graveyard$/i.exec(t))return {e:{t:'exileGy'},target:'player'};
  if(m=/^target creature (?:an opponent controls|you don't control) gets ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw:[]},target:'creature-opp'};
  if(m=/^CARDNAME deals (\d+) damage to target creature(?: or planeswalker)?\. If that creature(?: or planeswalker)? would die this turn, exile it instead$/i.exec(t))return {e:{t:'damage',n:Number(m[1]),exileIfDies:true},target:'creature'};
  if(m=/^creatures you control gain (.+?) until end of turn$/i.exec(t)){
   const kw=kwList(m[1]);if(kw)return {e:{t:'pumpAll',who:'mine',p:0,q:0,kw}};
  }
  if(m=/^target player draws (a|one|two|three|four|\d+) cards?$/i.exec(t))return {e:{t:'drawTarget',n:num(m[1])},target:'player'};
  if(m=/^(target opponent|each opponent|target player) discards (a|one|two|three|\d+) cards?$/i.exec(t))return {e:{t:'discard',n:num(m[2]),who:/each/i.test(m[1])?'opponents':undefined},target:/^target opponent/i.test(m[1])?'opponent':/^target player/i.test(m[1])?'player':null};
  if(m=/^target opponent discards (a|one|two|three|\d+) cards? at random$/i.exec(t))return {target:'opponent',e:{t:'randomDiscard',n:num(m[1])}};
  if(/^you may cast spells from your graveyard this turn, and if a card would be put into your graveyard from anywhere this turn, exile it instead$/i.test(t))
   return {e:{t:'graveCastTurn',spells:true,exile:true}};
  if(/^creature cards in your graveyard gain ["“]you may cast this card from your graveyard["”] until end of turn$/i.test(t))return {e:{t:'graveCastTurn'}};
  if(/^discard your hand$/i.test(t))return {e:{t:'discardHand'}};
  if(/^each opponent discards their hand$/i.test(t))return {e:{t:'discardHand',opponents:true}};
  if(/^put a \+1\/\+1 counter on a creature you control$/i.test(t))return {e:{t:'boardChoice',types:['creature'],reward:[{t:'counters',n:1}]}};
  if(m=/^create an? (Cursed|Monster|Royal|Sorcerer|Wicked|Young Hero|Virtuous) Role token attached to (CARDNAME|it|that creature|(?:up to one )?(?:(?:other|another) )?target .+)$/i.exec(t)){
   const role=Object.keys(ROLES).find(k=>k.toLowerCase()===m[1].toLowerCase()),host=m[2];
   if(host==='CARDNAME'||/^(?:it|that creature)$/i.test(host))return {e:{t:'role',role,...(host==='CARDNAME'?{self:true}:{ref:true})}};
   const targetText=/^(up to one )?((?:other|another) )?target (.+)$/i.exec(host);
   const target=targetText&&permanentTarget((targetText[2]||'')+targetText[3]);
   if(target&&/\bcreature\b/i.test(targetText[3]))return {e:{t:'role',role},target,optional:!!targetText[1]};
  }
  if(m=/^create (a|an|one|two|three|four|\d+) (tapped )?(Treasure|Food|Clue|Map|Lander|Mutagen|Heartwood|Blood|Powerstone|Gold) tokens?$/i.exec(t)){
   return {e:{t:'artifactTokens',n:num(m[1]),kind:cap(m[3].toLowerCase()),...(m[2]?{tapped:true}:{})}};
  }
  if(m=/^(you may )?collect evidence (\d+)$/i.exec(t))return {e:{t:'collectEvidence',n:Number(m[2]),optional:!!m[1]}};
  if(m=/^blight (\d+)$/i.exec(t))return {e:{t:'blight',n:Number(m[1])}};
  if(m=/^empower (?:Jace|CARDNAME) (X|\d+)(?:, where \1 is the number of (creatures|Islands) you control)?$/i.exec(t))
   return m[1].toUpperCase()!=='X'||m[2]?{e:{t:'empowerJace',n:Number(m[1])||0,count:m[2]?.toLowerCase()}}:null;
  if(/^entered creature explores$/i.test(t))return {e:{t:'explore',entered:true}};
  if(m=/^put (a|an|one|two|three|\d+) \+1\/\+1 counters? on the entering creature$/i.exec(t))return {e:{t:'counters',n:num(m[1]),entered:true}};
  if(/^target creature you control explores$/i.test(t))return {e:{t:'explore',targeted:true},target:'creature-own'};
  if(m=/^sacrifice CARDNAME\. If you do, scry (one|two|three|\d+)$/i.exec(t))
   return {e:{t:'sacThenScry',n:num(m[1])}};
  if(/^sacrifice CARDNAME$/i.test(t))return {e:{t:'sacSelf'}};
  if(m=/^sacrifice (a|one|two|three|four) lands?$/i.exec(t))return {e:{t:'edict',n:num(m[1]),who:'self',spec:JSON.parse(permanentTarget('land').slice(12))}};
  if(/^untap CARDNAME$/i.test(t))return {e:{t:'untapSelf'}};
  if(/^tap CARDNAME$/i.test(t))return {e:{t:'tapSelf'}};
  if(m=/^(each opponent|each player|each other player|that player|target opponent|target player) sacrifices (a|an|one|two|three) (creature|nonland permanent|permanent|artifact|enchantment|creature or planeswalker)s?(?: of their choice)?$/i.exec(t))return {e:{t:'edict',who:/^target/i.test(m[1])?'target':/that/i.test(m[1])?'that':/each player/i.test(m[1])?'all':'opponents',n:num(m[2]==='an'?'a':m[2]),ts:m[3].toLowerCase().replace(/nonland permanent/,'nonland').split(' or ')},target:/^target/i.test(m[1])?(/opponent/i.test(m[1])?'opponent':'player'):undefined};
  if(m=/^(destroy|exile) each (creature|artifact|enchantment|planeswalker|nonland permanent)$/i.exec(t))
   return {e:{t:'mass',how:m[1].toLowerCase(),ts:[m[2].toLowerCase().replace(' permanent','')]}};
  if(m=/^(destroy|exile) all (creatures|artifacts|enchantments|planeswalkers|nonland permanents|artifacts and enchantments|creatures and planeswalkers|artifacts, creatures, and enchantments)$/i.exec(t))return {e:{t:'mass',how:m[1].toLowerCase(),ts:m[2].toLowerCase().replace(/nonland permanents/,'nonland').replace(/s\b/g,'').split(/, and |, | and /)}};
  if(/^choose a creature type$/i.test(t))return {e:{t:'chooseTribe'}};
  // "Create a Food token or a Treasure token." — yes makes the first, no makes the second (2026-12-15).
  if(m=/^create an? (Food|Treasure|Clue|Blood|Map|Lander) token or an? (Food|Treasure|Clue|Blood|Map|Lander) token$/i.exec(t))
   return {e:{t:'payOffer',cost:'',life:0,label:'Create a '+m[1]+' token (otherwise a '+m[2]+' token)',reward:{effects:[{t:'artifactTokens',n:1,kind:m[1]}]},decline:[{t:'artifactTokens',n:1,kind:m[2]}]}};
  if(m=/^if you control a creature with power (\d+) or greater, (.+)$/i.exec(t)){const r=effects(m[2]);if(r&&!r.target)return {e:{t:'ifPow',n:Number(m[1]),effects:r.effects}};}
  if(/^then if you control four or more lands, untap that land$/i.test(t))return {e:{t:'untapFetched',n:4}};
  if(m=/^each opponent loses X life, where X is your devotion to (white|blue|black|red|green)$/i.exec(t))return {e:{t:'devDrain',color:{white:'W',blue:'U',black:'B',red:'R',green:'G'}[m[1].toLowerCase()]}};
  if(m=/^(manifest|cloak) the top card of your library(?:, then (attach CARDNAME to it|put (a|one|two|three|\d+) \+1\/\+1 counters? on it))?$/i.exec(t))
   return {e:{t:'faceDownTop',mode:m[1].toLowerCase(),n:1,attach:!!m[2]?.startsWith('attach'),counters:m[3]?num(m[3]):0}};
  if(m=/^manifest dread, then put (.+) on that creature$/i.exec(t)){
   const markers=readCounters(m[1]);
   if(markers)return {e:{t:'faceDownTop',mode:'manifest',dread:true,n:1,markers}};
  }
  if(m=/^manifest dread(?:(?: (twice|three times|\d+ times))?(?:, then (attach CARDNAME to that creature|put (\d+) \+1\/\+1 counters on each of those creatures))?)$/i.exec(t))
   return {e:{t:'faceDownTop',mode:'manifest',dread:true,n:m[1]==='twice'?2:m[1]==='three times'?3:m[1]?Number(m[1].split(' ')[0]):1,
    attach:!!m[2]?.startsWith('attach'),counters:m[3]?Number(m[3]):0}};
  if(/^you gain life equal to the life lost this way$/i.test(t))return {e:{t:'gainLost'}};
  if(m=/^each player may discard their hand and draw (one|two|three|four|five|six|seven|\d+) cards?$/i.exec(t))
   return {e:{t:'wheel',n:num(m[1]),all:true,optional:true}};
  if(m=/^each player discards their hand, then draws (one|two|three|four|five|six|seven|\d+) cards?$/i.exec(t))
   return {e:{t:'wheel',n:num(m[1]),all:true}};
  if(/^discard all the cards in your hand, then draw that many cards$/i.test(t))return {e:{t:'wheel'}};
  if(/^each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way$/i.test(t))return {e:{t:'windfall'}};
  if(/^put your commander into your hand from the command zone$/i.test(t))return {e:{t:'beacon'}};
  if(/^put CARDNAME on top of its owner['’]s library$/i.test(t))return {e:{t:'topSelf'}};
  if(m=/^you may put a land card from your hand onto the battlefield( tapped)?$/i.exec(t))
   return {e:{t:'putHand',kind:'land',n:1,tapped:!!m[1]}};
  if(m=/^put up to (two|three) creature cards from your hand onto the battlefield$/i.exec(t))
   return {e:{t:'putHand',kind:'creature',n:num(m[1])}};
  if(m=/^its controller may draw up to (two|three) cards at the beginning of the next turn['’]s upkeep$/i.exec(t))return {e:{t:'ctlDo',e:{t:'delayDraw',n:num(m[1])}}};
  if(m=/^counter target ((?:enchantment|artifact|instant|sorcery|creature|planeswalker)(?:, (?:or )?(?:enchantment|artifact|instant|sorcery|creature|planeswalker))*(?: or (?:enchantment|artifact|instant|sorcery|creature|planeswalker))?) spell$/i.exec(t))return {e:{t:'counter'},target:'spell-of:'+m[1].toLowerCase().replace(/,? or |, /g,',')};
  if(/^return all nonland permanents to their owners['’] hands$/i.test(t))
   return {e:{t:'mass',how:'bounce',ts:['nonland']}};
  if(/^return all creatures to their owners['’] hands$/i.test(t))return {e:{t:'mass',how:'bounce',ts:['creature']}};
  if(m=/^(destroy|exile|return) each (nonland permanent|artifact|creature|enchantment|artifact or enchantment|creature or planeswalker) (?:you don['’]t control|your opponents control)(?: to its owner['’]s hand)?$/i.exec(t)){const how=m[1].toLowerCase()==='return'?'bounce':m[1].toLowerCase();if(how==='bounce'!==/owner/i.test(t))return null;return {e:{t:'mass',how,ts:m[2].toLowerCase().replace(' permanent','').split(' or '),opp:true}};}
  if(m=/^put (a card|two cards|three cards) from your hand on top of your library(?: in any order)?$/i.exec(t))return {e:{t:'putBack',n:{'a card':1,'two cards':2,'three cards':3}[m[1].toLowerCase()]}};
  if(m=/^look at the top (two|three|four) cards of your library, then put them back in any order$/i.exec(t))return {e:{t:'arrange',n:num(m[1])}};
  if(m=/^arrange the top (two|three|four) cards of your library( or shuffle)?$/i.exec(t))return {e:{t:'arrange',n:num(m[1]),shuffle:!!m[2]}};
  if(/^draw a card for each permanent you control of that type$/i.test(t))return {e:{t:'drawCount',what:'tribe'}};
  // 2026-12-10 chunk: Raise the Palisade, Austere Command, Farewell, Rakdos Charm, color hosers, Return of the Wildspeaker.
  if(m=/^return all creatures to their owners['’] hands except for ([A-Za-z ,]+)$/i.exec(t)){
   const singular={Merfolk:'Merfolk',Krakens:'Kraken',Leviathans:'Leviathan',Octopuses:'Octopus',Serpents:'Serpent'};
   const except=m[1].split(/,?\s+and |,\s+/).map(type=>singular[type]);
   if(except.every(Boolean))return {e:{t:'mass',how:'bounce',ts:['creature'],except}};
  }
  if(/^return all creatures that aren['’]t of the chosen type to their owners['’] hands$/i.test(t))return {e:{t:'mass',how:'bounce',ts:['creature'],notTribe:true}};
  if(m=/^destroy all creatures with mana value (\d+) or (less|greater)$/i.exec(t))return {e:{t:'mass',how:'destroy',ts:['creature'],...(m[2]==='less'?{mvMax:Number(m[1])}:{mvMin:Number(m[1])})}};
  if(/^return this card from your graveyard to the battlefield$/i.test(t))return {e:{t:'returnSource',to:'field'}};
  if(/^return this card from your graveyard to your hand$/i.test(t))return {e:{t:'returnSource',to:'hand'}};
  if(m=/^return all (creature|land|artifact|enchantment) cards from your graveyard to the battlefield( tapped)?$/i.exec(t))
   return {e:{t:'reanimateAll',cardType:m[1].toLowerCase(),tapped:!!m[2]}};
  if(m=/^destroy all creatures with power (\d+) or greater$/i.exec(t))return {e:{t:'mass',how:'destroy',ts:['creature'],powMin:Number(m[1])}};
  if(/^target opponent exiles a creature they control and their graveyard$/i.test(t))return {e:{t:'exileCreatureAndGrave'},target:'opponent'};
  if(/^exile all graveyards$/i.test(t))return {e:{t:'exileAllGy'}};
  if(/^(?:exile each opponent['’]s graveyard|exile all opponents['’] graveyards)$/i.test(t))return {e:{t:'exileAllGy',opponents:true}};
  if(m=/^each creature deals (\d+) damage to its controller$/i.exec(t))return {e:{t:'selfBurn',n:Number(m[1])}};
  if(/^counter target spell you don['’]t control$/i.test(t))return {e:{t:'counter'},target:'spell-opp'};
  if(/^counter each spell you don['’]t control$/i.test(t))return {e:{t:'counterOppSpells'}};
  if(m=/^destroy (target|each) land that is snow or could produce \{C\}$/i.exec(t)){
   return m[1].toLowerCase()==='each'?{e:{t:'mass',how:'destroy',ts:['snow-or-colorless-land']}}:
    {e:{t:'destroy'},target:'snow-or-colorless-land'};
  }
  if(m=/^counter target spell or ability(?: unless its controller pays \{(\d+)\})?$/i.exec(t))
   return {e:{t:'counter',unless:Number(m[1]||0)},target:'spell-or-ability'};
  if(m=/^counter target (white|blue|black|red|green)(?: or (white|blue|black|red|green))? spell$/i.exec(t))
   return {e:{t:'counter'},target:'spell-color:'+m.slice(1).filter(Boolean).map(color=>COLOR_OF[color.toLowerCase()]).join(',')};
  if(m=/^destroy target (white|blue|black|red|green) permanent$/i.exec(t))return {e:{t:'destroy'},target:'perm-color:'+COLOR_OF[m[1].toLowerCase()]};
  if(m=/^counter target spell if it['’]s (white|blue|black|red|green)$/i.exec(t))return {e:{t:'counter',ifColor:COLOR_OF[m[1].toLowerCase()]},target:'spell'};
  if(m=/^destroy target permanent if it['’]s (white|blue|black|red|green)$/i.exec(t))return {e:{t:'destroy',ifColor:COLOR_OF[m[1].toLowerCase()]},target:'perm:permanent'};
  if(/^draw cards equal to the greatest power among non-Human creatures you control$/i.test(t))return {e:{t:'drawCount',what:'power-nonhuman'}};
  if(m=/^non-Human creatures you control get \+(\d+)\/\+(\d+) until end of turn$/i.exec(t))return {e:{t:'pumpAll',who:'mine',p:Number(m[1]),q:Number(m[2]),kw:[],notType:'Human'}};
  if(/^target player shuffles their graveyard into their library$/i.test(t))return {e:{t:'shuffleGrave'},target:'player'};
  if(/^each player shuffles their graveyard into their library$/i.test(t))return {e:{t:'shuffleGrave'},target:null};
  if(/^each player shuffles their hand and graveyard into their library$/i.test(t))return {e:{t:'shuffleHandAndGrave'}};
  if(m=/^each player draws (a|one|two|three|four|five|six|seven|\d+) cards?$/i.exec(t))return {e:{t:'drawEach',n:num(m[1])}};
  if(m=/^until end of turn, lands you control become (\d+)\/(\d+) creatures that are still lands$/i.exec(t))
   return {e:{t:'animateLand',team:true,p:Number(m[1]),q:Number(m[2]),kw:[],colors:[]}};
  if(/^until end of turn, creatures you control gain "Whenever CARDNAME deals damage, you gain that much life\."$/i.test(t))
   return {e:{t:'pumpAll',who:'mine',p:0,q:0,kw:['damage-gain']}};
  if(/^untap all creatures you control$/i.test(t))return {e:{t:'untapCreatures'}};
  if(/^(?:you )?untap all lands you control$/i.test(t))return {e:{t:'untapLands',n:999}};
  if(/^(?:CARDNAME|it) becomes prepared$/i.test(t)||/^if CARDNAME isn['’]t prepared, it becomes prepared$/i.test(t))return {e:{t:'prepare'}};
  if(m=/^if (two|three|four) or more creatures died this turn, (?:CARDNAME|it) becomes prepared$/i.exec(t))return {e:{t:'prepare',died:num(m[1])}};
  if(/^destroy all creatures that aren['’]t of the chosen type$/i.test(t))return {e:{t:'mass',how:'destroy',ts:['creature'],notTribe:true}};
  if(/^(?:it|they|a creature destroyed this way) can['’]t be regenerated$/i.test(t))return {e:{t:'noRegen'}};
  // COMMANDER STAPLES (2026-12-09 batch): tutors, more removal, draw by count, untapping lands, reanimation.
  if(m=/^(destroy|exile) target (non(?:artifact|black|white|blue|red|green|land|legendary)) creature$/i.exec(t))return {e:{t:m[1].toLowerCase()},target:'creature-non:'+m[2].slice(3).toLowerCase()};
  if(m=/^its controller gains (\d+) life$/i.exec(t))return {e:{t:'ctlDo',e:{t:'gain',n:Number(m[1])}}};
  if(/^you lose life equal to that (?:card|permanent|creature)['’]s mana value$/i.test(t))return {e:{t:'loseMV'}};
  if(m=/^search your library for up to (two|three) creature cards, reveal them, put them into your hand, then shuffle$/i.exec(t))
   return {e:{t:'search',n:num(m[1]),kind:'creature',to:'hand'}};
  if(m=/^search your library for a land card, put (?:it|that card) onto the battlefield( tapped)?, then shuffle$/i.exec(t))
   return {e:{t:'search',n:1,kind:'land',to:'field',tapped:!!m[1]}};
  if(m=/^search your library for an? (creature|artifact|enchantment|instant or sorcery|artifact or enchantment|land) card, (?:reveal it, )?(?:then )?(put (?:it|that card) into your hand, then shuffle|(?:then )?shuffle and put (?:that|the) card on top)$/i.exec(t))return {e:{t:'search',n:1,kind:m[1].toLowerCase().replace(/ or /g,'|'),to:/top/.test(m[2])?'top':'hand'}};
  if(m=/^search your library for a (Rebel|Mercenary) permanent card with mana value (\d+) or less, put (?:it|that card) onto the battlefield, then shuffle$/i.exec(t)){
   const tribe=m[1][0].toUpperCase()+m[1].slice(1).toLowerCase();
   return {e:{t:'search',n:1,to:'field',tribe,maxMV:Number(m[2])}};
  }
  if(m=/^search your library for an artifact card(?: with mana value (\d+) or less)?, put (?:it|that card) onto the battlefield( tapped)?, then shuffle$/i.exec(t))
   return {e:{t:'search',n:1,to:'field',kind:'artifact',maxMV:m[1]==null?undefined:Number(m[1]),tapped:!!m[2]}};
  if(/^search your library for a card, (?:then )?shuffle and put that card on top$/i.test(t))return {e:{t:'search',n:1,any:true,to:'top'}};
  if(/^search your library for a card, put (?:it|that card) into your graveyard, then shuffle$/i.test(t))return {e:{t:'search',n:1,any:true,to:'gy'}};
  if(m=/^search your library for up to (two|three) creature cards, put them into your graveyard, then shuffle$/i.exec(t))return {e:{t:'search',n:num(m[1]),kind:'creature',to:'gy'}};
  if(/^draw a card for each creature you control$/i.test(t))return {e:{t:'drawCount',what:'creatures'}};
  if(/^draw cards equal to the greatest power among creatures you control$/i.test(t))return {e:{t:'drawCount',what:'power'}};
  if(m=/^untap up to (two|three) lands$/i.exec(t))return {e:{t:'untapLands',n:num(m[1])}};
  if(/^put target creature card from a graveyard onto the battlefield under your control$/i.test(t))return {e:{t:'reanimate'},target:'gy-all-creature'};
  if(m=/^you gain (one|two|three|\d+) life for each creature you control$/i.exec(t))return {e:{t:'gainPerCreature',n:num(m[1])}};
  if(/^you gain life equal to (?:its|CARDNAME['’]s) power$/i.test(t))return {e:{t:'gainSelfPow'}};
  if(/^scry X, where X is (?:its|CARDNAME['’]s) power$/i.test(t))return {e:{t:'scry',selfPower:true}};
  if(/^its controller gains life equal to its power$/i.test(t))return {e:{t:'ctlGainPow'}};
  if(m=/^its controller may search their library for a basic land card, put (?:it|that card) onto the battlefield( tapped)?, then shuffle$/i.exec(t))return {e:{t:'ctlLand',tapped:!!m[1]}};
  if(m=/^(?:its|that creature['’]s|that permanent['’]s) controller creates (.+)$/i.exec(t)){const r=effect('create '+m[1]);if(r&&!r.target)return {e:{t:'ctlDo',e:r.e}};}
  if(m=/^return a (?:(white|blue|black|red|green) )?creature you control to its owner['’]s hand$/i.exec(t))
   return {e:{t:'returnByColor',colors:m[1]?[COLOR_OF[m[1].toLowerCase()]]:null}};
  if(/^return a land you control to its owner['’]s hand$/i.test(t))return {e:{t:'bounceLand'}};
  if(/^(?:you )?draw a card at the beginning of the next turn['’]s upkeep$/i.test(t))return {e:{t:'delayDraw'}};
  if(m=/^CARDNAME deals (\d+) damage to that player$/i.exec(t))return {e:{t:'damage',n:Number(m[1]),who:'that'}};
  if(/^that player discards that many cards$/i.test(t))return {e:{t:'discardDealt'}};
  if(/^that player discards a card$/i.test(t))return {e:{t:'discard',n:1,who:'that'}};
  if(m=/^monstrosity (\d+)$/i.exec(t))return {e:{t:'monstrosity',n:Number(m[1])}};
  if(m=/^each player loses (\d+) life$/i.exec(t))return {e:{t:'eachLose',n:Number(m[1])}};
  const onLibrary=/^target (creature|nonland permanent|artifact or creature|creature or Spacecraft)['’]s owner puts it on their choice of the top or bottom of their library$/i.exec(t)||
   /^the owner of (up to one )?(other )?target (nonland permanent|spell or nonland permanent|spell or creature|spell, nonland permanent, or card in a graveyard) puts it on their choice of the top or bottom of their library$/i.exec(t);
  if(onLibrary){
   const kind=onLibrary.at(-1).toLowerCase();
   const kinds={creature:'creature','nonland permanent':'perm:nonland','artifact or creature':'perm:artifact,creature',
    'creature or spacecraft':'perm:creature,spacecraft','spell or nonland permanent':'either:spell|perm:nonland',
    'spell or creature':'either:spell|creature','spell, nonland permanent, or card in a graveyard':'either:spell|perm:nonland|gy-any'};
   const target=onLibrary[2]?permanentTarget('other '+kind):kinds[kind];
   if(target)return {e:{t:'libraryChoice'},target,optional:onLibrary.length===4&&!!onLibrary[1]};
  }
  if(m=/^(you may )?suspect (CARDNAME|it|enchanted creature|(?:up to one )?(?:other )?target .+)$/i.exec(t)){
   const object=m[2],optional=!!m[1];
   if(object==='CARDNAME'||/^it$/i.test(object))return {e:{t:'suspect',optional,...(object==='CARDNAME'?{self:true}:{ref:true})}};
   if(/^enchanted creature$/i.test(object))return {e:{t:'suspect',attached:true,optional}};
   const spec=/^(up to one )?(other )?target (.+)$/i.exec(object),target=spec&&/\bcreature\b/i.test(spec[3])&&permanentTarget((spec[2]||'')+spec[3]);
   if(target)return {e:{t:'suspect',optional},target,optional:!!spec[1]};
  }
  if(/^all suspected creatures are no longer suspected$/i.test(t))return {e:{t:'clearSuspected'}};
  if(/^CARDNAME phases out$/i.test(t))return {e:{t:'phaseOut',self:true}};
  if(/^(?:it|that creature|that permanent) phases out$/i.test(t))return {e:{t:'phaseOut',ref:true}};
  if(m=/^(up to one )?(other )?target (.+) phases out$/i.exec(t)){
   const target=permanentTarget((m[2]||'')+m[3]);if(target)return {e:{t:'phaseOut'},target,optional:!!m[1]};
  }
  if(m=/^all (permanents|creatures|artifacts and creatures|lands)( you control)? phase out$/i.exec(t)){
   return {e:{t:'phaseOut',all:m[1].toLowerCase().replace(/s\b/g,'').split(' and '),own:!!m[2]}};
  }
  if(/^equipped creature phases out$/i.test(t))return {e:{t:'phaseOut',attached:true}};
  if(/^put the top card of your library on the bottom of your library$/i.test(t))return {e:{t:'bottomTop'}};
  if(/^put target creature on top of its owner['’]s library$/i.test(t))return {e:{t:'topLib'},target:'creature'};
  if(/^put target nonland permanent on top of its owner['’]s library$/i.test(t))return {e:{t:'topLib'},target:'perm:nonland'};
  if(m=/^put (a|one|two|\d+) loyalty counters? on CARDNAME$/i.exec(t))return {e:{t:'loyaltyUp',n:num(m[1])}};
  if(m=/^you may play (an|up to two|two) additional lands? this turn$/i.exec(t))return {e:{t:'extraLand',n:m[1].toLowerCase()==='an'?1:2}};
  if(/^exile target card from an opponent['’]s graveyard$/i.test(t))return {e:{t:'exileCard'},target:'gy-opp-any'};
  if(/^put target card from your graveyard on the bottom of your library$/i.test(t))return {e:{t:'bottomCard'},target:'gy-own-any'};
  if(m=/^adapt (\d+)$/i.exec(t))return {e:{t:'adapt',n:Number(m[1])}};
  if(m=/^amass (Zombies|Orcs|Phyrexians|Goblins) (\d+)$/i.exec(t))return {e:{t:'amass',n:Number(m[2]),type:cap(m[1].toLowerCase().replace(/s$/,''))}};
  if(m=/^(?:you may )?mill (a|one|two|three|four|five|\d+) cards?$/i.exec(t))return {e:{t:'millSelf',n:num(m[1])}};
  if(/^(?:it|CARDNAME) connives$/i.test(t))return {e:{t:'connive'}};
  if(m=/^you may draw (a|one|two|\d+) cards?$/i.exec(t))return {e:{t:'draw',n:num(m[1])}};
  if(m=/^(Take|Target player takes) (an|two|three|\d+) extra turns? after this one$/i.exec(t))
   return {e:{t:'extraTurn',n:m[2].toLowerCase()==='an'?1:num(m[2])},...(m[1].toLowerCase().startsWith('target')?{target:'player'}:{})};
  if(m=/^you draw (a|one|two|three|\d+) cards? and gain (\d+) life$/i.exec(t))return {e:{t:'gainDraw',life:Number(m[2]),n:num(m[1]),drawFirst:true}};
  if(m=/^you gain (\d+) life and draw (a|one|two|three|\d+) cards?$/i.exec(t))return {e:{t:'gainDraw',life:Number(m[1]),n:num(m[2])}};
  if(m=/^CARDNAME gets ([+-]\d+)\/([+-]\d+) and gains (.+?) until end of turn$/i.exec(t)){const kw=kwList(m[3]);return kw?{e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw,self:true}}:null;}
  if(/^CARDNAME can['’]t be blocked this turn$/i.test(t))return {e:{t:'pump',p:0,q:0,kw:['unblockable'],self:true}};
  if(m=/^CARDNAME gets ([+-]\d+)\/([+-]\d+) until end of turn and can['’]t be blocked this turn$/i.exec(t))return {e:{t:'pump',p:Number(m[1]),q:Number(m[2]),kw:['unblockable'],self:true}};
  if(/^destroy target attacking or blocking creature$/i.test(t))return {e:{t:'destroy'},target:'creature-combat'};
  if(m=/^destroy (up to one )?target creature( an opponent controls)? that was dealt damage this turn$/i.exec(t))
   return {e:{t:'destroy'},target:m[1]?[m[2]?'?damaged-creature-opp':'?damaged-creature']:m[2]?'damaged-creature-opp':'damaged-creature'};
  if(/^destroy target land$/i.test(t))return {e:{t:'destroy'},target:'perm:land'};
  if(/^tap each creature you don['’]t control$/i.test(t))return {e:{t:'tapOppCreatures'}};
  if(m=/^tap target (creature|artifact or creature|permanent|nonland permanent)( an opponent controls| you don't control)? and put a stun counter on it$/i.exec(t)){const r=effect('tap target '+m[1]+(m[2]||''));return r&&{e:{t:'stun'},target:r.target};}
  if(m=/^search your library for an? ((?:Plains|Island|Swamp|Mountain|Forest)(?:(?:,| or|, or) (?:an? )?(?:Plains|Island|Swamp|Mountain|Forest))*) card, put (?:it|that card) onto the battlefield( tapped)?, then shuffle$/i.exec(t))return {e:{t:'search',n:1,to:'field',tapped:!!m[2],type:'(?:'+m[1].match(/Plains|Island|Swamp|Mountain|Forest/g).join('|')+')'}};
  if(/^search your library for up to two basic land cards, reveal (?:those cards|them), (?:and )?put one onto the battlefield tapped and the other into your hand, then shuffle$/i.test(t))return {e:{t:'search',n:2,to:'split'}};
  if(m=/^search your library for a card, put (?:it|that card) into your hand, then shuffle$/i.exec(t))return {e:{t:'search',n:1,to:'hand',any:true}};
  if(m=/^return target (creature|artifact or enchantment) card from a graveyard to its owner['’]s hand$/i.exec(t))
   return {e:{t:'regrow'},target:m[1].toLowerCase()==='creature'?'gy-any-creature':'either:gy-any-artifact|gy-any-enchantment'};
  if(/^put target attacking or blocking creature on top of its owner['’]s library$/i.test(t))
   return {e:{t:'libraryTop'},target:'creature-combat'};
  if(/^put target card from a graveyard on the bottom of its owner['’]s library$/i.test(t))return {e:{t:'bottomCard'},target:'gy-any'};
  if(/^regenerate CARDNAME$/i.test(t))return {e:{t:'regen'}};
  if(/^regenerate target creature$/i.test(t))return {target:'creature',e:{t:'regen',target:true}};
  if(m=/^Regenerate target ([A-Z][a-z]+(?:, [A-Z][a-z]+)*(?:,? or [A-Z][a-z]+))$/.exec(t)){
   const types=m[1].split(/, (?:or )?| or /).map(k=>k.toLowerCase());
   return {target:'perm:'+types.join(','),e:{t:'regen',target:true}};
  }
  if(/^untap (?:it|that creature)$/i.test(t))return {e:{t:'untapTarget',ref:true}};
  if(m=/^you may choose new targets for target (spell or ability|instant or sorcery spell|spell)$/i.exec(t)){
   const target=m[1]==='spell or ability'?'spell-or-ability':m[1]==='spell'?'spell':'spell-copy-filter:'+JSON.stringify({type:'instant or sorcery'});
   return {target,e:{t:'redirectMany'}};
  }
  if(m=/^change the target of target (spell or ability|spell|activated ability) with a single target$/i.exec(t))
   return {target:'redirect-single:'+m[1],e:{t:'redirectSingle'}};
  if(/^copy target permanent spell you control$/i.test(t))
   return {target:'spell-copy-filter:'+JSON.stringify({type:'permanent',owner:'own'}),e:{t:'copyTargetSpell',keepTargets:true}};
  if(/^target creature can['’]t block this turn$/i.test(t))return {e:{t:'pump',p:0,q:0,kw:['cant-block']},target:'creature'};
  if(m=/^all creatures gain (.+?) until end of turn$/i.exec(t)){
   const kw=kwList(m[1]);if(kw)return {e:{t:'pumpAll',who:'all',p:0,q:0,kw}};
  }
  if(m=/^destroy target non(white|blue|black|red|green) attacking creature$/i.exec(t))
   return {e:{t:'destroy'},target:'attacker-non-color:'+COLOR_OF[m[1].toLowerCase()]};
  if(/^target unblocked attacking creature becomes blocked$/i.test(t))return {e:{t:'forceBlocked'},target:'unblocked-attacker'};
  if(/^attacking creatures become blocked$/i.test(t))return {e:{t:'forceBlocked',all:true}};
  if(/^target creature can['’]t be blocked this turn$/i.test(t))return {e:{t:'pump',p:0,q:0,kw:['unblockable']},target:'creature'};
  if(m=/^you lose (\d+) life$/i.exec(t))return {e:{t:'lose',n:Number(m[1])}};
  if(m=/^target (opponent|player) loses (\d+) life$/i.exec(t))return {e:{t:'drain',n:Number(m[2]),who:'target'},target:m[1].toLowerCase()};
  if(/^exile CARDNAME, then return (?:it|that card) to the battlefield transformed under (?:your|its owner['’]s) control$/i.test(t))
   return {e:{t:'returnTransformed',owner:/owner/i.test(t)}};
  if(/^return CARDNAME to its owner['’]s hand$/i.test(t))return {e:{t:'bounceSelf'}};
  if(/^proliferate$/i.test(t))return {e:{t:'proliferate'}};
  if(m=/^bolster (\d+)$/i.exec(t))return {e:{t:'bolster',n:Number(m[1])}};
  if(/^prevent all damage that would be dealt to you this turn by attacking creatures$/i.test(t))return {e:{t:'preventAttackDamage'}};
  if(/^prevent all combat damage that would be dealt this turn by creatures target opponent controls$/i.test(t))
   return {target:'opponent',e:{t:'preventControllerCombat'}};
  if(/^whenever a creature attacks this turn, it gains lifelink until end of turn$/i.test(t))return {e:{t:'attackingLifelink'}};
  if(/^prevent all combat damage that would be dealt this turn$/i.test(t))return {e:{t:'fog'}};
  if(m=/^target (player|opponent) draws (a|one|two|three|\d+) cards? and loses (\d+) life$/i.exec(t))return {e:{t:'drawLose',n:num(m[2]),life:Number(m[3]),who:'target'},target:m[1].toLowerCase()==='player'?'player':'opponent'};
  if(m=/^CARDNAME deals (\d+) damage to target creature with flying$/i.exec(t))return {e:{t:'damage',n:Number(m[1])},target:'creature-flying'};
  // Tapping: "Tap target creature [an opponent controls]. [It doesn't untap during its controller's next untap step.]"
  if(m=/^tap target (creature|artifact or creature|permanent|nonland permanent)( an opponent controls| you don't control)?$/i.exec(t))return {e:{t:'tap'},target:m[2]?(m[1].toLowerCase()==='creature'?'creature-opp':'perm-opp:'+m[1].toLowerCase().replace(' permanent','').replace(' or ',',')):(m[1].toLowerCase()==='creature'?'creature':'perm:'+m[1].toLowerCase().replace(' permanent','').replace(' or ',','))};
  if(/^(?:it|that creature|that permanent) doesn['’]t untap during its controller['’]s next untap step$/i.test(t))return {e:{t:'freeze'}};
  if(m=/^put (a|an|one|two|\d+) \+1\/\+1 counters? on each (?:other )?creature you control$/i.exec(t))return {e:{t:'countersAll',n:num(m[1]),other:/other/i.test(t)}};
  if(m=/^you draw (a|one|two|three|four|five|\d+) cards? and (?:you )?lose (\d+) life$/i.exec(t))return {e:{t:'drawLose',n:num(m[1]),life:Number(m[2])}};
  if(m=/^(target|each) (player|opponent) discards (a|one|two|three|four|\d+) cards?$/i.exec(t)){
   const target=m[1].toLowerCase()==='target'?m[2].toLowerCase():null;
   return {e:{t:'discard',n:num(m[3]),who:target?'target':m[2].toLowerCase()==='player'?'all':'opponents'},target};
  }
  if(m=/^discard (a|one|two|three|\d+) cards?$/i.exec(t))return {e:{t:'discard',n:num(m[1]),who:'self'}};
  if(m=/^(?:[Ee]ach|[Aa]ll) non-([A-Z][a-z]+) creatures? gets? ([+-]\d+)\/([+-]\d+) until end of turn$/.exec(t))
   return {e:{t:'pumpAll',who:'all',notType:cap(m[1].toLowerCase()),p:Number(m[2]),q:Number(m[3]),kw:[]}};
  if(m=/^creatures target (player|opponent) controls get ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))
   return {target:m[1].toLowerCase(),e:{t:'pumpSeat',p:Number(m[2]),q:Number(m[3])}};
  if(m=/^all creatures get ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t))return {e:{t:'pumpAll',who:'all',p:Number(m[1]),q:Number(m[2]),kw:[]}};
  if(/^exile target tapped creature an opponent controls until CARDNAME leaves the battlefield$/i.test(t))
   return {e:{t:'exileUntil'},target:permanentTarget('tapped creature an opponent controls')};
  if(/^exile up to one other target nonland permanent until CARDNAME leaves the battlefield$/i.test(t))
   return {e:{t:'exileUntil'},target:['?'+permanentTarget('other nonland permanent')],optional:true};
  if(m=/^exile (up to one )?target (.+? with (?:mana value|power|toughness) \d+ or (?:less|greater)) until CARDNAME leaves the battlefield$/i.exec(t)){
   const target=permanentTarget(m[2]);
   if(target)return {e:{t:'exileUntil'},target:m[1]?['?'+target]:target,optional:!!m[1]};
  }
  if(m=/^(counter target spell|destroy target creature) with mana value less than or equal to the number of cards in its controller['’]s graveyard$/i.exec(t)){
   const counter=/^counter/i.test(m[1]);
   return {target:counter?'spell-controller-gy':'creature-controller-gy',e:{t:counter?'counter':'destroy'}};
  }
  if(m=/^exile (?:up to one )?target (artifact|enchantment|creature|nonland permanent|permanent)(?:,? (?:or )?(artifact|enchantment|creature|planeswalker))?(?:,? or (artifact|enchantment|creature|planeswalker))? (?:an opponent controls|you don't control) until CARDNAME leaves the battlefield$/i.exec(t))return {e:{t:'exileUntil'},target:'perm-opp:'+[m[1],m[2],m[3]].filter(Boolean).map(x=>x.toLowerCase().replace(' permanent','')).join(',')};
  // Any other filter: "Exile up to one target non-Assassin creature until CARDNAME leaves the battlefield." (2026-12-15)
  if(m=/^exile (up to one )?(other |another )?target (.+?) until CARDNAME leaves the battlefield$/i.exec(t)){
   const target=permanentTarget((m[2]?'other ':'')+m[3]);
   if(target)return {e:{t:'exileUntil'},target:m[1]?['?'+target]:target,optional:!!m[1]};
  }
  if(/^learn$/i.test(t))return {e:{t:'learn'}};
  if(m=/^put (.+?) on (?:each|all) (.+)$/i.exec(t)){
   const counts=readCounters(m[1]),noun=m[2].replace(/\b(creatures|lands|artifacts|enchantments|permanents|tokens|planeswalkers)\b/gi,w=>w.slice(0,-1));
   const target=counts&&permanentTarget(noun);
   if(target)return {e:{t:'groupCounters',counters:counts,spec:JSON.parse(target.slice(12))}};
  }
  if(m=/^move (.+? counters?) from CARDNAME (?:on)?to target (.+)$/i.exec(t)){
   const counters=readCounters(m[1]),target=counters&&permanentTarget(m[2]);
   if(target)return {target,e:{t:'moveSourceCounters',counters}};
  }
  if(/^untap all tokens you control$/i.test(t))return {e:{t:'mass',how:'untap',ts:['permanent'],spec:{owner:'own',parts:[{type:'token'}]}}};
  if(/^investigate$/i.test(t))return {e:{t:'artifactTokens',n:1,kind:'Clue'}};
  if(/^transform CARDNAME$/i.test(t))return {e:{t:'transform'}};
  if(m=/^remove (?:(up to )?(a|one|two|three|four|five|\d+)|(all|any number of)) (?:([+-]1\/[+-]1|[a-z][a-z -]*?) )?counters? from (CARDNAME|it|him|her|(?:up to one )?(?:another )?target .+)$/i.exec(t)){
   const recipient=m[5],self=recipient==='CARDNAME',ref=/^(?:it|him|her)$/i.test(recipient),optional=/^up to one /i.test(recipient);
   const target=!self&&!ref&&permanentTarget(recipient.replace(/^up to one /i,'').replace(/\btarget /i,'').replace(/^another /i,'other '));
   if(self||ref||target)return {target,optional,e:{t:'removeCounterEffect',self,ref,kind:m[4]?.toLowerCase(),
    n:m[2]?num(m[2]):null,all:m[3]==='all',may:!!m[1]||m[3]==='any number of'}};
  }
  if(m=/^(up to one )?target (.+?) connives$/i.exec(t)){
   const target=permanentTarget(m[2]);if(target)return {target,optional:!!m[1],e:{t:'connive',targeted:true}};
  }
  if(/^CARDNAME explores$/i.test(t))return {e:{t:'explore'}};
  if(m=/^counter target spell with mana value (one|two|three|\d+)( or less)?$/i.exec(t))return {e:{t:'counter'},target:(m[2]?'spell-mv-max:':'spell-mv:')+num(m[1])};
  if(/^look at target player['’]s hand$/i.test(t))return {e:{t:'viewHand'},target:'player'};
  if(m=/^counter target spell unless its controller pays \{(\d+)\} for each card in your graveyard$/i.exec(t))
   return {e:{t:'graveCounterTax',n:Number(m[1])},target:'spell'};
  if(m=/^counter target spell unless its controller pays \{(\d+)\} for each creature you control$/i.exec(t))
   return {e:{t:'counter',unless:Number(m[1]),perCreature:true},target:'spell'};
  if(m=/^counter target (spell|creature spell|noncreature spell) unless its controller pays \{(\d+)\}$/i.exec(t))return {e:{t:'counter',unless:Number(m[2])},target:m[1].toLowerCase()==='spell'?'spell':m[1].toLowerCase()==='creature spell'?'spell-creature':'spell-noncreature'};
  if(m=/^CARDNAME deals (\d+) damage to target (attacking or blocking|attacking|blocking) creature$/i.exec(t))return {e:{t:'damage',n:Number(m[1])},target:'creature-combat'};
  if(m=/^counter target (spell|creature spell|noncreature spell)$/i.exec(t))return {e:{t:'counter'},target:m[1].toLowerCase()==='spell'?'spell':m[1].toLowerCase()==='creature spell'?'spell-creature':'spell-noncreature'};
  // "You may destroy target artifact or enchantment" (Reclamation Sage): the automated table always takes a useful option.
  if(m=/^you may ((?:destroy|exile) target .+)$/i.exec(t)){const r=effect(m[1]);if(r)return r;}
  if(m=/^tap (up to one )?(other )?target (.+?)(?: and|, then) put (a|one|two|three|four|\d+) stun counters? on it$/i.exec(t)){
   const target=permanentTarget((m[2]||'')+m[3]);if(target)return {e:{t:'stun',n:num(m[4])},target,optional:!!m[1]};
  }
  if(m=/^put target (creature|artifact|enchantment|instant or sorcery|permanent) card from your graveyard on top of your library$/i.exec(t)){
   const type=m[1]==='instant or sorcery'?'spell':m[1]==='permanent'?'perm':m[1];
   return {e:{t:'bottomCard',top:true},target:'gy-own-'+type};
  }
  if(m=/^(?:until end of turn, )?CARDNAME becomes a (\d+)\/(\d+) (?:(white|blue|black|red|green)(?: and (white|blue|black|red|green))? )?(?:([A-Z][a-z]+) )?creature(?: with (.+?))?(?: until end of turn)?\. It['’]s still a land$/i.exec(t)){
   const own=m[6]?.replace(/^"During your turn, CARDNAME has (.+)\."$/i,'$1'),onlyOwn=!!m[6]&&own!==m[6],all=own==='vigilance and all creature types';
   const kw=all?['vigilance']:own?kwList(own):[];
   if(kw)return {e:{t:'animateLand',p:Number(m[1]),q:Number(m[2]),colors:[m[3],m[4]].filter(Boolean).map(c=>({white:'W',blue:'U',black:'B',red:'R',green:'G'})[c.toLowerCase()]),type:m[5],kw,onlyOwn,all}};
  }
  if(m=/^CARDNAME becomes a (\d+)\/(\d+) (white|blue|black|red|green) and (white|blue|black|red|green) ([a-z]+) artifact creature with (.+?) until end of turn$/i.exec(t)){
   const kw=kwList(m[6]);
   if(kw)return {e:{t:'animateLand',p:Number(m[1]),q:Number(m[2]),colors:[COLOR_OF[m[3].toLowerCase()],COLOR_OF[m[4].toLowerCase()]],type:m[5],kw}};
  }
  if(m=/^put (.+?) on (CARDNAME|it|that creature|each creature you control|(up to one )?(?:other )?target .+)$/i.exec(t)){
   const counters=readCounters(m[1]);if(counters){
    if(m[2]==='each creature you control')return {e:{t:'namedCounters',counters,all:true}};
    if(/^(CARDNAME|it|that creature)$/i.test(m[2]))return {e:{t:'namedCounters',counters,self:m[2]==='CARDNAME',ref:m[2]!=='CARDNAME'}};
    const target=permanentTarget(m[2].replace(/^(?:up to one )?(other )?target /i,(_,other)=>other||''));
    if(target)return {e:{t:'namedCounters',counters},target,optional:!!m[3]};
   }
  }
  if(m=/^return (up to one )?target (creature|artifact|enchantment|permanent|nonland permanent) card(?: with mana value (\d+) or less)? from your graveyard to the battlefield( tapped)? with (.+) on it$/i.exec(t)){
   const counters=readCounters(m[5]),type=m[2]==='permanent'?'perm':m[2]==='nonland permanent'?'nonlandperm':m[2];
   if(counters)return {e:{t:'reanimate',tapped:!!m[4],counters},target:'gy-own-'+type+(m[3]?':mv<='+m[3]:''),optional:!!m[1]};
  }
  if(m=/^(destroy|exile|tap|untap) (up to one )?((?:other|another) )?target (.+)$/i.exec(t)){
   const target=permanentTarget((m[3]||'')+m[4]),action=m[1].toLowerCase();
   if(target)return {e:{t:action==='untap'?'untapTarget':action},target,optional:!!m[2]};
  }
  if(m=/^return (up to one )?(other )?target (.+) to its owner['’]s hand$/i.exec(t)){
   const target=permanentTarget((m[2]||'')+m[3]);if(target)return {e:{t:'bounce'},target,optional:!!m[1]};
  }
  if(m=/^CARDNAME deals (\d+) damage to (up to one )?target (.+)$/i.exec(t)){
   const target=permanentTarget(m[3]);if(target)return {e:{t:'damage',n:Number(m[1])},target,optional:!!m[2]};
  }
  if(m=/^target (.+?) gains (.+?) until end of turn$/i.exec(t)){
   const target=permanentTarget(m[1]),kw=kwList(m[2]);if(target&&kw)return {e:{t:'pump',p:0,q:0,kw},target};
  }
  if(m=/^create (a|one|two|three|\d+) (tapped )?(?:token that['’]s a copy|tokens that are copies) of (.+)$/i.exec(t)){
   const raw=m[3],head=raw.split(', except ')[0],exception=raw.slice(head.length).replace(/^, except /,'')
    .replace(/\bthe token\b/gi,'it').replace(/(legendary and) is a /i,"$1 it's a ");
   const self=/^(?:CARDNAME|this card)$/i.test(head),equipped=/^equipped creature$/i.test(head),each=/^each (?:nontoken creature|token) you control$/i.test(head);
   const targetText=head.replace(/^another target /i,'target other ').match(/^target (.+)$/i)?.[1],named=targetText&&/^([A-Z][a-z]+) you control$/.exec(targetText);
   const target=targetText&&(permanentTarget(targetText)||(named?'perm-own:'+named[1].toLowerCase():null));
   if(self||equipped||each||target){
    const result={t:'copyPermanent',n:num(m[1]),tapped:!!m[2],self,equipped,each:each?head.includes('nontoken')?'creatures':'tokens':null};
    if(exception){
     const has=/\bit has (flying|haste|menace|trample)\b/i.exec(exception),nonlegendary=/\bit isn['’]t legendary\b|\bit['’]s not legendary\b/i.test(exception);
     const artifact=/\bit['’]s an artifact in addition to its other types\b/i.test(exception);
     const subtype=/\bit['’]s a ([A-Z][a-z]+) in addition to its other (?:creature )?types\b/.exec(exception);
     const end=/^it has haste and "At the beginning of the end step, sacrifice this token\."$/i.test(exception);
     const stats=/\bit['’]s (?:a|an) (\d+)\/(\d+) (?:(white|blue|black|red|green) )?([A-Z][a-z]+)( creature)? in addition to its other (?:colors and )?types\b/.exec(exception);
     const abilities=/\bit has (flying) and (haste)\b/i.exec(exception);
     const traits=[stats?.[0],abilities?.[0]].filter(Boolean).reduce((line,match)=>line.replace(match,''),exception);
     const remaining=traits.replace(/\bit has (?:flying|haste|menace|trample)\b/i,'').replace(/\bit isn['’]t legendary\b|\bit['’]s not legendary\b/i,'').replace(/\bit['’]s an artifact in addition to its other types\b/i,'').replace(/\bit['’]s a [A-Z][a-z]+ in addition to its other (?:creature )?types\b/,'').replace(/(?:\s*,?\s*and\s*|[.\s,])/gi,'');
     if(remaining&&!end)return null;
     Object.assign(result,{kw:has?.[1].toLowerCase(),nonlegendary,artifact,subtype:subtype?.[1]||stats?.[4],intrinsicSac:end});
     if(stats)Object.assign(result,{p:Number(stats[1]),q:Number(stats[2]),addColor:COLOR_OF[stats[3]],addCreature:!!stats[5]});
     if(abilities)result.kw=abilities.slice(1).map(word=>word.toLowerCase());
    }
    return {e:result,target:target||null};
   }
  }
  if(m=/^for each (token|nontoken creature) you control, create a token that['’]s a copy of (?:that permanent|that creature)(?:, except it isn['’]t legendary)?$/i.exec(t)){
   return {e:{t:'copyPermanent',n:1,each:m[1]==='token'?'tokens':'creatures',nonlegendary:/legendary/.test(t)}};
  }
  if(m=/^CARDNAME fights (?:(up to one) |(another) )?target (.+)$/i.exec(t)){
   const target=permanentTarget((m[2]?'other ':'')+m[3]);if(target)return {e:{t:'fight',both:true,sourceFight:true},target,optional:!!m[1]};
  }
  if(m=/^(?:CARDNAME|it) deals (\d+) damage to target (.+)$/i.exec(t)){
   const target=permanentTarget(m[2]);if(target)return {target,e:{t:'damage',n:Number(m[1])}};
  }
  if(m=/^(other |each |all )?(.+?) (get|gets|gain|gains) (.+?) until end of turn$/i.exec(t)){
   const [,prefix,noun,verb,body]=m;
   // Plural creature types too: "Goblins and Orcs you control" -> "Goblin or Orc you control" (2026-12-15).
   const singular=noun.replace(/\b(creatures|artifacts|enchantments|lands|permanents|tokens)\b/gi,w=>w.slice(0,-1))
    .replace(/^([A-Z][a-z]+)s and ([A-Z][a-z]+)s(?= you control$)/,'$1 or $2').replace(/^(Elves|Dwarves|Wolves)(?= you control$)/,w=>w.slice(0,-3)+'f').replace(/^([A-Z][a-z]+[^s])s(?= you control$)/,'$1');
   const target=permanentTarget((prefix?.toLowerCase()==='other '?'other ':'')+singular);
   const stats=/^([+-]\d+)\/([+-]\d+)(?:,? and gains? (.+))?$/.exec(body);
   const kw=stats?(stats[3]?kwList(stats[3]):[]):/^gain/i.test(verb)?kwList(body):null;
   const spec=target&&JSON.parse(target.slice(12));
   if(spec&&kw&&(prefix||spec.owner||noun!==singular)&&(!spec.parts.some(a=>a.type==='creature')||/\bcreatures?\b/i.test(noun)))
    return {e:{t:'pumpGroup',spec,p:Number(stats?.[1]||0),q:Number(stats?.[2]||0),kw}};
  }
  if(m=/^(another |up to one )?target (.+?) (gets|gains) (.+?) until end of turn$/i.exec(t)){
   const target=permanentTarget((m[1]?.toLowerCase()==='another '?'other ':'')+m[2]);
   const stats=/^([+-]\d+)\/([+-]\d+)(?:,? and gains (.+))?$/.exec(m[4]);
   const kw=stats?(stats[3]?kwList(stats[3]):[]):m[3].toLowerCase()==='gains'?kwList(m[4]):null;
   if(target&&kw)return {target,optional:m[1]?.toLowerCase()==='up to one ',e:{t:'pump',p:Number(stats?.[1]||0),q:Number(stats?.[2]||0),kw}};
  }
  if(m=/^(?:put|return) (a|one|two|three|four|\d+) cards? from your hand (on top|on the bottom) of your library$/i.exec(t))
   return {e:{t:'putBack',n:num(m[1]),to:m[2].toLowerCase()==='on top'?'top':'bottom'}};
  if(m=/^(?:put|return) (up to one )?target (.+?) from (your graveyard|a graveyard|an opponent['’]s graveyard) (on top|on the bottom) of (your|its owner['’]s) library$/i.exec(t)){
   const spec=cardSpec(m[2]),own=/^your/i.test(m[3]),opp=/^an opponent/i.test(m[3]);
   if(spec&&(own||!/your/i.test(m[5])))return {target:'gy-spec:'+JSON.stringify({spec,own,opp}),optional:!!m[1],
    e:{t:'graveToLibrary',to:/top/i.test(m[4])?'top':'bottom'}};
  }
  if(m=/^exile (up to one )?target (.+?) from (your graveyard|a graveyard|an opponent['’]s graveyard)$/i.exec(t)){
   const spec=cardSpec(m[2]);if(spec)return {target:'gy-spec:'+JSON.stringify({spec,own:/^your/i.test(m[3]),opp:/^an opponent/i.test(m[3])}),
    optional:!!m[1],e:{t:'exileCard'}};
  }
  if(m=/^(?:put|return) (up to one )?target (.+?) (into your hand|(?:on top|on the bottom) of your library) from your graveyard$/i.exec(t)){
   const spec=cardSpec(m[2]);if(spec)return {target:'gy-spec:'+JSON.stringify({spec,own:true}),optional:!!m[1],
    e:m[3].toLowerCase()==='into your hand'?{t:'regrow'}:{t:'graveToLibrary',to:/top/i.test(m[3])?'top':'bottom'}};
  }
  if(m=/^(?:return|put) (up to one )?target (.+?) (?:on top|on the bottom) of its owner['’]s library$/i.exec(t)){
   const target=permanentTarget(m[2]);if(target)return {target,optional:!!m[1],e:{t:'libraryPosition',to:/ on top /i.test(t)?'top':'bottom'}};
  }
  if(m=/^(destroy|exile|tap|untap) (each|all) (.+)$/i.exec(t)){
   const norm=m[3].replace(/\b(creatures|lands|artifacts|enchantments|permanents|planeswalkers|tokens)\b/gi,w=>w.slice(0,-1))
    .replace(/ your opponents control$/i,' an opponent controls').replace(/ and /gi,' or ');
   const target=permanentTarget(norm);
   if(target)return {e:{t:'mass',how:m[1].toLowerCase(),ts:['permanent'],spec:JSON.parse(target.slice(12))}};
  }
  if(m=/^until (?:the beginning of )?your next turn, (.+)$/i.exec(t)){
   const r=effect(m[1]+' until end of turn');
   if(r&&['pump','pumpGroup','pumpAll'].includes(r.e.t))return {...r,e:{...r.e,duration:'nextTurn'}};
  }
  if(m=/^(.*?) until (?:the beginning of )?your next turn$/i.exec(t)){
   const r=effect(m[1]+' until end of turn');
   if(r&&['pump','pumpGroup','pumpAll'].includes(r.e.t))return {...r,e:{...r.e,duration:'nextTurn'}};
  }
  if(m=/^(.*?) until end of combat$/i.exec(t)){
   const r=effect(m[1]+' until end of turn');
   if(r&&['pump','pumpGroup','pumpAll'].includes(r.e.t))return {...r,e:{...r.e,duration:'combat'}};
  }
  if(m=/^(?:(up to one )?target (.+?)|CARDNAME) can['’]t (attack or block|attack|block) (this turn|until your next turn)$/i.exec(t)){
   const target=m[2]&&permanentTarget(m[2]),kw=m[3].toLowerCase().split(' or ').map(k=>'cant-'+k);
   if(!m[2]||target)return {target,optional:!!m[1],e:{t:'pump',p:0,q:0,kw,self:!m[2],duration:m[4].startsWith('until')?'nextTurn':null}};
  }
  if(m=/^(each opponent|each player|target opponent|target player|that player|you) sacrifices? (an?|one|two|three|four|five|\d+) (.+?)(?: of their choice)?$/i.exec(t)){
   const who=m[1].toLowerCase(),noun=m[3].replace(/\b(creatures|lands|artifacts|enchantments|permanents|planeswalkers|tokens)\b/gi,w=>w.slice(0,-1));
   const target=permanentTarget(noun),n=num(m[2]);
   if(target&&n>0)return {target:who.startsWith('target ')?who.slice(7):null,e:{t:'edict',ts:['permanent'],
    spec:JSON.parse(target.slice(12)),n,who:who==='you'?'self':who==='each player'?'all':who==='that player'?'that':who.startsWith('target ')?'target':'opp'}};
  }
  if(m=/^until end of turn, (.+)$/i.exec(t)){
   const r=effect(m[1]+' until end of turn');
   if(r&&['pump','pumpGroup','pumpAll','controlUntilEnd'].includes(r.e.t))return r;
  }
  if(m=/^exile (up to one )?(?:other )?target (.+?), then return (?:it|that card|that creature) to the battlefield (tapped )?under its owner['’]s control(?: with (a|one|two|\d+) \+1\/\+1 counters? on it)?$/i.exec(t)){
   const target=permanentTarget((/^(?:exile (?:up to one )?)other /i.test(t)?'other ':'')+m[2]);
   if(target)return {target,optional:!!m[1],e:{t:'blink',tapped:!!m[3],counters:m[4]?num(m[4]):0}};
  }
  if(m=/^CARDNAME deals (\d+) damage to each (.+)$/i.exec(t)){
   const group=m[2].replace(/^opponent and each (.+) they control$/i,'$1 an opponent controls and each opponent');
   const parts=group.split(/ and each /i),people=parts.find(part=>/^(player|opponent)$/i.test(part));
   const raw=parts.find(part=>part!==people);
   if(raw&&parts.length<3){
    const noun=raw.replace(/\b(creatures|planeswalkers|battles|permanents)\b/gi,w=>w.slice(0,-1))
     .replace(/ your opponents control$/i,' an opponent controls').replace(/ and /gi,' or ');
    const flying=/^(creature) (with|without) flying$/i.exec(noun);
    const target=permanentTarget(flying?flying[1]:noun);
    if(target)return {e:{t:'damageGroup',spec:JSON.parse(target.slice(12)),people:people?.toLowerCase(),n:Number(m[1]),
     flying:flying?flying[2].toLowerCase()==='with':null}};
   }
  }
  if(m=/^(.+?) (if|unless) (.+)$/i.exec(t)){
   const cond=readCondition(m[3]),r=cond&&effect(m[1]),yes=m[2].toLowerCase()==='if';
   if(r&&!r.target)return {e:{t:'if',test:cond,effects:yes?[r.e]:[],otherwise:yes?[]:[r.e]}};
  }
  if(m=/^(?:its owner|its controller) (gains|loses|draws|creates) (.+)$/i.exec(t)){
   const inner=effect('You '+m[1].slice(0,-1)+' '+m[2])||effect(m[1].slice(0,-1)+' '+m[2]);
   if(inner&&!inner.target&&['gain','lose','draw','tokens','artifactTokens'].includes(inner.e.t))
    return {e:{t:/^its owner/i.test(t)?'ownerDo':'ctlDo',e:inner.e,ref:true,needsSubject:true}};
  }
  if(m=/^(destroy|exile|return) (?:it|that (?:creature|permanent))(?: to its owner['’]s hand)?$/i.exec(t)){
   const action=m[1].toLowerCase();
   if(action!=='return'||/ to its owner/i.test(t))return {e:{t:action==='return'?'bounce':action,ref:true,needsSubject:true}};
  }
  if(m=/^(?:put|return) (?:up to one )?target (.+?) from (an opponent['’]s graveyard|your graveyard|a graveyard) (?:onto|to) the battlefield( tapped)?(?: under (your|its owner['’]s) control)?$/i.exec(t)){
   const spec=cardSpec(m[1]),who=m[2].toLowerCase();
   if(spec)return {target:'gy-spec:'+JSON.stringify({spec,own:who.startsWith('your'),opp:who.startsWith('an opponent')}),
    optional:/up to one/i.test(t),e:{t:'reanimate',tapped:!!m[3],owner:/owner/i.test(m[4]||'')}};
  }
  if(/^spells you control can['’]t be countered this turn$/i.test(t))return {e:{t:'sideRule',rule:'uncounterable'}};
  if(m=/^(players|your opponents|target player|target opponent) can['’]t gain life this turn$/i.exec(t)){
   const who=m[1].toLowerCase();
   return {target:who.startsWith('target ')?who.slice(7):null,e:{t:'sideRule',rule:'noLifeGain',who:who.startsWith('target ')?'target':who==='players'?'all':'opp'}};
  }
  if(m=/^you( and (?:creatures|permanents) you control)? gains? (hexproof(?: from .+)?|shroud) until end of turn$/i.exec(t)){
   const kw=kwList(m[2]);
   if(kw)return {e:{t:'sideRule',rule:'playerProtection',kw,field:m[1]?/creatures/i.test(m[1])?'creature':'permanent':null}};
  }
  if(m=/^target (.+?) gains "(.+)" until end of turn$/i.exec(t)){
   const target=permanentTarget(m[1]),grant=target&&grantedProgram(m[2]);
   if(grant)return {target,e:{t:'grantProgram',grant}};
  }
  if(m=/^counter target (.+)$/i.exec(t)){
   const kinds=m[1].split(/,? or |, /i).map(w=>w.toLowerCase());
   if(kinds.length>1&&kinds.every(k=>['instant spell','sorcery spell','activated ability','triggered ability'].includes(k)))
    return {target:'counter-kinds:'+kinds.join(','),e:{t:'counter'}};
  }
  if(m=/^counter target (activated ability|triggered ability|activated or triggered ability)$/i.exec(t))
   return {target:'ability-filter:'+(m[1].includes(' or ')?'all':m[1].startsWith('activated')?'activated':'triggered'),e:{t:'counter'}};
  if(m=/^(counter|exile|return) target (?:(.+?) )?spell(?: unless its controller pays ((?:\{(?:\d+|[WUBRGC]|[WUBRG]\/[WUBRG])\})+)| to its owner['’]s hand)?$/i.exec(t)){
   const [,verb,noun,mana]=m,action=verb.toLowerCase(),spec=noun&&cardSpec(noun+' card');
   if((!noun||spec)&&(action==='return'?/to its owner/i.test(t):!(/to its owner/i.test(t)))){
    const target=spec?'spell-spec:'+JSON.stringify(spec):'spell';
    if(action==='counter')return {target,e:mana?{t:'graveCounterTax',cost:mana}:{t:'counter'}};
    if(!mana)return {target,e:{t:'returnStackSpell',zone:action==='exile'?'exile':'hand'}};
   }
  }
  if(m=/^regenerate target (.+)$/i.exec(t)){
   const target=permanentTarget(m[1]);
   if(target)return {target,e:{t:'regen',target:true}};
  }
  if(m=/^you may put (a|an|up to (?:one|two|three|four|\d+)) (.+?) from your hand onto the battlefield( tapped)?$/i.exec(t)){
   const spec=cardSpec(m[2]),n=num(m[1].split(' ').at(-1));
   if(spec&&n>0&&spec.alternatives?.every(a=>a.type==='land'||a.type==='creature'||a.type==='planeswalker'||a.type==='artifact'&&!a.subtype&&
    a.flags.every(flag=>['basic','nonbasic','legendary','nonlegendary','snow',...Object.keys(COLOR_OF)].includes(flag))))
    return {e:{t:'putHand',n,spec,tapped:!!m[3]}};
  }
  if(m=/^put (.+?) on (?:all|each) (.+)$/i.exec(t)){
   const counters=readCounters(m[1]),noun=m[2].replace(/\b(creatures|artifacts|enchantments|lands|planeswalkers|permanents|tokens)\b/gi,w=>w.slice(0,-1))
    .replace(/ your opponents control$/i,' an opponent controls');
   const filter=counters&&permanentTarget(noun);
   if(filter)return {e:{t:'groupCounters',spec:JSON.parse(filter.slice(12)),counters}};
  }
  if(m=/^exile (?:all cards from|all cards in) (all graveyards|your graveyard|each opponent['’]s graveyard)$/i.exec(t))
   return {e:{t:'emptyGraveyards',who:/^your/i.test(m[1])?'own':/opponent/i.test(m[1])?'opp':'all'}};
  if(m=/^each opponent (draws|mills) (\w+) cards?$/i.exec(t)){
   const n=num(m[2]);
   if(Number.isFinite(n))return {e:{t:m[1].toLowerCase()==='draws'?'drawSeats':'millSeats',who:'opponents',n}};
  }
  if(m=/^you may (.+)$/i.exec(t)){
   const r=effect(m[1].replace(/^have CARDNAME deal /i,'CARDNAME deals '));
   if(r&&['draw','gain','scry','surveil','millSelf','tokens','artifactTokens','damage','counters',
    'namedCounters','pump','destroy','exile','exileCard','graveToLibrary','regrow','bounce','tap','untapTarget','discard','putBack'].includes(r.e.t))
    return {...r,e:{...r.e,choose:true,label:cap(m[1])}};
  }
  return null;
 }
 // "Draw two cards and create a Treasure token": two effects joined by "and", each readable on its own.
 function sentenceRules(text){
  const direct=effect(text)||effect(text.replace(/^Then\s+/i,''));
  if(direct)return [direct];
  const separator=/(, then |, and | and |, )(?=(?:get|gain|lose|discard|draw|create|put|scry|surveil|mill|return|exile|destroy|tap|untap|amass|investigate|proliferate|populate|goad|you|target|each|CARDNAME)\b)(?=(?:[^"]*"[^"]*")*[^"]*$)/gi;
  for(const match of text.matchAll(separator)){
   const before=effect(text.slice(0,match.index).replace(/^Then\s+/i,''));
   if(!before||before.e.choose)continue;
   const after=sentenceRules(text.slice(match.index+match[0].length));
   if(after)return [before,...after];
  }
  return null;
 }
 function readTopSelection(text){
  const start=/^(Look at|Reveal) the top (card|[a-z]+ cards?|\d+ cards?) of your library(?:, where X is (twice )?the number of (lands|creatures|artifacts) you control)?\. (.+)$/i.exec(text);
  if(!start)return null;
  const count=start[2].toLowerCase(),n=count==='card'?1:num(count.split(' ')[0]),dynamic=count==='x cards'&&start[4]?start[4].slice(0,-1):null;
  if(!n&&!dynamic)return null;
  const shown=start[1].toLowerCase()==='reveal',body=start[5];
  let m,rule,to,bottom,tail,optional=false,reveal=false,maxMV=null,total=null;
  const destinations={'your hand':'hand','the battlefield':'field','the battlefield tapped':'tapped','top of your library':'top'};
  if(m=/^(You may )?Put ((?:one|two|three) of (?:them|those cards))(?: back)? (into your hand|on top of your library)(?: and |\. Put )(?:the rest|the other) (into your graveyard|on the bottom(?: of your library)?(?: in (?:any|a random) order)?)(?:\. (.*)|\.?)$/i.exec(body)){
   optional=!!m[1];rule={max:num(m[2].split(' ')[0]),types:[]};to=m[3].startsWith('into')?'hand':'top';bottom=m[4];tail=m[5];
  }else{
   const tailMatch=/^(You may )?(put|reveal) (.+?) (?:from among (?:them|those cards)|among them) (and put (?:it|them|that card|those cards) )?(into your hand|onto the battlefield(?: tapped)?)(?: and |\. Put )(?:the rest|the other cards|all cards revealed this way that weren['’]t put onto the battlefield) (into your graveyard|on the bottom(?: of your library)?(?: in (?:any|a random) order)?)(?:\. (.*)|\.?)$/i.exec(body);
   if(!tailMatch)return null;
   [,m,,rule,,to,bottom,tail]=tailMatch;optional=!!m;reveal=tailMatch[2].toLowerCase()==='reveal';
   if(reveal&&!tailMatch[4])return null;
   to=destinations[to.replace(/^(?:into |onto )/,'')];
   const typeRule=/^(a|an|one|all|any number of|up to (?:one|two|three|four|five|\d+)|two|three|four|five|\d+) (.+)$/.exec(rule);
   if(!typeRule)return null;
   const opt=/^up to |^any number/.test(typeRule[1]),max=['all','any number of'].includes(typeRule[1])?Infinity:num(typeRule[1].split(' ').at(-1));
   optional=optional||opt;
   let stat=null,types=typeRule[2].replace(/\s+with (mana value|power|toughness) (\d+) or less$/,(_,field,value)=>{stat={field,n:Number(value)};return '';})
    .replace(/\s+with total mana value (\d+) or less$/,(_,value)=>{total=Number(value);return '';})
    .replace(/\bcards?\b/g,'').trim();
   const spec=cardSpec(typeRule[2].replace(/ with total mana value \d+ or less$/i,''));
   if(spec){
    rule={max:Number.isFinite(max)?max:null,all:typeRule[1]==='all',types:[],spec,stat,total};
   }else{
   if(types==='noncreature, nonland')types='noncreature nonland permanent';
   else types=types.replace(/^noncreature, nonland /,'noncreature nonland ');
   types=types.split(/(?:,\s*(?:or )?|\s+and\/or\s+|\s+or\s+)/).map(t=>t.trim().toLowerCase());
   if(!types.every(t=>/^(?:noncreature nonland permanent|[a-z][a-z'-]*(?: (?:creature|artifact|permanent))?)$/.test(t)))return null;
   if(!Number.isFinite(max)&&max!==Infinity)return null;
   rule={max:Number.isFinite(max)?max:null,all:typeRule[1]==='all',types,stat,total};
   }
  }
  if(!to)return null;
  return {e:{t:'topSelection',n:n||0,dynamic,times:start[3]?2:1,shown,reveal,optional,to,
   bottom:bottom.includes('graveyard')?'gy':bottom.includes('random order')?'random':bottom.includes('any order')?'order':'bottom',...rule},tail};
 }
 function multiEffect(text){
  const t=text.trim().replace(/\.$/,'');
  let m,target,e,required=false;
  if(/^destroy up to two target artifacts and\/or enchantments$/i.test(t)){
   target='perm:artifact,enchantment';e={t:'destroy'};
  }else if(m=/^put (a|an|one|two|three|\d+) \+1\/\+1 counters? on each of up to two target creatures( you control)?$/i.exec(t)){
   target=m[2]?'creature-own':'creature';e={t:'counters',n:num(m[1])};
  }else if(m=/^tap (up to two|one or two|two) target creatures( an opponent controls)?$/i.exec(t)){
   target=m[2]?'creature-opp':'creature';e={t:'tap'};required=m[1];
  }else if(m=/^(up to two|one or two|two) target creatures can['’]t block this turn$/i.exec(t)){
   target='creature';e={t:'pump',p:0,q:0,kw:['cant-block']};required=m[1];
  }else if(m=/^(up to two|one or two|two) target creatures (?:each )?get ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(t)){
   target='creature';e={t:'pump',p:Number(m[2]),q:Number(m[3]),kw:[]};required=m[1];
  }else if(/^return one or two target attacking creatures to their owners?['’]s? hands?$/i.test(t)){
   return {target:['creature-attacking','?creature-attacking'],effects:[{t:'bounce',slot:0},{t:'bounce',slot:1}]};
  }else if(m=/^return (up to two|one or two|two) other target (nonland permanents|creatures)( an opponent controls| you control)? to their owners['’] hands$/i.exec(t)){
   target=permanentTarget('other '+(m[2]==='creatures'?'creature':'nonland permanent')+(m[3]||''));e={t:'bounce'};required=m[1];
  }else if(m=/^return (up to two|one or two|two) target (nonland permanents|creatures)( an opponent controls| you control)? to their owners['’] hands$/i.exec(t)){
   target=m[2]==='creatures'?(m[3]===' you control'?'creature-own':m[3]?'creature-opp':'creature'):
    m[3]===' you control'?'perm-own:nonland':m[3]?'perm-opp:nonland':'perm:nonland';
   e={t:'bounce'};required=m[1];
  }else if(m=/^return (up to two|one or two|two) target (creature|artifact|permanent) cards?(?: each with mana value (\d+) or less)? from your graveyard to (the battlefield(?: tapped)?|your hand)$/i.exec(t)){
   target='gy-own-'+(m[2]==='permanent'?'perm':m[2])+(m[3]?':mv<='+m[3]:'');
   e={t:m[4]==='your hand'?'regrow':'reanimate',tapped:m[4].endsWith(' tapped')};required=m[1];
  }else if(m=/^return (up to )?(three|four|five) target (creature|artifact|permanent) cards?(?: each with mana value (\d+) or less)? from your graveyard to (the battlefield(?: tapped)?|your hand)$/i.exec(t)){
   target='gy-own-'+(m[3]==='permanent'?'perm':m[3])+(m[4]?':mv<='+m[4]:'');
   return {target:Array(num(m[2])).fill((m[1]?'?':'')+target),effects:Array.from({length:num(m[2])},(_,slot)=>
    ({t:m[5]==='your hand'?'regrow':'reanimate',slot,tapped:m[5].endsWith(' tapped')}))};
  }else if(/^exile up to two target cards from a single graveyard$/i.test(t)){
   return {target:['?gy-any','?same-graveyard'],effects:[{t:'exileCard',slot:0},{t:'exileCard',slot:1}]};
  }else{
   const many=/^((?:Destroy |Exile |Tap |Untap |Return |Put .+? on each of )?)(?:(up to) |(one|two|three) or )?(two|three|four|five|six|\d+) target (.+)$/i.exec(t);
   if(!many)return null;
   const [,before,optional,least,amount,description]=many,max=num(amount),min=optional?0:least?num(least):max;
   if(max<2||max>8||min>max)return null;
   const singular=description.replace(/\b(creatures|lands|artifacts|enchantments|permanents|planeswalkers|cards|tokens|opponents|players)\b/i,w=>w.slice(0,-1))
    .replace(/\btheir owners?['’]s? hands?\b/i,"its owner's hand").replace(/\btheir owners?['’]s? control\b/i,"its owner's control")
    .replace(/\btheir owners?['’]s? librar(?:ies|y)\b/i,"its owner's library")
    .replace(/\b(?:each )?(get|gain)\b/i,'$1s');
   const r=effect(before.replace(/on each of $/,'on ')+'target '+singular);
   if(typeof r?.target!=='string'||!['destroy','exile','exileCard','bounce','libraryPosition','tap','untapTarget','pump','counters','namedCounters','regrow','reanimate'].includes(r.e.t))return null;
   return {target:Array.from({length:max},(_,slot)=>(slot<min?'':'?')+r.target),
    effects:Array.from({length:max},(_,slot)=>({...r.e,slot}))};
  }
  return {target:[(!required||required==='up to two'?'?':'')+target,(required==='two'?'':'?')+target],effects:[{...e,slot:0},{...e,slot:1}]};
 }
 function striveProgram(text){
  if(/^Choose any number of target creatures\. Double the number of \+1\/\+1 counters on each of them\.$/.test(text))
   return {target:'creature',effects:[{t:'doubleCreatureCounters'}]};
  if(/^Choose any number of target creatures\. Put a \+1\/\+1 counter on each of them\.$/.test(text))
   return {target:'creature',effects:[{t:'counters',n:1}]};
  if(/^Exile any number of target creatures and all Auras attached to them\.$/.test(text))
   return {target:'creature',effects:[{t:'exileWithAuras'}]};
  if(/^Destroy any number of target artifacts and\/or enchantments\.$/.test(text))
   return {target:'perm:artifact,enchantment',effects:[{t:'destroy'}]};
  if(/^Choose any number of target opponents\. Create X 1\/1 white Human Soldier creature tokens, where X is the number of creatures those opponents control\.$/.test(text))
   return {target:'opponent',effects:[{t:'coppercoats',group:true}]};
  if(/^Choose any number of target creatures you control\. For each of them, create a token that['’]s a copy of that creature, except it has haste\. Exile those tokens at the beginning of the next end step\.$/.test(text))
   return {target:'creature-own',effects:[{t:'copyPermanent',n:1,granted:'haste',expires:'exile'}]};
  const replacement=/^Exile any number of target creatures\. For each creature exiled this way, its controller (creates .+)$/.exec(text);
  if(replacement){
   const token=effect(replacement[1].replace(/^creates /,'Create '));
   if(token?.e.t==='tokens')return {target:'creature',effects:[{t:'exileAndReplace',token:token.e}]};
  }
  const normal=text.replace(/\bany number of target (creatures|enchantments)\b/gi,(_,type)=>'target '+type.toLowerCase().slice(0,-1))
   .replace(/\btarget creature each (get|gain)\b/gi,'target creature $1s').replace(/\band gain /g,'and gains ')
   .replace(/\bcan't block this turn\b/,'can’t block this turn')
   .replace(/\bUntap those creatures\b/,'Untap that creature').replace(/\bThey gain\b/,'It gains')
   .replace(/\btheir owners['’] hands\b/,"its owner's hand");
  if(/^target creature can['’]t block this turn\.$/i.test(normal))return {target:'creature',effects:[{t:'pump',p:0,q:0,kw:['cant-block']}]};
  const r=normal!==text?effects(normal):null;
  return r&&typeof r.target==='string'?r:null;
 }
 function effects(text){
  const bare=text.replace(/(^|\. )(?:Fathomless descent — |Delirium — (?=If ))/gi,'$1');
  if(bare!==text)return effects(bare);
  // A creature token with its own name: same token, printed name kept (2026-12-15).
  {const nm=/^(.*?\bcreature tokens? (?:with [a-z, ]+? )?)named ([A-Z][\w'’ ]*?[a-z])((?: that['’]s| that are)? tapped and attacking)?(\..*)$/.exec(text);
   if(nm&&!/"/.test(nm[1])){const r=effects(nm[1].trimEnd()+(nm[3]||'')+nm[4]);if(r){const i=r.effects.findIndex(e=>e.t==='tokens');
    if(i>=0&&r.effects.filter(e=>e.t==='tokens').length===1)return {...r,effects:r.effects.map((e,j)=>j===i?{...e,named:nm[2]}:e)};}}}
  // Same rules, other words (2026-12-15): each rewrite says exactly what the printed sentence says.
  const plain=text
   .replace(/(^|\. )(Investigate|Proliferate|Populate) twice\./gi,'$1$2. $2.')
   .replace(/(^|\. )(Look at the top two cards of your library\. Put) one into your hand and the other /i,'$1$2 one of them into your hand and the other ')
   .replace(/(^|\. )Each opponent discards a card and loses (\d+) life\./i,'$1Each opponent discards a card. Each opponent loses $2 life.')
   .replace(/\bon each of up to (two|three) other target creatures\b/i,'on each of up to $1 target other creatures')
   .replace(/\beach (creature|permanent) you control other than CARDNAME\b/gi,'each other $1 you control')
   .replace(/^([A-Z][a-z]+s) you control other than CARDNAME get /,'other $1 you control get ')
   .replace(/\bup to one target player mills\b/i,'target player mills')
   .replace(/\b(destroy target [a-z ]+?) that player controls\b/i,'$1 an opponent controls')
   .replace(/^CARDNAME gets ([+-]\d+\/[+-]\d+) until end of turn and deals (\d+) damage to (each opponent|each creature your opponents control)\.$/i,'CARDNAME gets $1 until end of turn. CARDNAME deals $2 damage to $3.');
  {const selfHit=/^CARDNAME deals (\d+) damage to (any target|target creature|target player or planeswalker|target opponent) and (\d+) damage to you\.$/i.exec(plain);
   if(selfHit){const r=effects('CARDNAME deals '+selfHit[1]+' damage to '+selfHit[2]+'.');if(r&&typeof r.target==='string')return {...r,effects:[...r.effects,{t:'damage',n:Number(selfHit[3]),who:'you'}]};}
   const hitDiscard=/^CARDNAME deals (\d+) damage to target (player|opponent)\. That player discards (a card|two cards|three cards)\.$/i.exec(plain);
   if(hitDiscard)return {target:hitDiscard[2].toLowerCase(),effects:[{t:'damage',n:Number(hitDiscard[1])},
    {t:'targetDoes',effect:{t:'discard',n:hitDiscard[3]==='a card'?1:num(hitDiscard[3].split(' ')[0])}}]};}
  if(plain!==text)return effects(plain);
  // A creature gains "When this dies, return it to the battlefield …" for the turn (2026-12-15).
  {const grant=/^(?:Until end of turn, )?((?:another )?target creature(?: you control)?) (?:gets ([+-]\d+)\/([+-]\d+) and )?gains (?:(\w+) and )?["“]When CARDNAME dies, return it to the battlefield (tapped )?under its owner['’]s control( with a \+1\/\+1 counter on it)?\.["”](?: until end of turn)?\.?$/i.exec(text);
   if(grant){const base=effect(grant[1]+' gets '+(grant[2]||'+0')+'/'+(grant[3]||'+0')+' until end of turn'),kw=grant[4]?kwList(grant[4]):[];
    if(base?.e.t==='pump'&&typeof base.target==='string'&&kw)return {target:base.target,effects:[{...base.e,kw:[...base.e.kw,...kw]},
     {t:'grantDeathReturn',tapped:!!grant[5],counter:!!grant[6]}]};}}
  // Token riders: tapped and attacking, attach this Equipment to it, leave at the next end step (2026-12-15).
  {const rider=/^(Create (?:a|an|one|two|three|\d+) .+? creature tokens?(?: with [^"]+?)?)( that(?:['’]s| are) tapped and attacking)?(?:(?:, then| and) (attach CARDNAME to it))?\.( (?:It|That token) gains haste until end of turn\.)?(?: (Sacrifice|Exile) (?:it|that token|them|those tokens) at (?:the beginning of (the|your) next end step|(end of combat))\.)?$/i.exec(text);
   // A token that gains haste only for the turn is accepted only when it also leaves at the end step.
   const hasty=!!rider?.[4];if(rider)rider.splice(4,1);
   if(rider&&(!hasty||rider[4])&&(rider[2]||rider[3]||rider[4])){const base=effect(rider[1]);
    if(base?.e.t==='tokens'&&!base.target)return {target:null,effects:[{...base.e,...(hasty?{kw:[...(base.e.kw||[]),'haste']}:{}),...(rider[2]?{tapped:true,attacking:true}:{}),...(rider[3]?{attachSelf:true}:{}),
     ...(rider[4]?{departure:{zone:/^exile/i.test(rider[4])?'exile':'graveyard',selfEnd:/^your$/i.test(rider[5]),...(rider[6]?{endCombat:true}:{})}}:{})}]};}}
  if(/^Double target creature['’]s power until end of turn\.?$/i.test(text))
   return {target:'creature',effects:[{t:'pump',p:COUNT,q:0,kw:[],doubled:true,countSpec:{measure:'target-stat',value:'power'}}]};
  if(/^Double CARDNAME['’]s power until end of turn\.?$/i.test(text))
   return {target:null,effects:[{t:'pump',self:true,p:COUNT,q:0,kw:[],doubled:true,countSpec:{measure:'source-stat',value:'power'}}]};
  {const walkers=/^Put (a|one|two|three|\d+) loyalty counters? on each planeswalker you control\.?$/i.exec(text);
   if(walkers)return {target:null,effects:[{t:'walkerCounters',n:num(walkers[1])}]};}
  const exileAfter=/^(.+?\.) ((?:Then )?Exile the top (?:card|\w+ cards?) of your library\. .+)$/i.exec(text);
  if(exileAfter){
   const first=effects(exileAfter[1]),last=effects(exileAfter[2].replace(/^Then /i,''));
   if(first&&last&&!last.target)return {...first,effects:[...first.effects,...last.effects]};
  }
  const selfStrike=/^(Put (?:an?|one|two|three|\d+) \+1\/\+1 counters? on CARDNAME)[.,] then it deals damage equal to its power to (.+)$/i.exec(text);
  if(selfStrike){
   const bonus=effect(selfStrike[1]),strike=effect('CARDNAME deals damage equal to its power to '+selfStrike[2]);
   if(bonus?.e.self&&strike?.target)return {target:strike.target,effects:[bonus.e,strike.e]};
  }
  const graveBonus=/^(.+?\.) If CARDNAME was cast from a graveyard, (.+)$/i.exec(text);
  if(graveBonus){
   const first=effects(graveBonus[1]),bonus=effects(graveBonus[2]);
   if(first&&bonus&&!bonus.target)return {...first,effects:[...first.effects,...bonus.effects.map(e=>({...e,requiresGraveCast:true}))]};
  }
  const seatRule=/^For each (opponent|player), (.+)$/i.exec(text);
  if(seatRule){
   const scope=seatRule[1].toLowerCase(),body=seatRule[2];
   const make=(noun,perSeat,tail=[])=>{
    const filter=permanentTarget(noun);
    return filter?{target:'each-seat',eachSeat:{scope,filter,perSeat},effects:tail}:null;
   };
   const removal=/^(destroy|exile) up to one (other )?target (.+?) (?:that player|that opponent) controls( until CARDNAME leaves the battlefield)?\.?$/i.exec(body);
   if(removal){
    const action=removal[1].toLowerCase();
    if(!removal[4]||action==='exile')return make((removal[2]||'')+removal[3],[{t:removal[4]?'exileUntil':action}]);
   }
   const tapped=/^tap up to one target (.+?) (?:that player|that opponent) controls\. Put (a|one|two|three|X|9999|\d+) stun counters? on each of (?:them|those (?:creatures|permanents))(?: and you gain (?:X|9999) life, where X is (?:the number of )?(.+?))?\.?$/i.exec(body);
   if(tapped){
    const count=tapped[3]&&countSpec(tapped[3]),n=/^(?:X|9999)$/i.test(tapped[2])?count&&COUNT:num(tapped[2]);
    if(n)return make(tapped[1],[{t:'tap'},{t:'namedCounters',counters:{stun:n},countSpec:count}],count?[{t:'gain',n:COUNT,countSpec:count}]:[]);
   }
   const counters=/^put (?:X|9999) (\+1\/\+1|-1\/-1) counters on up to one target (.+?) that (?:player|opponent) controls, where X is (.+?)\.?$/i.exec(body);
   if(counters){
    const countSpecValue=countSpec(counters[3]);
    if(countSpecValue)return make(counters[2],[{t:'namedCounters',counters:{[counters[1]]:COUNT},countSpec:countSpecValue}]);
   }
   const library=/^put up to one target (.+?) that (?:player|opponent) controls into its owner['’]s library third from the top\.?$/i.exec(body);
   if(library)return make(library[1],[{t:'libraryPosition',to:'third from the top'}]);
   const command=/^gain control of up to one target creature that (?:player|opponent) controls with mana value (\d+) or less until end of turn\. Untap those creatures\. Until end of turn, they become Warriors in addition to their other types and gain haste\.?$/i.exec(body);
   if(command)return make('creature with mana value '+command[1]+' or less',[{t:'controlUntilEnd'},{t:'untapTarget'},
    {t:'addTemporarySubtype',type:'Warrior'},{t:'pump',p:0,q:0,kw:['haste']}]);
  }
  const controlWithSubtype=/^Gain control of target creature until end of turn\. Untap that creature\. It gains haste until end of turn\. If that creature is an? ([A-Z][a-z'-]+), it also gets ([+-]\d+)\/([+-]\d+) until end of turn\.?$/i.exec(text);
  if(controlWithSubtype)return {target:'creature',effects:[{t:'controlUntilEnd'},{t:'untapTarget'},
   {t:'pump',p:0,q:0,kw:['haste']},{t:'pump',p:Number(controlWithSubtype[2]),q:Number(controlWithSubtype[3]),kw:[],ifTargetSubtype:controlWithSubtype[1]}]};
  const nextTurnLoss=/^Target (.+?) defending player controls gets ([+-]\d+)\/([+-]\d+) and loses (.+?) until your next turn\.?$/i.exec(text);
  if(nextTurnLoss){
   const target=permanentTarget(nextTurnLoss[1]),lose=kwList(nextTurnLoss[4]);
   if(target&&lose)return {target,defendingTarget:true,effects:[{t:'pump',p:Number(nextTurnLoss[2]),q:Number(nextTurnLoss[3]),kw:[],lose,duration:'next turn'}]};
  }
  const nextSpell=/^the next (?:(noncreature|instant or sorcery|face-down creature|[A-Z][a-z'-]+) )?spell you cast this turn (?:has affinity for (.+?)|costs \{(\d+|X)\} less to cast(?:, where X is (.+?) as this ability resolves)?)\.?$/i.exec(text);
  if(nextSpell){
   const kind=(nextSpell[1]||'any').toLowerCase();
   const affinity=nextSpell[2]&&affinityCount(nextSpell[2]);
   const measured=nextSpell[4]&&(/^CARDNAME['’]s power$/i.test(nextSpell[4])?{measure:'source-stat',value:'power'}:
    countSpec(nextSpell[4].replace(/^the number of /i,''))||(/^the number of ([A-Z][a-z'-]+)s you control$/.exec(nextSpell[4])?.[1]||null));
   if(affinity||measured||/^\d+$/.test(nextSpell[3]||'')){
    const scope=['any','noncreature','instant or sorcery','face-down creature'].includes(kind)?kind:'subtype';
    return {target:null,effects:[{t:'nextSpellDiscount',scope,subtype:scope==='subtype'?cap(kind):null,affinity,measured,n:Number(nextSpell[3])||0}]};
   }
  }
  const nextCreature=/^When you next cast a creature spell this turn, (?:that creature enters with an additional \+1\/\+1 counter on it|it gains haste until end of turn)\.?$/i.exec(text);
  if(nextCreature)return {target:null,effects:[{t:'temporaryEvent',phase:'cast',kind:'creature',once:true,r:{text,
   effects:[{t:'markSpellArrival',counter:/counter/i.test(text),haste:/haste/i.test(text)}]}}]};
  const otherCounter=/^(Other creatures you control get [+-]\d+\/[+-]\d+ until end of turn)\. Put (an?|one) (.+?) counter on each of them\.?$/i.exec(text);
  if(otherCounter){
   const first=effect(otherCounter[1]),counters=readCounters(otherCounter[2]+' '+otherCounter[3]+' counter');
   if(first&&counters)return {target:null,effects:[first.e,{t:'namedCounters',counters,all:true,other:true}]};
  }
  const sacrificeLoss=/^Each opponent sacrifices (an? (?:creature|artifact|enchantment|nonland permanent))(?: of their choice)? and loses (\d+) life\.?$/i.exec(text);
  if(sacrificeLoss){
   const spec=JSON.parse(permanentTarget(sacrificeLoss[1].replace(/^an? /i,'')).slice(12));
   return {target:null,effects:[{t:'edict',n:1,who:'opp',spec},{t:'drain',n:Number(sacrificeLoss[2])}]};
  }
  const timed=/^(?:(.+?\.) )?(?:(?:Until end of turn, whenever (.+? attacks))|Whenever (.+?) this turn), (.+)$/i.exec(text)||
   /^(?:(.+?\.) )?(?:Until end of turn, whenever (.+?)), ()(.+)$/i.exec(text);
  if(timed){
   const first=timed[1],event=timed[2]||timed[3],text=timed[4],
    exact=/^(?:it|that creature|CARDNAME) deals combat damage to a player(?: or planeswalker)?$/i.test(event),
    ownHit=/^a creature you control deals combat damage to a player(?: or planeswalker)?$/i.test(event),
    enters=/^a creature (?:you control enters|enters(?: the battlefield)? under your control)$/i.test(event),
    dying=/^a (nontoken )?creature you control dies$/i.exec(event),
    attack=/^you attack$/i.test(event),alone=/^a creature you control attacks alone$/i.test(event),
    types=/^a[n]? ((?:[A-Z][\w'-]+, )+(?:or )?[A-Z][\w'-]+) attacks$/.exec(event),
    casting=/^you cast a (noncreature|creature|artifact) spell$/i.exec(event);
   const prefix=first&&/^Choose target (.+?)\.$/i.exec(first),base=first&&!prefix?effects(first):null;
   const required=exact&&!/^CARDNAME/.test(event),target=prefix&&permanentTarget(prefix[1]);
   const phase=ownHit||exact?'combatHit':enters?'entry':dying?'death':attack?'attack':alone||types?'attacker':casting?'cast':null;
   if(phase&&(!first||base&&!base.target||target&&required)&&(!required||target)){
    const paired=/^(put .+?) on it(?: and it|\. It) (gains .+)$/i.exec(text.replace(/\.$/,''));
    const pair=paired&&[eventEffects(paired[1]+' on it.',true),eventEffects('It '+paired[2]+'.',true)];
    const r=pair?.every(Boolean)?{target:null,effects:pair.flatMap(rule=>rule.effects)}:eventEffects(text,enters||alone);
    if(r)return {target:target||null,effects:[...(base?.effects||[]),{t:'temporaryEvent',phase,
     nontoken:!!dying?.[1],types:types?.[1].split(/, (?:or )?/),alone,kind:casting?.[1],walker:/or planeswalker/i.test(event),self:exact&&!required,
     selected:required,r:{...r,text}}]};
   }
  }
  const investigateMost=/^Each player who controls the most creatures investigates\.(?: Then (.+))?$/i.exec(text);
  if(investigateMost){
   const rest=investigateMost[1]?effects(investigateMost[1]):{effects:[]};
   if(rest)return {...rest,effects:[{t:'investigateMost'},...rest.effects]};
  }
  const crossSearch=/^(You may )?search your library and\/or graveyard for an? (.+?), (reveal it, (?:and )?)?put it (into your hand|onto the battlefield)\. If you search your library this way, shuffle\.?$/i.exec(text);
  if(crossSearch){
   const noAbilities=/\bwith no abilities$/i.test(crossSearch[2]);
   const spec=cardSpec(crossSearch[2].replace(/ with no abilities$/i,''));
   if(spec)return {target:null,effects:[{t:'search',n:1,cardSpec:spec,noAbilities,pickZones:true,optionalZones:!!crossSearch[1],reveal:!!crossSearch[3],
    to:/hand$/i.test(crossSearch[4])?'hand':'field'}]};
  }
  const variableSearch=/^Search your library and\/or graveyard for an? (.+?) with mana value (?:X|9999) or less and put it onto the battlefield with (?:X|9999) additional \+1\/\+1 counters on it\. If (?:X|9999) is (\d+) or greater, it gains haste until end of turn\. If you search your library this way, shuffle\.?$/i.exec(text);
  if(variableSearch){
   const spec=cardSpec(variableSearch[1]);
   if(spec)return {target:null,effects:[{t:'search',n:1,cardSpec:spec,pickZones:true,to:'field',maxMV:XMARK,entryWithX:true,hasteThreshold:Number(variableSearch[2])}]};
  }
  const alternateSearch=/^Search your library for an? (.+?), reveal it, (?:and )?put it into your hand\. If CARDNAME was cast from a graveyard, put that card onto the battlefield instead\. Then shuffle\.?$/i.exec(text);
  if(alternateSearch){
   const spec=cardSpec(alternateSearch[1]);if(spec)return {target:null,effects:[{t:'search',n:1,cardSpec:spec,to:'hand',toIfFromGrave:'field',reveal:true}]};
  }
  const destinationSearch=/^Search your library for an? (.+?), reveal it, put it into your hand or graveyard, then shuffle\.?$/i.exec(text);
  if(destinationSearch){
   const spec=cardSpec(destinationSearch[1]);if(spec)return {target:null,effects:[{t:'search',n:1,cardSpec:spec,to:'handOrGraveyard',reveal:true}]};
  }
  const missedSearch=/^(You may search your library for .+? then shuffle)\. If you don['’]t put a card into your hand this way, (.+)$/i.exec(text);
  if(missedSearch){
   const search=effect(missedSearch[1]),fallback=effects(missedSearch[2]);
   if(search?.e.t==='search'&&search.e.to==='hand'&&fallback&&!fallback.target)
    return {target:null,effects:[{...search.e,onMiss:fallback.effects}]};
  }
  const routedSearch=/^(You may )?search your library for (an? .+? card) and reveal it\. Put it onto the battlefield( tapped)? if (it['’]s a land card|its mana value is \d+ or less)\. Otherwise, put it into your hand\. (?:Then shuffle|If you search your library this way, shuffle)\.?$/i.exec(text);
  if(routedSearch){
   const spec=cardSpec(routedSearch[2].replace(/^an? /i,'')),max=/\d+/.exec(routedSearch[4]);
   if(spec)return {target:null,effects:[{t:'search',n:1,cardSpec:spec,to:'routed',tapped:!!routedSearch[3],
    route:max?{mv:Number(max[0])}:{land:true},may:!!routedSearch[1]}]};
  }
  const prepareMount=/^Choose up to one target (Mount or Vehicle you control)\. Until end of turn, that permanent becomes saddled if it['’]s a Mount and becomes an artifact creature if it['’]s a Vehicle\.?$/i.exec(text);
  if(prepareMount)return {target:['?'+permanentTarget(prepareMount[1])],effects:[{t:'mountVehicle',mount:true,vehicle:true,slot:0}]};
  const countedPump=/^(Until end of turn, )?(target .+?|another target .+?|CARDNAME|creatures you control) gains? (.+?) and gets? ([+-](?:X|\d+))\/([+-](?:X|\d+))( until end of turn)?, where X is (?:the number of )?([^.]+?)\.?(?: (Draw (?:a|\w+) cards?\.))?$/i.exec(text);
  if(countedPump){
   const [,duration,recipient,keywords,power,toughness,end,amount,tail]=countedPump,
    kw=kwList(keywords),self=recipient==='CARDNAME',team=/^creatures you control$/i.test(recipient),
    target=self||team?null:permanentTarget(recipient.replace(/\btarget /i,'')),countSpecValue=countSpec(amount),
    rest=tail&&effects(tail);
   if((duration||end)&&kw&&(self||target||team)&&countSpecValue&&(!tail||rest&&!rest.target)){
    const stat=value=>Number(value.replace(/X/i,String(COUNT)));
    return {target,effects:[{t:team?'pumpAll':'pump',...(team?{who:'mine'}:{self}),kw,p:stat(power),q:stat(toughness),countSpec:countSpecValue},...(rest?.effects||[])]};
   }
  }
  const strike=/^(?:(Tap )(one or two) target (untapped creatures you control)\. They |(One or two|Up to two) target (creatures you control) (?:each get ([+-]\d+)\/([+-]\d+) until end of turn\. They )?)each deal damage equal to their power to target (creature(?: or planeswalker)?(?: an opponent controls| you don['’]t control)?)\.?$/i.exec(text);
  if(strike){
   const tap=!!strike[1],optional=/^up to/i.test(strike[4]||''),from=permanentTarget(tap?'untapped creature you control':'creature you control'),to=permanentTarget(strike[8]);
   if(to)return {target:[(optional?'?':'')+from,'?'+from,to],effects:[{t:'powerStrike',fromSlots:true,tap,p:Number(strike[6]||0),q:Number(strike[7]||0)}]};
  }
  const sweep=/^(?:Choose target creature you control\. It deals|Target creature you control deals) damage equal to its power to each other creature\.(?: (.+))?$/i.exec(text);
  if(sweep){
   const rest=sweep[1]?effects(sweep[1]):{effects:[]};
   if(rest&&!rest.target)return {target:'creature-own',effects:[{t:'powerStrike',sweep:true},...rest.effects]};
  }
  const searchCount=/^Search your library for up to X basic land cards, where X is (?:the number of )?([^.]+)\. (?:Reveal those cards, )?[Pp]ut (?:them|those cards) (into your hand|onto the battlefield tapped), then shuffle\.?$/i.exec(text);
  if(searchCount){
   const count=countSpec(searchCount[1]);
   if(count)return {target:null,effects:[{t:'search',n:COUNT,countSpec:count,to:searchCount[2].includes('hand')?'hand':'field',tapped:searchCount[2].includes('tapped')}]};
  }
  const countedFirst=/^(.+?), where X is (?:the number of )?([^.]+)\. (.+)$/i.exec(text);
  if(countedFirst&&/^(?:Then )?(?:draw|gain|scry|surveil|you have no maximum hand size)\b/i.test(countedFirst[3])){
   const first=effects(countedFirst[1]+', where X is '+countedFirst[2]),rest=effects(countedFirst[3].replace(/^Then /i,''));
   if(first&&rest&&!rest.target)return {...first,effects:[...first.effects,...rest.effects]};
  }
  const replacement=/^(.+?\.) (?:Void — |Descend \d+ — )?(.+?) instead if ([^.]+?)(?:\. (.+)|\.?)$/i.exec(text);
  if(replacement){
   const [,before,after,condition,tail]=replacement,test=readCondition(condition),base=test&&effects(before),rest=tail&&effects(tail);
   if(base?.effects.length===1&&typeof base.target==='string'){
    const first=base.effects[0],damage=/^(?:CARDNAME|it) deals (\d+) damage(?: to that (?:creature|permanent))?$/i.exec(after),
     pump=/^(?:it|that creature) gets ([+-]\d+)\/([+-]\d+) until end of turn$/i.exec(after),
     reanimate=/^return that card to the battlefield(?: tapped)?$/i.test(after)&&first.t==='regrow';
    const alternative=damage&&first.t==='damage'?{...first,n:Number(damage[1])}:pump&&first.t==='pump'?
     {...first,p:Number(pump[1]),q:Number(pump[2])}:reanimate?{...first,t:'reanimate',tapped:/tapped$/i.test(after)}:null;
    if(alternative&&(!tail||rest&&!rest.target))return {target:base.target,effects:[{t:'if',test,effects:[alternative],otherwise:[first]},...(rest?.effects||[])]};
   }
  }
  const markDeath=/^(.+?)\. If that (creature|permanent|planeswalker) would die this turn, exile it instead\.?$/i.exec(text);
  if(markDeath){
   const r=effects(markDeath[1]);
   if(typeof r?.target==='string'&&!r.target.startsWith('player')&&!r.target.startsWith('spell')&&
    r.effects.some(e=>['damage','pump','fight'].includes(e.t)))return {...r,effects:[{t:'exileOnDeath'},...r.effects]};
  }
  const markDeaths=/^(.+?)\. If a creature an opponent controls would die this turn, exile it instead\.?$/i.exec(text);
  if(markDeaths){
   const r=effects(markDeaths[1]);
   if(r&&!r.target)return {target:null,effects:[{t:'exileOpponentDeaths'},...r.effects]};
  }
  const threshold=/^(.+?), where X is (?:the number of )?(.+?)\. If X is (\d+) or (more|less), (.+)$/i.exec(text);
  if(threshold){
   const count=countSpec(threshold[2]),base=count&&effects(threshold[1].replace(/\bX\b/g,String(COUNT))),bonus=base&&effects(threshold[5]);
   if(bonus&&!bonus.target)return {target:base.target,effects:[{t:'countThreshold',count,n:Number(threshold[3]),
    max:threshold[4].toLowerCase()==='less',effects:base.effects,bonus:bonus.effects}]};
  }
  {
  const size=/^(.+?), where X is (?:the number of )?(.+?)\.?$/i.exec(text);
  const scale=size&&countSpec(size[2]);
  if(scale){
   const fx=effects(size[1].replace(/\bX\b/g,String(COUNT)));
   if(fx&&fx.effects.some(e=>countFields.some(k=>Math.abs(e[k])===COUNT)||Object.values(e.counters||{}).includes(COUNT)))
    return {...fx,effects:fx.effects.map(e=>({...e,countSpec:scale}))};
  }
  {const gift=/^Target player gains (\d+) life and draws (a card|two cards|three cards)\.?$/i.exec(text);
   if(gift)return {target:'player',effects:[{t:'targetDoes',effect:{t:'gain',n:Number(gift[1])}},{t:'targetDoes',effect:{t:'draw',n:gift[2]==='a card'?1:num(gift[2].split(' ')[0])}}]};}
  const measuredTarget=/^(?:(Discard your hand), then )?(?:target (player|opponent) (draws|mills|loses) (cards|life) equal to (.+?)|draw cards equal to the number of cards in target (opponent|player)['’]s hand)(?:\. (.+)|\.?)$/i.exec(text);
  if(measuredTarget){
   const [,discard,seat,verb,units,amount,drawSeat,tail]=measuredTarget;
   const spec=amount&&countSpec(amount.replace(/^the number of /i,'')),
    theirs=amount&&/^the number of (cards|creatures) (?:they control|in their hand)$/i.exec(amount);
   const count=spec||((drawSeat||theirs)?{measure:'target-player-count',what:drawSeat||theirs[1]==='cards'?'hand':'creatures'}:null);
   const rest=tail?effects(tail):{effects:[]};
   if(count&&rest&&!rest.target){
    const action=drawSeat?{t:'draw'}:verb.toLowerCase()==='loses'?{t:'drain',who:'target'}:verb.toLowerCase()==='mills'?{t:'mill'}:{t:'drawTarget'};
    return {target:(drawSeat||seat).toLowerCase(),effects:[...(discard?[{t:'discardHand'}]:[]),{...action,n:COUNT,countSpec:count},...rest.effects]};
   }
  }
  const tokenCount=/^Create a number of (tapped )?(Treasure|Food|Clue|Blood|Map) tokens equal to (.+?)\.?$/i.exec(text);
  if(tokenCount){
   const stat=/^(?:its|his|her) (power|toughness)$/i.exec(tokenCount[3]);
   const spec=stat?{measure:'source-stat',value:stat[1].toLowerCase()}:countSpec(tokenCount[3].replace(/^the number of /i,''));
   if(spec)return {target:null,effects:[{t:'artifactTokens',kind:cap(tokenCount[2].toLowerCase()),tapped:!!tokenCount[1],n:COUNT,countSpec:spec}]};
  }
  const measuredAction=/^((?:you )?(?:draw|mill) cards|you (?:gain|lose) life|each opponent loses life) equal to (?:the number of )?([^.]+?)(?:\. (.+)|\.?)$/i.exec(text);
  if(measuredAction){
   const selfStat=/^(?:its|his|her) (power|toughness)$/i.exec(measuredAction[2]);
   const spec=selfStat?{measure:'source-stat',value:selfStat[1].toLowerCase()}:countSpec(measuredAction[2]);
   const body=measuredAction[1].replace(/ (cards|life)$/i,' '+COUNT+' $1'),r=spec&&effect(body);
   const rest=measuredAction[3]?effects(measuredAction[3]):{effects:[]};
   if(r&&r.e.n===COUNT&&rest&&!rest.target)return {target:r.target,effects:[{...r.e,countSpec:spec},...rest.effects]};
  }
  const until=/^Reveal cards from the top of your library until you reveal (?:an? )?(.+?)\. (?:Put (?:that|the revealed) card (into your hand|onto the battlefield(?: tapped)?|into your graveyard)|Exile that card)\.(?: Then)? Put (?:the rest|the other cards) (into your graveyard|on the bottom of your library(?: in (?:a random|any) order)?)\.(?: (.+))?$/i.exec(text);
  if(until){
   const spec=cardSpec(until[1]),place=until[2]?.toLowerCase(),rest=until[4]?effects(until[4]):{effects:[]};
   if(spec&&rest&&!rest.target){
    const to=!place?'exile':/hand/.test(place)?'hand':/graveyard/.test(place)?'gy':/tapped/.test(place)?'tapped':'field';
    const order=until[3].toLowerCase(),bottom=/graveyard/.test(order)?'gy':/random/.test(order)?'random':/any order/.test(order)?'order':'bottom';
    if(!['field','tapped'].includes(to)||spec.alternatives?.every(a=>['creature','land'].includes(a.type)))
     return {target:null,effects:[{t:'topSelection',untilSpec:spec,spec,types:[],to,bottom,all:true,max:1,shown:true},...rest.effects]};
   }
  }
  const examine=/^(Look at|Reveal) the top card of your library\. If (?:it['’]s|that card is) an? (.+?), (you may )?put (?:it|that card) (into your hand|into your graveyard|onto the battlefield(?: tapped)?)(?:\. Otherwise, put (?:it|that card) (into your hand|into your graveyard|on the bottom of your library))?\.?$/i.exec(text);
  if(examine){
   const spec=cardSpec(examine[2]),place=examine[4].toLowerCase(),alternative=(examine[5]||'top').toLowerCase();
   const to=/hand/.test(place)?'hand':/graveyard/.test(place)?'gy':/tapped/.test(place)?'tapped':'field';
   if(spec&&(!['field','tapped'].includes(to)||spec.alternatives?.every(a=>['land','creature'].includes(a.type))))
    return {target:null,effects:[{t:'topSelection',n:1,max:1,to,spec,types:[],optional:!!examine[3],
     shown:/^reveal/i.test(examine[1]),bottom:/hand/.test(alternative)?'hand':/graveyard/.test(alternative)?'gy':alternative==='top'?'top':'bottom',
     keepOnDecline:true}]};
  }
  const eachToken=/^Create (a|an|one) (.+?) for each (.+?)\.?$/i.exec(text);
  if(eachToken){
   const count=countSpec(eachToken[3]),rule=count&&effect('Create '+COUNT+' '+eachToken[2]);
   if(rule&&['tokens','artifactTokens'].includes(rule.e.t))return {target:null,effects:[{...rule.e,countSpec:count}]};
  }
  const variableToken=/^Create a number of (.+?) equal to (?:the number of )?(.+?)\.?$/i.exec(text);
  if(variableToken){
   const spec=countSpec(variableToken[2]),r=spec&&effect('Create '+COUNT+' '+variableToken[1]);
   if(r&&['tokens','artifactTokens'].includes(r.e.t))return {target:null,effects:[{...r.e,countSpec:spec}]};
  }
  const removed=/^(.+?)\. (?:Then )?(?:(.+?) for each (?:creature|permanent|artifact|enchantment|land) (destroyed|exiled) this way|For each (?:creature|permanent|artifact|enchantment|land) (destroyed|exiled) this way, (.+?))\.?$/i.exec(text);
  if(removed){
   const before=effects(removed[1]),action=before?.effects.length===1&&before.effects[0],verb=(removed[3]||removed[4]).toLowerCase();
   const reward=effect(removed[2]||removed[5]);
   if(!before?.target&&action?.t==='mass'&&action.how===(verb==='destroyed'?'destroy':'exile')&&
    reward&&!reward.target&&['gain','lose','draw','millSelf','tokens','artifactTokens','drain'].includes(reward.e.t))
    return {target:null,effects:[{...action,perRemoved:reward.e}]};
  }
  const enterCounter=/^(.+?)\. If a creature enters this way, it enters with (?:an additional |an? )?(?:(one|two|three|\d+) )?(\+1\/\+1) counters? on it\.?$/i.exec(text);
  if(enterCounter){
   const r=effects(enterCounter[1]);
   if(r&&r.effects.length===1&&r.effects[0].t==='reanimate')
    return {...r,effects:[{...r.effects[0],creatureEntryCounters:{[enterCounter[3]]:enterCounter[2]?num(enterCounter[2]):1}}]};
  }
  const diesLater=/^(.+?)\. When that creature dies this turn, (.+)$/i.exec(text);
  if(diesLater){
   const before=effects(diesLater[1]),reward=effects(diesLater[2]);
   if(typeof before?.target==='string'&&before.effects.length===1&&['damage','pump','tap','freeze','counters','namedCounters'].includes(before.effects[0].t)&&
    before.target.startsWith('creature')&&reward){
    return {target:before.target,effects:[...before.effects,{t:'trackDeath',reward:{...reward,text:diesLater[2]}}]};
   }
  }
  const graveOffer=/^You may cast (up to one )?target (.+?) from (your graveyard|an opponent['’]s graveyard|a graveyard) without paying its mana cost\.(?: If (?:that spell|it) would be put into a graveyard(?: this turn)?, exile it instead\.)?$/i.exec(text.trim().endsWith('.')?text.trim():text.trim()+'.');
  if(graveOffer){
   const spec=cardSpec(graveOffer[2]),from=graveOffer[3].toLowerCase();
   if(spec){
    const target='gy-spec:'+JSON.stringify({spec,own:from.startsWith('your'),opp:from.startsWith('an opponent')});
    const cast={t:'offerGraveCast',exileInstead:/exile it instead/i.test(text)};
    return graveOffer[1]?{target:['?'+target],effects:[{...cast,slot:0}]}:{target,effects:[cast]};
   }
  }
  const ordered=/^For each (.+?), (create .+)$/i.exec(text);
  if(ordered){const r=effects(ordered[2].replace(/\.$/,'')+' for each '+ordered[1]);if(r)return r;}
  const measured=/^CARDNAME deals (?:damage to (.+?) equal to (.+?)|damage equal to (.+?) to (.+?))\.?$/i.exec(text);
  if(measured){
   const amount=(measured[2]||measured[3]).replace(/^the number of /i,'');
   const spec=countSpec(amount);
   const r=spec&&effect('CARDNAME deals '+COUNT+' damage to '+(measured[1]||measured[4]));
   if(r)return {target:r.target,effects:[{...r.e,countSpec:spec}]};
  }
  const each=/^(.+?) for each (.+?)\.?$/i.exec(text),spec=each&&countSpec(each[2]);
  if(spec){
   const r=effect(each[1]),action=r?.e;
   if(action?.t==='pump'||action?.t==='pumpAll'){
    return {target:r.optional&&r.target?['?'+r.target]:r.target,effects:[{...action,p:action.p*COUNT,q:action.q*COUNT,countSpec:spec,
     ...(r.optional&&r.target?{slot:0}:{})}]};
   }
   if(action?.t==='addMana'){
    const existing=effect(text);
    if(existing?.e.t==='addCount')return {target:null,effects:[existing.e]};
    return {target:null,effects:[{...action,n:(action.n??1)*COUNT,countSpec:spec}]};
   }
   if(action&&['draw','gain','drawTarget','mill','millSelf','discard','tokens','artifactTokens','counters','eachLose','drain','damage','damageGroup','millSeats'].includes(action.t))
    return {target:r.target,effects:[{...action,n:action.n*COUNT,countSpec:spec}]};
  }
  }
  const energyOffer=/^You may pay ((?:\{E\})+|\w+ \{E\})\. (If|When) you do, (.+)$/i.exec(text);
  if(energyOffer){
   const amount=energyAmount(energyOffer[1]),r=effects(energyOffer[3]),reflexive=energyOffer[2].toLowerCase()==='when';
   if(Number.isFinite(amount)&&r)return {target:reflexive?null:r.target,effects:[{t:'payOffer',cost:'',life:0,energy:amount,
    label:'Pay '+amount+' energy',reflexive,reward:{...r,text:energyOffer[3]}}]};
  }
  const energyUnless=/^(.+?) unless you pay ((?:\{E\})+|\w+ \{E\})\.?$/i.exec(text);
  if(energyUnless){
   const amount=energyAmount(energyUnless[2]),r=effects(energyUnless[1]);
   if(Number.isFinite(amount)&&r&&!r.target)return {target:null,effects:[{t:'payOffer',cost:'',life:0,energy:amount,
    label:'Pay '+amount+' energy',reward:{effects:[]},decline:r.effects}]};
  }
  const energyGain=/^(You draw (?:a|one|two|three|\d+) cards?), lose (\d+) life, and get ((?:\{E\})+|\w+ \{E\}) *\.?$/i.exec(text);
  if(energyGain){
   const r=effect(energyGain[1]),n=energyAmount(energyGain[3]);
   if(r&&Number.isFinite(n))return {target:null,effects:[r.e,{t:'lose',n:Number(energyGain[2])},{t:'playerCounter',key:'energy',n}]};
  }
  const recover=/^Mill (a|one|two|three|four|\d+) cards?, then you may return a creature card from your graveyard to your hand\.?$/i.exec(text);
  if(recover)return {target:null,effects:[{t:'millSelf',n:num(recover[1])},{t:'recoverCreature'}]};
  if(/^Look at the top two cards of your library\. Put one of them into your hand and the other on the bottom of your library\.?$/i.test(text))
   return {target:null,effects:[{t:'topSelection',n:2,max:1,types:[],to:'hand',bottom:'bottom'}]};
  const mark=/^(Create .+? creature tokens?) and suspect (?:it|them)\.?(?: (.+))?$/i.exec(text);
  if(mark){
   const token=effect(mark[1]),rest=mark[2]?effects(mark[2]):{effects:[]};
   if(token?.e.t==='tokens'&&rest&&!rest.target)return {target:null,effects:[{...token.e,suspected:true},...rest.effects]};
  }
  if(/^Choose up to one target creature\. If it['’]s suspected, exile it\. Otherwise, suspect it\.?$/i.test(text))
   return {target:['?creature'],effects:[{t:'suspectOrExile',slot:0}]};
  if(/^Put four \+1\/\+1 counters on target noncreature artifact\. It becomes a 0\/0 Bird creature with flying in addition to its other types\.?$/i.test(text))
   return {target:permanentTarget('noncreature artifact'),effects:[{t:'animateArtifacts',subtype:'Bird',kw:['flying']}]};
  const animate=/^(Target|Each) noncreature artifact you control becomes a 0\/0 artifact creature\. Put four \+1\/\+1 counters on each artifact that became a creature this way\.?$/i.exec(text);
  if(animate){
   const all=animate[1].toLowerCase()==='each';
   return {target:all?null:permanentTarget('noncreature artifact you control'),effects:[{t:'animateArtifacts',all}]};
  }
  const artifactMask=/^Until end of turn, target artifact or creature becomes an? (?:(\w+) )?artifact creature with base power and toughness (\d+)\/(\d+)( in addition to its other types)?(?: and gains ([a-z ,]+?))?\.?(?: (.+))?$/i.exec(text);
  if(artifactMask){
   const [,type,power,toughness,additive,keywords,tail]=artifactMask,kw=keywords?kwList(keywords):[],rest=tail&&effects(tail);
   if((!type||additive)&&kw&&(!tail||rest&&!rest.target))return {target:'perm:artifact,creature',
    effects:[{t:'maskArtifact',p:Number(power),q:Number(toughness),kw,type},...(rest?.effects||[])]};
  }
  const gainsType=/^Until end of turn, target (.+?) becomes an? ([A-Z][\w-]+) in addition to its other types and gains (.+?)\.?$/i.exec(text);
  if(gainsType){
   const target=permanentTarget(gainsType[1]),type=gainsType[2],kw=kwList(gainsType[3]);
   if(target&&kw)return {target,effects:[{t:'addTemporarySubtype',type,kw}]};
  }
  const scale=/^Until end of turn, (target|each) creature you control becomes a green Wurm with base power and toughness 6\/4\.?$/i.exec(text);
  if(scale){
   const all=scale[1].toLowerCase()==='each';
   return {target:all?null:'creature-own',effects:[{t:'scaleUp',all}]};
  }
  const doubleTarget=/^Put a \+1\/\+1 counter on (target creature(?: you control)?), then double the number of \+1\/\+1 counters on that creature\.?$/i.exec(text);
  if(doubleTarget)return {target:permanentTarget(doubleTarget[1].replace(/^target /i,'')),effects:[{t:'counterThenDouble'}]};
  const surge=/^Put a \+1\/\+1 counter on (target|each) creature you control, then double the number of \+1\/\+1 counters on each creature that had a \+1\/\+1 counter put on it this way\.?$/i.exec(text);
  if(surge){
   const all=surge[1].toLowerCase()==='each';
   return {target:all?null:'creature-own',effects:[{t:'counterThenDouble',all}]};
  }
  text=text.replace(/[“”]/g,'"');
  const aid=/^Support (\d+)\.?$/i.exec(text);
  if(aid){
   const n=Number(aid[1]),target='?'+permanentTarget('other creature');
   if(n>0&&n<=20)return {target:Array(n).fill(target),effects:Array.from({length:n},(_,slot)=>({t:'counters',n:1,slot}))};
  }
  const flashback=/^(Target instant or sorcery card|Target sorcery card|Each instant and sorcery card) in your graveyard gains flashback until end of turn\. (?:The|Its) flashback cost is equal to (?:its|that card['’]s) mana cost\.?$/i.exec(text);
  if(flashback){
   const all=/^each/i.test(flashback[1]);
   return {target:all?null:/^target sorcery/i.test(flashback[1])?'gy-own-sorcery':'gy-own-spell',effects:[{t:'grantFlashback',all}]};
  }
  const targetFirst=/^Choose (up to one )?(?:other )?target (.+?)\. (.+)$/i.exec(text);
  if(targetFirst){
   const target=permanentTarget((/^Choose (?:up to one )?other /i.test(text)?'other ':'')+targetFirst[2]);
   const noun=/\b(creature|artifact|enchantment|land|permanent)\b/i.exec(targetFirst[2])?.[1]||'permanent';
   const clauses=targetFirst[3].split(/(?<=\.) +/).map(line=>{
    const action=line.trim();
    if(/^it (?:gets|gains|can['’]t) |^that (?:creature|artifact|enchantment|land|permanent) (?:gets|gains|can['’]t) /i.test(action)){
     const r=effect(action.replace(/^(?:it|that \w+) /i,'Target '+noun+' '));
     return r?.target&&r.e;
    }
    const a=effect(action);
    return a&&!a.target&&a.e.ref&&!a.e.self?a.e:null;
   });
   if(target&&clauses.length&&clauses.every(Boolean))return targetFirst[1]?
    {target:['?'+target],effects:clauses.map(e=>({...e,self:false,slot:0}))}:{target,effects:clauses.map(e=>({...e,self:false}))};
  }
  const chooseToLibrary=/^Choose (up to one )?target (spell or permanent that['’]s red or green|creature spell or planeswalker spell)\. Its owner puts it on their choice of the top or bottom of their library\.?$/i.exec(text);
  if(chooseToLibrary)return {target:chooseToLibrary[2].toLowerCase().startsWith('creature')?'spell-of:creature,planeswalker':
   'either:spell-color:R|spell-color:G|perm-color:R|perm-color:G',optional:!!chooseToLibrary[1],effects:[{t:'libraryChoice'}]};
  if(/^Counter target noncreature spell\. If that spell is countered this way, exile it instead of putting it into its owner['’]s graveyard\.?$/i.test(text))
   return {target:'spell-noncreature',effects:[{t:'counter',exile:true}]};
  const upToLands=/^Untap up to (one|two|three) (?:target )?lands? you control\.?$/i.exec(text);
  if(upToLands){
   const n=num(upToLands[1]);
   return {target:Array(n).fill('?perm-own:land'),effects:Array.from({length:n},(_,slot)=>({t:'untapTarget',slot}))};
  }
  const alliedDamage=/^Choose target creature (?:you don['’]t control|an opponent controls)\. Each creature you control deals (\d+) damage to that creature\.?$/i.exec(text);
  if(alliedDamage)return {target:'creature-opp',effects:[{t:'alliesDealDamage',n:Number(alliedDamage[1])}]};
  if(/^reveal the top card of your library and put that card into your hand\. each opponent loses life equal to that card['’]s mana value$/i.test(text.trim().replace(/\.$/,'')))return {target:null,effects:[{t:'revealDrain'}]};
  const delayedBlink=/^(You may )?Exile (up to one |up to two |two )?(other )?target (.+?)( if it attacked or blocked this turn)?\. Return (?:it|them|that card|those cards) to the battlefield (tapped )?under (?:its|their) owner['’]s? control(?: with (a|one|two|\d+) \+1\/\+1 counters? on (?:it|them))? at the beginning of the next end step\.(?: (.+))?$/i.exec(text);
  if(delayedBlink){
   const [,may,amount,other,noun,combat,tapped,grant,tail]=delayedBlink;
   const kind=permanentTarget((other||'')+noun.replace(/\b(creatures|permanents|artifacts|enchantments|lands|planeswalkers)\b/gi,w=>w.slice(0,-1)));
   const rest=tail?effects(tail):{effects:[]};
   if(kind&&rest&&!rest.target){
    const n=/two/i.test(amount||'')?2:1,optional=/up to/i.test(amount||'');
    const e={t:'blink',delayed:true,tapped:!!tapped,combat:!!combat,counters:grant?num(grant):0,
     ...(may?{choose:true,label:'Exile the selected card'}:{})};
    return {target:n===1&&!optional?kind:Array(n).fill((optional?'?':'')+kind),
     effects:[...Array.from({length:n},(_,slot)=>n===1&&!optional?e:{...e,slot}),...rest.effects]};
   }
  }
  const borrowed=/^(Return|Put) target (.+?) from (your graveyard|an opponent['’]s graveyard|a graveyard) (?:onto|to) the battlefield(?: under (your|its owner['’]s) control)?\.? ?(It gains haste\. )?At the beginning of (your|the) next end step, (exile it|sacrifice it|return it to its owner['’]s hand)\.?$/i.exec(text);
  if(borrowed){
   const spec=cardSpec(borrowed[2]),who=borrowed[3].toLowerCase(),verb=borrowed[7].toLowerCase();
   if(spec)return {target:'gy-spec:'+JSON.stringify({spec,own:who.startsWith('your'),opp:who.startsWith('an opponent')}),
    effects:[{t:'reanimate',owner:/owner/i.test(borrowed[4]||''),haste:!!borrowed[5],
     departure:{selfEnd:borrowed[6].toLowerCase()==='your',zone:verb.startsWith('exile')?'exile':verb.startsWith('sacrifice')?'graveyard':'hand'}}]};
  }
  const blink=/^Exile (up to one )?(other )?target (.+?)(?:, then |\. Then )return (?:it|that card) to the battlefield (tapped )?under its owner['’]s control\.?$/i.exec(text);
  if(blink){
   const target=permanentTarget((blink[2]||'')+blink[3]);
   if(target)return {target:blink[1]?['?'+target]:target,effects:[{t:'blink',tapped:!!blink[4],...(blink[1]?{slot:0}:{})}]};
  }
  if(/^Choose artifact or enchantment\. Destroy all permanents of the chosen type\.?$/i.test(text))return {target:null,effects:[{t:'typeChoice'}]};
  if(/^Choose an artifact or creature you control\. Create a token that['’]s a copy of it\.?$/i.test(text))
   return {target:null,effects:[{t:'boardChoice',types:['artifact','creature'],reward:[{t:'copyPermanent',n:1}]}]};
  if(/^Put a \+1\/\+1 counter on a creature you control\. It gains vigilance and trample until end of turn\.?$/i.test(text))
   return {target:null,effects:[{t:'boardChoice',types:['creature'],reward:[{t:'counters',n:1},{t:'pump',p:0,q:0,kw:['vigilance','trample']}]}]};
  const lastingCast=/^Until the end of your next turn, whenever you cast a spell, (.+)$/i.exec(text);
  if(lastingCast){
   const r=effects(lastingCast[1]);
   if(r)return {target:null,effects:[{t:'castUntil',r:{...r,text:lastingCast[1]}}]};
  }
  const hand=/^Target (opponent|player) reveals their hand\. You (choose|may choose) (?:a|an) (.+? card) from it(?:\. (?:If you do, )?(?:That player discards (?:that card|it)|They discard (?:that card|it)|Exile that card)| and exile that card)\./i.exec(text);
  if(hand){
   const spec=cardSpec(hand[3].replace(/^noncreature, nonland /i,'noncreature nonland '));
   const tail=text.slice(hand[0].length).trim(),exile=/exile that card/i.test(hand[0]);
   const linked=exile&&/^If the card['’]s mana value is (\d+) or less, (.+)$/i.exec(tail);
   const rest=tail&&effects(linked?linked[2]:tail),target=hand[1].toLowerCase();
   if(spec&&(!tail||rest&&(!rest.target||!linked&&typeof rest.target==='string'&&rest.effects.length===1))){
    const pick={t:'revealHand',spec,optional:/may/i.test(hand[2]),exile,...(linked?{linkedMax:Number(linked[1]),linkedEffects:rest.effects}:{})};
    if(rest?.target)return {target:[target,rest.target],effects:[{...pick,slot:0},...rest.effects.map(e=>({...e,slot:1}))]};
    return {target,effects:[pick,...(linked?[]:rest?.effects||[])]};
   }
  }
  text=String(text).replace(/\byou may draw (a|one|two) cards?\. If you do, discard (a|one|two) cards?/gi,'draw $1 card. Discard $2 card');
  text=text.replace(/\b([Ee])xile the top (card|two cards|three cards) of your library\. (?:Until the end of your next turn, you may play (?:it|them|that card|those cards)|You may play (?:it|them|that card|those cards) until the end of your next turn)/g,'$1xile the top $2 of your library to play until your next turn ends')
   .replace(/\b([Ee])xile the top (card|two cards|three cards) of your library\. (?:Until end of turn, you may play (?:that card|those cards|it|them)|You may play (?:that card|those cards|it|them) this turn)\./g,'$1xile the top $2 of your library to play this turn.');
  text=text.replace(/\b(CARDNAME deals \d+ damage to any target) and (\d+ damage to each creature)\b/g,'$1. CARDNAME deals $2');
  text=text.replace(/\bLook at the top (two|three|four) cards of your library, then put them back in any order\.( You may shuffle\.)?/g,(a,n,sh)=>'Arrange the top '+n+' cards of your library'+(sh?' or shuffle':'')+'.');
  {const m=/^(.+?)\.? This ability triggers only once each turn\.?$/.exec(String(text));if(m){const r=effects(m[1]);if(!r)return null;let h=0;for(const ch of m[1])h=(h*31+ch.charCodeAt(0))%1000003;return {...r,effects:[{t:'once',k:h},...r.effects]};}}
  {const m=/^(.+?)\.? This ability triggers only once\.?$/.exec(String(text));if(m){const r=effects(m[1]);if(!r)return null;let h=0;for(const ch of m[1])h=(h*31+ch.charCodeAt(0))%1000003;return {...r,effects:[{t:'once',k:h,ever:true},...r.effects]};}}
  if(/\bit['’]s still a land\.?$/i.test(text)){
   const converted=effect(text);if(converted?.e.t==='animateLand')return {target:null,effects:[converted.e]};
  }
  if(/^Choose a color\. Add one mana of that color for each different power among creatures you control\.?$/i.test(text))
   return {target:null,effects:[{t:'addCount',distinctPower:true}]};
  if(/^Choose a color\. Add an amount of mana of that color equal to your devotion to that color\.?$/i.test(text))return {target:null,effects:[{t:'addCount',devotion:true}]};
  const cloakTop=/^Look at the top (two|three|four|five|\d+) cards of your library, cloak (one|two|three|\d+) of them, and put the rest on the bottom of your library in a random order\.?$/i.exec(text);
  if(cloakTop)return {target:null,effects:[{t:'topSelection',to:'cloak',n:num(cloakTop[1]),max:num(cloakTop[2]),types:[],bottom:'random'}]};
  const chooseField=/^Look at the top (card|\w+ cards?) of your library\. (?:You may reveal an? (.+?) from among them\. )?(?:If that card has mana value (\d+) or less, you may put it onto the battlefield and it gains haste until end of turn|You may put it onto the battlefield if it['’]s your turn|If it['’]s a land card, you may put it onto the battlefield( tapped)?)\. If you (?:didn['’]t|don['’]t) put (?:it|the (?:(?:revealed|top) )?card) onto the battlefield(?: this way)?, put it into your hand\.(?: (Put the rest on the bottom of your library in a random order)\.)?$/i.exec(text);
  if(chooseField){
   const single=chooseField[1].toLowerCase()==='card',n=single?1:num(chooseField[1].split(' ')[0]),spec=chooseField[2]&&cardSpec(chooseField[2]);
   if(n&&(single||spec))return {target:null,effects:[{t:'topSelection',n,max:1,types:[],spec,optional:!single,reveal:!single,all:single,
    to:'hand',bottom:chooseField[5]?'random':'top',fieldChoice:single?{land:true,tapped:!!chooseField[4]}:
     chooseField[3]?{maxMV:Number(chooseField[3]),haste:true}:{ownTurn:true}}]};
  }
  const plotTop=/^Look at the top (two|three|four|\d+) cards of your library\. You may exile a nonland card from among them\. If you do, it becomes plotted\. Put the rest into your hand\.?$/i.exec(text);
  if(plotTop)return {target:null,effects:[{t:'topSelection',n:num(plotTop[1]),max:1,types:[],spec:cardSpec('nonland card'),to:'plot',bottom:'hand',optional:true}]};
  const optionalTop=/^Look at the top card of your library\. If it['’]s an? (.+?) card, you may reveal it and put it into your hand\. If you don['’]t put (?:it|the card) into your hand, you may put it (into your graveyard|on the bottom of your library)\.?$/i.exec(text);
  if(optionalTop){
   const spec=cardSpec(optionalTop[1]+' card');
   if(spec)return {target:null,effects:[{t:'topSelection',n:1,max:1,to:'hand',bottom:'top',optional:true,reveal:true,types:[],spec,
    onEmptyMove:optionalTop[2].toLowerCase().startsWith('into')?'gy':'bottom'}]};
  }
  const lifeTop=/^(?:Infusion — )?(Look at the top .+?\. You may reveal .+? and put it into your hand\.) If you gained life this turn, you may instead reveal (two|three) (.+?) from among them and put them into your hand\. (Put the rest .+)$/i.exec(text);
  if(lifeTop){
   const rule=readTopSelection(lifeTop[1]+' '+lifeTop[4]),look=lifeTop[1].split('. ')[0];
   const boosted=readTopSelection(look+'. You may reveal '+lifeTop[2]+' '+lifeTop[3]+' from among them and put them into your hand. '+lifeTop[4]);
   if(rule&&boosted&&!rule.tail&&!boosted.tail)return {target:null,effects:[{...rule.e,afterLife:boosted.e}]};
  }
  const top=readTopSelection(text);
  if(top){
   const rest=top.tail?effects(top.tail):null;
   if(!top.tail||rest)return {target:rest?.target||null,effects:[top.e,...(rest?.effects||[])]};
   const miss=/^If you didn['’]t put a card into your hand this way, (.+)$/i.exec(top.tail);
   const onEmpty=miss&&effects(miss[1]);
   if(top.e.to==='hand'&&onEmpty&&!onEmpty.target)return {target:null,effects:[{...top.e,onEmpty:onEmpty.effects}]};
  }
  if(/^Reveal the top card of your library and put (?:that card|it) into your hand\. You lose life equal to its mana value\.?$/i.test(text))return {target:null,effects:[{t:'revealDraw',lose:true}]};
  const graveToken=/^Exile target creature card(?: with mana value (\d+) or less)? from your graveyard\. Create a token that['’]s a copy of it(, except .+?)?(?:\. That token gains (haste)\. Sacrifice it at the beginning of the next end step)?\.?$/i.exec(text);
  const linkedToken=/^Create a token that['’]s a copy of a card exiled with (?:this Saga|CARDNAME)(, except .+?)?\.?$/i.exec(text);
  if(graveToken||linkedToken){
   const exception=(graveToken?.[2]||linkedToken?.[1]||'').replace(/\.$/,'');
   const rule=effect("Create a token that's a copy of target creature"+exception);
   if(rule?.e.t==='copyPermanent'){
    const bound=graveToken?.[1],haste=graveToken?.[3];
    return {target:graveToken?'gy-own-creature'+(bound?':mv<='+bound:''):null,
     effects:[{...rule.e,exileCopy:!!graveToken,linkedCopy:!!linkedToken,
      ...(haste?{granted:haste.toLowerCase(),expires:'graveyard'}:{})}]};
   }
  }
  const counterCopy=/^(Create a token that['’]s a copy of .+?)\. Put (one|two|three|four|five|six|\d+) \+1\/\+1 counters on it\.?$/i.exec(text);
  if(counterCopy){
   const r=effect(counterCopy[1]);
   if(r?.e.t==='copyPermanent')return {target:r.target,effects:[{...r.e,afterCounters:num(counterCopy[2])}]};
  }
  const expiringCopy=/^(Create a (?:tapped )?token that['’]s a copy of .+?)\.(?: (?:It|That token) gains (haste)(?: until end of turn)?\.)? (Sacrifice (?:it|that token)|Exile (?:it|that token)) at the beginning of the next end step\.?$/i.exec(text);
  if(expiringCopy){
   const r=effect(expiringCopy[1]);
   if(r?.e.t==='copyPermanent')return {target:r.target,effects:[{...r.e,granted:expiringCopy[2]?.toLowerCase(),expires:/^exile/i.test(expiringCopy[3])?'exile':'graveyard'}]};
  }
  const grantedCopy=/^(Create a (?:tapped )?token that['’]s a copy of .+?)\. (?:It|That token) gains (haste|flying)\.?$/i.exec(text);
  if(grantedCopy){
   const r=effect(grantedCopy[1]);
   if(r?.e.t==='copyPermanent')return {target:r.target,effects:[{...r.e,granted:grantedCopy[2].toLowerCase()}]};
  }
  const multiple=multiEffect(text);
  if(multiple)return multiple;
  const afterMulti=/^([^.]+)\. (.+)$/.exec(text);
  if(afterMulti){
   const first=multiEffect(afterMulti[1]);
   const rest=first&&effects(afterMulti[2]);
   if(rest&&!rest.target)return {target:first.target,effects:[...first.effects,...rest.effects]};
  }
  const exileDamage=/^(CARDNAME deals \d+ damage to .+?)\. If a creature dealt damage this way would die this turn, exile it instead\.?$/i.exec(text);
  if(exileDamage){
   const r=effect(exileDamage[1]);
   if(r?.e.t==='damage')return {target:r.target,effects:[{...r.e,exileIfDies:true,requiresDamage:true,exileCreatureOnly:true}]};
  }
  const extra=/^((?:Take|Target player takes) (?:an|two|three|\d+) extra turns? after this one)\. (Skip the untap step of that turn|Exile CARDNAME|Shuffle CARDNAME into its owner['’]s library)\.?$/i.exec(text);
  if(extra){
   const r=effect(extra[1]),tail=extra[2].toLowerCase();
   return {target:r.target,effects:[{...r.e,skipUntap:tail.startsWith('skip'),
    ...(tail.startsWith('exile')?{spellZone:'exile'}:tail.startsWith('shuffle')?{spellZone:'library'}:{})}]};
  }
  if(/^Distribute two \+1\/\+1 counters among one or two target creatures you control\.?$/i.test(text))
   return {target:['creature-own','?creature-own'],effects:[{t:'distributeTwo'}]};
  const nextCopy=/^(?:(.+?)\. )?When you (?:next cast an instant or sorcery spell|cast your next instant or sorcery spell)(?: with mana value (\d+) or less)? this turn, copy (?:that spell|it)(?: (twice|\d+ times))?\. You may choose new targets for the cop(?:y|ies)\.?$/i.exec(text);
  if(nextCopy){
   const before=nextCopy[1]?effects(nextCopy[1]):{effects:[]};
   if(before)return {...before,effects:[...before.effects,{t:'copyNextSpell',spellKind:'instant-sorcery',
    max:nextCopy[2]==null?null:Number(nextCopy[2]),n:nextCopy[3]?.toLowerCase()==='twice'?2:parseInt(nextCopy[3]||'1',10)}]};
  }
  if(/^Copy the next spell you cast this turn when you cast it\. You may choose new targets for the copy\.?$/i.test(text))
   return {target:null,effects:[{t:'copyNextSpell',spellKind:'any',n:1}]};
  const temporaryReturn=/^(.+?)\. It gains haste\. Sacrifice it at the beginning of the next end step\.?$/i.exec(text);
  if(temporaryReturn){
   const r=effects(temporaryReturn[1]);
   if(r?.effects.length===1&&r.effects[0].t==='reanimate')return {...r,effects:[{...r.effects[0],hasteAndSacrifice:true}]};
  }
  const spawn=/^Create (a|one|two|three|\d+) (\d+)\/(\d+) colorless Eldrazi (Spawn|Scion) creature tokens?\. (?:It has|They have) "Sacrifice this (?:token|creature): Add \{C\}\."(?: (.+))?$/i.exec(text);
  if(spawn){
   const rest=spawn[5]?effects(spawn[5]):{effects:[]};
   if(rest&&!rest.target)return {target:null,effects:[{t:'tokens',n:num(spawn[1]),p:Number(spawn[2]),q:Number(spawn[3]),name:'Eldrazi '+spawn[4],kw:[],oracle:'Sacrifice this creature: Add {C}.'},...rest.effects]};
  }
  const colorTap=/^(.+?)\. (Tap|Untap) that creature\.(?: (.+))?$/i.exec(text);
  if(colorTap){
   const r=effect(colorTap[1]),tail=colorTap[3]?effects(colorTap[3]):{effects:[]};
   if(r?.e.t==='colorChange'&&r.target==='creature'&&tail&&!tail.target)
    return {target:r.target,effects:[r.e,{t:colorTap[2].toLowerCase()==='tap'?'tap':'untapTarget'},...tail.effects]};
  }
  const splitPump=/^(Target creature gets [+-]\d+\/[+-]\d+ until end of turn)\. Another (target creature gets [+-]\d+\/[+-]\d+ until end of turn)\.?$/i.exec(text);
  if(splitPump)return {target:['creature','creature'],effects:splitPump.slice(1).map((line,slot)=>({...effect(line).e,slot}))};
  const discardDraw=/^(?:(You may) discard|Discard|(Target player|Each player|Each opponent|That player) discards?) (up to )?(all the|a|one|two|three|four|five|\d+) (.*?cards?)(?: in (?:your|their) hand)?[.,] (?:then |if you do, )?(?:you draw|draw|(?:they|that player|each player|each opponent) draws?) that many cards\.?$/i.exec(text);
  if(discardDraw){
   const [,may,actor,upTo,amount,description]=discardDraw,who=actor?.toLowerCase(),spec=cardSpec(description.trim());
   if(spec)return {target:who==='target player'?'player':null,effects:[{t:'discard',
    who:who==='target player'?'target':who==='each player'?'all':who==='each opponent'?'opponents':who==='that player'?'that':'self',
    n:amount.toLowerCase()==='all the'?null:num(amount),optional:!!(may||upTo),spec,drawDiscarded:true}]};
  }
  const discardAlternative=/^Each opponent discards (two|three|\d+) cards? unless they discard (?:a|one) (.+?) card\.?$/i.exec(text);
  if(discardAlternative){
   const spec=cardSpec(discardAlternative[2]+' card'),n=num(discardAlternative[1]);
   if(spec&&n>1)return {target:null,effects:[{t:'discard',who:'opponents',n,alternative:spec,alternativeLabel:discardAlternative[2]}]};
  }
  const ordinal=/^(.+?) if this is the first time this ability has resolved this turn\.(?: If it['’]s the second time, ([^.]+)\.)?(?: If it['’]s the third time, ([^.]+)\.)?$/i.exec(text);
  if(ordinal){
   const steps=ordinal.slice(1).map(rule=>rule?effects(rule):{effects:[]});
   if(steps.every(rule=>rule&&!rule.target))return {target:null,effects:[{t:'resolutionOrdinal',steps:steps.map(rule=>rule.effects)}]};
  }
  if(/^Search your library for a Room card that doesn['’]t have the same name as a Room you control, reveal it, put it into your hand, then shuffle\.?$/i.test(text))
   return {target:null,effects:[{t:'search',n:1,to:'hand',roomNew:true}]};
  const roomWin=/^(.+?)\. You win the game if there are (\w+) or more different names among unlocked doors of Rooms you control\.?$/i.exec(text);
  if(roomWin){
   const r=effects(roomWin[1]),n=num(roomWin[2]);
   if(r&&n>0)return {...r,effects:[...r.effects,{t:'winRooms',n}]};
  }
  if(/^Exile cards from the top of your library until you exile a nonland card\. You may cast that card this turn\.?$/i.test(text))
   return {target:null,effects:[{t:'exileUntilNonland'}]};
  const namedSearch=/^Search your library for (?:a|an) card named (.+?), reveal it, put it into your hand, then shuffle\.?$/i.exec(text);
  if(namedSearch&&!/\bCARDNAME\b/.test(namedSearch[1])){
   const names=namedSearch[1].split(/ or /);
   return {target:null,effects:[{t:'search',n:1,cardNames:names,to:'hand'}]};
  }
  const keepTop=/^Look at the top (two|three|four|five|six|\d+) cards of your library[.,] (?:then )?put (up to )?(a|one|two|three|four|\d+) (?:of them|of those cards) back on top of your library in any order and the rest into your graveyard\.?$/i.exec(text);
  if(keepTop)return {target:null,effects:[{t:'topSelection',n:num(keepTop[1]),optional:!!keepTop[2],max:num(keepTop[3]),types:[],to:'top',bottom:'gy'}]};
  const discardReward=/^Discard (a|one|two|three|four|five|\d+) cards?(?:[.,] (?:then )?(Draw (?:a|one|two|three|four|five|\d+) cards?))?\. For each (.+?card) discarded this way, (.+)$/i.exec(text);
  if(discardReward){
   const [,amount,drawLine,description,reward]=discardReward,spec=cardSpec(description);
   const after=drawLine?effects(drawLine):{effects:[]},result=effects(reward);
   if(spec&&after&&!after.target&&result&&!result.target)
    return {target:null,effects:[{t:'discard',n:num(amount),who:'self',afterDiscard:after.effects,discardReward:{spec,effects:result.effects}}]};
  }
  const discardShort=/^Each opponent discards (?:a|one) card\. For each opponent who can['’]t, you draw a card\.?$/i.exec(text);
  if(discardShort)return {target:null,effects:[{t:'discard',n:1,who:'opponents',drawShort:true}]};
  const playerLoot=/^Target player draws (one|two|three|four|\d+) cards?, then discards (a|one|two|three|four|\d+) cards?\.?$/i.exec(text);
  if(playerLoot)return {target:'player',effects:[{t:'drawTarget',n:num(playerLoot[1])},{t:'discard',n:num(playerLoot[2]),who:'target'}]};
  const drawWater=/^Draw (a|two|three|\d+) cards?\. Then discard a card unless you waterbend \{(\d+)\}\.?$/i.exec(text);
  if(drawWater){
   const [,drawN,fee]=drawWater;
   return {target:null,effects:[{t:'draw',n:num(drawN)},{t:'payOffer',cost:'{'+fee+'}{waterbend:'+fee+'}',life:0,
    label:'Waterbend {'+fee+'}',reward:{effects:[]},decline:[{t:'discard',n:1,who:'self'}]}]};
  }
  const drawDiscard=/^Draw (two|three|four|\d+) cards\. Then discard two cards unless you discard a creature card\.?$/i.exec(text);
  if(drawDiscard)return {target:null,effects:[{t:'draw',n:num(drawDiscard[1])},{t:'discardUnlessCreature'}]};
  const forage=/^you may forage\.(?: (If|When) you do, (.+))?$/i.exec(text);
  if(forage){
   const reward=forage[2]?effects(forage[2].replace(/\bon it\.?$/i,'on CARDNAME.')):null,when=/^when$/i.test(forage[1]||'');
   if(!forage[2]||reward&&(!reward.target||when))
    return {target:null,effects:[{t:'forage',when,reward:reward?{...reward,text:forage[2]}:null}]};
  }
  const millReflexive=/^Mill (\w+) cards?\. When you do, (.+)$/i.exec(text);
  if(millReflexive){
   const n=num(millReflexive[1]),reward=effects(millReflexive[2]);
   if(n>0&&reward)return {target:null,effects:[{t:'millThenTrigger',n,reward:{...reward,text:'When you do, '+millReflexive[2]}}]};
  }
  const millChoice=/^Mill (\w+) cards?(?:\. |, (?=then ))(You may put|(?:Then )?put) (an?|one|up to \w+|all) (.+? cards?|cards that have an Adventure)(?: from among (?:them|the milled cards|the cards milled this way)| milled this way) into your hand\.?(?: (.+))?$/i.exec(text);
  if(millChoice){
   const [,amount,verb,quantity,kind,tail]=millChoice,n=num(amount),all=quantity.toLowerCase()==='all',
    adventure=kind.toLowerCase()==='cards that have an adventure',spec=!adventure&&cardSpec(kind),
    optional=/^you may/i.test(verb)||/^up to/i.test(quantity),max=all?n:num(quantity.split(' ').at(-1));
   const lesson=tail&&/^You gain (\d+) life if a Lesson card is milled this way\.?$/i.exec(tail),
    tribal=tail&&/^If you control a ([A-Z][\w-]+) or returned a \1 card to your hand this way, (.+)$/i.exec(tail),
    rest=tail&&!lesson&&effects(tribal?tribal[2]:tail);
   const controls=tribal&&permanentTarget(tribal[1]+' you control');
   if((spec||adventure)&&n>0&&max>0&&(!tail||lesson||rest&&!rest.target&&(!tribal||controls)))
    return {target:null,effects:[{t:'millRecover',n,max,adventure,spec,required:!optional,all,
     ...(lesson?{lessonLife:Number(lesson[1])}:tribal?{reward:{controls:JSON.parse(controls.slice(12)),card:cardSpec(tribal[1]+' card'),effects:rest.effects}}:{})},
     ...(!tribal&&rest?.effects||[])]};
  }
  const millReturn=/^Mill (two|three|four|five|\d+) cards(?:, then|\. Then|\. You may) (?:return|put) up to (one|two|three|\d+) (permanent|creature|land|artifact|enchantment) cards? from among them (?:to|into) your hand\.?$/i.exec(text);
  if(millReturn)return {target:null,effects:[{t:'millRecover',n:num(millReturn[1]),max:num(millReturn[2]),cardType:millReturn[3].toLowerCase()}]};
  const millLand=/^Mill (two|three|four|\d+) cards\. You may put a land card from among them into your hand\. If you don['’]t, put (a|one|two|\d+) \+1\/\+1 counters? on CARDNAME\.?$/i.exec(text);
  if(millLand)return {target:null,effects:[{t:'millLandOrCounters',n:num(millLand[1]),counters:num(millLand[2])}]};
  if(/^Tap target untapped creature\. It deals damage equal to its power to its controller\.?$/i.test(text))
   return {target:permanentTarget('untapped creature'),effects:[{t:'tapAndSelfDamage'}]};
  const exileToken=/^(Create an? .+ creature token with .+?)\. Exile it at the beginning of the next end step\.?$/i.exec(text);
  if(exileToken){
   const r=effect(exileToken[1]);
   if(r?.e.t==='tokens')return {target:null,effects:[{...r.e,expires:'exile'}]};
  }
  const discardHead=/^(You may discard a card\. If you do, draw (?:a|one|two|three|\d+) cards?\.) (.+)$/i.exec(text);
  if(discardHead){
   const offer=effects(discardHead[1]),tail=effects(discardHead[2]);
   if(offer&&tail)return {target:tail.target,effects:[...offer.effects,...tail.effects]};
  }
  const discardTail=/^(.+?)\. (You may discard a card\. If you do, .+)$/i.exec(text);
  if(discardTail){
   const base=effects(discardTail[1]),offer=effects(discardTail[2]);
   if(base&&offer&&!offer.target)return {target:base.target,effects:[...base.effects,...offer.effects]};
  }
  const attackCounters=/^Put an? \+1\/\+1 counter on target attacking creature\. It gains (.+?) until end of turn\.?$/i.exec(text);
  if(attackCounters){
   const kw=kwList(attackCounters[1]);
   if(kw)return {target:'creature-attacking',effects:[{t:'counters',n:1},{t:'pump',p:0,q:0,kw}]};
  }
  const hiddenTop=/^Look at the top (card|\w+ cards?) of that player['’]s library, (?:then )?exile (?:it|one of them) face down(?:, then put the rest into their graveyard)?\. You may (play|cast) that card for as long as it remains exiled(?:, and (?:mana of any type can be spent to cast (?:that spell|it)|you may spend mana as though it were mana of any type to cast (?:that spell|it)))?\.?$/i.exec(text);
  if(hiddenTop){
   const n=hiddenTop[1].toLowerCase()==='card'?1:num(hiddenTop[1].split(' ')[0]);
   if(n>0)return {target:null,effects:[{t:'borrowHiddenTop',n,spellOnly:/^cast$/i.test(hiddenTop[2]),
    restToGrave:/put the rest/i.test(text),anyMana:/mana of any type/i.test(text)}]};
  }
  const ownEndPlay=/^(?:Exile the top (card|\w+ cards?) of your library|Exile that many cards from the top of your library)\. (?:Until your next end step, )?you may (play|cast) (it|that card|them|those cards|one of those cards)(?: until your next end step)?\.?$/i.exec(text);
  if(ownEndPlay&&/until your next end step/i.test(text)){
   const n=ownEndPlay[1]?(ownEndPlay[1].toLowerCase()==='card'?1:num(ownEndPlay[1].split(' ')[0])):0;
   if(n||!ownEndPlay[1])return {target:null,effects:[{t:'borrowTop',scope:'your',duration:'nextEndStep',n:ownEndPlay[1]?n:COUNT,eventAmount:!ownEndPlay[1],
    spellOnly:ownEndPlay[2].toLowerCase()==='cast',one:/^one of/i.test(ownEndPlay[3])}]};
  }
  const countedExile=/^Exile the top (?:X|9999) cards of your library, where X is (.+?)\. You may (play|cast) (?:those cards|them) (this turn|until your next end step)\.?$/i.exec(text);
  if(countedExile){
   const count=countSpec(countedExile[1].replace(/^the number of /i,''));
   if(count)return {target:null,effects:[{t:'borrowTop',scope:'your',n:COUNT,countSpec:count,duration:countedExile[3].toLowerCase()==='this turn'?'turn':'nextEndStep',spellOnly:countedExile[2].toLowerCase()==='cast'}]};
  }
  const borrowTop=/^(?:Exile the top (card|\w+ cards?) of (your|target player['’]s|target opponent['’]s|that player['’]s|defending player['’]s|each player['’]s|each opponent['’]s) library|Each (player|opponent) exiles the top (card|\w+ cards?) of their library)\. (?:(?:Until (the end of your next turn|the end of this turn|your next turn), )?You may (play|cast) (?:it|that card|them|those cards|the exiled cards|spells from among (?:those|the) exiled cards)(?: (this turn|until the end of your next turn|until your next turn|for as long as (?:they remain|it remains) exiled))?)\.?$/i.exec(text);
  if(borrowTop){
   const [,number,zone,each,eachNumber,until,verb,tail]=borrowTop;
   const raw=(number||eachNumber).toLowerCase(),n=raw==='card'?1:num(raw.split(' ')[0]);
   const scope=zone?.toLowerCase().replace(/['’]s$/,'')||'each '+each.toLowerCase();
   const timing=(until||tail||'').toLowerCase();
   const duration=/exiled/.test(timing)?'indefinite':/end of your next turn/.test(timing)?'nextEnd':/your next turn/.test(timing)?'nextStart':/this turn/.test(timing)?'turn':null;
   if(n>0&&duration)return {target:scope.startsWith('target ')?scope.slice(7):null,
    effects:[{t:'borrowTop',scope,n,duration,spellOnly:verb.toLowerCase()==='cast'}]};
  }
  const exilePick=/^Exile the top (two|three|four) cards of your library\. Choose one of them\. (?:Until the end of your next turn, )?You may (play|cast) that card(?: this turn| until the end of your next turn)?\.?$/i.exec(text);
  if(exilePick&&/this turn|next turn/i.test(text))return {target:null,effects:[{t:'impulseChoice',n:num(exilePick[1]),
   duration:/next turn/i.test(text)?'nextEnd':'turn',spellOnly:/cast/i.test(exilePick[2])}]};
  const linkedPlay=/^Exile the top (card|\w+ cards?) of your library\. (?:For as long as you control CARDNAME, )?You may (play|cast) (?:it|that card|those cards)(?: for as long as you control CARDNAME)?\.?$/i.exec(text);
  if(linkedPlay&&/for as long as you control/i.test(text))return {target:null,effects:[{t:'borrowTop',scope:'your',
   n:/^card$/i.test(linkedPlay[1])?1:num(linkedPlay[1].split(' ')[0]),duration:'controlled',spellOnly:/cast/i.test(linkedPlay[2])}]};
  const gravePlay=/^Exile (up to one )?target (.+?) from (your graveyard|a graveyard)\. (?:Until the end of your next turn, )?You may (cast|play) (?:it|that card)(?: until the end of your next turn)?\.?$/i.exec(text);
  if(gravePlay&&/until the end of your next turn/i.test(text)){
   const spec=cardSpec(gravePlay[2]);
   if(spec){
    const target='gy-spec:'+JSON.stringify({spec,own:gravePlay[3].toLowerCase()==='your graveyard'});
    const instruction={t:'gravePlay',duration:'nextEnd',spellOnly:/cast/i.test(gravePlay[4])};
    return gravePlay[1]?{target:['?'+target],effects:[{...instruction,slot:0}]}:{target,effects:[instruction]};
   }
  }
  if(/^Exile all the cards from your hand, then draw that many cards\. Until the end of your next turn, you may play cards exiled this way\.?$/i.test(text))
   return {target:null,effects:[{t:'exileHandDraw',duration:'nextEnd'}]};
  const landElse=/^Exile the top card of your library\. If it['’]s a land card, (create .+?)\. Otherwise, you may (cast|play) it until the end of your next turn\.?$/i.exec(text);
  if(landElse){
   const reward=effects(landElse[1]);
   if(reward&&!reward.target)return {target:null,effects:[{t:'landElsePlay',duration:'nextEnd',spellOnly:/cast/i.test(landElse[2]),reward:reward.effects}]};
  }
  const singleEffect=effect(text);
  if(['faceDownTop','returnTransformed','arrange','wheel','recoverCreature','sacThenScry'].includes(singleEffect?.e.t))return {target:null,effects:[singleEffect.e]};
  if(Array.isArray(singleEffect?.target))return {target:singleEffect.target,effects:[singleEffect.e]};
  let single=/^return target (creature|artifact|permanent) card with mana value (\d+) or less from your graveyard to (the battlefield(?: tapped)?|your hand)\.?$/i.exec(text);
  if(single)return {target:'gy-own-'+(single[1]==='permanent'?'perm':single[1])+':mv<='+single[2],effects:[{t:single[3]==='your hand'?'regrow':'reanimate',tapped:single[3].endsWith(' tapped')}]};
  const followedFight=/^(.+?)(?:\. |, )(?:Then )?(?:it|that creature) (fights|deals damage equal to its power to) (up to one )?target creature (you don['’]t control|an opponent controls)\.?$/i.exec(text);
  if(followedFight){
   const first=effects(followedFight[1]);
   if(first?.target==='creature-own')return {target:['creature-own',followedFight[3]?'?creature-opp':'creature-opp'],
    effects:[...first.effects.map(e=>({...e,slot:0})),{t:'fight',both:followedFight[2].toLowerCase()==='fights'}]};
  }
  const ricochet=/^(You may choose new targets for target instant or sorcery spell)\. Then copy that spell\. You may choose new targets for the copy\.?$/i.exec(text);
  if(ricochet){const r=effect(ricochet[1]);return {target:r.target,effects:[r.e,{t:'copyTargetSpell'}]};}
  const graveCopy=/^(Copy target instant or sorcery spell you control)\. If CARDNAME was cast from a graveyard, copy that spell twice instead\. You may choose new targets for the copies\.?$/i.exec(text);
  if(graveCopy){
   const r=effects(graveCopy[1]+'. You may choose new targets for the copy.');
   if(r)return {...r,effects:r.effects.map(e=>({...e,twiceFromGrave:true}))};
  }
  const copyAbility=/^Copy target (instant spell, sorcery spell, activated ability, or triggered ability|activated or triggered ability)( you control)?\. You may choose new targets for the copy\.?$/i.exec(text);
  if(copyAbility)return {target:'copy-stack-ability:'+(copyAbility[2]?'own':'any')+(copyAbility[1].startsWith('instant')?':spell':''),effects:[{t:'copyTargetSpell',ability:true}]};
  const redirect=/^Change the target of target (spell or ability|spell|activated ability) with a single target\.(?: You lose life equal to that spell['’]s mana value\.)?$/i.exec(text);
  if(redirect)return {target:'redirect-single:'+redirect[1],effects:[{t:'redirectSingle',loseLife:/you lose life/i.test(text)}]};
  const copySpell=/^Copy target (?:(instant or sorcery|instant|sorcery|creature|permanent) )?spell( you control| an opponent controls)?( that wasn['’]t cast)?(?: with mana value (\d+) or less)?( twice)?(?:, except that the copy is (red))?(, then return it to its owner['’]s hand)?\. You may choose new targets for (?:that copy|the cop(?:y|ies))\.?$/i.exec(text);
  if(copySpell){
   const [,type,owner,notCast,limit,twice,color,bounce]=copySpell;
   const filter={type:type?.toLowerCase(),owner:owner?.includes('opponent')?'opp':owner?'own':null,notCast:!!notCast,limit:limit?Number(limit):null};
   return {target:'spell-copy-filter:'+JSON.stringify(filter),effects:[{t:'copyTargetSpell',count:twice?2:1,color:color?COLOR_OF[color.toLowerCase()]:null,bounce:!!bounce}]};
  }
  const counterDiscover=/^(Counter target .+? spell)\. Discover X, where X is that spell['’]s mana value\.?$/i.exec(text);
  if(counterDiscover){
   const r=effect(counterDiscover[1]);
   if(r?.e.t==='counter')return {target:r.target,effects:[{...r.e,discover:true}]};
  }
  if(/^Converge — /i.test(text)){
   const body=text.replace(/^Converge — /i,'');
   let r;
   if(/^You draw X cards and lose X life, where X is the number of colors of mana spent to cast CARDNAME\.?$/i.test(body))
    r={target:null,effects:[{t:'drawLose',n:XMARK,life:XMARK}]};
   else if(/^Exile target nonland permanent if its mana value is less than or equal to the number of colors of mana spent to cast CARDNAME\.?$/i.test(body))
    r={target:'perm:nonland',effects:[{t:'convergeExile',maxMV:XMARK}]};
   else if(/^Create (?:a|one) .+? creature token(?: with .+?)? for each color of mana spent to cast CARDNAME\.?$/i.test(body))
    r=effects(body.replace(/^Create (?:a|one) /i,'Create '+XMARK+' ').replace(/ creature token\b/,' creature tokens').replace(/ for each color of mana spent to cast CARDNAME\.?$/i,'.'));
   else if(/, where X is the number of colors of mana spent to cast CARDNAME\b/i.test(body))
    r=effects(body.replace(/, where X is the number of colors of mana spent to cast CARDNAME\b/i,'').replace(/\. Then discard /i,'. Discard ').replace(/\bX\b/g,String(XMARK)));
   if(r)return {...r,effects:r.effects.map(e=>({...e,converge:true}))};
  }
  const drawBlight=/^Draw (a|one|two|\d+) cards? and blight (\d+)\.?$/i.exec(text);
  if(drawBlight)return {target:null,effects:[{t:'draw',n:num(drawBlight[1])},{t:'blight',n:Number(drawBlight[2])}]};
  const drainGain=/^Each opponent loses (\d+) life and you gain (\d+) life\.?$/i.exec(text);
  if(drainGain)return {target:null,effects:[{t:'drain',n:Number(drainGain[1])},{t:'gain',n:Number(drainGain[2])}]};
  const evidence=/^You may collect evidence (\d+)\. (When|If) you do, (.+)$/i.exec(text);
  if(evidence){
   const r=effects(evidence[3]),when=evidence[2].toLowerCase()==='when';
   if(r&&(!r.target||when))return {target:null,effects:[{t:'collectEvidence',n:Number(evidence[1]),optional:true,when,reward:{...r,text:evidence[3]}}]};
  }
  const blight=/^You may blight (\d+)\. (When you do|If you do|If you don['’]t), (.+)$/i.exec(text);
  if(blight){
   const r=effects(blight[3]),when=/^when/i.test(blight[2]),decline=/don/i.test(blight[2]);
   if(r&&(!r.target||when))return {target:null,effects:[{t:'blight',n:Number(blight[1]),optional:true,when,
    reward:decline?null:{...r,text:blight[3]},decline:decline?r.effects:[]}]};
  }
  const payOrBlight=new RegExp('^You may pay '+COST+'\\. If you don[’\']t, blight (\\d+)\\.?$','i').exec(text);
  if(payOrBlight)return {target:null,effects:[{t:'payOffer',cost:payOrBlight[1],life:0,reward:{effects:[]},decline:[{t:'blight',n:Number(payOrBlight[2])}]}]};
  const chooseDiscard=/^You may sacrifice (an?|another) (.+?) or discard a card\. (If|When) you do, (.+)$/i.exec(text);
  if(chooseDiscard){
   const spec=permanentTarget((chooseDiscard[1].toLowerCase()==='another'?'other ':'')+chooseDiscard[2]),r=spec&&effects(chooseDiscard[4]);
   if(r&&!r.target)return {target:null,effects:[{t:'sacrificeOrDiscard',spec:JSON.parse(spec.slice(12)),
    reward:{...r,text:chooseDiscard[4]},reflexive:/^when$/i.test(chooseDiscard[3])}]};
  }
  const payLife=/^You may pay (\d+) life\. (If|When) you do, (.+)$/i.exec(text);
  if(payLife){
   const r=effects(payLife[3]),reflexive=/^when$/i.test(payLife[2]);
   if(r)return {target:reflexive?null:r.target,effects:[{t:'payOffer',cost:'',life:Number(payLife[1]),
    reflexive,reward:{...r,text:payLife[3]}}]};
  }
  const paid=new RegExp('^You may pay '+COST+'(?: and (\\d+) life)?\\. (If|When) you do, (.+)$','i').exec(text);
  if(paid){const r=effects(paid[4].replace(/^it (gets|gains|deals) /i,'CARDNAME $1 ')),reflexive=paid[3].toLowerCase()==='when';
   if(r)return {target:reflexive?null:r.target,effects:[{t:'payOffer',cost:paid[1],life:Number(paid[2]||0),reflexive,reward:{...r,text:paid[4]}}]};
  }
  const measuredSacrifice=/^(?:(.+?\.) (?:Then )?)?You may sacrifice (CARDNAME|ATTACHMENTNAME|(?:an?|another) .+?)\. (When|If) you do, (.+)$/i.exec(text);
  if(measuredSacrifice){
   const [,before,description,when,body]=measuredSacrifice,self=description==='CARDNAME',attachment=description==='ATTACHMENTNAME',reflexive=/^when$/i.test(when);
   const filter=!self&&!attachment&&permanentTarget(description.replace(/^an? /i,'').replace(/^another /i,'other '));
   const power=/(?:the sacrificed creature['’]s|that creature['’]s|its) power/i;
   const counted=power.test(body),changes=body
    .replace(/put a number of (\+1\/\+1|-1\/-1) counters on CARDNAME equal to (?:the sacrificed creature['’]s|that creature['’]s|its) power/i,
     'Put '+COUNT+' $1 counters on CARDNAME')
    .replace(/deals damage equal to (?:the sacrificed creature['’]s|that creature['’]s|its) power to/i,'deals '+COUNT+' damage to');
   const reward=(self||attachment||filter)&&effects(changes),prefix=before&&effects(before);
   const scales=reward?.effects.some(e=>countFields.some(key=>Math.abs(e[key])===COUNT)||Object.values(e.counters||{}).includes(COUNT));
   if(reward&&(!before||prefix)&&(reflexive||!prefix?.target||!reward.target)&&(!counted||scales))
    return {target:prefix?.target||(!reflexive?reward.target:null)||null,effects:[...(prefix?.effects||[]),{t:'offer',self,
     zone:'field',verb:'sacrifice',attachment,spec:filter?JSON.parse(filter.slice(12)):undefined,reflexive,measuredPower:counted,
     reward:{...reward,text:body}}]};
  }
  const discardHandOffer=/^You may discard your hand\. If you do, (.+)$/i.exec(text);
  if(discardHandOffer){
   const r=effects(discardHandOffer[1]);
   if(r&&!r.target)return {target:null,effects:[{t:'payOffer',cost:'',life:0,label:'Discard your hand',
    reward:{effects:[{t:'discardHand'},...r.effects]}}]};
  }
  const offer=/^You may (discard a card|sacrifice (?:an?|another) (?:creature|artifact|enchantment|Vehicle|land|nonland permanent)(?: or (?:creature|artifact|enchantment|Vehicle|land))?),?\. (When|If) you do, (.+)$/i.exec(text);
  if(offer){
   const sacrifice=/^sacrifice (an?|another) (.+)$/i.exec(offer[1]),r=effects(offer[3]);
   if(r)return {target:offer[2].toLowerCase()==='when'?null:r.target,effects:[{t:'offer',discard:!sacrifice,
    other:sacrifice?.[1]==='another',types:sacrifice?.[2].toLowerCase().replace('nonland permanent','nonland').split(' or ')||[],
    reflexive:offer[2].toLowerCase()==='when',reward:{...r,text:offer[3]}}]};
  }
  const sharedCounter=/^(Put .+? on (?:up to one )?target .+?) and (a|one|two|\d+) ([a-z-]+) counters? on CARDNAME\.?$/i.exec(text);
  if(sharedCounter){
   const target=effect(sharedCounter[1]),self=effect('Put '+sharedCounter[2]+' '+sharedCounter[3]+' counter on CARDNAME');
   if(target?.target&&self)return {target:target.target,effects:[target.e,self.e]};
  }
  const actionTrigger=/^(.+?)\. When you do, (?:if (it has (?:\w+|\d+) or more [a-z-]+ counters on it), )?(.+)$/i.exec(text);
  if(actionTrigger){
   const base=effects(actionTrigger[1]),cond=actionTrigger[2]&&readCondition(actionTrigger[2].replace(/^it has/i,'CARDNAME has'));
   const fight=/^up to one target creature you control fights target creature (?:you don['’]t control|an opponent controls)\.?$/i.test(actionTrigger[3]);
   const reward=fight?{target:['?creature-own','creature-opp'],effects:[{t:'fight',both:true}]}:effects(actionTrigger[3]);
   if(base?.effects.length===1&&['tokens','earthbend','namedCounters'].includes(base.effects[0].t)&&reward&&(!actionTrigger[2]||cond))
    return {...base,effects:[{...base.effects[0],whenDone:{...reward,cond,text:actionTrigger[3]}}]};
  }
  const ownSac=/^Sacrifice CARDNAME\. (If|When) you do, (.+)$/i.exec(text);
  if(ownSac){
   const r=effects(ownSac[2]),reflexive=/^when/i.test(ownSac[1]);
   if(r)return {target:reflexive?null:r.target,effects:[{t:'selfSacReward',reflexive,reward:{...r,text:ownSac[2]}}]};
  }
  const sacrificeUnless=/^(.+?) unless (?:that player|they) sacrifices? (?:a|an) (.+?)(?: of their choice)?\.?$/i.exec(text);
  if(sacrificeUnless){
   const r=effects(sacrificeUnless[1]),filter=permanentTarget(sacrificeUnless[2]);
   if(r&&!r.target&&r.effects.some(e=>e.who==='that'||e.t==='lifeSeat')&&filter)
    return {target:null,effects:[{t:'offer',payer:'that',verb:'sacrifice',zone:'field',spec:JSON.parse(filter.slice(12)),
     reward:{text:'Sacrifice a permanent.',effects:[]},decline:r.effects}]};
  }
  const selection=/^You may (sacrifice|tap|discard|exile|return) (an?|another) (.+?)\.(?: (When|If) you do, (.+)| If you don['’]t, (.+))$/i.exec(text);
  const unless=/^(.+?) unless you (sacrifice|tap|discard|exile|return) (an?|another) (.+?)\.?$/i.exec(text);
  if(selection||unless){
   const verb=(selection?selection[1]:unless[2]).toLowerCase(),amount=selection?selection[2]:unless[3],phrase=selection?selection[3]:unless[4];
   const zone=verb==='discard'?'hand':verb==='exile'?'graveyard':'field';
   const returnCheck=verb!=='return'||/ to its owner['’]s hand$/i.test(phrase);
   const exileCheck=verb!=='exile'||/ from your graveyard$/i.test(phrase);
   const noun=phrase.replace(/ (?:to its owner['’]s hand|from your graveyard)$/i,'');
   const tapCheck=verb!=='tap'||/^untapped /i.test(noun);
   const filter=zone==='field'?permanentTarget((amount.toLowerCase()==='another'?'other ':'')+noun):cardSpec(noun);
   const rest=selection?.[5]||selection?.[6]||unless?.[1],r=filter&&returnCheck&&exileCheck&&tapCheck&&effects(rest);
   const decline=!!unless||!!selection?.[6],reflexive=/^when$/i.test(selection?.[4]||'');
   if(r&&(!decline||!r.target))return {target:decline||reflexive?null:r.target,effects:[{t:'offer',verb,zone,
    spec:zone==='field'?JSON.parse(filter.slice(12)):filter,reflexive,other:amount.toLowerCase()==='another',
    reward:decline?{text:'Pay the cost.',effects:[]}:{...r,text:rest},decline:decline?r.effects:[]}]};
  }
  const branch=/^(.*?)If ([^,.]+), ([^.]+\.) Otherwise, (.+)$/.exec(text);
  if(branch){
   const cond=readCondition(branch[2]),yes=cond&&effects(branch[3]),no=cond&&effects(branch[4]);
   const prefix=branch[1].trim(),before=prefix?effects(prefix):null;
   if(yes&&!yes.target&&no&&!no.target&&(!prefix||before))return {target:before?.target||null,effects:[...(before?.effects||[]),{t:'if',test:cond,effects:yes.effects,otherwise:no.effects}]};
  }
  const conditional=/^(?:(.+?)[.,] (?:[Tt]hen )?)?[Ii]f ([^,.]+), (.+)$/.exec(text);
  if(conditional&&!/\bOtherwise\b/.test(conditional[3])&&!effect('Then if '+conditional[2]+', '+conditional[3])){
   const condition=readCondition(conditional[2]),yes=condition&&effects(conditional[3]),before=conditional[1]&&effects(conditional[1]);
   if(yes&&(!conditional[1]||before)&&!(before?.target&&yes.target))
    return {target:before?.target||yes.target||null,effects:[...(before?.effects||[]),{t:'if',test:condition,effects:yes.effects,otherwise:[]}]};
  }
  const selectAfter=/^(.+?)(?:\. |, then )(look at the top |reveal the top )(.+)$/i.exec(text);
  if(selectAfter){
   const rest=readTopSelection(selectAfter[2]+selectAfter[3]),before=rest&&effects(selectAfter[1]);
   const last=rest?.tail?effects(rest.tail):null;
   if(before&&(!rest.tail||last)&&!(before.target&&last?.target))return {target:before.target||last?.target||null,effects:[...before.effects,rest.e,...(last?.effects||[])]};
  }
  const groupAction=/^((?:Destroy|Exile|Tap|Untap|Return|Put a \+1\/\+1 counter on each of)) (up to )?(two|three|four|five|six|seven|eight|nine|ten|[2-9]|10) target (.+?)(?:\. (.+))?\.?$/i.exec(text);
  if(groupAction){
   const [,action,optional,n,plural,tail]=groupAction;
   const noun=plural.replace(/\b(creatures|artifacts|enchantments|planeswalkers|lands|permanents|cards|spells|opponents|players)\b/gi,w=>w.slice(0,-1))
    .replace(/ into their owners['’] hands/i," into its owner's hand").replace(/ to their owners['’] hands/i," to its owner's hand");
   const base=effect(action.replace(/ on each of$/i,' on')+' target '+noun),rest=tail?effects(tail):null;
   if(base&&typeof base.target==='string'&&(!tail||rest&&!rest.target)&&!/\b(?:those|them|this way)\b/i.test(tail||'')){
    const targets=Array.from({length:num(n)},()=> (optional?'?':'')+base.target);
    const result=targets.map((_,slot)=>({...base.e,slot}));
    return {target:targets,effects:[...result,...(rest?.effects||[])]};
   }
  }
  const many=/^(?:(Destroy|Exile|Tap|Untap|Return|CARDNAME deals \d+ damage to(?: each of)?|Put .+? counters? on each of) )?(up to (?:one|two|three|four|five|\d+)|one or two|two or three|two|three|four|five|six|\d+) target (.+?)\.?$/i.exec(text);
  if(many){
   const quantity=many[2].toLowerCase().split(' '),n=num(quantity.at(-1));
   const min=quantity[0]==='up'?0:quantity.includes('or')?num(quantity[0]):n;
   const noun=many[3].replace(/\b(creatures|artifacts|enchantments|lands|planeswalkers|permanents|cards|opponents|players|targets)\b/gi,w=>w.slice(0,-1))
    .replace(/ (?:each )?(get|gain) /i,(_,verb)=>' '+verb+'s ').replace(/ and gain (?=.+until end of turn)/i,' and gains ')
    .replace(/ to their owners['’] hands$/i," to its owner's hand");
   const instruction=many[1]?many[1].replace(/ each of$/i,'')+' ':'';
   const description=instruction+'target '+noun;
   const r=effect(description.replace(/ to target target$/i,' to any target'));
   if(n>0&&n<=10&&typeof r?.target==='string'){
    return {target:Array.from({length:n},(_,slot)=>(slot>=min?'?':'')+r.target),
     effects:Array.from({length:n},(_,slot)=>({...r.e,slot}))};
   }
  }
  const goadBlock=/^(Goad (?:all|each) creatures (?:your opponents control|you don['’]t control))\. Until your next turn, those creatures can['’]t block\.?$/i.exec(text);
  if(goadBlock){
   const r=effect(goadBlock[1]);
   if(r?.e.t==='goadAll')return {target:null,effects:[{...r.e,noBlock:true}]};
  }
  const tapPair=/^(You may tap or untap target .+?), then (you may tap or untap) another target (.+?)\.?$/i.exec(text);
  if(tapPair){
   const first=effect(tapPair[1]),second=effect(tapPair[2]+' target '+tapPair[3]);
   if(first?.target&&second?.target)return {target:[first.target,second.target],effects:[{...first.e,slot:0},{...second.e,slot:1}]};
  }
  const splitDamage=/^CARDNAME deals (\d+) damage to (any target|target .+?) and (\d+) damage to (up to one |each of up to two )?(other )?(target .+?|targets?)\.?$/i.exec(text);
  if(splitDamage){
   const [,first,firstTarget,second,quantity,other,secondTarget]=splitDamage;
   const a=effect('CARDNAME deals '+first+' damage to '+firstTarget);
   const b=effect('CARDNAME deals '+second+' damage to '+(/^targets?$/i.test(secondTarget)?'any target':secondTarget));
   if(a&&b&&typeof a.target==='string'&&typeof b.target==='string'){
    const n=quantity?.toLowerCase()==='each of up to two '?2:1;
    return {target:[a.target,...Array(n).fill((quantity?'?':'')+(other?'':'=')+b.target)],
     effects:[{...a.e,slot:0},...Array.from({length:n},(_,i)=>({...b.e,slot:i+1}))]};
   }
  }
  const repeatedDamage=/^CARDNAME deals (\d+) damage to each of (up to )?(one|two|three|four|five|\d+) (?:target creatures|targets)\.?$/i.exec(text);
  if(repeatedDamage){
   const n=num(repeatedDamage[3]),kind=/target creatures/i.test(text)?'creature':'any';
   if(n>0&&n<=10)return {target:Array(n).fill((repeatedDamage[2]?'?':'')+kind),
    effects:Array.from({length:n},(_,slot)=>({t:'damage',n:Number(repeatedDamage[1]),slot}))};
  }
  const chooseUntap=/^Untap up to (\w+) (.+?)\.?$/i.exec(text);
  if(chooseUntap){
   const n=num(chooseUntap[1]),raw=chooseUntap[2],target=permanentTarget(raw.replace(/^target /i,'')
    .replace(/\b(creatures|artifacts|enchantments|lands|permanents)\b/gi,w=>w.slice(0,-1)));
   if(n>0&&n<=10&&target){
    if(raw.startsWith('target '))
     return {target:Array(n).fill('?'+target),effects:Array.from({length:n},(_,slot)=>({t:'untapTarget',slot}))};
    return {target:null,effects:[{t:'chooseUntap',n,spec:JSON.parse(target.slice(12))}]};
   }
  }
  const lockedTap=/^Tap (up to one )?target (.+?)\. (?:It|That creature|That permanent) (can['’]t become untapped|doesn['’]t untap during its controller['’]s untap step) for as long as you control CARDNAME\.?$/i.exec(text);
  if(lockedTap){
   const target=permanentTarget(lockedTap[2]),instruction={t:'sourceUntapLock',stepOnly:/untap step/i.test(lockedTap[3])};
   if(target)return lockedTap[1]?{target:['?'+target],effects:[{...instruction,slot:0}]}:{target,effects:[instruction]};
  }
  const thresholdCounters=/^(.+?\.) Then if there are (\w+) or more ([a-z][a-z -]*?) counters on (?:it|him|her|CARDNAME), remove those counters(?:, | and )(.+)$/i.exec(text);
  if(thresholdCounters){
   const [,prefix,amount,kind,tail]=thresholdCounters,n=num(amount),base=effects(prefix);
   const follow=effects(tail.replace(/^transform CARDNAME, and /i,'Transform CARDNAME. ').replace(/^(?:it|he|she) deals /i,'CARDNAME deals '));
   if(n>0&&base&&follow&&!follow.target)return {...base,effects:[...base.effects,{t:'if',test:{kind:'sourceCounter',counter:kind.toLowerCase(),n},
    effects:[{t:'removeCounterEffect',self:true,all:true,kind:kind.toLowerCase()},...follow.effects],otherwise:[]}]};
  }
  const counterReward=/^(You may )?(Remove .+? counters? from (?:CARDNAME|it|him|her))\. (If|When) you do, (.+)$/i.exec(text);
  if(counterReward){
   const removal=effect(counterReward[2].replace(/ from (?:it|him|her)$/i,' from CARDNAME')),r=effects(counterReward[4]);
   const trigger=counterReward[3].toLowerCase()==='when';
   if(removal?.e.t==='removeCounterEffect'&&r&&(!r.target||trigger))return {target:null,effects:[{...removal.e,
    may:!!counterReward[1]||removal.e.may,trigger,reward:{...r,text:counterReward[4]}}]};
  }
  const stunPair=/^Tap (up to two|one or two) target creatures( an opponent controls)?\. Put (a|one|two|three|\d+) stun counters? on each of them\.(?: (.+))?$/i.exec(text);
  if(stunPair){
   const rest=stunPair[4]?effects(stunPair[4]):{effects:[]},kind=stunPair[2]?'creature-opp':'creature';
   if(rest&&!rest.target)return {target:[(/^Tap up/i.test(stunPair[0])?'?':'')+kind,'?'+kind],effects:[
    {t:'tap',slot:0},{t:'tap',slot:1},
    ...[0,1].map(slot=>({t:'namedCounters',slot,counters:{stun:num(stunPair[3])}})),...rest.effects]};
  }
  const freezePair=/^Tap up to two target creatures\. Those creatures don['’]t untap during their controller['’]s next untap step\.(?: (.+))?$/i.exec(text);
  if(freezePair){
   const rest=freezePair[1]?effects(freezePair[1]):{effects:[]};
   if(rest&&!rest.target)return {target:['?creature','?creature'],effects:[
    {t:'tap',slot:0},{t:'tap',slot:1},{t:'freeze',slot:0},{t:'freeze',slot:1},...rest.effects]};
  }
  const out=[],slots=[];
  const bindable=e=>['damage','destroy','exile','bounce','pump','tap','freeze','counters','counterSet','namedCounters','removeCounterEffect','untap','drain','drawTarget','targetDoes','discard','regrow','graveToLibrary','reanimate','counter','copyTargetSpell','redirectSingle','redirectMany','exileCard','blink','ctlDo','ownerDo','damageController','libraryChoice','libraryPosition','phaseOut','suspect','role','controlUntilEnd','untapTarget','earthbend','airbend','borrowTop','connive','chooseKeyword'].includes(e.t);
  for(const sentence of text.trim().split(/(?<=\.)\s+(?!If that creature)(?=(?:[^"]*"[^"]*")*[^"]*$)/).filter(Boolean)){
   const previous=slots.length-1,s=effect(sentence)?sentence:sentence.replace(/^Then\s+/i,'');
   const same=previous>=0&&/^(?:it|that (?:creature|permanent)) (?:gets|gains|has|can['’]t) /i.test(s)?
    effect(s.replace(/^(?:it|that \w+) /i,'target creature ')):null;
   if(same?.target&&['pump','freeze'].includes(same.e.t)){out.push({effect:same.e,slot:previous});continue;}
   const selfReference=previous<0&&out.at(-1)?.effect.self&&/^it (?:gets|gains|can['’]t be blocked this turn) ?/i.test(s);
   const rs=sentenceRules(selfReference?s.replace(/^it /i,'CARDNAME '):s);
   if(!rs){
    const optional=/^You may ((?:create|put|return|exile|destroy|untap|tap|draw|gain|mill|scry|surveil|reveal)\b(?:[^."]|"[^"]*")+)(?:\.(?: (If you do|If you don['’]t), (.+))?)?$/i.exec(text);
    if(!optional)return null;
    const first=effects(optional[1]),follow=optional[3]?effects(optional[3]):null;
    if(!first||optional[3]&&(!follow||follow.target))return null;
    const declines=optional[2]&&/don/i.test(optional[2]);
    return {target:first.target,effects:[{t:'payOffer',cost:'',life:0,label:cap(optional[1]),reward:{
     effects:[...first.effects,...(!declines&&follow?follow.effects:[])]},...(declines?{decline:follow.effects}:{})}]};
   }
   for(const r of rs){
    if(Array.isArray(r.target)||r.e.needsSubject&&!slots.length)return null;
    if(r.target)slots.push((r.optional?'?':'')+(slots.length?'=':'')+r.target);
    const slot=r.target||slots.length&&(r.e.ref||['ctlDo','ownerDo','damageController'].includes(r.e.t))?slots.length-1:null;
    out.push({effect:r.e.ref?{...r.e,self:slot===null}:r.e,slot});
   }
  }
  if(slots.length>8||slots.length>1&&out.some(({effect,slot})=>slot!==null&&!bindable(effect)))return null;
  const target=slots.length===1&&!slots[0].startsWith('?')?slots[0]:slots.length?slots:null;
  const result=out.map(({effect,slot})=>Array.isArray(target)&&slot!==null?{...effect,slot}:effect);
  for(let i=0;i<result.length;i++)if(result[i].t==='noRegen'){if(!i||!['destroy','mass'].includes(result[i-1].t))return null;result[i-1]={...result[i-1],noRegen:true};result.splice(i--,1);}
  return result.length?{effects:result,target}:null;
 }
 const SIMPLE_COST=/^(?:\{(?:\d+|[WUBRGC]|[WUBRG]\/[WUBRG]|(?:[WUBRG]\/)?[WUBRG]\/P|2\/[WUBRG])\})*$/;
 const XMARK=9999,COUNT=9998,payable=cost=>SIMPLE_COST.test(String(cost).replaceAll('{X}','{0}'));
 const countFields=['n','p','q','unless','counters','maxMV','exactMV','life'];
 function xify(list,X){return (list||[]).map(e=>{const o={...e};for(const k of countFields)if(Math.abs(o[k])===XMARK)o[k]=Math.sign(o[k])*X;else if(Math.abs(o[k])===2*XMARK)o[k]=Math.sign(o[k])*2*X;if(o.effects)o.effects=xify(o.effects,X);if(o.otherwise)o.otherwise=xify(o.otherwise,X);if(o.counters&&typeof o.counters==='object')o.counters=Object.fromEntries(Object.entries(o.counters).map(([k,n])=>[k,n===XMARK?X:n]));if(o.reward)o.reward={...o.reward,effects:xify(o.reward.effects,X)};if(o.decline)o.decline=xify(o.decline,X);return o;});}
 // LORDS / ANTHEMS: "Creatures you control get +1/+1.", "Other Elf creatures you control get +1/+1.", "Other Cats you
 // control get +1/+1.", "Other creatures you control have trample." -> {other, type, p, q, kw}.
 function grantedProgram(text){
  text=text.trim().replace(/,$/,'');
  const cast=/^Whenever you cast a noncreature spell(?: and whenever you draw your third card each turn)?, (.+)$/.exec(text);
  if(cast){
   const r=effects(cast[1]);
   if(r)return {abilities:[],triggers:[{...r,text,on:'casts noncreature'},
    ...(/and whenever you draw/.test(text)?[{...r,text,on:'draws third'}]:[])]};
  }
  const a=abilityLine(text);
  if(a)return {abilities:[a],triggers:[]};
  const m=/^When(?:ever)? CARDNAME (attacks|dies|becomes tapped|deals combat damage to a player), (.+)$/.exec(text);
  const r=m&&effects(m[2]);
  return r?{abilities:[],triggers:[{...r,text,on:m[1]}]}:null;
 }
 function attachedProgram(line){
  const start=/^((?:Enchanted|Equipped) (?:creature|permanent|artifact|land)) (.+?)\.?$/.exec(line);
  if(!start||!start[2].includes('"'))return null;
  const grants=[];
  const body=start[2].replace(/"([^"]+)"/g,(_,text)=>{grants.push(grantedProgram(text));return '@';});
  if(!grants.length||grants.some(g=>!g))return null;
  const remainder=body.replace(/(?:,? and |, )has @(?:, @| and @)*/g,'')
   .replace(/(?:,? and |, )@/g,'').replace(/^has @(?: and )?/,'').trim();
  const bonus=remainder?bonusLine(start[1]+' '+remainder+'.'):null;
  return !remainder||bonus?{grants,bonus}:null;
 }
 function bonusLine(line){let m;
  const subtypeBonus=/^(Enchanted|Equipped) creature(?:(.*?) (?:and |, and ))?is an? ([A-Z][A-Za-z'-]+(?: [A-Z][A-Za-z'-]+)*) in addition to its other types\.$/.exec(line);
  if(subtypeBonus){
   const outer=subtypeBonus[1]+' creature',prefix=subtypeBonus[2]?.replace(/,$/,'').trim().replace(/, has /,' and has ');
   const bonus=prefix?bonusLine(outer+' '+prefix+'.'):{p:0,q:0,kw:[]};
   if(bonus)return {...bonus,types:subtypeBonus[3].split(' ')};
  }
  // EQUIPMENT (2026-12-10): per-land bonuses, losing a keyword, "can't be blocked", legendary-only and commander-color protection.
  if(m=/^(?:Domain — )?(?:Enchanted|Equipped) creature gets ([+-]\d+)\/([+-]\d+) for each (.+)\.$/.exec(line)){
   const spec=countSpec(m[3]);if(spec)return {p:0,q:0,kw:[],per:{n:[Number(m[1]),Number(m[2])],spec}};
  }
  if(m=/^(?:Enchanted|Equipped) creature (?:(?:gets ([+-]\d+)\/([+-]\d+) and )?is goaded)\.$/.exec(line))
   return {p:Number(m[1]||0),q:Number(m[2]||0),kw:[],goad:true};
  if(m=/^Equipped creature(?: gets ([+-]\d+)\/([+-]\d+) and)? is all creature types\.$/.exec(line))
   return {p:Number(m[1]||0),q:Number(m[2]||0),kw:[],allTypes:true};
  if(m=/^Equipped creature gets ([+-]\d+)\/([+-]\d+) and loses (flying|trample|haste)\.$/.exec(line))return {p:Number(m[1]),q:Number(m[2]),kw:[],lose:[m[3]]};
  if(m=/^As long as equipped creature is legendary, it has (.+)\.$/.exec(line)){const kw=kwList(m[1]);return kw?{p:0,q:0,kw:[],legKw:kw}:null;}
  if(m=/^Equipped creature gets ([+-]\d+)\/([+-]\d+) and has protection from each color that['’]s not in your commander['’]s color identity\.$/.exec(line))return {p:Number(m[1]),q:Number(m[2]),kw:[],proOut:true};
  if(m=/^(?:Enchanted (?:creature|permanent|artifact|land)|Equipped creature) gets ([+-]\d+)\/([+-]\d+) and can['’]t be blocked\.$/.exec(line))return {p:Number(m[1]),q:Number(m[2]),kw:['unblockable']};
  if(m=/^(?:Enchanted (?:creature|permanent|artifact|land)|Equipped creature) can['’]t be blocked(?: and has (.+?))?\.$/.exec(line)){const kw=m[1]?kwList(m[1]):[];return kw?{p:0,q:0,kw:['unblockable',...kw]}:null;}
  if(m=/^(?:Enchanted (?:creature|permanent|artifact|land)|Equipped creature) (?:gets ([+-]\d+)\/([+-]\d+)(?:,? and has (.+?))?|has (.+?))\.$/.exec(line)){const k=m[3]||m[4],kw=k?kwList(k):[];return kw?{p:Number(m[1]||0),q:Number(m[2]||0),kw}:null;}
  if(m=/^Enchanted (?:creature|permanent|artifact|land)(?:['’]s| (.+?)(?:, and its| and its|\. Its)) activated abilities can['’]t be activated( unless they['’]re mana abilities)?\.$/.exec(line)){
   const kw=[m[2]?'cant-activate-nonmana':'cant-activate'];
   const prefix=m[1]||'';
   if(/^can['’]t attack or block$/.test(prefix))kw.push('cant-attack','cant-block');
   else if(/^can['’]t block$/.test(prefix))kw.push('cant-block');
   else if(/^can['’]t attack, block, or crew Vehicles$/.test(prefix))kw.push('cant-attack','cant-block','cant-crew');
   else if(/^doesn['’]t untap during its controller['’]s untap step$/.test(prefix))kw.push('no-untap');
   else if(/^gets [+-]\d+\/[+-]\d+$/.test(prefix)){const [p,q]=prefix.match(/[+-]\d+/g).map(Number);return {p,q,kw};}
   else if(prefix)return null;
   return {p:0,q:0,kw};
  }
  if(/^Enchanted (?:creature|permanent|artifact|land) doesn['’]t untap during its controller['’]s untap step\.$/.test(line))return {p:0,q:0,kw:['no-untap']};
  // "Enchanted creature [gets -N/-0 and] loses all abilities [and doesn't untap …]" (2026-12-15).
  if(m=/^Enchanted (?:creature|permanent) (?:gets ([+-]\d+)\/([+-]\d+) and )?loses all abilities(?: and (doesn['’]t untap during its controller['’]s untap step|can['’]t become untapped))?\.$/.exec(line))
   return {p:Number(m[1]||0),q:Number(m[2]||0),kw:m[3]?['no-untap']:[],loseAll:true};
  if(m=/^Enchanted creature can['’]t (attack or block|attack|block)\.$/.exec(line))return {p:0,q:0,kw:m[1]==='block'?['cant-block']:m[1]==='attack'?['cant-attack']:['cant-attack','cant-block']};
  return null;}
 function lordLine(line){let m,kw=[];
  if(m=/^Creatures (?:your opponents control|you don['’]t control) get ([+-]\d+)\/([+-]\d+)\.$/.exec(line))
   return {opponents:true,p:Number(m[1]),q:Number(m[2]),kw:[]};
  if(m=/^(?:Each |(Other )?)?[Cc]reatures? you control with an? (\+1\/\+1) counter on (?:it|them) ha(?:s|ve) (.+)\.$/.exec(line)){
   const keywords=kwList(m[3]);if(keywords)return {other:!!m[1],counter:m[2],p:0,q:0,kw:keywords};
  }
  if(m=/^(Other )?(white|blue|black|red|green|colorless) creatures you control (?:get ([+-]\d+)\/([+-]\d+)(?: and have (.+?))?|have (.+?))\.$/i.exec(line)){
   const abilities=m[5]||m[6],keywords=abilities?kwList(abilities):[];
   if(keywords)return {other:!!m[1],color:COLOR_OF[m[2].toLowerCase()],colorless:m[2].toLowerCase()==='colorless',p:Number(m[3]||0),q:Number(m[4]||0),kw:keywords};
  }
  if(m=/^All Sliver creatures (?:get ([+-]\d+)\/([+-]\d+)(?: and have (.+?))?|have (.+?))\.$/.exec(line)){
   const abilities=m[3]||m[4],keywords=abilities?kwList(abilities):[];
   if(keywords)return {all:true,type:'Sliver',p:Number(m[1]||0),q:Number(m[2]||0),kw:keywords};
  }
  if(m=/^(Other )?creatures you control with (flying|trample|deathtouch|lifelink|vigilance|haste|menace|reach) get \+(\d+)\/\+(\d+)\.$/.exec(line))return {other:!!m[1],type:null,withKw:m[2],p:Number(m[3]),q:Number(m[4]),kw:[]};
  if(m=/^(Other )?(?:([A-Z][a-z]+) )?[Cc]reatures you control (?:get \+(\d+)\/\+(\d+)(?: and have (.+?))?|have (.+?))\.$/.exec(line)||/^(Other )?([A-Z][a-z]+?)s you control (?:get \+(\d+)\/\+(\d+)(?: and have (.+?))?|have (.+?))\.$/.exec(line)){
   const k=m[5]||m[6];if(k&&!(kw=kwList(k)))return null;return {other:!!m[1],type:m[2]||null,p:Number(m[3]||0),q:Number(m[4]||0),kw};}
  if(m=/^(Other |All |Each )?(.+?) (?:gets? ([+-]\d+)\/([+-]\d+)(?: and ha(?:s|ve) (.+?))?|ha(?:s|ve) (.+?))\.$/i.exec(line)){
   const filter=m[2].replace(/^Mounts and Vehicles you control$/,'Mount or Vehicle you control').replace(/\b(creatures|artifacts|enchantments|lands|permanents|planeswalkers|tokens)\b/gi,w=>w.slice(0,-1))
    .replace(/ your opponents control$/i,' an opponent controls');
   const target=permanentTarget((m[1]?.toLowerCase()==='other '?'other ':'')+filter);
   const spec=target&&JSON.parse(target.slice(12)),abilities=m[5]||m[6],kw=abilities?kwList(abilities):[];
   if(spec&&kw&&(m[1]||spec.owner)&&!spec.parts.some(k=>k.subtype===m[2]))return {spec,all:!spec.owner,opponents:spec.owner==='opp',
    other:spec.other,p:Number(m[3]||0),q:Number(m[4]||0),kw};
  }
  return null;}
 // Triggers and statics any permanent can have. Returns true when the line was understood (and stored on out).
 function readCondition(text){
  let m;
  text=text.trim().replace(/^there['’]s (?=an? )/i,'there is ').replace(/^(?:he|she|it)['’]s (?=(?:equipped|enchanted|modified|untapped|tapped)\b)/i,'CARDNAME is ').replace(/^(?:he|she|it) (is|has)\b/i,'CARDNAME $1');
  if(m=/^an opponent has cast an? ((?:white|blue|black|red|green)(?: or (?:white|blue|black|red|green))*) spell this turn$/i.exec(text))
   return {kind:'opponentCastColor',colors:m[1].toLowerCase().split(' or ').map(color=>COLOR_OF[color])};
  if(m=/^(?:X|9999) is (\w+) or (more|less)$/i.exec(text)){
   const n=num(m[1]);if(Number.isInteger(n))return {kind:'paidX',n,max:m[2].toLowerCase()==='less'};
  }
  if(/^you(?:['’]ve)? faced (?:a|one or more) dilemmas? this turn$/i.test(text))return {kind:'dilemma'};
  if(/^you (?:have|don['’]t have) an enduring story$/i.test(text))return {kind:'enduringStory',invert:/don['’]t/i.test(text)};
  if(m=/^any player controls an? ((?:white|blue|black|red|green)|colorless) permanent$/i.exec(text))
   return {kind:'globalColor',color:COLOR_OF[m[1].toLowerCase()]};
  if(/^you control the creature with (?:the )?greatest power(?: or tied for (?:the )?greatest power)?$/i.test(text))return {kind:'greatestCreaturePower'};
  if(/^you have the city['’]s blessing$/i.test(text))return {kind:'cityBlessing'};
  if(/^you control a creature with a counter on it$/i.test(text))return {kind:'controlCounteredCreature'};
  if(/^another creature entered the battlefield under your control this turn$/i.test(text))return {kind:'otherCreatureEntered'};
  if(/^(?:you(?:['’]re| are) the monarch)$/i.test(text))return {kind:'monarch'};
  if(/^you aren['’]t the monarch$/i.test(text))return {kind:'monarch',invert:true};
  if(/^an opponent is the monarch$/i.test(text))return {kind:'opponentMonarch'};
  if(m=/^(\w+) or more (.+? cards?) were put into graveyards from anywhere this turn$/i.exec(text)){
   const n=num(m[1]),spec=cardSpec(m[2]);
   if(n>0&&spec)return {kind:'globalGraveEntries',n,spec};
  }
  if(m=/^a (.+?) was put into your graveyard from anywhere this turn$/i.exec(text)){
   const spec=cardSpec(m[1]);if(spec)return {kind:'enteredGraveyard',spec};
  }
  if(/^an opponent discarded a card this turn$/i.test(text))return {kind:'opponentDiscard'};
  if(/^an opponent['’]s life total is less than half their starting life total$/i.test(text))return {kind:'opponentBelowHalf'};
  if(/^you (?:didn['’]t|haven['’]t) cast a spell this turn$/i.test(text))return {kind:'noSpellCast'};
  if(/^you(?:['’]ve)? cast both a creature spell and a noncreature spell this turn$/i.test(text))return {kind:'castBothTypes'};
  if(/^you gained and lost life this turn$/i.test(text))return {kind:'gainedAndLostLife'};
  if(/^CARDNAME has (?:a counter|one or more counters) on (?:it|him|her)$/i.test(text))return {kind:'sourceAnyCounter'};
  if(/^you(?:['’]ve)? cast a noncreature spell this turn$/i.test(text))return {kind:'castNoncreature'};
  if(/^you(?:['’]ve)? cast an instant or sorcery spell this turn$/i.test(text))return {kind:'castInstantSorcery'};
  // "an artifact entered the battlefield under your control this turn", "a Bird, Frog, Otter, or Rat entered …" (2026-12-15)
  if(m=/^an? ((?:[A-Za-z]+, )*(?:[A-Za-z]+,? or )?[A-Za-z]+) entered the battlefield under your control this turn$/i.exec(text)){
   const kinds=m[1].split(/,? or |, /).map(w=>w.trim());if(kinds.every(w=>/^[a-z]+$/i.test(w)))return {kind:'permEnteredThisTurn',kinds};
  }
  if(m=/^you(?:['’]ve)? sacrificed an? (artifact|creature|enchantment|land|permanent|Food|Clue|Treasure|Blood) this turn$/i.exec(text))return {kind:'sacrificedThisTurn',type:m[1]};
  if(/^an opponent has more life than you$/i.test(text))return {kind:'opponentMore',key:'life'};
  if(/^an opponent has more cards in hand than you$/i.test(text))return {kind:'opponentMore',key:'hand'};
  if(m=/^(?:there are )?(\w+) or more (creature|land|artifact|instant|sorcery) cards? (?:are )?in your graveyard$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'countCondition',n,spec:{zone:'graveyard',types:[m[2].toLowerCase()]}};
  }
  if(m=/^you control an? ((?:white|blue|black|red|green|colorless)(?: or (?:white|blue|black|red|green|colorless))+) permanent$/i.exec(text))
   return {kind:'permanentColor',colors:m[1].toLowerCase().split(' or ').map(color=>COLOR_OF[color]||'C')};
  if(m=/^you control (?:a|an|another) (.+?) with (?:a|an) ([\w+/-]+) counter on it$/i.exec(text)){
   const filter=permanentTarget(m[1]);if(filter)return {kind:'controlWithCounter',spec:JSON.parse(filter.slice(12)),
    other:/^you control another /i.test(text),key:m[2].toLowerCase()};
  }
  if(m=/^you have (\w+) or (more|less|fewer) life$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'lifeLimit',n,minimum:m[2].toLowerCase()==='more'};
  }
  if(m=/^an opponent has (\w+) or (more|less|fewer) (life|poison counters?)$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'opponentLimit',n,minimum:m[2].toLowerCase()==='more',poison:/poison/i.test(m[3])};
  }
  if(m=/^you have (\w+) or (more|fewer) cards in (?:hand|your hand)$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'handLimit',n,minimum:m[2].toLowerCase()==='more'};
  }
  if(m=/^you control (a|another) creature with power (\d+) or greater$/i.exec(text))return {kind:'power',n:Number(m[2]),other:m[1]==='another'};
  if(m=/^you control (no|at least (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)|a|an|another|(?:two|three|four|five|six|seven|eight|nine|ten|\d+) or more) (.+?)(?: other than CARDNAME)?$/i.exec(text)){
   const other=m[1].toLowerCase()==='another'||/other than CARDNAME$/i.test(text);
   const spec=countSpec((other?'other ':'')+m[2]+' you control');
   if(spec)return {kind:'countCondition',spec,n:Math.max(1,num(m[1].replace(/^at least /i,'').split(' ')[0])||1),invert:m[1].toLowerCase()==='no'};
  }
  if(m=/^you don['’]t control (?:a|an|any) (.+)$/i.exec(text)){
   const spec=countSpec(m[1]+' you control');if(spec)return {kind:'countCondition',spec,n:1,invert:true};
  }
  if(m=/^there are (\w+) or more mana values among cards in your graveyard$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'distinctMana',n};
  }
  if(m=/^(?:an opponent|one or more opponents) controls? more (creatures|artifacts|enchantments|lands) than you$/i.exec(text))
   return {kind:'moreOppType',type:m[1].toLowerCase().slice(0,-1)};
  if(m=/^CARDNAME is (equipped|enchanted|modified|untapped|tapped)$/i.exec(text))return {kind:'sourceStatus',status:m[1].toLowerCase()};
  if(m=/^CARDNAME has (a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: or (more|fewer))? ([\w +\/-]+) counters? on it$/i.exec(text))
   return {kind:'sourceCounter',n:num(m[1]),maximum:m[2]==='fewer',exact:!m[2],counter:m[3].toLowerCase()};
  if(m=/^you have (\w+) or more (experience|rad|energy) counters?$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'playerCounterCondition',key:m[2].toLowerCase(),n};
  }
  if(/^you lost life last turn$/i.test(text))return {kind:'lostLifeLastTurn'};
  if(/^you gained life last turn$/i.test(text))return {kind:'gainedLifeLastTurn'};
  if(m=/^the top card of your library is (white|blue|black|red|green|a creature card|a land card)$/i.exec(text)){
   const type=m[1].toLowerCase();
   return {kind:'topCard',color:COLOR_OF[type],type:type.startsWith('a ')?type.split(' ')[1]:null};
  }
  if(m=/^CARDNAME has (\w+|\d+) or more (charge|unlock|quest) counters on it$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'sourceCounter',counter:m[2],n};
  }
  if(m=/^CARDNAME['’]s power is (\d+) or greater$/i.exec(text))return {kind:'sourcePower',n:Number(m[1])};
  if(/^you(?:['’]ve)? committed a crime this turn$/i.test(text))return {kind:'crime'};
  if(/^it['’]s your first, second, or third turn of the game$/i.test(text))return {kind:'firstTurns',n:3};
  if(m=/^you control (a|an|another|two or more|three or more|four or more|five or more|six or more|seven or more)( other)? (.+)$/i.exec(text)){
   const opts=m[3].split(/ or (?:a |an )?/i).map(v=>v.replace(/^(Mount|Vehicle|Equipment|Plains|Island|Swamp|Mountain|Forest)s$/i,'$1'));
   if(opts.every(v=>/^(?:Mount|Vehicle|Equipment|Plains|Island|Swamp|Mountain|Forest|legendary creature|basic land)$/i.test(v)))return {kind:'typedControl',types:opts.map(v=>v.toLowerCase()),n:/^(an?|another)$/i.test(m[1])?1:num(m[1].split(' ')[0]),other:!!m[2]||m[1]==='another'};
  }
  if(m=/^you control no suspected ([A-Z][a-z]+)s$/.exec(text.replace(/^You /,'you ')))return {kind:'noSuspect',type:m[1]};
  if(/^it['’]s not suspected$|^it isn['’]t suspected$/i.test(text))return {kind:'notSuspected'};
  if(m=/^you control exactly (\w+) (.+)$/i.exec(text)){
   const n=num(m[1]),spec=countSpec(m[2]+' you control');
   if(spec&&Number.isInteger(n))return {kind:'countCondition',exact:true,spec,n};
  }
  if(m=/^you (control|don['’]t control) an? (creature|artifact|enchantment|permanent) named (.+)$/i.exec(text))
   return {kind:'namedPermanent',type:m[2].toLowerCase(),name:m[3],invert:m[1].toLowerCase()!=='control'};
  if(/^you have no cards in hand$/i.test(text))return {kind:'emptyHand'};
  if(/^there are five colors among permanents you control$/i.test(text))return {kind:'allColors'};
  if(/^you gained or lost life this turn$/i.test(text))return {kind:'lifeChanged'};
  if(/^you(?:['’]ve)? gained life this turn$/i.test(text))return {kind:'gainedLife',n:1};
  if(/^a creature died this turn$/i.test(text))return {kind:'creatureDied'};
  if(/^a creature died under your control this turn$/i.test(text))return {kind:'ownCreatureDied'};
  if(m=/^you['’]ve cast a spell with mana value (\d+) or greater this turn$/i.exec(text))return {kind:'bigCast',n:Number(m[1])};
  if(/^you put a counter on a creature this turn$/i.test(text))return {kind:'counterPut',creature:true};
  if(/^you put a counter on CARDNAME this turn$/i.test(text))return {kind:'counterPut',self:true};
  if(/^it['’]s your main phase$/i.test(text))return {kind:'yourMain'};
  if(m=/^you don['’]t control another (.+)$/i.exec(text)){const r=readCondition('you control another '+m[1]);if(r?.kind==='countCondition')return {...r,invert:!r.invert};}
  if(m=/^(two|three|four|\d+) or more (creature|artifact|land|enchantment)s entered the battlefield under your control this turn$/i.exec(text))return {kind:'permEnteredCount',n:num(m[1]),type:m[2].toLowerCase()};
  if(/^CARDNAME attacked this turn$/i.test(text))return {kind:'selfAttacked'};
  if(m=/^defending player controls no (.+)$/i.exec(text)){const r=readCondition('you control no '+m[1].replace(/^([A-Z]\w+) creatures$/,'$1s'));if(r?.kind==='countCondition')return {...r,defender:true};}
  if(/^a card left your graveyard this turn$/i.test(text))return {kind:'graveLeft'};
  if(/^CARDNAME didn['’]t enter the battlefield this turn$/i.test(text))return {kind:'notEnteredThisTurn'};
  if(m=/^(two|three|four|\d+) or more creatures died this turn$/i.exec(text))return {kind:'diedCount',n:num(m[1])};
  if(m=/^you(?:['’]ve)? gained (\d+) or more life this turn$/i.exec(text))return {kind:'gainedLife',n:Number(m[1])};
  if(m=/^you['’]ve cast (two|three|four|five|\d+) or more instant and sorcery spells this turn$/i.exec(text))return {kind:'instantSorceryCount',n:num(m[1])};
  if(m=/^(two|three|four|five|\d+) or more sources you controlled dealt damage this turn$/i.exec(text))return {kind:'damageSources',n:num(m[1])};
  if(/^it['’]s the first combat phase of the turn$/i.test(text))return {kind:'firstCombat'};
  if(m=/^(two|three|four|five|\d+) or more creatures attacked this turn$/i.exec(text))return {kind:'attackCount',n:num(m[1])};
  if(m=/^you attacked with (two|three|four) or more creatures this turn$/i.exec(text))return {kind:'attackCount',n:num(m[1])};
  if(/^you descended this turn$/i.test(text))return {kind:'descended'};
  if(/^there are four or more card types among cards in your graveyard$/i.test(text))return {kind:'delirium'};
  if(/^you['’]ve scried or surveilled this turn$/i.test(text))return {kind:'scried'};
  if(m=/^there are (four|five|six|seven|eight|nine|ten|fourteen|fifteen|\d+) or more (permanent )?cards in your graveyard$/i.exec(text)){
   const n=m[1]==='fourteen'?14:num(m[1]);if(Number.isInteger(n))return {kind:'graveCount',n,permanent:!!m[2]};
  }
  if(m=/^(two|three|four) or more nonland permanents entered the battlefield under your control this turn$/i.exec(text))return {kind:'nonlandEntered',n:num(m[1])};
  if(m=/^creatures you control have total (power|toughness) (\d+) or greater$/i.exec(text))return {kind:'teamStat',stat:m[1],n:Number(m[2])};
  if(m=/^you['’]ve drawn (two|three|four) or more cards this turn$/i.exec(text))return {kind:'drawn',n:num(m[1])};
  if(m=/^you control (a|an|another|two or more|three or more|four or more|five or more|six or more|seven or more) (?:(tapped|untapped) )?(creatures?|lands?|artifacts?|enchantments?|[A-Z][a-z]+)$/i.exec(text)){
   const word=m[3],type=/^(?:creatures?|lands?|artifacts?|enchantments?)$/i.test(word)?word.toLowerCase().replace(/s$/,''):word;
   return {kind:'control',n:m[1]==='another'?1:num(m[1].split(' ')[0]),type,tapped:m[2],other:m[1]==='another'};
  }
  if(m=/^you['’]ve cast (two|three|four) or more spells this turn$/i.exec(text))return {kind:'castCount',n:num(m[1])};
  if(/^you haven['’]t cast a spell from your hand this turn$/i.test(text))return {kind:'noHandSpell'};
  if(/^you cast it$|^it was cast$/i.test(text))return {kind:'enteredCast'};
  if(/^a creature is attacking you$/i.test(text))return {kind:'attackedByCreature'};
  if(/^(?:CARDNAME|it) is tapped$/i.test(text))return {kind:'sourceTapped'};
  if(/^it['’]s attacking$/i.test(text))return {kind:'sourceAttacking'};
  if(/^it['’]s your turn$/i.test(text))return {kind:'yourTurn'};
  if(/^an Equipment or Spacecraft entered (?:the battlefield )?under your control this turn$/i.test(text))return {kind:'equipmentOrSpacecraftEntered'};
  if(m=/^you control (\w+) or more untapped lands$/i.exec(text)){
   const n=num(m[1]),spec=countSpec('untapped lands you control');if(n>0)return {kind:'countCondition',n,spec};
  }
  if(m=/^you control another (white|blue|black|red|green|colorless) creature$/i.exec(text))return {kind:'otherColorCreature',color:COLOR_OF[m[1].toLowerCase()],colorless:m[1].toLowerCase()==='colorless'};
  if(/^an opponent lost life this turn$/i.test(text))return {kind:'opponentLostLife'};
  if(/^you(?:['’]ve)? lost life this turn$/i.test(text))return {kind:'lostLife'};
  if(/^CARDNAME or another artifact entered the battlefield under your control this turn$/i.test(text))return {kind:'artifactEntered'};
  if(/^you attacked this turn$/i.test(text))return {kind:'attacked'};
  if(/^a permanent left the battlefield under your control this turn$/i.test(text))return {kind:'left'};
  if(/^a nonland permanent left the battlefield this turn or a spell was warped this turn$/i.test(text))return {kind:'void'};
  if(/^an opponent controls more lands than you$/i.test(text))return {kind:'moreOppLand'};
  if(m=/^you control (?:at least )?(\w+) or more creatures with different powers$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'distinctPower',n};
  }
  if(m=/^(?:there are )?(\w+) or more (permanent )?cards (?:are )?in your graveyard$/i.exec(text)){
   const n=num(m[1]);if(Number.isFinite(n))return {kind:'graveCount',n,permanent:!!m[2]};
  }
  if(m=/^(?:there (?:is an?|are (\w+) or more)) (.+? cards?) in your graveyard$/i.exec(text)){
   const spec=cardSpec(m[2]),n=m[1]?num(m[1]):1;
   if(spec&&n>0)return {kind:'graveSpec',spec,n};
  }
  if(m=/^you control (?:an?|another|(\w+) or more) (.+?)$/i.exec(text)){
   const noun=m[2].replace(/ (?:with a counter on it)$/i,' with one or more counters on it')
    .replace(/\b(creatures|artifacts|enchantments|lands|permanents|tokens)\b/gi,w=>w.slice(0,-1));
   const filter=permanentTarget(noun),n=m[1]?num(m[1]):1;
   if(filter&&n>0)return {kind:'controlFilter',spec:JSON.parse(filter.slice(12)),n,other:/^you control another /i.test(text)};
  }
  for(const op of ['or','and'])for(const match of text.matchAll(new RegExp(' '+op+' ','ig'))){
   const left=readCondition(text.slice(0,match.index)),right=left&&readCondition(text.slice(match.index+match[0].length));
   if(left&&right)return {kind:'logical',op,left,right};
  }
  return null;
 }
 function eventEffects(body,subject=false){
  const measured=/\bthat (?:much|many)\b/i.test(body);
  const text=measured?body.replace(/\bthat (?:much|many)\b/gi,String(COUNT)):body;
  if(subject&&!/\btarget\b/i.test(text)){
   const pointer=/(?:it|that (?:creature|permanent))/i;
   const direct=/^(?:it|that (?:creature|permanent)) (?:gets|gains|has|can['’]t) /i.test(text)?
    text.replace(pointer,'Target creature'):text.replace(new RegExp(' '+pointer.source+'(?=\\.| |$)','i'),' target creature');
   const r=direct!==text&&effect(direct);
   if(r?.target&&['pump','counters','namedCounters','destroy','exile','bounce','tap','untapTarget','freeze','copyPermanent','goad'].includes(r.e.t))
    return {target:null,effects:[{...r.e,eventSubject:true,eventAmount:measured}]};
  }
  const program=effects(text);
  if(program&&(!subject||!program.effects.some(e=>e.ref))&&(!measured||program.effects.some(e=>countFields.some(key=>Math.abs(e[key])===COUNT))))
   return measured?{...program,effects:program.effects.map(e=>({...e,eventAmount:true}))}:program;
  return null;
 }
 function bindEvent(rule,subject,value,thatPlayer){
  const effects=rule.effects.map(e=>({...e,...(e.eventSubject?{subjectId:subject?.id,subjectEntry:subject?.entrySerial}:{}),
   ...(e.eventAmount?{countSpec:{measure:'event',value}}:{})}));
  return {...rule,effects,thatPlayer};
 }
 function permanentLine(line,out){let m,r;const hook=h=>{out.hooks=[...(out.hooks||[]),h];return true;};
  // Generic "Whenever you gain life, <effect>." (2026-12-15)
  if(m=/^Whenever you gain life, (?!.*\bthat much\b)(.+)$/.exec(line)){const r=effects(m[1]);if(r&&!r.target)return hook({on:'youGainFixed',r:{...r,text:line}});}
  if(/^If an opponent would lose life during your turn, they lose twice that much life instead\.$/.test(line))
   return hook({on:'opponentLifeDouble'});
  if(/^If a creature you control that entered this turn would deal damage, it deals twice that much damage instead\.$/.test(line))
   return hook({on:'newCreatureDamageDouble'});
  if(m=/^Whenever you tap an untapped (creature|artifact|land|permanent) an opponent controls, (.+)$/.exec(line)){
   const r=effects(m[2]);if(r)return hook({on:'tapOpponent',kind:m[1],r:{...r,text:line}});
  }
  if(m=/^Whenever CARDNAME enters(?: the battlefield)? or becomes tapped, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r){hook({on:'namedArrival',r:{...r,text:line}});return hook({on:'selfTap',r:{...r,text:line}});}
  }
  if(m=/^(?:[\p{L}\p{N} '’-]+ — )?Whenever CARDNAME becomes tapped( during your turn| while it has an? ([+\-\w/]+) counter on it)?, (.+)$/.exec(line)){
   const once=/\. This ability triggers only once each turn\.$/.test(m[3]);
   const body=m[3].replace(/ This ability triggers only once each turn\.$/,''),intervening=/^if ([^,]+), (.+)$/i.exec(body);
   const cond=intervening&&readCondition(intervening[1]),r=effects(cond?intervening[2]:body);
   if(r)return hook({on:'selfTap',own:m[1]===' during your turn',counter:m[2],once,r:{...r,...(cond?{cond}:{}),text:line}});
  }
  if(m=/^Whenever a creature you control becomes tapped during your turn, if it['’]s the first time that creature has become tapped this turn, untap it\.$/.exec(line))
   return hook({on:'firstFriendlyTap',text:line});
  if(m=/^(?:[\p{L}\p{N} '’-]+ — )?(Nonbasic lands|Creatures|Artifacts|Artifacts and creatures)( your opponents control)? enter(?: the battlefield)? tapped\.$/u.exec(line)){
   const noun=m[1].toLowerCase().replace(/\b(creatures|artifacts|lands)\b/g,word=>word.slice(0,-1)).replace(' and ',' or '),spec=permanentTarget(noun);
   if(spec)return hook({on:'entryTapped',opp:!!m[2],spec:JSON.parse(spec.slice(12)),label:line.split(' — ')[1]?line.split(' — ')[0]:null});
  }
  if(m=/^(?:Each )?(other )?(creatures?|[A-Z][\w'-]+s?|Vehicle and creature) you control enters? with (?:an additional|one additional|a) \+1\/\+1 counter on (?:it|them)(?: for each (.+))?\.$/i.exec(line)){
   const noun=m[2].replace(/s$/,'').replace(' and ',' or '),spec=permanentTarget(noun);
   const count=m[3]?countSpec(m[3].replace('already control','control')):null;
   if(spec&&(!m[3]||count))return hook({on:'entryCounters',other:!!m[1],spec:JSON.parse(spec.slice(12)),count});
  }
  if(m=/^(Spells|Creature spells|Artifact spells|Noncreature spells) you cast have affinity for (.+)\.$/.exec(line)){
   const count=affinityCount(m[2]);
   if(count)return hook({on:'affinityGrant',kind:m[1]==='Spells'?'any':m[1].split(' ')[0].toLowerCase(),count});
  }
  if(m=/^Whenever (you face|an opponent faces) a dilemma, (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'dilemma',own:m[1]==='you face',r:{...r,text:line}});
  }
  if(m=/^(Players|Each player|Each opponent|Your opponents|You) can['’]t draw more than (\w+) cards? each turn\.$/.exec(line)){
   const n=num(m[2]);
   if(Number.isInteger(n))return hook({on:'drawLimit',n,scope:m[1]==='You'?'own':/opponent/i.test(m[1])?'opp':null});
  }
  if(m=/^(As long as CARDNAME is untapped, )?(players|your opponents|you) can['’]t untap more than (\w+) (permanents?|lands?) during (?:their|your) untap steps?\.$/i.exec(line)){
   const n=num(m[3]),subject=m[2].toLowerCase();
   if(Number.isInteger(n))return hook({on:'untapLimit',n,untapped:!!m[1],lands:/lands?/i.test(m[4]),scope:subject==='you'?'own':subject==='your opponents'?'opp':null});
  }
  if(m=/^(Each player skips their draw step|Your opponents skip their draw steps)\.$/.exec(line))
   return hook({on:'skipDraw',opponents:m[1].startsWith('Your opponents')});
  if(m=/^(Players|Your opponents|You) can['’]t gain life\.$/.exec(line))
   return hook({on:'lifeGainRestriction',scope:m[1]==='You'?'own':m[1]==='Your opponents'?'opp':null});
  if(m=/^You have (hexproof(?: from .+)?|shroud)\.$/.exec(line)){
   const kw=kwList(m[1]);if(kw)return hook({on:'playerProtection',kw});
  }
  if(m=/^Eerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, (.+)$/.exec(line)){
   if(/^you may return this card from your graveyard to your hand\.$/.test(m[1]))
    return hook({on:'eerieGrave',r:{text:line,effects:[{t:'eerieRecover'}]}});
   const r=effects(m[1]);
   if(r)return hook({on:'eerie',r:{...r,text:line}});
  }
  if(m=/^Whenever CARDNAME attacks (the player with the most life or tied for most life|while you have the most life or are tied for most life), (.+)$/.exec(line)){
   const r=effects(m[2].replace(/^it can(['’])t be blocked/,'CARDNAME can$1t be blocked'));
   if(r)return hook({on:'mostLifeAttack',defender:m[1].startsWith('the player'),r:{...r,text:line}});
  }
  if(m=/^(When CARDNAME enters(?: the battlefield)?|Whenever CARDNAME attacks|Whenever you cast your first noncreature spell each turn), (empower .+)$/i.exec(line)){
   const r=effects(m[2]);
   if(r?.effects[0]?.t==='empowerJace')return hook({on:m[1].includes('enters')?'empowerArrival':m[1].includes('attacks')?'empowerAttack':'empowerCast',r:{...r,text:line}});
  }
  if(m=/^(When CARDNAME enters(?: the battlefield)?|Whenever CARDNAME attacks|At the beginning of (your end step|your first main phase|combat on your turn)), (.+\bblight\b.*|blight .+)$/i.exec(line)){
   const r=effects(m[3]);
   if(r&&!r.target&&r.effects.some(e=>e.t==='blight'||e.decline?.some(d=>d.t==='blight'))){
    const phase=m[2]?{'your end step':'end','your first main phase':'main1','combat on your turn':'begin-combat'}[m[2]]:null;
    return hook({on:phase?'blightPhase':m[1].includes('enters')?'blightArrival':'blightAttack',phase,r:{...r,text:line}});
   }
  }
  if(m=/^(When CARDNAME enters(?: the battlefield)?|Whenever CARDNAME attacks|At the beginning of combat on your turn), (you may collect evidence .+|collect evidence .+)$/i.exec(line)){
   const r=effects(m[2]);
   if(r&&!r.target&&r.effects.some(e=>e.t==='collectEvidence'))return hook({on:m[1].includes('enters')?'evidenceActionArrival':m[1].includes('attacks')?'evidenceActionAttack':'evidenceActionCombat',r:{...r,text:line}});
  }
  if(m=/^Whenever you get (?:one or more )?(?:\{E\}|energy counters?), (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'gainEnergy',r:{...r,text:line}});
  }
  if(m=/^Whenever you collect evidence, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'evidenceCollected',r:{...r,text:line}});
  }
  if(m=/^When CARDNAME enters(?: the battlefield)?, you may search your library for (a card|(?:up to (two|three|four)|any number of) cards) named CARDNAME, reveal (?:it|them), put (?:it|them) into your hand, then shuffle\.$/.exec(line)){
   const n=m[2]?num(m[2]):m[1]==='a card'?1:null;
   return hook({on:'namedArrival',r:{text:line,effects:[{t:'namedSearch',n}]}});
  }
  if(m=/^Each player can['’]t cast more than one (noncreature )?spell each turn\.$/.exec(line))
   return hook({on:'castLimit',kind:m[1]?'noncreature':'all'});
  if(/^Each player who has cast a nonartifact spell this turn can['’]t cast additional nonartifact spells\.$/.test(line))
   return hook({on:'castLimit',kind:'nonartifact'});
  if(/^Nonbasic lands your opponents control enter tapped\.$/.test(line))return hook({on:'opposingNonbasicTapped'});
  if(m=/^Opus — Whenever you cast an instant or sorcery spell, (.+)$/.exec(line)){
   const discard=/^Draw a card\. Then discard a card unless five or more mana was spent to cast that spell\.$/i.test(m[1]);
   if(discard)return hook({on:'opus',normal:{target:null,effects:[{t:'draw',n:1},{t:'discard',n:1,who:'self'}]},
    increased:{target:null,effects:[{t:'draw',n:1}]},text:line});
   const split=/^(.+?\.) If five or more mana was spent to cast that spell, (.+)$/.exec(m[1]);
   if(split){
    const instead=/ instead\.$/.test(split[2]),normal=effects(split[1]);
    const text=split[2].replace(/ instead\.$/,'.').replace(/^that player mills /i,'Target player mills ');
    const increased=effects(text);
    if(normal&&increased&&(!increased.target||normal.target===increased.target)){
     return hook({on:'opus',normal,increased:{target:increased.target||normal.target,
      effects:instead?increased.effects:[...normal.effects,...increased.effects]},text:line});
    }
   }
  }
  if(m=/^Firebending X, where X is (CARDNAME['’]s power|the number of creatures you control)\.$/.exec(line)){
   return hook({on:'firebending',amount:m[1].startsWith('CARDNAME')?'power':'creatures'});
  }
  if(m=/^Whenever you expend (\d+), (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'expend',n:Number(m[1]),r:{...r,text:line}});
  }
  if(m=/^CARDNAME gets ([+-]\d+)\/([+-]\d+)(?: and has (.+?))?\.$/.exec(line)){
   const kw=m[3]?kwList(m[3]):[];
   if(kw){out.self={p:Number(m[1]),q:Number(m[2]),kw,life:null};return true;}
  }
  if(m=/^Whenever a face-down (creature|permanent) you control enters(?: the battlefield)?, (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'faceDownEntry',creature:m[1]==='creature',r:{...r,text:line}});
  }
  if(/^Whenever a face-down permanent you control is turned face up, put a \+1\/\+1 counter on it and a \+1\/\+1 counter on CARDNAME\.$/.test(line))
   return hook({on:'turnFaceUp',text:line,alsoSelf:true});
  if(/^Whenever you turn a permanent face up, put a \+1\/\+1 counter on it\.$/.test(line))
   return hook({on:'turnFaceUp',text:line});
  if(m=/^Whenever an enchanted creature you control deals combat damage to a player, (.+)$/.exec(line)){
   r=effects(m[1]);if(r)return hook({on:'enchantedHit',r:{...r,text:line}});
  }
  if(m=/^Whenever one or more creatures you control (each with power greater than its base power|with \+1\/\+1 counters on them) deals? combat damage to a player, (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'groupHit',filter:m[1].startsWith('each')?'aboveBase':'hasCounters',r:{...r,text:line}});
  }
  // "Whenever one or more Allies you control deal combat damage to a player, …" (2026-12-15).
  if(m=/^Whenever one or more ([A-Z][a-z]+) you control deal combat damage to a player, (.+)$/.exec(line)){
   const one=m[1].replace(/ies$/,'y').replace(/(Elv|Dwarv|Wolv)es$/,(w,a)=>a.slice(0,-1)+'f').replace(/([^s])s$/,'$1'),spec=permanentTarget(one+' you control');
   r=spec?.startsWith('perm-filter:')&&effects(m[2]);if(r)return hook({on:'groupHit',spec:JSON.parse(spec.slice(12)),r:{...r,text:line}});
  }
  if(m=/^Whenever one or more creatures you control deal combat damage to a player, (.+)$/.exec(line)){r=effects(m[1]);if(r)return hook({on:'groupHit',r:{...r,text:line}});}
  if(m=/^Whenever CARDNAME blocks a creature with flying, CARDNAME gets ([+-]\d+)\/([+-]\d+) until end of turn\.$/.exec(line))
   return hook({on:'blocksFlying',text:line,p:Number(m[1]),q:Number(m[2])});
  if(m=/^Whenever CARDNAME (blocks|becomes blocked by|blocks or becomes blocked by) a creature, CARDNAME deals (\d+) damage to that creature\.$/.exec(line))
   return hook({on:'combatPairDamage',blocks:m[1].startsWith('blocks'),blocked:m[1].includes('becomes blocked'),n:Number(m[2]),text:line});
  if(m=/^Whenever CARDNAME (blocks(?: or becomes blocked)?|becomes blocked), (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'blockEvent',blocks:m[1].startsWith('blocks'),blocked:m[1].includes('becomes blocked'),r:{...r,text:line}});
  }
  if(m=/^Whenever one or more suspected creatures you control attack, (.+)$/.exec(line)){
   r=effects(m[1]);if(r)return hook({on:'suspectAttack',r:{...r,text:line}});
  }
  if(m=/^Whenever a creature you control with menace attacks, (.+)$/.exec(line)){
   r=effects(m[1]);if(r)return hook({on:'menaceAttack',r:{...r,text:line}});
  }
  if(m=/^Whenever you attack while (.+?), (.+)$/.exec(line)){
   const cond=readCondition(m[1]),r=cond&&effects(m[2]);
   if(r)return hook({on:'attack',cond,r:{...r,text:line}});
  }
  if(m=/^Whenever one or more of your opponents are attacked, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'opponentsAttacked',r:{...r,text:line}});
  }
  if(m=/^Whenever you attack, (.+)$/.exec(line)){r=effects(m[1]);if(r)return hook({on:'attack',r:{...r,text:line}});}
  if(m=/^Whenever a creature you control attacks alone, it gets ([+-]\d+)\/([+-]\d+) and gains (.+?) until end of turn\.$/.exec(line)){
   const kw=kwList(m[3]);if(kw)return hook({on:'attackAlone',p:Number(m[1]),q:Number(m[2]),kw,text:line});
  }
  if(m=/^Alliance — Whenever another creature you control enters(?: the battlefield)?, CARDNAME gets ([+-]\d+)\/([+-]\d+) until end of turn\.$/.exec(line))
   return hook({on:'alliancePump',p:Number(m[1]),q:Number(m[2]),text:line});
  if(m=/^Whenever an? ([A-Z][a-z-]+) you control deals combat damage to a player, (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'typedHit',type:m[1],r:{...r,text:line}});
  }
  // "Whenever a creature you control with deathtouch deals combat damage to a player, …" (2026-12-15).
  if(m=/^Whenever an? ((?:\w+ )*creature) you control (with \w+ |with (?:a|one or more) (?:(\+1\/\+1) )?counters? on it )?deals combat damage to a player, (.+)$/.exec(line)){
   const counted=/counter/.test(m[2]||''),base=(m[1]!=='creature'||m[2])&&permanentTarget(m[1]+' you control'+(m[2]&&!counted?' '+m[2].trim():''));
   const spec=base&&counted?'perm-filter:'+JSON.stringify({...JSON.parse(base.slice(12)),counter:{key:m[3]||null,present:true}}):base;m[3]=m[4];
   r=spec?.startsWith('perm-filter:')&&effects(m[3]);
   if(r&&!r.target)return hook({on:'filteredHit',spec:JSON.parse(spec.slice(12)),r:{...r,text:line}});
  }
  if(/^Whenever a creature you control deals combat damage to a player, you may exile it, then return it to the battlefield under its owner['’]s control\.$/.test(line))
   return hook({on:'blinkHit',r:{text:line,effects:[{t:'blink',eventSubject:true,choose:true,label:'Exile and return the attacking creature'}]}});
  if(m=/^Whenever a creature you control deals combat damage to a player, (?:you may )?(.+)$/.exec(line)){r=effects(m[1]);if(r&&!r.target)return hook({on:'allyHit',effects:r.effects});}
  if(m=/^Whenever (CARDNAME or )?another creature you control dies, you gain life equal to its (power|toughness)\.$/.exec(line))
   return hook({on:'typedDeath',self:!!m[1],types:['creature'],gainBy:m[2],r:{text:line,effects:[]}});
  if(m=/^Whenever an? ([A-Z][a-z]+) creature you control dies, (.+)$/.exec(line)){
   const r=effects(m[2]);if(r)return hook({on:'typedDeath',selfTyped:true,types:['creature'],subtype:m[1],r:{...r,text:line}});
  }
  if(m=/^Whenever (CARDNAME or )?another (creature or artifact|artifact or creature|[A-Z][a-z]+) you control dies, (.+)$/.exec(line)){
   const r=effects(m[3]);if(r)return hook({on:'typedDeath',self:!!m[1],types:m[2].toLowerCase().split(' or '),r:{...r,text:line}});
  }
  if(m=/^Whenever (another creature you control|a creature you control|another nontoken creature you control|a nontoken creature you control|another creature|a creature|CARDNAME or another creature you control|CARDNAME or another creature) dies, (.+)$/.exec(line)){r=effects(m[2]);if(r)return hook({on:'dies',who:/you control/.test(m[1])?'ally':'any',self:/CARDNAME/.test(m[1]),other:/another|CARDNAME/.test(m[1]),nontoken:/nontoken/.test(m[1]),r:{...r,text:line}});}
  if(m=/^When there are (two|three|four|five|\d+) or more ([a-z-]+) counters on CARDNAME, exile it\. If you do, you gain (\d+) life\.$/.exec(line))
   return hook({on:'counterThresholdExile',n:num(m[1]),key:m[2],life:Number(m[3]),text:line});
  if(m=/^Whenever (?:a|another) creature you control with one or more counters on it dies, (Exile that many cards from the top of your library\. .+)$/i.exec(line)){
   const r=effects(m[1]);
   if(r)return hook({on:'filteredDeparture',counter:true,spec:JSON.parse(permanentTarget(
    (line.startsWith('Whenever another')?'other ':'')+'creature you control').slice(12)),r:{...r,text:line}});
  }
  if(m=/^Whenever (another|an?|one or more(?: other)?) (.+?) (dies|die|leaves? the battlefield|is put into a graveyard from the battlefield), (?:if (?:it|they) had (?:a counter|one or more counters) on (?:it|them), )?(.+)$/.exec(line)){
   const [,quantity,noun,action,body]=m,group=quantity.startsWith('one or more');
   const kind=noun.replace(/\b(creatures|artifacts|enchantments|permanents|tokens)\b/g,w=>w.slice(0,-1))
    .replace(/ under your control$/,' you control');
   const target=permanentTarget((/another|other/.test(quantity)?'other ':'')+kind),r=target&&effects(body);
   if(r&&(!group||r.effects[0]?.t==='once'))
    return hook({on:'filteredDeparture',leave:action.includes('leave'),counter:/, if (?:it|they) had |with one or more counters on it/.test(line),
     spec:JSON.parse(target.slice(12)),r:{...r,text:line}});
  }
  if(m=/^Whenever (another|an?) (.+?) (dies|is put into a graveyard from the battlefield), (.+)$/.exec(line)){
   const kind=m[2].replace(/ under your control$/,' you control');
   const target=permanentTarget((m[1]==='another'?'other ':'')+kind);
   const r=target&&effects(m[4]);
   if(r)return hook({on:'permanentDeath',spec:JSON.parse(target.slice(12)),r:{...r,text:line}});
  }
  if(m=/^Whenever you draw a card, (.+)$/.exec(line)){r=effects(m[1]);if(r)return hook({on:'youDraw',r:{...r,text:line}});}
  if(m=/^Whenever you draw your second card each turn, (.+)$/.exec(line)){r=effects(m[1]);if(r)return hook({on:'youDraw',nth:2,r:{...r,text:line}});}
  if(/^Whenever a Dragon you control enters(?: the battlefield)?, put a \+1\/\+1 counter on CARDNAME\. Until end of turn, CARDNAME becomes a Dragon in addition to (?:its|his|her) other types and gains flying\.$/.test(line))
   return hook({on:'enterWatch',types:['Dragon'],r:{text:line,effects:[{t:'dragonArrival'}]}});
  if(m=/^Whenever (?:(CARDNAME or )?another |an? )?(nontoken )?(creature or artifact|artifact or creature|artifact and\/or creature|[A-Z][a-z]+|[a-z]+) you control enters(?: the battlefield)?, (.+)$/.exec(line)){
   const types=m[3].split(/ (?:or|and\/or) /),other=/^Whenever another /.test(line);
   const named=m[4].replace(/^(?:it|that creature) explores\.$/,'Entered creature explores.').replace(/^(Put .+ on) (?:it|that creature)\.$/,'$1 the entering creature.');
   const r=effects(named);
   // Ordinary creature watchers already run through the creature-entry rules.
   if(r&&(types.some(t=>t.toLowerCase()!=='creature')||m[1]||r.effects.some(e=>e.entered)||r.target))return hook({on:'enterWatch',types,nontoken:!!m[2],other,self:!!m[1],r:{...r,text:line}});
  }
  if(m=/^When an? ([A-Z][a-z]+) you control enters(?: the battlefield)?, return CARDNAME to its owner['’]s hand\.$/.exec(line)){out.allyEnters=[{t:'bounceSelf'}];out.allyKind=m[1];return true;}
  if(/^Creatures you control have "\{T\}: Add one mana of any color\."$/.test(line)){out.rite=true;return true;}
  if(m=/^Whenever one or more other creatures you control with power (\d+) or less enter(?: the battlefield)?, (.+)$/.exec(line)){r=effects(m[2]);if(r&&!r.target&&r.effects[0]?.t==='once'){out.allyEnters=r.effects;out.allyEntersMax=Number(m[1]);return true;}}
  if(m=/^Whenever a player casts an instant or sorcery spell, (.+)$/.exec(line)){r=effects(m[1]);if(r&&!r.target)return hook({on:'anyCast',kind:'instant-sorcery',effects:r.effects});}
  // "Whenever you cast a spell that's white, blue, black, or red, …" (2026-12-15)
  if(m=/^Whenever you cast a spell that['’]s ((?:(?:white|blue|black|red|green),? )+or (?:white|blue|black|red|green)), (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'colorCast',colors:m[1].split(/,? or |, /).map(w=>COLOR_OF[w.trim()]),scope:'own',r:{...r,text:line}});
  }
  if(m=/^Whenever (you cast|a player casts|an opponent casts) a (white|blue|black|red|green|multicolored|colorless) spell, (.+)$/.exec(line)){
   r=effects(m[3]);const scope=m[1]==='you cast'?'own':m[1]==='an opponent casts'?'opp':null;
   if(r)return hook({on:'colorCast',color:COLOR_OF[m[2]]||m[2],scope,r:{...r,text:line}});
  }
  if(m=/^Whenever a player casts a (white|blue|black|red|green) spell, you may pay \{(\d+)\}\. If you do, untap target permanent\.$/.exec(line))
   return hook({on:'colorCast',color:COLOR_OF[m[1]],r:{text:line,target:'perm:permanent',effects:[{t:'payOffer',cost:'{'+m[2]+'}',life:0,
    reward:{effects:[{t:'untapTarget'}]}}]}});
  if(m=/^Whenever a player casts a (white|blue|black|red|green) spell, you may gain (\d+) life\.$/.exec(line))
   return hook({on:'colorCast',color:COLOR_OF[m[1]],r:{text:line,effects:[{t:'optionalGain',n:Number(m[2])}]}});
  if(m=/^Whenever a player casts a (white|blue|black|red|green) spell, you may pay \{(\d+)\}\. If you do, you gain (\d+) life\.$/.exec(line)){
   return hook({on:'colorCast',color:COLOR_OF[m[1]],r:{text:line,effects:[{t:'payOffer',cost:'{'+m[2]+'}',life:0,
    reward:{effects:[{t:'gain',n:Number(m[3])}]}}]}});
  }
  // Rhystic Study, Esper Sentinel: the caster may pay, or you draw.
  if(m=/^Whenever an opponent casts (a|a noncreature|an instant or sorcery|their first noncreature) spell(?: each turn)?, (?:you may )?draw a card unless that player pays \{(\d+|X)\}(, where X is CARDNAME['’]s power)?\.$/.exec(line)){if(m[2]==='X'&&!m[3])return false;return hook({on:'oppCast',kind:m[1]==='a'?'any':m[1]==='an instant or sorcery'?'instant-sorcery':'noncreature',first:/first/.test(m[1]),n:m[2]==='X'?'power':Number(m[2]),effects:[{t:'draw',n:1}]});}
  if(m=/^Whenever one or more other creatures die, (.+)$/.exec(line)){r=effects(m[1]);if(r&&!r.target&&r.effects[0]?.t==='once')return hook({on:'dies',who:'any',self:false,other:true,nontoken:false,r:{...r,text:line}});}
  if(/^Whenever you discard one or more cards, put that many \+1\/\+1 counters on CARDNAME\.$/.test(line))
   return hook({on:'discardCounters',text:line});
  if(m=/^Whenever an opponent draws a card, they lose (\d+) life\.$/.exec(line))return hook({on:'oppDraw',n:Number(m[1])});
  if(m=/^Whenever you lose life(?: for the first time each turn)?, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'youLose',first:line.includes('first time'),r:{...r,text:line}});
  }
  if(m=/^Whenever you gain life, each opponent loses (\d+) life\.$/.exec(line))
   return hook({on:'youGainFixed',r:{text:line,effects:[{t:'drain',n:Number(m[1]),who:'opponents'}]}});
  if(m=/^Whenever you gain life, (target|each) opponent loses that much life\.$/.exec(line))return hook({on:'youGain',who:m[1]});
  if(/^Whenever an opponent loses life, you gain that much life\.$/.test(line))return hook({on:'oppLose'});
  if(m=/^Creatures can['’]t attack you(?: or planeswalkers you control)? unless their controller pays \{(\d+)\} for each creature they control that['’]s attacking you\.$/.exec(line)){out.attackTax=Number(m[1]);return true;}
  if(m=/^If one or more \+1\/\+1 counters would be put on a (creature|permanent) you control, that many plus one \+1\/\+1 counters are put on (?:it|that permanent|that creature) instead\.$/.exec(line))
   return hook({on:'extraPlusCounter',creature:m[1]==='creature'});
  if(/^If (?:an effect would create one or more tokens under your control, it creates twice that many of those tokens instead|one or more tokens would be created under your control, twice that many of those tokens are created instead)\.$/.test(line)){out.tokenDouble=true;return true;}
  if(m=/^During your turn, CARDNAME has (.+)\.$/.exec(line)){const kw=kwList(m[1]);if(kw){out.self={p:0,q:0,kw,life:null,turn:true};return true;}}
  // Werewolves: turn over at the start of a turn, counting the spells cast last turn.
  if(/^If CARDNAME would be put into a graveyard from anywhere, exile it instead\.$/.test(line)){out.exileInstead=true;return true;}
  if(/^At the beginning of each upkeep, if no spells were cast last turn, transform CARDNAME\.$/.test(line)){out.wolf='night';return true;}
  if(/^At the beginning of each upkeep, if a player cast two or more spells last turn, transform CARDNAME\.$/.test(line)){out.wolf='day';return true;}
  // CHOSEN COLOR (2026-12-10): the color is chosen as it enters (the deck's most common color).
  if(/^As CARDNAME enters(?: the battlefield)?, choose a color\.$/.test(line)){out.chooseColor=true;return true;}
  if(m=/^Creatures you control of the chosen color get ([+-]\d+)\/([+-]\d+)\.$/.exec(line)){out.lords.push({other:false,type:'*color',p:Number(m[1]),q:Number(m[2]),kw:[]});return true;}
  if(/^As CARDNAME enters(?: the battlefield)?, choose a creature type\. CARDNAME enters(?: the battlefield)? with a fellowship counter on it for each creature you control of the chosen type\.$/.test(line)){out.chooseType=true;out.fellowship=true;return true;}
  if(m=/^Creatures you control of the chosen type get \+(\d+)\/\+(\d+) for each fellowship counter on CARDNAME\.$/.exec(line)){out.lords.push({other:false,type:'*chosen',p:Number(m[1]),q:Number(m[2]),kw:[],per:'fellowship'});return true;}
  if(/^Whenever a creature you control of the chosen type enters or attacks, draw a card\.$/.test(line)){out.kindredDraw=[{t:'draw',n:1}];return true;}
  if(m=/^As long as (the top card of your library is .+?), CARDNAME and other ([A-Z][a-z]+) creatures you control get ([+-]\d+)\/([+-]\d+)(?: and have (.+?))?\.$/.exec(line)){
   const cond=readCondition(m[1]),kw=m[5]?kwList(m[5]):[];
   if(cond&&kw){out.lords.push({type:m[2],includeSelf:true,cond,p:Number(m[3]),q:Number(m[4]),kw});return true;}
  }
  if(m=/^As long as the top card of your library is a creature card, creatures you control that share a color with that card get ([+-]\d+)\/([+-]\d+)\.$/.exec(line)){
   out.lords.push({withTopColors:true,cond:{kind:'topCard',type:'creature'},p:Number(m[1]),q:Number(m[2]),kw:[]});return true;
  }
  if(m=/^As long as (.+?), (.+)$/.exec(line)){
   const cond=readCondition(m[1]),rule=m[2];
   const stats=cond&&lordLine(rule[0].toUpperCase()+rule.slice(1)),filter=cond&&/^(.+?) you control have (.+)\.$/.exec(rule);
   const target=filter&&permanentTarget(filter[1].replace(/creatures|artifacts|enchantments|permanents/g,w=>w.slice(0,-1)).replace(/ and /g,' or '));
   const kw=filter&&kwList(filter[2]);
   if(stats||target&&kw){
    out.lords.push(stats?{...stats,cond}:{spec:JSON.parse(target.slice(12)),p:0,q:0,kw,cond});
    return true;
   }
  }
  const L=lordLine(line);if(L){out.lords.push(L);return true;}
  // Tribal cards: the type is chosen as the card enters (the most common creature type in that deck).
  if(/^As CARDNAME enters(?: the battlefield)?, choose a creature type\.$/.test(line)){out.chooseType=true;return true;}
  if(/^CARDNAME is the chosen type in addition to its other types\.$/.test(line)){out.chosenSelf=true;return true;}
  if(/^Lands you control have "\{T\}: Add one mana of any color\."$/.test(line)){out.lantern=true;return true;}
  if(/^Each other creature you control of the chosen type enters(?: the battlefield)? with an additional \+1\/\+1 counter on it\.$/.test(line)){out.mimic=true;return true;}
  if(m=/^Creatures you control of the chosen type get \+(\d+)\/\+(\d+)\.$/.exec(line)){out.lords.push({other:false,type:'*chosen',p:Number(m[1]),q:Number(m[2]),kw:[]});return true;}
  if(/^Whenever you cast a creature spell of the chosen type, draw a card\.$/.test(line)){out.onCast={kind:'creature',chosen:true,effects:[{t:'draw',n:1}],target:null,text:line};return true;}
  if(/^At the beginning of your upkeep, look at the top card of your library\. If it['’]s a creature card of the chosen type, you may reveal it and put it into your hand\.$/.test(line)){out.at={...(out.at||{}),upkeep:[...(out.at?.upkeep||[]),{t:'hornLook'}]};return true;}
  if(/^CARDNAME enters(?: the battlefield)? prepared\.$/.test(line)){out.enterPrepared=true;return true;}
  if(/^CARDNAME enters(?: the battlefield)? tapped\.$/.test(line)){out.entersTapped=true;return true;}
  if(m=/^When CARDNAME enters(?: the battlefield)?, (.+)$/.exec(line)){r=effects(m[1].replace(/^(?:it|he|she) (?=deals |fights |gets |gains )/i,'CARDNAME '));if(r&&!r.target){out.etb.push(...r.effects);return true;}if(r&&!out.etbT){out.etbT=r;return true;}}
  if(m=/^Morbid — At the beginning of your end step, if a creature died this turn, (.+)$/.exec(line)){r=effects(m[1]);if(r&&!r.target){out.at={...(out.at||{}),end:[{t:'if',cond:'morbid',effects:r.effects}]};return true;}}
  if(m=/^Threshold — CARDNAME gets \+(\d+)\/\+(\d+)(?: and has (.+?))? as long as there are seven or more cards in your graveyard\.$/.exec(line)){const kw=m[3]?kwList(m[3]):[];if(kw){out.self={p:Number(m[1]),q:Number(m[2]),kw,life:null,turn:false,gy:7};return true;}}
  if(m=/^Raid — When CARDNAME enters(?: the battlefield)?, if you attacked this turn, (.+)$/.exec(line)){r=effects(m[1]);if(r&&!r.target){out.etb.push({t:'if',cond:'raid',effects:r.effects});return true;}}
 if(m=/^Whenever CARDNAME or another (white|blue|black|red|green|[A-Z][a-z]+) (?:creature )?you control enters(?: the battlefield)?, (.+)$/.exec(line)){r=effects(m[2]);if(r&&!r.target){out.allyEnters=r.effects;out.allyEntersSelf=true;out.allyKind=m[1];return true;}}
  if(m=/^Whenever a creature you control enters, (.+ and put a plan counter on CARDNAME\.)$/.exec(line)){
   const r=effects(m[1]);if(r&&!r.target)return hook({on:'enterWatch',types:['creature'],r:{...r,text:line}});
  }
  if(m=/^Whenever (?:another creature (?:you control )?|a creature you control |a nontoken creature you control |another nontoken creature you control )(?:with power (\d+) or greater )?enters(?: the battlefield)?(?: under your control)?, (.+)$/.exec(line)){r=effects(m[2]);if(r&&!r.target&&!r.effects.some(e=>e.t==='tokens')){out.allyEnters=r.effects;if(m[1])out.allyEntersPow=Number(m[1]);if(/nontoken/.test(line))out.allyNontoken=true;return true;}}
  if(m=/^Landfall — Whenever a land (?:you control )?enters(?: the battlefield)?(?: under your control)?, (.+)$/.exec(line)){r=effects(m[1]);if(r)return hook({on:'landEntry',r:{...r,text:line}});}
  if(m=/^Afflict (\d+)$/.exec(line)){out.afflict=Number(m[1]);return true;}
  if(m=/^Heroic — Whenever you cast a spell that targets CARDNAME, (.+)$/.exec(line)){r=effects(m[1]);if(r&&!r.target){out.heroic=r.effects;return true;}}
  if(m=/^Whenever an? ([A-Z][a-z'-]+) or ([A-Z][a-z'-]+) you control attacks alone, (.+)$/.exec(line)){
   const r=effects(m[3]);if(r&&!r.target)return hook({on:'subtypeAttacksAlone',types:[m[1],m[2]],r:{...r,text:line}});
  }
  if(m=/^Whenever (another|a) creature you control enters, if (?:it has greater power( or toughness)? than CARDNAME|its power is greater than CARDNAME['’]s power( or its toughness is greater than CARDNAME['’]s toughness)?), put a \+1\/\+1 counter on CARDNAME( and investigate)?\.$/.exec(line))
   return hook({on:'compareArrival',other:m[1]==='another',test:'greater',toughness:!!(m[2]||m[3]),clue:!!m[4],text:line});
  if(m=/^Whenever a creature you control enters, draw a card if its power is (\d+) or greater\. Otherwise, put (one|two|three|\d+) \+1\/\+1 counters? on it\.$/.exec(line))
   return hook({on:'compareArrival',test:'draw',threshold:Number(m[1]),n:num(m[2]),text:line});
  if(/^Whenever another creature you control enters, put a \+1\/\+1 counter on that creature if its power is less than CARDNAME['’]s power\. Otherwise, put a \+1\/\+1 counter on CARDNAME\.$/.test(line))
   return hook({on:'compareArrival',other:true,test:'less',text:line});
  if(m=/^Whenever another (white|blue|black|red|green) creature you control enters, put a \+1\/\+1 counter on CARDNAME\. Then if that creature['’]s power is greater than CARDNAME['’]s power, put another \+1\/\+1 counter on CARDNAME\.$/.exec(line))
   return hook({on:'compareArrival',other:true,color:COLOR_OF[m[1]],test:'afterCounter',text:line});
  if(m=/^Whenever CARDNAME attacks?, (.+)$/.exec(line)){r=effects(m[1]);if(r?.effects.some(e=>e.t==='nextSpellDiscount'||e.t==='offer'&&e.measuredPower))return hook({on:'blockEvent',attacks:true,r:{...r,text:line}});if(r&&!r.target){out.attacks=r.effects;return true;}if(r&&!out.attacksT){out.attacksT={...r,text:line};return true;}}
  if(m=/^Whenever CARDNAME deals combat damage to a player(?: or battle)?, (.+)$/.exec(line)){r=effects(m[1]);if(r){out.combatHit={...r,text:line};return true;}}
  if(m=/^At the beginning of (each opponent['’]s draw step|each player['’]s draw step|your draw step), (?:if ([^,]+), )?(.+)$/.exec(line)){
   const cond=m[2]?readCondition(m[2]):null,r=effects(m[3].replace(/\b(draws?) an additional card\b/,'$1 a card'));
   if(r&&(!m[2]||cond))return hook({on:'anyPhase',phase:'draw',opponent:m[1].startsWith('each opp'),own:m[1].startsWith('your'),r:{...r,...(cond?{cond}:{}),text:line}});
  }
  if(m=/^At the beginning of (each combat|each player['’]s upkeep|each player['’]s end step|each opponent['’]s upkeep|each opponent['’]s end step), (.+)$/.exec(line)){
   const phase=m[1]==='each combat'?'begin-combat':m[1].endsWith('upkeep')?'upkeep':'end';
   const r=effects(m[2].replace(/^that player (loses \d+ life) and draws (\w+ cards?)\.$/i,'That player $1. That player draws $2.'));
   if(r)return hook({on:'anyPhase',phase,opponent:m[1].includes('opponent'),r:{...r,text:line}});
  }
  if(m=/^Whenever you cast an? (Spirit or Arcane|Ally|Dinosaur|Dragon|Eldrazi|Elf|Goblin|Merfolk|Sliver|Spirit|Vampire|Zombie|Wizard) spell, (.+)$/.exec(line)){
   const r=effects(m[2]);if(r)return hook({on:'subtypeCast',types:m[1].split(' or '),r:{...r,text:line}});
  }
  if(m=/^Whenever CARDNAME attacks or blocks(?: while (.+?))?, (.+)$/.exec(line)){
   const cond=m[1]?readCondition(m[1]):null,r=effects(m[2]);
   if(r&&(!m[1]||cond))return hook({on:'blockEvent',blocks:true,attacks:true,r:{...r,cond,text:line}});
  }
  if(m=/^When CARDNAME becomes monstrous, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'monstrous',r:{...r,text:line}});
  }
  if(m=/^Whenever CARDNAME attacks and isn['’]t blocked, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'unblocked',r:{...r,text:line}});
  }
  if(m=/^Whenever CARDNAME deals damage to (a player|an opponent), (.+)$/.exec(line)){
   const r=effects(m[2]);if(r)return hook({on:'damageToPlayer',opponent:m[1]==='an opponent',r:{...r,text:line}});
  }
  if(m=/^At the beginning of each (upkeep|end step), if (.+?), (.+)$/.exec(line)){
   const cond=readCondition(m[2]),r=cond&&effects(m[3]);
   if(r)return hook({on:'anyPhase',phase:m[1]==='upkeep'?'upkeep':'end',r:{...r,cond,text:line}});
  }
  if(m=/^At the beginning of each (upkeep|end step), (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'anyPhase',phase:m[1]==='upkeep'?'upkeep':'end',r:{...r,text:line}});
  }
  if(m=/^At the beginning of each opponent['’]s upkeep, if that player has (\w+) or fewer cards in hand, (.+)$/.exec(line)){
   const n=num(m[1]),r=effects(m[2].replace(/^they /i,'That player '));
   if(n>=0&&r)return hook({on:'opponentUpkeepHand',n,r:{...r,text:line,cond:{kind:'thatHandMax',n}}});
  }
  if(m=/^At the beginning of your draw step, draw an additional card for each opponent who has (\w+) or fewer cards in hand\.$/.exec(line)){
   const n=num(m[1]);
   if(n>=0)return hook({on:'extraDrawLowHand',n,r:{text:line,effects:[{t:'drawLowOpponents',n}]}});
  }
  if(m=/^At the beginning of each opponent['’]s upkeep, (.+)$/.exec(line)){r=effects(m[1]);if(r&&!r.target){out.oppUpkeep=r.effects;return true;}}
  if(m=/^At the beginning of (your upkeep|your end step|combat on your turn|your first main phase), (.+)$/.exec(line)){r=effects(m[2]);if(r&&r.target){out.atT={...(out.atT||{}),[/upkeep/.test(m[1])?'upkeep':/combat/.test(m[1])?'begin-combat':/main phase/.test(m[1])?'main1':'end']:{...r,text:line}};return true;}}
  if(m=/^At the beginning of (your upkeep|combat on your turn|your first main phase|your end step|the end step|each end step), (.+)$/.exec(line)){r=effects(m[2]);if(r&&!r.target){out.at={...(out.at||{}),[/upkeep/.test(m[1])?'upkeep':/combat/.test(m[1])?'begin-combat':/main phase/.test(m[1])?'main1':/your/.test(m[1])?'end':'end-any']:r.effects};return true;}}
  if(m=/^(?:[^.]+? — )?Whenever you cast a noncreature spell, if at least (\w+) mana was spent to cast it, (.+)$/.exec(line)){
   const min=num(m[1]);
   r=effects(m[2].replace(/ and it (can['’]t be blocked this turn)/,'. CARDNAME $1'));
   if(Number.isInteger(min)&&r)return hook({on:'paidNoncreatureCast',min,r:{...r,text:line}});
  }
  if(m=/^Whenever you cast a noncreature spell or a ([A-Z][\w-]+) spell, (.+)$/.exec(line)){
   r=effects(m[2]);if(r)return hook({on:'noncreatureOrSubtypeCast',subtype:m[1],r:{...r,text:line}});
  }
  if(m=/^(?:Repartee — )?Whenever you cast an instant or sorcery spell that targets a creature, (.+)$/.exec(line)){
   r=effects(m[1]);if(r)return hook({on:'repartee',r:{...r,text:line}});
  }
  if(m=/^Whenever you cast a spell with \{X\} in its mana cost, look at the top X cards of your library\. (.+)$/.exec(line)){
   const rule=readTopSelection('Look at the top one card of your library. '+m[1]);
   if(rule&&!rule.tail)return hook({on:'castXLook',r:{text:line,effects:[rule.e]}});
  }
  if(m=/^(?:Magecraft — )?Whenever you cast (?:or copy )?(?:an? )?(instant or sorcery|noncreature|creature|artifact|enchantment|multicolored|Aura|historic|kicked|Aura, Equipment, or Vehicle)? ?spell, (.+)$/.exec(line)){r=effects(m[2]);const k=m[1]?m[1].toLowerCase():'any';if(r){out.onCast={kind:k==='instant or sorcery'?'instant-sorcery':k==='aura, equipment, or vehicle'?'aura-equip-vehicle':k,effects:r.effects,target:r.target||null,text:line};return true;}}
  if(m=/^CARDNAME gets \+(\d+)\/\+(\d+)(?: and has (.+?))? as long as (you have (\d+) or more life|it['’]s your turn)\.$/.exec(line)||/^As long as (it['’]s your turn|you have (\d+) or more life), CARDNAME gets \+(\d+)\/\+(\d+)(?: and has (.+?))?\.$/.exec(line)){
   const lead=/^As long/.test(line),p=Number(lead?m[3]:m[1]),q=Number(lead?m[4]:m[2]),k=lead?m[5]:m[3],cond=lead?m[1]:m[4],life=lead?m[2]:m[5],kw=k?kwList(k):[];if(kw){out.self={p,q,kw,life:life?Number(life):null,turn:/turn/.test(cond)};return true;}}
  if(m=/^Whenever you cast a spell of the chosen color, (.+)$/.exec(line)){
   const r=effects(m[1]);
   if(r)return hook({on:'colorCast',color:'chosen',scope:'own',r:{...r,text:line}});
  }
  if(m=/^Whenever (you cast your|a player casts their|an opponent casts their) (first|second|third|fourth) (?:(.+?) )?spell each turn, (.+)$/.exec(line)){
   const [,actor,ordinal,kind,body]=m,spec=kind&&cardSpec(kind+' card'),r=(!kind||spec)&&effects(body.replace(/^they /i,'That player '));
   if(r)return hook({on:'filteredCast',scope:actor.startsWith('you')?'own':actor.startsWith('an opponent')?'opp':null,
    spec,nth:['first','second','third','fourth'].indexOf(ordinal)+1,limit:null,r:{...r,text:line}});
  }
  if(m=/^Whenever (you cast|a player casts|an opponent casts) (?:an? )?(?:(.+?) )?spell(?: with mana value (\d+)(?: or (greater|less))?)?(?: from (your hand|their hand|your library|the top of your library|your graveyard|a graveyard|exile|anywhere other than your hand))?( during (?:your|an opponent['’]s) turn)?, (.+)$/.exec(line)){
   const [,actor,kind,limit,order,zone,phase,body]=m;
   const spec=kind&&cardSpec(kind+' card'),r=(!kind||spec)&&effects(body.replace(/^they /i,'That player '));
   if(r)return hook({on:'filteredCast',scope:actor==='you cast'?'own':actor==='an opponent casts'?'opp':null,
    spec,limit:limit==null?null:Number(limit),order,zone,phase,r:{...r,text:line}});
  }
  if(m=/^Whenever you (earthbend|airbend), (.+)$/.exec(line)){
   const r=effects(m[2]);if(r)return hook({on:m[1]+'Event',r:{...r,text:line}});
  }
  if(m=/^Whenever you cast (a|a noncreature|an artifact|a creature) spell, (CARDNAME deals damage equal to that spell['’]s mana value to .+)$/i.exec(line)){
   const kind=m[1].toLowerCase().split(' ')[1]||'any';
   const r=effects(m[2].replace(/damage equal to that spell['’]s mana value/i,COUNT+' damage'));
   if(r)return hook({on:'spellManaValue',kind,r:{...r,effects:r.effects.map(e=>({...e,eventAmount:true})),text:line}});
  }
  if(m=/^Whenever you play a land from exile or cast a spell from exile, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'playedFromExile',r:{...r,text:line}});
  }
  if(m=/^Whenever you recruit, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'recruitEvent',r:{...r,text:line}});
  }
  if(m=/^Whenever (one or more )?(?:a |an )?(.+?) leaves? your graveyard(?: (during your turn))?, (.+)$/.exec(line)){
   const spec=cardSpec(m[2]),r=spec&&eventEffects(m[4]);
   if(r)return hook({on:'graveDeparture',spec,batch:!!m[1],ownTurn:!!m[3],r:{...r,text:line}});
  }
  if(m=/^When the (first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) ([a-z-]+) counter is put on CARDNAME, (.+)$/.exec(line)){
   const n=['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'].indexOf(m[1])+1;
   const body=m[3],sac=/^sacrifice it(?:,| and) (.+)$/i.exec(body);
   let rule=effects(body.replace(/^sacrifice it\./i,'Sacrifice CARDNAME.'));
   if(sac){
    const parts=sac[1].split(/, (?:and )?/).map(part=>effects(part));
    if(parts.every(r=>r&&!r.target))rule={target:null,effects:[{t:'selfSacReward',evenIfGone:true,reward:{effects:parts.flatMap(r=>r.effects)}}]};
   }
   if(rule)return hook({on:'counterAdded',key:m[2],at:n,batch:true,r:{...rule,text:line}});
  }
  // "Whenever you put one or more +1/+1 counters on CARDNAME" reads as the counters-put-on-it trigger (2026-12-15).
  if(m=/^Whenever you put (one or more |a )(\+1\/\+1 )?counters? on CARDNAME, (.+)$/.exec(line)){
   const r=eventEffects(m[3]);if(r)return hook({on:'counterAdded',key:m[2]?'+1/+1':'*',batch:m[1]==='one or more ',r:{...r,text:line}});
  }
  // "Whenever you put a +1/+1 counter on (another) <creature>": counters on your own creatures (2026-12-15).
  if(m=/^Whenever (?:you put (one or more |a )(\+1\/\+1 )?counters? on (?:one or more )?|one or more (\+1\/\+1 )?counters are put on )((?:another |other )?.+?), (.+)$/.exec(line)){
   const subj=m[4].replace(/^(?:a|an) /,'').replace(/ you control$/,'').replace(/^another /,'other ').replace(/\bHeroes\b/,'Hero')+' you control',target=permanentTarget(subj),r=eventEffects(m[5]);
   const spec=typeof target==='string'&&target.startsWith('perm-filter:')?JSON.parse(target.slice(12)):null;
   if(spec&&r&&!r.target)return hook({on:'otherCounterAdded',spec,other:/^(?:another|other) /.test(m[4]),key:m[2]||m[3]?'+1/+1':'*',r:{...r,text:line}});
  }
  if(m=/^Whenever (one or more )?(?:a )?([+\-\w/]+) counters? (?:are|is) put on CARDNAME, (.+)$/.exec(line)){
   const r=eventEffects(m[3]);
   if(r)return hook({on:'counterAdded',key:m[2].toLowerCase(),batch:!!m[1],r:{...r,text:line}});
  }
  if(m=/^When CARDNAME enters(?: the battlefield)? and when you sacrifice it, (.+)$/.exec(line)){
   const r=effects(m[1]);
   if(r){hook({on:'namedArrival',r:{...r,text:line}});return hook({on:'sacrificed',self:true,r:{...r,text:line}});}
  }
  if(m=/^(?:When|Whenever) you sacrifice (CARDNAME|an? .+?|another .+?), (.+)$/.exec(line)){
   const self=m[1]==='CARDNAME',target=!self&&permanentTarget(m[1].replace(/^an? /,'').replace(/^another /,'other '));
   const r=(self||target)&&effects(m[2]);
   if(r)return hook({on:'sacrificed',self,spec:target&&JSON.parse(target.slice(12)),r:{...r,text:line}});
  }
  if(m=/^Whenever you (scry|surveil|scry or surveil), (.+)$/.exec(line)){
   const r=effects(m[2]);
   if(r)return hook({on:'libraryLook',mode:m[1].includes(' or ')?null:m[1],r:{...r,text:line}});
  }
  if(m=/^Whenever (you cycle|a player cycles|an opponent cycles) (?:a|another) card, (.+)$/.exec(line)){
   const r=effects(m[2]);
   if(r)return hook({on:'cycleEvent',scope:m[1]==='you cycle'?'own':m[1].startsWith('an opponent')?'opp':null,r:{...r,text:line}});
  }
  if(m=/^Whenever you activate a loyalty ability, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'loyaltyActivated',r:{...r,text:line}});
  }
  if(m=/^Whenever you cast a spell that targets a creature you control, (.+)$/.exec(line)){
   const r=effects(m[1]);if(r)return hook({on:'castTargetsAlly',r:{...r,text:line}});
  }
  if(m=/^Whenever you gain or lose life during your turn, (.+)$/.exec(line)){
   const r=effects(m[1]);
   if(r){for(const event of ['gain','lose'])hook({on:'playerEvent',event,scope:'own',yourTurn:true,r:{...r,text:line}});return true;}
  }
  if(m=/^Whenever (you|an opponent|a player) (draws? (?:a card|their second card each turn)|discards? (?:a card|one or more cards)|cycles? or discards? (?:a|another) card|gains? life(?: for the first time (?:each turn|during each of your turns))?|loses? life), (.+)$/.exec(line)){
   const [,actor,action,body]=m,scope=actor==='you'?'own':actor==='an opponent'?'opp':null;
   const event=action.startsWith('draw')?'draw':action.startsWith('gain')?'gain':action.startsWith('lose')?'lose':'discard';
   let r=effects(body.replace(/^they /i,'That player '));
   if(!r&&/\bthat (?:much|many)\b/i.test(body)){
    const amount=effects(body.replace(/\bthat (?:much|many)\b/gi,String(COUNT)));
    if(amount&&amount.effects.some(e=>countFields.some(key=>Math.abs(e[key])===COUNT)))
     r={...amount,effects:amount.effects.map(e=>({...e,eventAmount:true}))};
   }
   if(r)return hook({on:'playerEvent',event,scope,second:action.includes('second'),batch:action.includes('one or more'),
    ...(action.includes('first time')?{first:true,yourTurn:action.includes('your turns')}:{}),r:{...r,text:line}});
  }
  if(m=/^(?:Enrage — )?Whenever CARDNAME is dealt damage, (.+)$/.exec(line)){
   const r=eventEffects(m[1].replace(/\b(it)\b(?= deals | gets | gains |\.$)/gi,'CARDNAME'));
   if(r)return hook({on:'receivedDamage',r:{...r,text:line}});
  }
  if(m=/^Whenever CARDNAME deals (combat )?damage to (a creature|a player|an opponent), (.+)$/.exec(line)){
   const r=eventEffects(m[3].replace(/^that player /i,'That player '),m[2]==='a creature');
   if(r)return hook({on:'dealtDamage',combat:!!m[1],kind:m[2],r:{...r,text:line}});
  }
  if(/^CARDNAME can['’]t attack alone\.$/.test(line)){out.noAttackAlone=true;return true;}
  if(m=/^Whenever a creature you control attacks alone, it gets \+X\/\+X until end of turn, where X is the number of (.+)\.$/.exec(line)){
   const count=countSpec(m[1]),target=permanentTarget('creature you control');
   if(count)return hook({on:'attackWatch',alone:true,spec:JSON.parse(target.slice(12)),r:{text:line,
    effects:[{t:'pump',p:COUNT,q:COUNT,kw:[],countSpec:count,eventSubject:true}]}});
  }
  if(m=/^Whenever CARDNAME and at least one other creature attack, (.+)$/.exec(line)){
   const target=permanentTarget('creature you control'),r=effects(m[1]);
   if(r)return hook({on:'attackWatch',self:true,minDeclared:2,spec:JSON.parse(target.slice(12)),r:{...r,text:line}});
  }
  if(m=/^(?:Unbreakable Skin — )?Whenever (CARDNAME|(?:a|an|another) .+?) attacks alone, (.+)$/.exec(line)){
   const self=m[1]==='CARDNAME',raw=m[1].replace(/^(?:a|an) /,'').replace(/^another /,'other ');
   const target=self?permanentTarget('creature you control'):permanentTarget(raw),r=target&&eventEffects(self?m[2].replace(/^(?:he|she|it) (?=gets |gains |deals )/i,'CARDNAME '):m[2],!self);
   if(r)return hook({on:'attackWatch',alone:true,self,spec:JSON.parse(target.slice(12)),r:{...r,text:line}});
  }
  // Valiant: only your own spells and abilities, and only the first time each turn.
  if(m=/^(?:Valiant — )?Whenever CARDNAME becomes the target of a spell or ability you control for the first time each turn, (.+)$/.exec(line)){
   const r=effects(m[1]);
   if(r)return hook({on:'targeted',spells:true,abilities:true,own:true,firstEachTurn:true,label:/^Valiant/.test(line)?'Valiant':null,r:{...r,text:line}});
  }
  if(m=/^Whenever CARDNAME becomes the target of (a spell or ability|a spell|an ability)( an opponent controls)?, (.+)$/.exec(line)){
   const r=effects(m[3].replace(/that (?:spell or ability|spell|ability)['’]s controller/gi,'that player'));
   if(r)return hook({on:'targeted',spells:m[1]!=='an ability',abilities:m[1]!=='a spell',opp:!!m[2],r:{...r,text:line}});
  }
  if(m=/^Whenever you cast your first (?:(noncreature|creature|instant or sorcery) )?spell during each opponent['’]s turn, (.+)$/.exec(line)){
   const r=effects(m[2]),spec=m[1]&&cardSpec(m[1]+' card');
   if(r)return hook({on:'filteredCast',scope:'own',spec,nth:1,limit:null,phase:' during an opponent’s turn',r:{...r,text:line}});
  }
  if(m=/^Whenever (?:one or more (.+?) you control attack a player|you attack a player with one or more (.+?)), (.+)$/.exec(line)){
   const noun=(m[1]||m[2]).replace(/\bcreatures\b/g,'creature'),plain=permanentTarget(noun),
    singular=plain||permanentTarget(noun.replace(/s$/,'')+' creature');
   const r=singular&&effects(m[3]);
   if(r)return hook({on:'attackWatch',spec:{...JSON.parse(singular.slice(12)),owner:'own'},group:true,attackPlayer:true,r:{...r,text:line}});
  }
  if(m=/^Whenever (a|an|another|one or more(?: other)?) (.+?) attacks?( you)?, (.+)$/.exec(line)){
   const [,quantity,noun,opposes,body]=m,group=quantity.startsWith('one or more');
   const target=permanentTarget((/another|other/.test(quantity)?'other ':'')+
    noun.replace(/\bcreatures\b/g,'creature'));
   const r=target&&eventEffects(body.replace(/^defending player /i,'That player '),!group);
   if(r)return hook({on:'attackWatch',spec:JSON.parse(target.slice(12)),group,opposes:!!opposes,r:{...r,text:line}});
  }
  if(m=/^Whenever you attack with (\w+) or more (.+?), (.+)$/.exec(line)){
   const n=num(m[1]),target=permanentTarget(m[2].replace(/\bcreatures\b/g,'creature'));
   const r=target&&Number.isFinite(n)&&eventEffects(m[3]);
   if(r)return hook({on:'attackWatch',spec:{...JSON.parse(target.slice(12)),owner:'own'},group:true,minimum:n,r:{...r,text:line}});
  }
  if(m=/^Whenever one or more (other )?(.+?) enter(?: the battlefield)?(?: under your control)?, (.+)$/.exec(line)){
   const target=permanentTarget((m[1]||'')+m[2].replace(/\b(creatures|artifacts|enchantments|permanents|tokens)\b/g,w=>w.slice(0,-1))+
    (/ under your control,/.test(line)?' you control':''));
   const r=target&&effects(m[3]);
   if(r)return hook({on:'filteredArrival',group:true,once:r.effects[0]?.t==='once',
    spec:JSON.parse(target.slice(12)),r:{...r,text:line}});
  }
  if(m=/^Whenever (CARDNAME or another) (.+?) enters(?: the battlefield)?, (.+)$/.exec(line)){
   const target=permanentTarget(m[2]),r=target&&eventEffects(m[3],true);
   if(r)return hook({on:'filteredArrival',self:true,spec:{...JSON.parse(target.slice(12)),owner:'own'},r:{...r,text:line}});
  }
  if(m=/^Whenever (a|an|another) (.+?) enters(?: the battlefield)?(?: under your control)?, (.+)$/.exec(line)){
   const own=/ under your control,/.test(line),target=permanentTarget((m[1]==='another'?'other ':'')+m[2]+(own?' you control':''));
   const r=target&&eventEffects(m[3].replace(/^(?:it|that creature) explores\.$/,'Entered creature explores.')
    .replace(/^(Put .+ on) (?:it|that creature)\.$/,'$1 the entering creature.'),true);
   if(r)return hook({on:'filteredArrival',spec:JSON.parse(target.slice(12)),r:{...r,text:line}});
  }
  return false;}
 // BY HAND (step 4, 2026-12-04): a card that isn't fully understood still plays at the automated table. What IS
 // understood keeps working (keywords, mana, power/toughness, timing from its type); when it does something on
 // being cast or entering, the game pauses, shows its text, and the player applies it with table tools, then Done.
 function readProfile(c){
  let p=readText(c);
  if(p.kind==='manual'&&typeof c.oracle_text==='string'&&
   !['class','case','leveler'].includes(c.layout)&&!/\b(?:Room|Saga|Spacecraft|Planet)\b/.test(c.type_line||'')){
   const text=c.oracle_text.replace(/^[A-Z][\p{L}0-9'’ ,!-]{1,55} — (?=(?:When(?:ever)? |At the beginning |Equip (?:\{|legendary|commander)|\{[WUBRGC\d]+\}|Sacrifice |Exile ))/gmu,'');
   if(text!==c.oracle_text){
    const candidate=readText({...c,oracle_text:text});
    if(candidate.kind!=='manual')p=candidate;
   }
  }
  // A label with fully parsed Oracle text does not add a separate keyword rule.
  const flavorLabels=new Set(p.kind!=='manual'?[c,...(c.card_faces||[])].flatMap(face=>
   [...String(face.oracle_text||'').matchAll(/^([A-Z][\p{L}0-9'’ ,!-]{1,55}) — (?=(?:When(?:ever)? |At the beginning |Equip (?:\{|legendary|commander)|\{[TWUBRGC\d]+\}|Sacrifice |Exile ))/gmu)]
    .map(([,label])=>label.toLowerCase())):[]);
  for(const rule of [...(p.modes||[]),...(p.hooks||[]),p.cda,p.variableMana])if(rule?.label)flavorLabels.add(rule.label.toLowerCase());
  for(const label of p.saga?.labels||[])flavorLabels.add(label.toLowerCase());
  const unknownKw=(c.keywords||[]).find(k=>!HANDLED.has(String(k).toLowerCase())&&!flavorLabels.has(String(k).toLowerCase())&&
   !(k==='Plot'&&(p.plot||p.effects?.some(e=>e.t==='topSelection'&&e.to==='plot'))||k==='Warp'&&p.warp||k==='Sneak'&&p.sneak||
    k==='Double'&&(p.effects?.some(e=>['counterThenDouble','doubleCreatureCounters'].includes(e.t)||e.doubled)||p.abilities?.some(a=>a.effects.some(e=>['counterThenDouble','doubleCreatureCounters'].includes(e.t)))||p.hooks?.some(h=>h.r?.effects?.some(e=>e.t==='doubleCreatureCounters'||e.doubled)))||k==='Fight'||k==='Disappear'&&(p.entryCounterRule?.cond?.kind==='left'||p.conditional?.some(r=>r.cond.kind==='left'))||
    k==='Void'&&(p.effects?.some(e=>e.test?.kind==='void')||p.conditional?.some(r=>r.cond.kind==='void')||p.less?.some(r=>r.cond?.kind==='void'))||
    k==='Power-up'&&p.abilities?.some(a=>a.powerUp)||
    k==='Station'&&p.station||k==='Renew'&&p.abilities?.some(a=>a.exileSelf)||k==='Start your engines!'&&p.startEngines||k==='Max speed'&&p.speedProfile||
    k==='Face a dilemma'&&(p.dilemmaGrave||p.hooks?.some(h=>h.on==='dilemma')||p.conditional?.some(r=>r.cond.kind==='dilemma'))||k==='Hexproof from'&&p.kw?.some(kw=>kw.startsWith('hexproof:'))||k==='Exhaust'&&p.abilities?.some(a=>a.exhaust)||
    k==='Awaken'&&p.awaken||k==='Fuse'&&p.fuse||k==='Paradigm'&&p.paradigm||k==='Cipher'&&p.cipher||k==='Storied'&&p.storied||k==='Beam me up'&&p.beam||k==='Web-slinging'&&p.flexPay?.web||k==='Sensational Save'&&p.webArrival||k==='Impending'&&p.impending||
    k==='Encore'&&p.abilities?.some(a=>a.effects.some(e=>e.t==='encore'))||k==='Unearth'&&p.abilities?.some(a=>a.effects.some(e=>e.t==='unearth'))||k==='Dash'&&p.dash||k==='Evoke'&&p.evoke||
    (k==='Ninjutsu'||k==='Commander ninjutsu')&&p.ninjutsu||
    ['Manifest','Manifest dread','Cloak'].includes(k)&&(p.faceDownEffects||p.room?.doors.some(d=>d.unlock?.effects.some(e=>e.t==='faceDownTop')))||
    ['Morph','Megamorph','Disguise'].includes(k)&&p.conceal?.kind===k.toLowerCase()||
    k==='Solved'&&p.caseProfile||
    k==='Level Up'&&p.leveler||
    k==='Prototype'&&p.prototypeCost||k==='Craft'&&p.abilities?.some(a=>a.craft)||
    k==='Rampage'&&p.rampage?.length||k==='Extort'&&p.extort||k==='Mentor'&&p.mentor||
    k==='Increment'&&p.increment||k==='Opus'&&p.hooks?.some(h=>h.on==='opus')||
    k==='Harmonize'&&p.harmonize||
    k==='Mayhem'&&p.mayhem!=null||
    k==='Forage'&&(p.forageEvents?.length||p.hooks?.some(h=>h.on==='foraged')||p.abilities?.some(a=>a.forage))||
    k==='Behold'&&(p.behold||p.beheldArrival||p.additionalPayment?.action==='behold')||k==='Prowl'&&p.prowl||k==='Freerunning'&&p.freerunning||k==='Surge'&&p.surge||
    k==='Cumulative upkeep'&&p.cumulativeUpkeep||k==='Echo'&&p.echo||k==='Soulshift'&&p.soulshift!=null||k==='Fading'&&p.fading!=null||k==='Vanishing'&&p.vanishing!=null||
    k==='Cascade'&&p.cascade||k==='Rebound'&&p.rebound||k==='Discover'||
    k==='Suspend'&&p.suspend||
    k==='Madness'&&p.madness||k==='Aftermath'&&p.aftermath||
    k==='Retrace'&&p.retrace||(k==='Jump-start'||k==='Jump')&&p.jumpstart||k==='Escape'&&p.escape||
    k==='Foretell'&&p.foretell||k==='Fabricate'&&p.fabricate!=null||k==='Boast'&&p.abilities?.some(a=>a.boast)||
    k==='Backup'&&p.backup||k==='Modular'&&p.modular!=null||
    k==='Living weapon'&&p.armToken==='germ'||k==='For Mirrodin!'&&p.armToken==='rebel'||
    k==='Teamwork'&&p.teamwork!=null||
    p.teamworkModes&&p.modes.some(m=>m.label===k)||
    k==='Heal'&&/\bRegenerate\b/i.test(c.oracle_text||'')||
    k==='Delirium'&&(p.abilities?.some(a=>a.cond?.kind==='delirium')||p.conditionalStats?.some(a=>a.cond.kind==='delirium'))||
    k==='Infusion'&&(p.conditionalStats?.length||p.conditional?.length||p.conditionalEntryCounters||p.effects?.some(e=>e.t==='topSelection'&&e.afterLife))||
    k==='Undaunted'&&p.less?.some(r=>r.each==='opponents')||
    k==='Vivid'&&(p.vividEntry||p.less?.some(r=>r.each==='permanent-colors'))||
    k==='Metalcraft'&&(p.conditionalStats?.length||p.conditional?.length)||
    k==='Fathomless descent'&&p.effects?.some(e=>e.countSpec?.zone==='graveyard'&&(e.countSpec.types?.includes('permanent')||e.countSpec.atoms?.some(a=>a.type==='permanent')))||
    k==='Descend'&&(p.effects?.some(e=>e.test?.kind==='graveCount')||p.abilities?.some(a=>a.cond?.kind==='graveCount')||p.conditional?.some(r=>['descended','graveCount'].includes(r.cond.kind))||p.conditionalStats?.some(r=>r.cond.kind==='graveCount'))||
    k==='Celebration'&&p.conditional?.some(r=>r.cond.kind==='nonlandEntered')||
    k==='Ferocious'&&p.conditional?.some(r=>r.cond.kind==='power')||
    k==='Formidable'&&p.conditional?.some(r=>r.cond.kind==='teamStat')||
    p.tiered&&(k==='Tiered'||p.modes.some(m=>m.label===k))));
  if(unknownKw&&p.kind!=='manual')p={...p,kind:'manual',reason:'Keyword not automated yet: '+unknownKw,etb:[],landfall:null};
  if(p.kind!=='manual'&&/\{X\}/.test(costOf(c)))p={...p,x:true};
  if(typeof p.overload==='string'){const cost=p.overload,txt=String(c.oracle_text||'').split('\n').filter(l=>!/^Overload /.test(l)).join('\n').replace(/\([^)]*\)/g,'').replace(/\btarget\b/gi,'each'),o=readText({...c,oracle_text:txt,keywords:(c.keywords||[]).filter(k=>k!=='Overload')});
   p=p.kind==='spell'&&o.kind==='spell'&&!o.target?{...p,overload:{cost,effects:o.effects}}:{...p,kind:'manual',reason:'Rules text not automated yet',line:'Overload '+cost,overload:null};}
  if(p.kind!=='manual')return p;
  if(p.line)p={...p,line:p.line.split(String(XMARK)).join('X'),unknown:p.unknown?.filter(Boolean).map(l=>String(l).split(String(XMARK)).join("X"))};
  const type=String(c.type_line||'').split(' // ')[0],text=String(c.oracle_text??c.card_faces?.[0]?.oracle_text??'');
  const as=/\bLand\b/.test(type)?'land':/\bCreature\b/.test(type)?'creature':/\bInstant\b/.test(type)?'instant':/\bSorcery\b/.test(type)?'sorcery':'permanent';
  const produced=(c.produced_mana||[]).filter(x=>/^[WUBRGC]$/.test(x));
  return {kw:[],mana:[],...p,as,flash:(p.kw||[]).includes('flash')||/^Flash$/m.test(text),
   colors:as==='land'?[...new Set([...(p.colors||[]),...produced])]:undefined,
   // Pause when the card is cast (instants, sorceries), is an Aura, or has text about itself entering.
   pause:as==='instant'||as==='sorcery'||/\bAura\b/.test(type)||/\b(?:CARDNAME|this \w+) enters\b/i.test((p.unknown?p.unknown.join('\n'):text).split(String(c.name||'\u0000')).join('CARDNAME'))};
 }
 // Cycling, flashback, dies / lifegain triggers, enters-with-counters and activated abilities can sit on any
 // card type; they're collected here and attached to whatever profile the card gets.
 let lastExtra={abilities:[]};
 function readText(c){
  const previous=lastExtra,own={abilities:[]};
  lastExtra=own;
  try{
   const r=readTextInner(c);
   if(r.__faces){const {__faces,...rest}=r;return rest;}
   return {...r,...own};
  }finally{lastExtra=previous;}
 }
 // One face of a multi-face card as a card of its own (its name, cost, type, text and size).
 function faceCard(c,i){const f=c.card_faces?.[i]||{},text=String(f.oracle_text||'');return {name:f.name,mana_cost:f.mana_cost||'',type_line:f.type_line||'',oracle_text:String(f.oracle_text||'').split('\n').filter(line=>!/^Fuse(?:\s|$)/.test(line)).join('\n'),power:f.power,toughness:f.toughness,loyalty:f.loyalty,layout:'normal',keywords:(c.keywords||[]).filter(k=>k!=='Transform'&&k!=='Fuse'&&(k==='Craft'?/^Craft with /m.test(text):text.toLowerCase().includes(String(k).toLowerCase())))};}
 function readStation(c){
  const original=String(c.oracle_text||''),text=original.replace(/\([^)]*\)/g,'').replace(/\bthis (?:Spacecraft|Planet|land)\b/gi,c.name);
  const sections=text.split(/^\s*(\d+)\+ \| /m);
  if(sections.length===1)return null;
  let oracle=sections[0].split('\n').filter(l=>l.trim()!=='Station').join('\n').trim();
  const baseCard={name:c.name,type_line:c.type_line,mana_cost:c.mana_cost,layout:'normal'};
  const start=support({...baseCard,oracle_text:oracle});
  const levels=[];
  for(let i=1;i<sections.length;i+=2){
   oracle=[oracle,sections[i+1].trim()].filter(Boolean).join('\n');
   levels.push({n:Number(sections[i]),profile:support({...baseCard,oracle_text:oracle})});
  }
  if(start.kind==='manual'||levels.some(l=>l.profile.kind==='manual'))return null;
  const threshold=Number(original.match(/artifact creature at (\d+)\+/i)?.[1])||levels.at(-1).n;
  return {...start,__faces:true,station:{levels,creatureAt:c.power!=null&&c.toughness!=null?threshold:null}};
 }
 function readSpeed(c){
  const lines=String(c.oracle_text||'').replace(/\([^)]*\)/g,'').split('\n').map(l=>l.trim());
  const startEngines=lines.includes('Start your engines!');
  const ordinary=lines.filter(l=>l!=='Start your engines!'&&!/^Max speed — /.test(l));
  const max=lines.filter(l=>/^Max speed — /.test(l)).map(l=>l.slice('Max speed — '.length));
  const restrictions=ordinary.filter(l=>/ can['’]t attack or block unless you have max speed\.$/.test(l));
  const base=ordinary.filter(l=>!restrictions.includes(l));
  const printed={...c,keywords:[]};
  const low=support({...printed,oracle_text:[...base,...(restrictions.length?[c.name+" can't attack.",c.name+" can't block."]:[])].join('\n')});
  const full=max.length||restrictions.length?support({...printed,oracle_text:[...base,...max.map(l=>{
   const m=/^.+? has (.+)\.$/.exec(l);
   return m&&kwList(m[1])?m[1]:l;
  })].join('\n')}):null;
  if(low.kind==='manual'||full?.kind==='manual')return null;
  return {...low,__faces:true,startEngines,speedProfile:full,speedCard:true};
 }
 function readClass(c){
  const sections=String(c.oracle_text||'').replace(/\([^)]*\)/g,'').trim().split(new RegExp('^'+COST+': Level (\\d+)\\s*$','m'));
  const plain={...c,type_line:'Enchantment',layout:'normal'};
  let text=sections[0].trim(),n=1;
  const levels=[];
  for(let i=1;i<sections.length;i+=3){
   const level=Number(sections[i+1]),cost=sections[i];
   if(level!==n+1)return null;
   const lines=sections[i+2].trim().split('\n'),when=lines.find(l=>l.startsWith('When this Class becomes level '+level+', '));
   const r=when&&effects(when.slice(when.indexOf(', ')+2).split(c.name).join('CARDNAME').replace(/this Class/gi,'CARDNAME'));
   if(when&&!r)return null;
   const profile=support({...plain,oracle_text:text.replace(/this Class/gi,c.name)});
   if(profile.kind!=='permanent')return null;
   levels.push({profile,cost,r:r?{...r,text:when}:null});
   text=[text,...lines.filter(l=>l!==when)].filter(Boolean).join('\n');
   n=level;
  }
  if(n===1)return null;
  const profile=support({...plain,oracle_text:text.replace(/this Class/gi,c.name)});
  if(profile.kind!=='permanent')return null;
  levels.push({profile});
  return {...levels[0].profile,__faces:true,classLevels:levels};
 }
 function levelerProfile(c){
  const lines=String(c.oracle_text||'').replace(/\([^)]*\)/g,'').split('\n').map(line=>line.trim()).filter(Boolean);
  const at=lines.findIndex(line=>line.startsWith('Level up '));
  const cost=at>=0&&new RegExp('^Level up '+COST+'$').exec(lines[at])?.[1];
  if(!cost)return null;
  const markers=lines.map((line,i)=>line.startsWith('LEVEL ')?i:-1).filter(i=>i>=0);
  if(markers.length!==2||markers[0]<=at)return null;
  const shared=lines.slice(0,markers[0]).filter((_,i)=>i!==at);
  const plain={...c,layout:'normal',keywords:[]};
  const first=support({...plain,oracle_text:shared.join('\n')});
  if(first.kind!=='creature')return null;
  const bands=[];
  for(const [i,start] of markers.entries()){
   const range=/^LEVEL (\d+)(?:-(\d+)|(\+))$/.exec(lines[start]),stats=/^(\d+)\/(\d+)$/.exec(lines[start+1]||'');
   if(!range||!stats)return null;
   const min=Number(range[1]),max=range[3]?null:Number(range[2]),power=Number(stats[1]),toughness=Number(stats[2]);
   const oracle_text=[...shared,...lines.slice(start+2,markers[i+1])].join('\n');
   const profile=support({...plain,oracle_text});
   if(profile.kind!=='creature')return null;
   bands.push({min,max,power,toughness,profile});
  }
  if(bands[0].max+1!==bands[1].min||bands[1].max!==null)return null;
  return {...first,__faces:true,leveler:{cost,bands}};
 }
 function readCase(c){
  const printed=String(c.oracle_text||'').replace(/\([^)]*\)/g,'').trim().replace(/\bthis Case\b/gi,c.name);
  const split=/^([\s\S]+?)\nTo solve — (.+?)\.\s*\nSolved — ([\s\S]+)$/.exec(printed);
  if(!split)return null;
  const [,before,condition,solved]=split,cond=readCondition(condition);
  if(!cond)return null;
  const plain={...c,layout:'normal',type_line:'Enchantment',keywords:[]};
  const base=support({...plain,oracle_text:before});
  const form=/^(.+?) is a (\d+)\/(\d+) ([A-Z][a-z]+) creature(?: with (.+?))? in addition to its other types\.$/.exec(solved);
  const keywords=form?(form[5]?kwList(form[5]):[]):null;
  const complete=form&&form[1]===c.name&&keywords?{...base,kw:[...(base.kw||[]),...keywords],
   caseCreature:{power:Number(form[2]),toughness:Number(form[3]),type:form[4]}}:
   support({...plain,oracle_text:before+'\n'+solved.replace(' any time, and you may ',' any time.\nYou may ')});
  if(base.kind!=='permanent'||complete.kind!=='permanent')return null;
  return {...base,__faces:true,caseProfile:{cond,condition,complete}};
 }
 function roomProfile(c){
  const doors=[],body=[];
  for(const face of c.card_faces){
   const oracle=String(face.oracle_text||'').replace(/\([^)]*\)/g,'').replace(/\bthis Room\b/gi,c.name).trim();
   const lines=oracle.split('\n'),unlocks=lines.filter(l=>l.startsWith('When you unlock this door, '));
   if(unlocks.length>1)return null;
   const unlock=unlocks[0],optional=!!unlock?.includes('up to one target');
   const r=unlock&&effects(unlock.slice('When you unlock this door, '.length).split(c.name).join('CARDNAME').replace(/^it deals /,'CARDNAME deals ').replace(/\bup to one target\b/,'target'));
   if(unlock&&(!r||optional&&!r.target))return null;
   doors.push({name:face.name,cost:face.mana_cost,unlock:r?{...r,text:unlock,optional}:null});
   body.push(lines.filter(l=>l!==unlock).join('\n'));
  }
  const profiles=['',body[0],body[1],body.join('\n')].map(oracle_text=>support({name:c.name,type_line:'Enchantment',mana_cost:'',oracle_text}));
  if(profiles.some(p=>p.kind!=='permanent'))return null;
  return {kind:'permanent',__faces:true,room:{doors,profiles},modal:{name:doors[1].name,cost:doors[1].cost,kind:'permanent'}};
 }
 function readTextInner(c){
  if(c.token&&c.role&&ROLES[c.role]){
   const r=ROLES[c.role];return {kind:'aura',target:'creature',bonus:r.bonus,roleAttack:r.attack,dies:r.dies,kw:[],mana:[]};
  }
  if(c.layout==='class'){const p=readClass(c);if(p)return p;}
  if(/^(?:Start your engines!|Max speed — )/m.test(c.oracle_text||'')){
   const p=readSpeed(c);if(p)return p;
  }
  if(/\b(?:Spacecraft|Planet)\b/.test(c.type_line||'')&&/^Station\b/m.test(c.oracle_text||'')){
   const p=readStation(c);if(p)return p;
  }
  const manual=(reason,line,extra={})=>line?{kind:'manual',reason,line,...extra}:{kind:'manual',reason,...extra};
  if(c.layout==='case')return readCase(c)||manual('Rules text not automated yet','Case condition or solved ability');
  if(c.layout==='leveler')return levelerProfile(c)||manual('Rules text not automated yet','Level up abilities');
  // ADVENTURE: cast the creature (or other permanent), or the Adventure spell; after the Adventure the card waits in
  // exile and the permanent can be cast from there.
  if(c.layout==='adventure'&&c.card_faces?.length===2&&c.card_faces[1].type_line!==undefined){const A=support(faceCard(c,0)),B=support(faceCard(c,1));
   if(A.kind==='manual'||B.kind==='manual')return manual('Rules text not automated yet',(A.kind==='manual'?A:B).line||(A.kind==='manual'?A:B).reason,A.kind==='manual'?{...A,kind:'manual'}:{kw:A.kw,mana:A.mana,lords:A.lords,unknown:B.unknown||[B.line]});
   return {...A,__faces:true,adventure:{...B,isAdventure:true,advCost:c.card_faces[1].mana_cost,advName:c.card_faces[1].name}};}
  // DOUBLE-FACED: a transforming card plays its front and turns over when its text says so; a modal card is played
  // as either face. Both faces must be understood.
  if((c.layout==='transform'||c.layout==='modal_dfc')&&c.card_faces?.length===2&&c.card_faces[1].type_line!==undefined){const A=support(faceCard(c,0)),B=support(faceCard(c,1));
   if(A.kind==='manual')return {...A,__faces:true};
   if(B.kind==='manual')return {...manual('Rules text not automated yet',B.line||B.reason),__faces:true};
   if(A.disturb&&c.layout!=='transform')return {...manual('Rules text not automated yet','Disturb '+A.disturb),__faces:true};
   return c.layout==='modal_dfc'?{...A,__faces:true,modal:{name:c.card_faces[1].name,cost:c.card_faces[1].mana_cost||'',kind:B.kind}}:{...A,__faces:true,transforms:true};}
  // PREPARE (2026-12-10): a creature with a spell. While it's prepared, you may cast a copy of that spell.
  if(c.layout==='prepare'&&c.card_faces?.length===2){const A=support(faceCard(c,0)),B=support(faceCard(c,1));if(A.kind==='manual')return {...A,__faces:true};
   if(B.kind==='manual')return {...manual('Rules text not automated yet',B.line||B.reason),__faces:true};if(B.kind!=='spell'||B.modes||B.x||B.extraCost||B.kicker)return {...manual('Rules text not automated yet','Prepared spell: '+c.card_faces[1].name),__faces:true};
   return {...A,__faces:true,prepare:{...B,isPrep:true,advCost:c.card_faces[1].mana_cost||'',advName:c.card_faces[1].name}};}
  if(c.layout==='split'&&c.card_faces?.length===2&&c.card_faces.every(f=>f.type_line==='Enchantment — Room')){
   return roomProfile(c)||{...manual('Rules text not automated yet','Room door ability'),__faces:true};
  }
  // SPLIT instants and sorceries: cast either half (like a two-faced card).
  if(c.layout==='split'&&c.card_faces?.length===2&&c.card_faces.every(f=>/^(?:(?:Kindred|Tribal) )?(?:Instant|Sorcery)\b/.test(f.type_line||''))){const A=support(faceCard(c,0)),B=support(faceCard(c,1));
   const fuse=(c.keywords||[]).includes('Fuse')||c.card_faces.some(face=>/^Fuse(?:\s|$)/m.test(face.oracle_text||''));if(A.kind==='manual')return {...A,__faces:true};
   if(B.kind==='manual')return {...manual('Rules text not automated yet',B.line||B.reason),__faces:true};
   if(B.aftermath)return {...A,__faces:true,aftermath:{name:c.card_faces[1].name,cost:c.card_faces[1].mana_cost||''}};
   return {...A,__faces:true,fuse,modal:{name:c.card_faces[1].name,cost:c.card_faces[1].mana_cost||'',kind:B.kind}};}
  if(c.card_faces?.length||(c.layout&&!['normal','saga','prototype'].includes(c.layout)))return manual('Multi-face or special layout not automated yet');
  const type=String(c.type_line||''),name=String(c.name||'');
  const short=/^[^,]{3,}, /.test(name)?name.split(',')[0]:/^[A-Z][a-z]{3,} (?:of|the) /.test(name)&&!String(c.oracle_text||'').includes(name)?name.split(' ')[0]:null;
  const hasX=/\{X\}/.test(c.mana_cost||'')||/^As an additional cost to cast [^\n]+, (?:pay X life|(?:exile|discard|sacrifice) X [^\n]+)\.$/m.test(c.oracle_text||'');
  let printed=String(c.oracle_text||'').replace(/\([^)]*\)/g,'');
  if(/\bEquipment\b/.test(type))printed=printed.replace(/"([^"]+)"/g,(whole,grant)=>
   '"'+grant.replace('you may sacrifice '+name+'. When you do, this creature deals ','you may sacrifice ATTACHMENTNAME. When you do, this creature deals ')+'"');
  let text=printed.split(name).join('CARDNAME');if(short)text=text.split(short).join('CARDNAME');text=text.replace(/\bthis (creature|spell|land|artifact|enchantment|Equipment|Aura|Vehicle|Saga|permanent|planeswalker)\b/gi,'CARDNAME').replace(/(CARDNAME[^.,\n]*, )it (deals|gets|gains|explores|fights)\b/g,'$1CARDNAME $2').replace(/[ \t]+/g,' ').trim();
  // Character cards say "he"/"she"/"him"/"her" for themselves (2026-12-15); players are always "they".
  if(/\b(?:Creature|Planeswalker)\b/.test(type)&&/\b(?:[Hh]e|[Ss]he|him|her|his)\b/.test(text))text=text
   .replace(/\b(?:his|her) owner['’]s\b/g,"its owner's")
   .replace(/(enters(?: the battlefield)? with [^.\n]*? on) (?:him|her)\b/g,'$1 it')
   .replace(/\b(?:his|her) (power|toughness|sneak cost)\b/g,"CARDNAME's $1")
   .replace(/(^|[.!] |— |, |: )(?:[Hh]e|[Ss]he) (?=(?:deals|gets|gains|connives|fights|explores|loses|can['’]t|has)\b)/gm,'$1CARDNAME ')
   .replace(/\b(on|tap|untap|return|exile) (?:him|her)\b/g,'$1 CARDNAME');
  if(hasX)text=text.replace(/\{X\}/g,'{'+XMARK+'}').replace(/(^|[\s(\/+-])X(?=[\s\/.,+]|$)/gm,'$1'+XMARK);
  if(hasX)text=text.replace(new RegExp('\\btwice '+XMARK+' damage\\b','g'),(2*XMARK)+' damage');
  // "When this enters or dies" / "Whenever this enters or attacks": the same effect on two triggers (2026-12-10).
  // "Whenever this attacks while you control …": the condition is checked as the creature attacks (2026-12-15).
  text=text.replace(/^When CARDNAME dies during your turn, /gm,'When CARDNAME dies, if it’s your turn, ');
  text=text.replace(/^(Whenever CARDNAME attacks, if [^,]+), it gains /gm,'$1, CARDNAME gains ').replace(/^(At the beginning of your end step, if CARDNAME [^,]+), return it to its owner['’]s hand\.$/gm,'$1, return CARDNAME to its owner’s hand.');
  text=text.replace(/^((?:[A-Z][\w ]+ — )?)Whenever CARDNAME attacks for the first time each turn, (?!if )/gm,'$1Whenever CARDNAME attacks, if it’s the first combat phase of the turn, ');
  text=text.replace(/^((?:[A-Z][\w ]+ — )?)Whenever CARDNAME attacks while ((?:you (?:don['’]t )?control|there are) [^,]+), (.+)$/gm,'$1Whenever CARDNAME attacks, if $2, $3');
  text=text.replace(/^(?:When|Whenever) CARDNAME enters(?: the battlefield)? or dies, (.+)$/gm,'When CARDNAME enters, $1\nWhen CARDNAME dies, $1').replace(/^Whenever CARDNAME enters(?: the battlefield)? or attacks, (.+)$/gm,'When CARDNAME enters, $1\nWhenever CARDNAME attacks, $1');
  // Bargain / gift: optional extra costs that read like kicker (2026-12-10). Endure N: counters on itself.
  text=text.replace(/\bIf CARDNAME was bargained, /g,'If CARDNAME was kicked, ').replace(/\bif it was bargained, /g,'if it was kicked, ').replace(/\bIf the gift was promised, /g,'If CARDNAME was kicked, ').replace(/\bif the gift was promised, /g,'if it was kicked, ')
   .replace(/\b(CARDNAME|it) was cast using teamwork\b/g,'$1 was kicked')
   .replace(/\b(?:CARDNAME|it) endures (\d+)\b/g,'put $1 +1/+1 counters on CARDNAME');
  text=text.replace(/\. (If CARDNAME['’]s (?:prowl|mayhem) cost was paid, )/g,'.\n$1');
  text=text.replace(/^(When CARDNAME enters(?: the battlefield)?, if you cast it, create .+ (?:copy|copies) of) it\.$/gm,'$1 CARDNAME.');
  text=text.replace(/(if CARDNAME is tapped, put a \+1\/\+1 counter) on (?:him|her)\./gi,'$1 on CARDNAME.');
 const all=text.split('\n').map(l=>l.trim()).filter(Boolean),extra=lastExtra;let mm;
  if(/\b(?:manifest (?:dread|the top card)|cloak (?:the top card|(?:one|two|three|\d+) of them))\b/i.test(text))extra.faceDownEffects=true;
  const modalLines=new Set();
  for(const [i,line] of all.entries()){
   const m=/^(.+), choose one [—-]$/.exec(line);
   if(!m)continue;
   const event=m[1].replace(/^(?:Landfall|Flurry) — /,'');
   const cast=/^Whenever you cast (?:an? )?(?:(.+?) )?spell$/.exec(event);
   const castSpec=cast?.[1]&&cardSpec(cast[1]+' card');
   const selfCast=/^When you cast CARDNAME$/.test(event);
   const timing=/^At the beginning of (your upkeep|your end step|combat on your turn|your first main phase|your second main phase|each upkeep|each end step)$/.exec(event);
   const on=/^When CARDNAME enters(?: the battlefield)?$/.test(event)?'arrival':event==='When CARDNAME dies'?'dies':
    event==='Whenever CARDNAME attacks'?'attack':event==='Whenever you attack'?'declare':
    /^Whenever a land you control enters(?: the battlefield)?$/.test(event)?'landfall':
    event==='Whenever CARDNAME deals combat damage to a player'?'combatHit':
    event==='Whenever CARDNAME becomes blocked'?'blocked':null;
   if(!on&&!selfCast&&!timing&&!(cast&&(!cast[1]||castSpec)))continue;
   const bullets=[];
   for(const bullet of all.slice(i+1)){if(!bullet.startsWith('• '))break;bullets.push(bullet);}
   const modes=bullets.map(bullet=>{
    const text=bullet.slice(2),body=text.replace(/^[^.]+? — /,''),r=effects(body);
    return r?{...r,text}:null;
   });
   if(modes.length<2||modes.some(r=>!r))continue;
   const r={text:line,modes,effects:[]};
   if(on)extra.modalHooks=[...(extra.modalHooks||[]),{on,r}];
   else if(selfCast)extra.selfCast=[...(extra.selfCast||[]),r];
   else {
    const phase=timing&&({'your upkeep':'upkeep','your end step':'end','combat on your turn':'begin-combat',
     'your first main phase':'main1','your second main phase':'main2','each upkeep':'upkeep','each end step':'end'}[timing[1]]);
    const h=timing?{on:'anyPhase',phase,own:timing[1].includes('your'),r}:
     {on:'filteredCast',scope:'own',spec:castSpec,limit:null,r};
    extra.hooks=[...(extra.hooks||[]),h];
   }
   for(const j of [i,...bullets.map((_,j)=>i+j+1)])modalLines.add(j);
  }
  const linkedReturn=all.find(l=>/^When CARDNAME leaves the battlefield, return the exiled card to the battlefield under its owner['’]s control\.$/.test(l));
  const linkedArrival=linkedReturn&&all.map(l=>({l,m:/^When CARDNAME enters(?: the battlefield)?, (you may )?exile (?:(another) )?target (creature|nonland permanent|artifact or enchantment|land)( you control| an opponent controls)?\.$/.exec(l)}))
   .find(entry=>entry.m);
  const lines=all.filter((_,i)=>!modalLines.has(i)).map(l=>l.replace(/^(?:Benediction of the Omnissiah|Suppressing Fire|Grav-cannon|Endurant|Strange new worlds) — /,'')).filter(l=>{
   if(linkedArrival&&(l===linkedReturn||l===linkedArrival.l)){
    const [,optional,another,kind,owner]=linkedArrival.m;
     extra.linkedArrival={text:linkedArrival.l,
     target:permanentTarget((another?'another ':'')+kind+(owner||'')),effects:[{t:'linkedExile',may:!!optional}]};
    return false;
   }
   if(mm=new RegExp('^Web-slinging '+COST+'$','i').exec(l)){
    extra.flexPay={web:true,action:'return',cost:mm[1],label:'Web-slinging '+mm[1]+' · return a tapped creature'};return false;
   }
   if(/^(?:[^.]+ — )?If CARDNAME was cast using web-slinging, (?:CARDNAME|he|she|it) enters with X \+1\/\+1 counters on (?:CARDNAME|him|her|it), where X is the mana value of the returned creature\.$/.test(l)){
    extra.webArrival=true;return false;
   }
   if(mm=/^You may sacrifice a nontoken (white|blue|black|red|green) creature rather than pay CARDNAME['’]s mana cost\.$/.exec(l)){
    extra.flexPay={action:'sacrifice',color:COLOR_OF[mm[1]],label:'Sacrifice a nontoken '+mm[1]+' creature'};return false;
   }
   if(mm=/^You may (sacrifice|return) an? (Plains|Island|Swamp|Mountain|Forest)(?: you control to its owner['’]s hand)? rather than pay CARDNAME['’]s mana cost\.$/.exec(l)){
    extra.flexPay={action:mm[1],land:mm[2],label:cap(mm[1])+' a '+mm[2]};return false;
   }
   if(mm=/^You may (return|sacrifice) (two|three) (Plains|Island|Swamp|Mountain|Forest)s?(?: you control to their owner['’]s hand)? rather than pay CARDNAME['’]s mana cost\.$/.exec(l)){
    extra.flexPay={action:mm[1],land:mm[3],n:num(mm[2]),label:cap(mm[1])+' '+mm[2]+' '+mm[3]+(mm[3]==='Plains'?'':'s')};return false;
   }
   if(mm=/^You may discard an? (Plains|Island|Swamp|Mountain|Forest) card rather than pay CARDNAME['’]s mana cost\.$/.exec(l)){
    extra.flexPay={action:'discard',land:mm[1],label:'Discard a '+mm[1]+' card'};return false;
   }
   if(mm=new RegExp("^You may pay "+COST+" and return a basic land you control to its owner['’]s hand rather than pay CARDNAME['’]s mana cost\\.$").exec(l)){
    extra.flexPay={action:'return',land:'basic',cost:mm[1],label:'Pay '+mm[1]+' and return a basic land'};return false;
   }
   if(mm=/^If you control a (Plains|Island|Swamp|Mountain|Forest), you may (pay (\d+) life|tap an untapped creature you control) rather than pay CARDNAME['’]s mana cost\.$/.exec(l)){
    extra.flexPay={action:mm[3]?'life':'tap',requireLand:mm[1],life:Number(mm[3]||0),label:cap(mm[2])};return false;
   }
   if(mm=new RegExp("^You may pay "+COST+" rather than pay CARDNAME['’]s mana cost\\.$").exec(l)){
    extra.flexPay={action:'mana',cost:mm[1],label:'Pay '+mm[1]};return false;
   }
   if(mm=new RegExp("^If (four or more creatures are attacking|exactly one creature is attacking|an opponent drew three or more cards this turn), you may pay "+COST+" rather than pay CARDNAME['’]s mana cost\\.$").exec(l)){
    extra.flexPay={action:'mana',cost:mm[2],need:mm[1],label:'Pay '+mm[2]};return false;
   }
   if(/^If you control a commander, you may cast CARDNAME without paying its mana cost\.$/.test(l)){extra.freeCmd=true;return false;}
   if(/^CARDNAME can be your commander\.$/.test(l))return false;
   if(mm=/^Partner with (.+)$/.exec(l)){
    extra.partnerSearches=[...(extra.partnerSearches||[]),mm[1]];
    return false;
   }
   if(/^(?:Partner(?:[—-](?:Friends forever|Character select|Survivors|Father & son))?|Choose a Background|Friends forever|Doctor['’]s companion)$/i.test(l))return false;
   if(mm=new RegExp('^Craft with (artifact|creature|two creatures|Cave|Island) '+COST+'$').exec(l)){
    const kind=mm[1]==='two creatures'?'creature':mm[1].toLowerCase();
    extra.abilities.push({cost:mm[2],sorcery:true,craft:{kind,n:mm[1]==='two creatures'?2:1},text:l,effects:[{t:'craftReturn'}],target:null});
    return false;
   }
   if(mm=new RegExp('^Buyback '+COST+'$').exec(l)){extra.buyback=mm[1];return false;}
   if(mm=new RegExp('^Plot '+COST+'$').exec(l)){extra.plot=mm[1];return false;}
   if(mm=/^When this card becomes plotted, (.+)$/.exec(l)){const r=effects(mm[1].replace(/^it deals /,'CARDNAME deals '));if(r){extra.plotTrigger={...r,text:l};return false;}}
   if(mm=new RegExp('^Warp '+COST+'$').exec(l)){extra.warp=mm[1];return false;}
   if(mm=new RegExp('^Sneak '+COST+'$').exec(l)){extra.sneak=mm[1];return false;}
   if(mm=new RegExp('^(Morph|Megamorph|Disguise) '+COST+'$').exec(l)){
    extra.conceal={kind:mm[1].toLowerCase(),cost:mm[2]};return false;
   }
   if(mm=/^When(?:ever)? CARDNAME enters(?: the battlefield)? or (is turned face up|transforms into CARDNAME), (.+)$/.exec(l)){
    const r=effects(mm[2]);
    if(r){
     const rule={...r,text:l};extra.specialArrival=rule;
     if(mm[1]==='is turned face up')extra.onFaceUp=rule;else extra.onTransform=rule;
     return false;
    }
   }
   if(mm=/^When(?:ever)? CARDNAME transforms into CARDNAME, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r){extra.onTransform={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)? and whenever you cast a spell with mana value (\d+) or (greater|less), (.+)$/.exec(l)){
    const r=effects(mm[3]);
    if(r){
     const rule={...r,text:l};extra.specialArrival=rule;
     extra.hooks=[...(extra.hooks||[]),{on:'filteredCast',scope:'own',limit:Number(mm[1]),order:mm[2],r:rule}];
     return false;
    }
   }
   if(mm=/^As CARDNAME is turned face up, put (.+? counters) on it\.$/.exec(l)){
    const counters=readCounters(mm[1]);if(counters){extra.turnUpCounters=counters;return false;}
   }
   if(/^Permanents your opponents control can['’]t be turned face up during your turn\.$/.test(l)){
    extra.preventOpponentTurnUp=true;return false;
   }
   if(mm=/^When(?:ever)? CARDNAME is turned face up, (.+)$/.exec(l)){
    const effect=effects(mm[1]);if(effect){extra.onFaceUp={...effect,text:l};return false;}
   }
   if(mm=new RegExp('^Prototype '+COST+' — (\\d+)\\/(\\d+)$','i').exec(l)){
    extra.prototypeCost={mana_cost:mm[1],power:mm[2],toughness:mm[3]};return false;
   }
   if(mm=new RegExp('^(Commander ninjutsu|Ninjutsu) '+COST+'$').exec(l)){
    extra.ninjutsu={cost:mm[2],command:mm[1]==='Commander ninjutsu'};return false;
   }
   if(mm=new RegExp('^(Prowl|Freerunning|Surge) '+COST+'$').exec(l)){
    extra[mm[1].toLowerCase()]=mm[2].replaceAll('{'+XMARK+'}','{X}');return false;
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, you may behold a Dragon\. If you do, (.+)$/.exec(l)){
    const r=effects(mm[1]);
    if(r&&!r.target){extra.beheldArrival={text:l,effects:[{t:'beholdOffer',reward:r.effects}]};return false;}
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, if its surge cost was paid, (.+)$/.exec(l)){
    const r=effects(mm[1].replace(/^it deals /i,'CARDNAME deals '));
    if(r){extra.surgeArrival={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, if (?:its|CARDNAME['’]s) prowl cost was paid, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r){extra.prowlEntry={...r,text:l};return false;}
   }
   if(mm=/^If CARDNAME['’]s prowl cost was paid, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r&&!r.target){extra.prowlEffects=r.effects;return false;}
   }
   if(mm=new RegExp('^Transmute '+COST+'$').exec(l)){
    extra.abilities.push({cost:mm[1],zone:'hand',discardSelf:true,sorcery:true,text:l,
     effects:[{t:'search',n:1,to:'hand',any:true,sameMV:true}]});
    return false;
   }
   if(mm=new RegExp('^(Channel|Bloodrush) [—-] '+COST+', Discard (?:this card|CARDNAME): (.+)$').exec(l)){
    const discount=/\. This ability costs \{(\d+)\} less to activate for each legendary creature you control\.$/.exec(mm[3]);
    const text=discount?mm[3].slice(0,discount.index+1):mm[3];
    const r=effects(text.replace(/^It deals /,'CARDNAME deals '));
    if(r&&!Array.isArray(r.target)){
     extra.abilities.push({...r,cost:mm[2],zone:'hand',discardSelf:true,text:l,bloodrush:mm[1]==='Bloodrush',legendaryDiscount:Number(discount?.[1]||0)});
     return false;
    }
   }
   if(mm=new RegExp('^'+COST+', Discard (?:this card|CARDNAME): (.+)$').exec(l)){
    const sorcery=mm[2].endsWith(' Activate only as a sorcery.'),body=mm[2].replace(/ Activate only as a sorcery\.$/,'');
    const r=effects(body.replace(/^It (?=deals )/,'CARDNAME '));
    if(r){extra.abilities.push({...r,cost:mm[1],zone:'hand',discardSelf:true,sorcery,text:l});return false;}
   }
   if(mm=new RegExp('^Cycling '+COST+'$').exec(l)){extra.cycling=mm[1];return false;}
   if(mm=/^When you cycle (?:CARDNAME|this card), (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r){extra.cycleReaction={...r,text:l};return false;}
   }
   if(l==='Exploit'&&/\bCreature\b/.test(type)){extra.exploit=true;return false;}
   if(mm=/^When CARDNAME exploits a creature, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r){extra.exploitReaction={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)? or leaves the battlefield, (.+)$/.exec(l)){
    const r=effects(mm[1]);
    if(r){extra.arriveAndLeave={...r,text:l};return false;}
   }
   if(mm=new RegExp('^Flashback '+COST+'$').exec(l)){extra.flashback=mm[1];return false;}
   if(mm=new RegExp('^Beam me up '+COST+'$','i').exec(l)){extra.beam=mm[1];return false;}
   if(/^Cascade(?:, cascade)*$/.test(l)){extra.cascade=l.split(', ').length;return false;}
   if(l==='Rebound'){extra.rebound=true;return false;}
   if(mm=new RegExp('^Foretell '+COST+'$').exec(l)){extra.foretell=mm[1];return false;}
   if(mm=/^Rampage (\d+)(?:, rampage \d+)*$/i.exec(l)){
    extra.rampage=[...(extra.rampage||[]),...[...l.matchAll(/rampage (\d+)/gi)].map(m=>Number(m[1]))];return false;
   }
   if(mm=/^CARDNAME gets ([+-]\d+)\/([+-]\d+) for each (.+)\.$/.exec(l)){
    const spec=countSpec(mm[3]);if(spec){extra.countBoost={p:Number(mm[1]),q:Number(mm[2]),spec};return false;}
   }
   if(/^(?:Extort|Mentor)(?:, (?:extort|mentor))*$/i.test(l)){
    for(const key of l.toLowerCase().split(', '))extra[key]=(extra[key]||0)+1;
    return false;
   }
   if(mm=/^CARDNAME can block (an|one|two|three|\d+) additional creatures? each combat\.$/.exec(l)){
    extra.extraBlocks=(extra.extraBlocks||0)+(mm[1]==='an'?1:num(mm[1]));return false;
   }
   if(mm=/^(During your turn, )?[Ee]ach instant and sorcery card in your graveyard has flashback\.\s*(?:Its|The) flashback cost is equal to (?:its|that card['’]s) mana cost\.$/.exec(l)){
    extra.graveFlashback=mm[1]?'own':'all';return false;
   }
   if(/^Battle cry(?:, battle cry)*$/i.test(l)){
    extra.battleCry=(extra.battleCry||0)+l.split(', ').length;return false;
   }
   if(/^Untap CARDNAME during each other player['’]s untap step\.$/.test(l)){extra.untapOthers='self';return false;}
   if(mm=/^Untap (?:all|each) (permanents?|creatures?|lands?|green and\/or blue creatures) you control during each other player['’]s untap step\.$/.exec(l)){
    extra.untapOthers=mm[1].replace(/s$/,'');return false;
   }
   if(mm=/^CARDNAME can['’]t be blocked except by (two|three|four|five|\d+) or more creatures\.$/.exec(l)){
    extra.minBlockers=num(mm[1]);return false;
   }
   if(/^Creature spells you cast have convoke\.$/.test(l)){extra.grantsCreatureConvoke=true;return false;}
   if(mm=/^Saddle (\d+)$/.exec(l)){extra.saddle=Number(mm[1]);return false;}
   if(mm=/^CARDNAME (saddles Mounts and crews Vehicles|crews Vehicles) as though its power were (\d+) greater\.$/.exec(l)){
    extra.crewPower=Number(mm[2]);if(mm[1].startsWith('saddles'))extra.saddlePower=Number(mm[2]);return false;
   }
   if(mm=/^Whenever CARDNAME phases (in|out), (.+)$/.exec(l)){
    const r=effects(mm[2]);
    if(r){const key=mm[1]==='in'?'onPhaseIn':'onPhaseOut';extra[key]={...r,text:l};return false;}
   }
   if(mm=/^Whenever CARDNAME becomes saddled for the first time each turn, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r){extra.firstSaddled={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME enters and whenever it attacks while saddled, (.+)$/.exec(l)){
    const r=effects(mm[1]);
    if(r){extra.saddleArrival={...r,text:l};(extra.saddledAttack||=[]).push(extra.saddleArrival);return false;}
   }
   if(mm=/^Whenever a (Mount|Vehicle) you control enters(?: the battlefield)?, it becomes (saddled|an artifact creature) until end of turn\.$/.exec(l)){
    const target=permanentTarget(mm[1]+' you control'),mount=mm[2]==='saddled';
    (extra.hooks||=[]).push({on:'filteredArrival',spec:JSON.parse(target.slice(12)),r:{text:l,effects:[
     {t:'mountVehicle',eventSubject:true,mount,vehicle:!mount}]} });return false;
   }
   if(mm=/^Whenever CARDNAME attacks while saddled, put a \+1\/\+1 counter on target creature that saddled it this turn\.$/.exec(l)){
    (extra.saddledAttack||=[]).push({text:l,target:'saddle-rider',effects:[{t:'counters',n:1}]});return false;
   }
   if(mm=/^Whenever CARDNAME attacks while saddled, (.+)$/.exec(l)){
    const r=effects(mm[1].replace(/^untap it\b/i,'Untap CARDNAME').replace(/(put .+ counter[s]? on) it\b/i,'$1 CARDNAME'));
    if(r){extra.saddledAttack=[...(extra.saddledAttack||[]),{...r,text:l}];return false;}
   }
   if(/^You control enchanted (?:creature|artifact|land|enchantment|permanent|Equipment|planeswalker)\.$/.test(l)&&/\bAura\b/.test(type)){extra.controlsAttached=true;return false;}
   if(l==='Phasing'){extra.phasing=true;return false;}
   if(mm=/^(Riot|Unleash|Devour (\d+))$/i.exec(l)){
    const kind=mm[2]?'devour':mm[1].toLowerCase();
    extra.arrivalChoices=[...(extra.arrivalChoices||[]),{kind,multiplier:Number(mm[2]||0)}];
    if(kind==='unleash')extra.unleash=true;
    return false;
   }
   if(l==='Nontoken creatures you control have riot.'){extra.grantsRiot=true;return false;}
   if(/^Creature spells you control can['’]t be countered\.$/.test(l)){extra.uncounterableCreatures=true;return false;}
   if(mm=/^Casualty (\d+)$/.exec(l)){extra.casualty=Number(mm[1]);return false;}
   if(/^Conspire(?:, conspire)*$/i.test(l)){
    extra.conspire=(extra.conspire||0)+l.split(',').length;return false;
   }
   if(/^Each red or green instant or sorcery spell you cast has conspire\.$/.test(l)){
    extra.grantsConspire=true;return false;
   }
   if(mm=new RegExp('^Squad '+COST+'$').exec(l)){extra.squad=mm[1];return false;}
   if(mm=new RegExp('^Replicate '+COST+'$').exec(l)){extra.replicate=mm[1];return false;}
   if(l==='Each Sliver spell you cast has replicate. The replicate cost is equal to its mana cost.'){extra.sliverReplicate=true;return false;}
   if(/^Whenever CARDNAME deals damage, you gain that much life\.$/.test(l)){extra.damageLife=true;return false;}
   if(/^Whenever CARDNAME is dealt damage, target opponent loses that much life\.$/.test(l)){extra.damageReceived=true;return false;}
   if(mm=/^Whenever a creature dealt damage by CARDNAME this turn dies, put (a|one|two|\d+) \+1\/\+1 counters? on CARDNAME\.$/.exec(l)){
    extra.damageKill=num(mm[1]);return false;
   }
   if(l==='Increment'){extra.increment=true;return false;}
   if(mm=new RegExp('^Harmonize '+COST+'$').exec(l)){extra.harmonize=mm[1].replaceAll('{'+XMARK+'}','{X}');return false;}
   if(mm=/^If CARDNAME['’]s mayhem cost was paid, (.+) instead\.$/.exec(l)){
    const r=effects(mm[1]);if(r&&!r.target){extra.mayhemEffects=r.effects;return false;}
   }
   if(mm=new RegExp('^Mayhem(?: '+COST+')?$').exec(l)){extra.mayhem=mm[1]??'';return false;}
   if(mm=/^When CARDNAME enters(?: the battlefield)?, if it was cast from your graveyard, (.+)$/.exec(l)){
    const r=effects(mm[1].replace(/^attach it to /i,'Attach CARDNAME to '));if(r){extra.graveCastArrival={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME enters from (?:a|your) graveyard, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r){extra.graveEntry={...r,text:l};return false;}
   }
   if(mm=new RegExp('^Madness '+COST+'$').exec(l)){extra.madness=mm[1];return false;}
   if(l==='Aftermath'){extra.aftermath=true;return false;}
   if(l==='Retrace'){extra.retrace=true;return false;}
   if(l==='Jump-start'){extra.jumpstart=true;return false;}
   if(mm=new RegExp('^Escape[—-]'+COST+', Exile (an?|one|two|three|four|five|six|seven|eight|\\d+) other (?:(creature|land|artifact|permanent) )?cards? from your graveyard\\.$','i').exec(l)){
    extra.escape={cost:mm[1],n:num(mm[2]),type:mm[3]?.toLowerCase()};return false;
   }
   if(mm=/^CARDNAME escapes with (a|an|one|two|three|four|five|\d+) \+1\/\+1 counters? on it\.$/.exec(l)){
    extra.escapeCounters=num(mm[1]);return false;
   }
   if(/^When CARDNAME enters(?: the battlefield)?, sacrifice it unless it escaped\.$/.test(l)){
    extra.mustEscape=true;return false;
   }
   if(mm=/^Modular (\d+)$/.exec(l)){extra.modular=Number(mm[1]);return false;}
   if(l==='Living weapon'||l==='For Mirrodin!'||l==='Job select'){
    extra.armToken=l==='Living weapon'?'germ':l==='For Mirrodin!'?'rebel':'hero';return false;
   }
   if(mm=/^Graft (\d+)$/.exec(l)){extra.graft=[...(extra.graft||[]),Number(mm[1])];return false;}
   if(l==='Ravenous'&&hasX){extra.ravenous=true;return false;}
   if(mm=new RegExp('^Blitz '+COST+'$').exec(l)){extra.blitz=mm[1];return false;}
   if(mm=new RegExp('^Impending ([0-9]+)[—–]'+COST+'$').exec(l)){extra.impendingCount=Number(mm[1]);extra.impending=mm[2];return false;}
   if(/^When CARDNAME (?:dies|is put into a graveyard from the battlefield), return (?:it|CARDNAME) to its owner['’]s hand\.$/.test(l)){
    extra.deathReturn=true;return false;
   }
   if(mm=/^Fabricate (\d+)$/.exec(l)){extra.fabricate=Number(mm[1]);return false;}
   if(/^Backup \d+(?:, backup \d+)*$/.test(l)){
    const grants={kw:[],abilities:[],triggers:[]};
    let valid=true;
    for(const line of all.slice(all.indexOf(l)+1)){
     const kw=kwList(line);
     const evade=/^CARDNAME can['’]t be blocked by creatures with power (\d+) or less\.$/.exec(line);
     const trigger=/^Whenever CARDNAME (attacks|becomes tapped|deals combat damage to a player(?: or battle)?), (.+)$/.exec(line);
     const rule=trigger&&effects(trigger[2]),ability=abilityLine(line);
     if(kw)grants.kw.push(...kw);
     else if(evade)grants.kw.push('evade:'+evade[1]);
     else if(/^CARDNAME assigns combat damage equal to its toughness rather than its power\.$/.test(line))grants.kw.push('assign-toughness');
     else if(rule)grants.triggers.push({...rule,on:trigger[1],text:line});
     else if(ability)grants.abilities.push(ability);
     else{valid=false;break;}
    }
    if(valid){extra.backup={grants,amounts:[...l.matchAll(/\d+/g)].map(m=>Number(m[0]))};return false;}
   }
   if(mm=new RegExp('^Suspend (\\d+)\\s*[—-]\\s*'+COST+'$').exec(l)){
    extra.suspend={n:Number(mm[1]),cost:mm[2]};return false;
   }
   if(mm=new RegExp('^Awaken (\\d+)[—-]'+COST+'$').exec(l)){
    extra.awaken=mm[2];extra.awakenCounters=Number(mm[1]);return false;
   }
   if(mm=new RegExp('^(Dash|Evoke) '+COST+'$').exec(l)){extra[mm[1].toLowerCase()]=mm[2];return false;}
   if(mm=new RegExp('^Cumulative upkeep '+COST+'$').exec(l)){
    extra.cumulativeUpkeep={mana:mm[1]};return false;
   }
   if(mm=/^Cumulative upkeep \{([WUBRG])\} or \{([WUBRG])\}$/.exec(l)){
    extra.cumulativeUpkeep={mana:'{'+mm[1]+'/'+mm[2]+'}'};return false;
   }
   if(mm=/^Cumulative upkeep\s*—\s*Pay (\d+) life\.$/.exec(l)){
    extra.cumulativeUpkeep={life:Number(mm[1])};return false;
   }
   if(mm=/^Cumulative upkeep\s*—\s*Add \{([WUBRGC])\}\.$/.exec(l)){
    extra.cumulativeUpkeep={add:mm[1]};return false;
   }
   if(/^Cumulative upkeep\s*—\s*Discard a card\.$/.test(l)){
    extra.cumulativeUpkeep={discard:true};return false;
   }
   if(mm=/^When CARDNAME (dies|leaves the battlefield|is put into a graveyard from the battlefield), (.+)$/.exec(l)){
    const draw=/^draw a card for each age counter on it\.$/.test(mm[2]);
    const life=/^you (gain|lose) (?:(\d+) life for each age counter on it|life equal to the number of age counters on it)\.$/.exec(mm[2]);
    const token=/^(create a .+? creature token(?: with .+?)?) for each age counter on it\.$/.exec(mm[2]);
    const r=token&&effect(token[1]);
    const e=draw?{t:'draw',perAge:1}:life?{t:life[1],perAge:Number(life[2]||1)}:r?.e.t==='tokens'?{...r.e,perAge:1}:null;
    if(e){extra.ageDeparture={dies:mm[1]!=='leaves the battlefield',text:l,effects:[e]};return false;}
   }
   if(mm=/^CARDNAME gets ([+-]\d+)\/([+-]\d+) for each age counter on it\.$/.exec(l)){
    extra.perAgeStats={p:Number(mm[1]),q:Number(mm[2])};return false;
   }
   if(mm=new RegExp('^Echo '+COST+'$').exec(l)){extra.echo=mm[1];return false;}
   if(mm=/^(Soulshift|Fading|Vanishing) (\d+)$/.exec(l)){extra[mm[1].toLowerCase()]=Number(mm[2]);return false;}
   if(mm=/^Whenever you cast a spell that targets CARDNAME, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r&&!r.target){extra.selfSpellTarget={...r,text:l};return false;}
   }
   if(mm=/^Whenever CARDNAME becomes the target of a spell or ability an opponent controls, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r&&!r.target){extra.opponentTargets={...r,text:l};return false;}
   }
   if(/^Whenever a creature you control or a creature spell you control becomes the target of a spell or ability an opponent controls, draw a card\.$/.test(l)){
    extra.allyOpponentTargets={text:l,effects:[{t:'draw',n:1}]};return false;
   }
   if(mm=/^Whenever another creature you control enters(?: the battlefield)? while CARDNAME has a (-1\/-1) counter on it, remove a \1 counter from CARDNAME\.$/.exec(l)){
    extra.allyRemovesCounter={text:l,counter:mm[1]};return false;
   }
   if(/^When CARDNAME becomes the target of a spell or ability, sacrifice it\.$/.test(l)){extra.fragileTarget=true;return false;}
   if(mm=new RegExp('^Encore '+COST+'$').exec(l)){
    extra.abilities.push({cost:mm[1],zone:'graveyard',exileSelf:true,sorcery:true,target:null,text:l,effects:[{t:'encore'}]});return false;
   }
   if(mm=new RegExp('^Unearth '+COST+'$').exec(l)){
    extra.abilities.push({cost:mm[1],zone:'graveyard',sorcery:true,target:null,text:l,effects:[{t:'unearth'}]});return false;
   }
   if(mm=new RegExp('^Reinforce (\\d+)\\s*[—-]\\s*'+COST+'$','i').exec(l)){
    extra.abilities.push({cost:mm[2],zone:'hand',discardSelf:true,text:l,
     effects:[{t:'counters',n:Number(mm[1])}],target:'creature'});return false;
   }
   if(mm=new RegExp('^Outlast '+COST+'$','i').exec(l)){
    extra.abilities.push({cost:mm[1],tap:true,sorcery:true,outlast:true,text:l,
     effects:[{t:'outlastCounter'}]});return false;
   }
   if(mm=new RegExp('^Scavenge '+COST+'$','i').exec(l)){
    extra.abilities.push({cost:mm[1],zone:'graveyard',sorcery:true,exileSelf:true,text:l,
     effects:[{t:'scavengeCounters'}],target:'creature'});return false;
   }
   if(mm=new RegExp('^(Embalm|Eternalize) '+COST+'$').exec(l)){
    extra.abilities.push({cost:mm[2],zone:'graveyard',sorcery:true,exileSelf:true,text:l,
     effects:[{t:'reviveToken',eternal:mm[1]==='Eternalize'}]});return false;
   }
   if(mm=new RegExp('^Eternalize[—-]'+COST+', Discard a card\\.$').exec(l)){
    extra.abilities.push({cost:mm[1],zone:'graveyard',sorcery:true,exileSelf:true,discardCost:true,text:l,effects:[{t:'reviveToken',eternal:true}]});
    return false;
   }
   // Landcycling: discard it, search for a basic land (of a type) into your hand.
   if(mm=new RegExp('^(Basic land|Plains|Island|Swamp|Mountain|Forest)cycling '+COST+'$').exec(l)){extra.cycling=mm[2];extra.landcycling=mm[1]==='Basic land'?'basic':mm[1];return false;}
   if(mm=/^Afterlife (\d+)$/.exec(l)){const n=Number(mm[1]);extra.dies=[...(extra.dies||[]),{t:'tokens',n,p:1,q:1,kw:['flying'],name:'Spirit',color:'white and black'}];return false;}
   if(mm=/^Raid — CARDNAME enters(?: the battlefield)? with (a|an|one|two|three|\d+) \+1\/\+1 counters? on it if you attacked this turn\.$/.exec(l)){extra.raidCounters=num(mm[1]);return false;}
   if(mm=new RegExp('^Disturb '+COST+'$').exec(l)){extra.disturb=mm[1];return false;}
   if(/^As an additional cost to cast CARDNAME, you may behold a Dragon\.$/.test(l)){
    extra.behold=true;return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, reveal (?:a|an) (.+?) from your hand or pay \{(\d+)\}\.$/.exec(l)){
    const spec=cardSpec(mm[1]);
    if(spec){extra.revealCost={spec,label:mm[1],mana:Number(mm[2])};return false;}
   }
   if(mm=/^As an additional cost to cast CARDNAME, behold a Dragon or pay \{(\d+)\}\.$/.exec(l)){
    extra.behold=true;extra.beholdTax=Number(mm[1]);return false;
   }
   if(/^You may cast CARDNAME as though it had flash if you behold a Dragon as an additional cost to cast it\.$/.test(l)){
    extra.behold=true;extra.beholdFlash=true;return false;
   }
   if(mm=new RegExp('^Entwine '+COST+'$').exec(l)){extra.entwine=mm[1];return false;}
   if(mm=new RegExp('^Kicker '+COST+'$').exec(l)){extra.kicker=mm[1];return false;}
   if(mm=/^Teamwork (\d+)$/.exec(l)){extra.kicker='{0}';extra.teamwork=Number(mm[1]);extra.optCost='teamwork';return false;}
   if(mm=/^Kicker[—-](?:(\{[^}]+\}(?:\{[^}]+\})*), )?Sacrifice an? (artifact|creature|land|enchantment|[A-Z][a-z]+)(?: or (artifact|creature|land|enchantment|[A-Z][a-z]+))?\.$/.exec(l)){
    if(!mm[1]||SIMPLE_COST.test(mm[1])){
     extra.kicker=mm[1]||'{0}';extra.optCost='sacrifice';extra.kickSacTypes=mm.slice(2).filter(Boolean).map(t=>t.toLowerCase());return false;
    }
   }
   if(mm=/^Adamant — If at least three (white|blue|black|red|green|mana of the same color)(?: mana)? was spent to cast (?:CARDNAME|it), CARDNAME enters(?: the battlefield)? with (a|one|two|three|\d+) \+1\/\+1 counters? on it\.$/.exec(l)){
    extra.adamantColor=COLOR_OF[mm[1]]||'same';extra.adamantCounters=num(mm[2]);return false;
   }
   if(/^Adamant — When CARDNAME enters(?: the battlefield)?, if at least three mana of the same color was spent to cast it, draw a card\.$/.test(l)){
    extra.adamantColor='same';extra.adamantArrival={text:l,effects:[{t:'draw',n:1}]};return false;
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, if ((?:\{[WUBRG]\})+) was spent to cast it, (.+)$/.exec(l)){
    const r=effects(mm[2]);
    if(r){
     const required={};for(const [,color] of mm[1].matchAll(/\{([WUBRG])\}/g))required[color]=(required[color]||0)+1;
     extra.paidManaArrival=[...(extra.paidManaArrival||[]),{...r,text:l,required}];return false;
    }
   }
   if(mm=/^CARDNAME enters(?: the battlefield)? with (a|one|two|three|\d+) \+1\/\+1 counters? on it if it wasn['’]t cast or no mana was spent to cast it\.$/.exec(l)){
    extra.unpaidEntryCounters=num(mm[1]);return false;
   }
   if(/^Sunburst$/.test(l)){extra.sunburst=true;return false;}
   if(mm=/^(?:Converge — )?CARDNAME enters(?: the battlefield)? with (a|one|two|three|\d+) (\+1\/\+1|charge|crystal) counters? on it for each color of mana spent to cast it\.$/.exec(l)){
    extra.convergeCounters={n:num(mm[1]),kind:mm[2]};return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, (you may )?waterbend \{(\d+)\}\.$/.exec(l)){
    extra.waterbend=Number(mm[2]);if(mm[1]){extra.kicker='{0}';extra.optCost='waterbend';}return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, you may collect evidence (\d+)\.(?: CARDNAME costs \{(\d+)\} less to cast if evidence was collected\.)?$/.exec(l)){
    extra.kicker='{0}';extra.optCost='evidence';extra.evidenceN=Number(mm[1]);
    if(mm[2])extra.bargainDiscount=Number(mm[2]);return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, (you may )?blight (\d+)(?: or pay (\{\d+\}))?\.$/.exec(l)){
    if(!mm[1]&&!mm[3])return true;
    extra.kicker='{0}';extra.optCost='blight';extra.blightN=Number(mm[2]);extra.blightFee=mm[3]||'';return false;
   }
   if(/^Bargain$/.test(l)){extra.kicker='{0}';extra.optCost='bargain';return false;}
   if(extra.optCost==='bargain'&&(mm=/^CARDNAME costs \{(\d+)\} less to cast if it['’]s bargained\.$/.exec(l))){extra.bargainDiscount=Number(mm[1]);return false;}
   if(mm=/^Gift (a card|a tapped Fish|a Food|a Treasure|a Clue)$/.exec(l)){extra.kicker='{0}';extra.optCost='gift-'+mm[1].split(' ').pop().toLowerCase();return false;}
   if(mm=new RegExp('^Offspring '+COST+'$').exec(l)){extra.kicker=mm[1];extra.offspring=true;return false;}
   if(/^Convoke$/.test(l)){extra.convoke=true;return false;}
   if(/^Improvise$/.test(l)){extra.improvise=true;return false;}
   if(/^\{T\}: Add X mana of any one color, where X is (?:CARDNAME|this creature)['’]s power\.$/.test(l)){
    extra.variableMana={kind:'power'};extra.oneColor=true;
    extra.abilities.push({cost:'',tap:true,text:l,target:null,effects:[{t:'addCount',sourcePower:true}]});return false;
   }
   if(mm=/^(Vivid — )?\{T\}: For each color among permanents you control, add one mana of that color\.$/.exec(l)){
    extra.variableMana={kind:'colors',label:mm[1]?'Vivid':null};return false;
   }
   if(mm=/^\{T\}: Add \{([WUBRGC])\} for each ([A-Z][a-z'-]+) you control\.$/.exec(l)){
    extra.variableMana={kind:'subtype',type:mm[2],color:mm[1]};return false;
   }
   if(mm=/^Affinity for (.+)$/.exec(l)){
    const count=affinityCount(mm[1]);
    if(count){(extra.less||=[]).push({n:1,count});return false;}
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast for each (instant and sorcery|instant or sorcery|creature|artifact|land|enchantment) card in your graveyard\.$/.exec(l)){
    const types=mm[2].split(/ and | or /);
    extra.less=[...(extra.less||[]),{n:Number(mm[1]),count:{zone:'graveyard',types,any:types.length>1}}];return false;
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast for each \{E\} you have\.$/.exec(l)){
    extra.less=[...(extra.less||[]),{n:Number(mm[1]),count:{measure:'player-counter',key:'energy'}}];return false;
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast for each opponent who was dealt damage this turn\.$/.exec(l)){
    extra.less=[...(extra.less||[]),{n:Number(mm[1]),each:'opponents-damaged'}];return false;
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast for each creature that attacked this turn\.$/.exec(l)){
    extra.less=[...(extra.less||[]),{n:Number(mm[1]),each:'attacked'}];return false;
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast if it targets an? (.+)\.$/.exec(l)){
    const description=mm[2],spell=/^(.+) spell$/.exec(description);
    const spellSpec=spell&&cardSpec(spell[1]+' card');
    const battlefield=description.replace(/^attacking or tapped creature$/,'attacking creature or tapped creature');
    const attackingNontoken=battlefield==='attacking nontoken creature';
    const filter=permanentTarget(attackingNontoken?'nontoken creature':battlefield);
    if(spellSpec||filter){
     extra.less=[...(extra.less||[]),{n:Number(mm[1]),spellSpec,
      targetSpec:filter?JSON.parse(filter.slice(12)):null,attackingNontoken}];return false;
    }
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast if it targets (a tapped|an attacking|a blocking) creature\.$/.exec(l)){extra.less=[...(extra.less||[]),{n:Number(mm[1]),target:mm[2].split(' ')[1]}];return false;}
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast if you['’]ve cast another spell this turn\.$/.exec(l)){extra.less=[...(extra.less||[]),{n:Number(mm[1]),priorSpell:true}];return false;}
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast for each creature in your party\.$/.exec(l)){extra.less=[...(extra.less||[]),{n:Number(mm[1]),each:'party'}];return false;}
   if(mm=new RegExp('^At the beginning of your upkeep, sacrifice CARDNAME unless you pay '+COST+'\\.$').exec(l)){
    extra.upkeepCost=mm[1];return false;
   }
   if(mm=/^(If it['’]s not your turn, y|Y)ou may exile a (white|blue|black|red|green) card from your hand rather than pay CARDNAME['’]s mana cost\.$/.exec(l)){
    extra.pitch={notOwnTurn:mm[1]!=='Y',color:COLOR_OF[mm[2]],label:mm[2]};return false;
   }
   if(mm=/^(?:Dualcast — )?The second spell you cast each turn costs \{(\d+)\} less to cast\.$/.exec(l)){
    extra.reduce={kind:'any',second:true,n:Number(mm[1])};return false;
   }
   if(/^As long as an artifact entered the battlefield under your control this turn, CARDNAME can attack as though it didn['’]t have defender\.$/.test(l)){
    extra.artifactAttack=true;return false;
   }
   if(/^When you cast CARDNAME, copy it for each time you['’]ve cast your commander from the command zone this game\. You may choose new targets for the copies\.$/.test(l)){
    extra.commanderSpellCopies=true;return false;
   }
   if(/^If CARDNAME was kicked, it has split second\.$/.test(l)){
    extra.kickSplitSecond=true;return false;
   }
   if(l==='Cipher'&&/\b(?:Instant|Sorcery)\b/.test(type)){extra.cipher=true;return false;}
   if(l==='Paradigm'){extra.paradigm=true;return false;}
   if(l==='Storied'){extra.storied=true;return false;}
   if(/^CARDNAME can['’]t be copied\.$/.test(l)){extra.noSpellCopy=true;return false;}
   if(/^Cast CARDNAME only during the declare attackers step and only if you['’]ve been attacked this step\.$/.test(l)){
    extra.defenseTiming=true;return false;
   }
   if(mm=/^Cast CARDNAME only during (combat|the declare attackers step|the declare blockers step)(?: on (your|an opponent['’]s) turn)?(?: (before|after) blockers are declared)?\.$/.exec(l)){
    extra.combatTiming={step:mm[1],turn:mm[2]||null,blockers:mm[3]||null};return false;
   }
   if(/^You may cast spells from your hand without paying their mana costs\.$/.test(l)){extra.freeCastGrant={zone:'hand'};return false;}
   if(/^You may cast spells with mana value less than or equal to the number of creatures you control from your hand without paying their mana costs\.$/.test(l)){
    extra.freeCastGrant={zone:'hand',creatureLimit:true};return false;
   }
   if(mm=/^You may cast ([A-Z][a-z'-]+) spells without paying their mana costs\.$/.exec(l)){extra.freeCastGrant={subtype:mm[1]};return false;}
   if(/^Once each turn, you may pay \{0\} rather than pay the mana cost for a spell you cast from exile\.$/.test(l)){
    extra.freeCastGrant={zone:'exile',once:true};return false;
   }
   if(/^You may cast this card from exile\.$/.test(l)){extra.castFromExile=true;return false;}
   if(mm=/^You may cast CARDNAME as though it had flash if (.+)\.$/.exec(l)){
    const r=readCondition(mm[1]);if(r){extra.flashCondition=r;return false;}
   }
   if(mm=/^You may cast (.+) as though they had flash\.$/.exec(l)){
    const parts=mm[1].split(/,? and /).map(text=>/^(.+) spells?$/.exec(text)?.[1]);
    if(parts.every(Boolean)){
     const specs=parts.map(text=>cardSpec(text+' card'));
     if(specs.every(Boolean)){extra.flashSpells=specs;return false;}
    }
   }
   if(mm=/^During your turn, (.+)\.$/.exec(l)){
    const text=mm[1],cond={kind:'yourTurn'};
    const types=/^(.+?) you control have (.+)$/.exec(text);
    if(types){
     const own=/^CARDNAME and /.test(types[1]),noun=types[1].replace(/^CARDNAME and /,'')
      .replace(/\b(creatures|artifacts|enchantments|lands|permanents|Mounts|Vehicles)\b/g,w=>w.slice(0,-1)).replace('Mount and Vehicle','Mount or Vehicle');
     const filter=permanentTarget(noun==='outlaws'?'Assassin creature or Mercenary creature or Pirate creature or Rogue creature or Warlock creature':noun),kw=kwList(types[2]);
     if(filter&&kw){
      (extra.lords||=[]).push({spec:JSON.parse(filter.slice(12)),cond,other:own,p:0,q:0,kw});
      if(own)(extra.conditionalStats||=[]).push({cond,p:0,q:0,kw});
      return false;
     }
    }
    const lord=lordLine(text+'.');
    if(lord&&!lord.all){(extra.lords||=[]).push({...lord,cond});return false;}
   }
   if(mm=/^As long as (.+?), you may play an additional land on each of your turns\.$/.exec(l)){
    const cond=readCondition(mm[1]);if(cond){extra.conditionalLand=cond;return false;}
   }
   if(mm=/^CARDNAME can['’]t attack unless (.+)\.$/.exec(l)){
    const cond=readCondition(mm[1]);if(cond){extra.attackCondition=cond;return false;}
   }
   if(mm=/^As long as (.+?), creatures can['’]t attack you unless their controller pays \{(\d+)\} for each of those creatures\.$/.exec(l)){
    const cond=readCondition(mm[1]);if(cond){extra.conditionalTax={cond,n:Number(mm[2])};return false;}
   }
   if(mm=new RegExp('^You may cast CARDNAME as though it had flash if you pay '+COST+' more to cast it\\.$').exec(l)){
    extra.flashSurcharge=mm[1];return false;
   }
   if(mm=/^Spells you cast but don['’]t own cost \{(\d+)\} less to cast\.$/.exec(l)){
    extra.reduce={kind:'any',otherOwner:true,n:Number(mm[1])};return false;
   }
   if(mm=/^(?:(Instant and sorcery|Creature|Noncreature|Artifact|Enchantment) )?[Ss]pells you cast cost \{(\d+)\} less to cast(?: for each (.+))?\.$/.exec(l)){
    const count=mm[3]?countSpec(mm[3]):null;
    if(!mm[3]||count){extra.reduce={kind:{'Instant and sorcery':'instant-sorcery',Creature:'creature',Noncreature:'noncreature',Artifact:'artifact',Enchantment:'enchantment'}[mm[1]]||'any',n:Number(mm[2]),count};return false;}
   }
   if(/^Delve$/.test(l)){extra.delve=true;return false;}
   if(mm=new RegExp('^Strive [—-] CARDNAME costs '+COST+' more to cast for each target beyond the first\.$').exec(l)){
    extra.strive=mm[1];return false;
   }
   if(mm=new RegExp('^Overload '+COST+'$').exec(l)){extra.overload=mm[1].replaceAll('{'+XMARK+'}','{X}');return false;}
   if(mm=/^Permanent spells you cast that have an Adventure cost \{(\d+)\} less to cast\.$/.exec(l)){
    extra.reduce={kind:'with-adventure',n:Number(mm[1])};return false;
   }
   if(mm=/^Creature spells (you cast )?of the chosen type cost \{(\d+)\} less to cast\.$/.exec(l)){extra.reduce={kind:'creature',chosen:true,...(mm[1]?{}:{all:true}),n:Number(mm[2])};return false;}
   if(mm=/^Creature spells you cast with power (\d+) or greater cost \{(\d+)\} less to cast\.$/.exec(l)){extra.reduce={kind:'creature',pow:Number(mm[1]),n:Number(mm[2])};return false;}
   if(mm=/^Aura and Equipment spells you cast cost \{(\d+)\} less to cast\.$/.exec(l)){extra.reduce={kind:'aura-equip',n:Number(mm[1])};return false;}
   if(mm=/^(White|Blue|Black|Red|Green) spells you cast cost \{(\d+)\} less to cast\.$/.exec(l)){extra.reduce={color:{White:'W',Blue:'U',Black:'B',Red:'R',Green:'G'}[mm[1]],n:Number(mm[2])};return false;}
   if(/^Creatures you control have base power and toughness each equal to the number of creatures you control\.$/.test(l)){
    extra.teamBase={count:true};return false;
   }
   if(mm=/^Other creatures you control that are enchanted by Auras you control have base power and toughness (\d+)\/(\d+) and have (.+)\.$/.exec(l)){
    const kw=kwList(mm[3]);
    if(kw){extra.teamBase={enchanted:true,p:Number(mm[1]),q:Number(mm[2]),kw};return false;}
   }
   if(mm=/^(?:During your turn, CARDNAME has base power and toughness|As long as (.+?), CARDNAME has base power and toughness) (\d+)\/(\d+)\.$/.exec(l)){
    const cond=mm[1]?readCondition(mm[1]):{kind:'yourTurn'};
    if(cond){extra.selfBase={cond,p:Number(mm[2]),q:Number(mm[3])};return false;}
   }
   if(mm=/^Planeswalkers you control have "(?:\[)?([+−-]?)(\d+)(?:\])?: (.+)"\.?$/.exec(l)){
    const r=effects(mm[3]);
    if(r){
     const rule={...r,loyalty:(mm[1]==='-'||mm[1]==='−'?-1:1)*Number(mm[2]),sorcery:true,cost:'',text:mm[1]+mm[2]+': '+mm[3]};
     (extra.walkerGrant||=[]).push(rule);return false;
    }
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast for each creature on the battlefield\.$/.exec(l)){extra.less=[...(extra.less||[]),{n:Number(mm[1]),each:'creature-all'}];return false;}
   if(mm=/^You may cast (?:CARDNAME|this card) from your graveyard(?: as long as you control an? (?:(black or green) permanent|([A-Z][a-z]+)))?\.$/.exec(l)){
    extra.graveCast={colors:mm[1]?['B','G']:null,subtype:mm[2]};return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, exile (a|an|one|two|three|four|five|six|\d+) (?:((?:instant or sorcery|creature|land|artifact|permanent)) )?cards? from your graveyard\.$/.exec(l)){
    extra.extraCost='exile';extra.extraExile={n:num(mm[1]),type:mm[2]};if(extra.extraExile.n===XMARK)extra.x=true;return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, discard a card or pay (\d+) life\.$/.exec(l)){
    extra.extraCost='discard';extra.discardOrLife=Number(mm[1]);return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, pay (\d+) life\.$/.exec(l)){
    extra.extraLife=Number(mm[1]);if(extra.extraLife===XMARK)extra.x=true;return false;
   }
   if(mm=/^As an additional cost to cast CARDNAME, (.+)\.$/.exec(l)){
    const choice=mm[1],lastPay=/^(discard|sacrifice) an? (.+?) or pay ((?:\{[0-9WUBRGC]+\})+)$/.exec(choice),
     firstPay=/^pay ((?:\{[0-9WUBRGC]+\})+) or (discard|sacrifice) an? (.+)$/.exec(choice),
     returning=/^return an? (.+?) to its owner['’]s hand$/.exec(choice);
    const payment=lastPay?[lastPay[1],lastPay[2],lastPay[3]]:firstPay?[firstPay[2],firstPay[3],firstPay[1]]:returning?['return',returning[1],null]:null;
    if(payment){
     const [action,noun,mana]=payment,filter=action==='discard'?cardSpec(noun):permanentTarget(noun);
     if(filter){extra.extraCost='choosePayment';extra.additionalPayment={action,noun,mana,
      spec:action==='discard'?filter:JSON.parse(filter.slice(12))};return false;}
    }
    const beholdOrMana=/^behold an? ([A-Z][A-Za-z'-]+) or pay ((?:\{[0-9WUBRGC]+\})+)$/.exec(choice);
    if(beholdOrMana){
     const [,noun,mana]=beholdOrMana,filter=permanentTarget(noun),handSpec=cardSpec(noun+' card');
     if(filter&&handSpec){extra.extraCost='choosePayment';extra.additionalPayment={action:'behold',noun,mana,
      spec:JSON.parse(filter.slice(12)),handSpec};return false;}
    }
    const lifeOrMana=/^pay (\d+) life or pay ((?:\{[0-9WUBRGC]+\})+)$/.exec(choice);
    if(lifeOrMana){extra.extraCost='choosePayment';extra.additionalPayment={action:'life',mana:lifeOrMana[2]};extra.discardOrLife=Number(lifeOrMana[1]);return false;}
    const tapping=/^tap (\w+) untapped (.+) you control$/.exec(choice);
    if(tapping){
     const n=num(tapping[1]),noun=tapping[2],filter=permanentTarget(noun.replace(/\b(artifacts|creatures|lands)\b/g,w=>w.slice(0,-1)));
     if(filter&&n>0&&n<=8){extra.extraCost='choosePayment';extra.additionalPayment={action:'tap',n,noun,spec:JSON.parse(filter.slice(12))};return false;}
    }
    if(choice==='sacrifice an artifact or discard a card'){
     extra.extraCost='choosePayment';extra.additionalPayment={action:'sacrificeOrDiscard',noun:'artifact or card',
      spec:JSON.parse(permanentTarget('artifact').slice(12))};return false;
    }
   }
   if(mm=/^As an additional cost to cast CARDNAME, (discard a card|sacrifice a creature|sacrifice an artifact(?: or creature)?|sacrifice a land)\.$/.exec(l)){extra.extraCost=/discard/.test(mm[1])?'discard':'sacrifice';if(/artifact/.test(mm[1]))extra.extraSac=mm[1].includes(' or ')?'artifact':'artifact-only';if(/land/.test(mm[1]))extra.extraSac='land';return false;}
   if(mm=/^As an additional cost to cast CARDNAME, (discard|sacrifice) (a|an|one|two|three|four|five|\d+) (.+)\.$/.exec(l)){
    const [,action,amount,noun]=mm,n=num(amount);
    const filter=action==='sacrifice'?permanentTarget(noun.replace(/\b(creatures|lands|artifacts|enchantments|permanents|tokens)\b/gi,w=>w.slice(0,-1))):cardSpec(noun);
    if(filter&&n>0&&(n<=20||n===XMARK)){extra.extraCost=action;if(n===XMARK)extra.x=true;extra.additionalSelection={n,noun,
     spec:action==='sacrifice'?JSON.parse(filter.slice(12)):filter};return false;}
   }
   if(mm=new RegExp('^Equip (legendary creature|commander) '+COST+'$').exec(l)){extra.abilities.push({cost:mm[2],tap:false,sorcery:true,text:l,effects:[{t:'attach'}],target:mm[1]==='commander'?'creature-own-commander':'creature-own-legendary'});return false;}
   if(mm=new RegExp('^(?:[^.]+ — )?Equip '+COST+'$').exec(l)){extra.abilities.push({cost:mm[1],tap:false,sorcery:true,text:'Equip '+mm[1],effects:[{t:'attach'}],target:'creature-own'});return false;}
   if(/^When CARDNAME enters(?: the battlefield)?, return a creature you control to its owner['’]s hand\.$/.test(l)){
    extra.bounceArrival={text:l,effects:[{t:'returnByColor'}]};return false;
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, return a (white|blue|black|red|green) or (white|blue|black|red|green) creature you control to its owner['’]s hand\.$/.exec(l)){
    extra.bounceArrival={text:l,effects:[{t:'returnByColor',colors:[COLOR_OF[mm[1]],COLOR_OF[mm[2]]]}]};return false;
   }
   if(/^\{T\}, Remove a charge counter from CARDNAME: Add one mana of any color\.$/.test(l)){
    extra.chargeMana=true;return false;
   }
   if(/^If damage would be dealt to CARDNAME, prevent that damage\. Remove a \+1\/\+1 counter from CARDNAME\.$/.test(l)){
    extra.phantomPrevention=true;return false;
   }
   if(/^If CARDNAME would be put into a graveyard from anywhere, reveal CARDNAME and shuffle it into its owner['’]s library instead\.$/.test(l)){
    extra.shuffleInstead=true;return false;
   }
   if(mm=/^When you control no (Plains|Islands|Swamps|Mountains|Forests), sacrifice CARDNAME\.$/.exec(l)){
    extra.requiresLand=mm[1]==='Plains'?mm[1]:mm[1].slice(0,-1);return false;
   }
   if(mm=/^Whenever you face a dilemma, (you may pay .+?\. If you do, return this card from your graveyard to your hand\.)$/i.exec(l)){
    const r=effects(mm[1]);
    if(r){extra.dilemmaGrave={...r,text:l};return false;}
   }
   if(/^When CARDNAME dies, if it was a creature, return it to the battlefield under its owner['’]s control\. It['’]s an enchantment\.$/.test(l)){extra.enduring=true;return false;}
   if(mm=/^As long as your devotion to (white|blue|black|red|green)(?: and (white|blue|black|red|green))? is less than (\w+), CARDNAME isn['’]t a creature\.$/.exec(l)){
    const n=num(mm[3]);
    if(n>0){extra.creatureDevotion={colors:[mm[1],mm[2]].filter(Boolean).map(w=>COLOR_OF[w]),n};return false;}
   }
   if(mm=/^(?:Survival — )?At the beginning of your second main phase, if (.+?), (.+)$/.exec(l)){
    const cond=readCondition(mm[1]),r=cond&&effects(mm[2]);
    if(r){extra.conditional=[...(extra.conditional||[]),{...r,phase:'main2',cond,text:l}];return false;}
   }
   if(mm=/^(?:When|Whenever) CARDNAME enters or (?:dies|is put into a graveyard from the battlefield), (.+)$/.exec(l)){
    const r=effects(mm[1]);
    if(r){extra.arriveAndDie={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME dies, if (?:it|CARDNAME)(?: isn['’]t|['’]s not| is not) a token, (create a token that['’]s a copy of it.+)$/i.exec(l)){
    const r=effects(mm[1].replace(/copy of it/i,'copy of CARDNAME'));
    if(r?.effects.length===1&&r.effects[0].t==='copyPermanent'){extra.deathCopy={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME dies, if (.+?), (.+)$/.exec(l)){
    const cond=readCondition(mm[1]),r=cond&&effects(mm[2]);
    if(r){extra.conditionalDeath={...r,cond,text:l};return false;}
   }
   if(mm=/^When CARDNAME (?:dies|die), (.+)$/.exec(l)||/^When CARDNAME is put into a graveyard from the battlefield, (.+)$/.exec(l)){const r=effects(mm[1]);if(r&&!r.target){extra.dies=r.effects;return false;}if(r&&!extra.diesT){extra.diesT={...r,text:l};return false;}}
   if(mm=/^(When CARDNAME enters(?: the battlefield)?|At the beginning of combat on your turn), (you may forage\..*)$/i.exec(l)){
    const r=effects(mm[2]);
    if(r){(extra.forageEvents||=[]).push({...r,text:l,phase:mm[1].startsWith('When')?'entry':'begin-combat'});return false;}
   }
   if(mm=/^Whenever you forage, (.+)$/.exec(l)){
    const r=effects(mm[1]);
    if(r){(extra.hooks||=[]).push({on:'foraged',r:{...r,text:l}});return false;}
   }
   if(mm=/^((?:\{[WUBRGC0-9]+\})+|\{T\}), Forage: (.+)$/.exec(l)){
    const r=effects(mm[2]);
    if(r){extra.abilities.push({...r,cost:mm[1]==='{T}'?'':mm[1],tap:mm[1]==='{T}',text:l,forage:true});return false;}
   }
   if(mm=/^Whenever you sacrifice one or more Foods, (.+)$/.exec(l)){
    const r=effects(mm[1]);
    if(r){(extra.hooks||=[]).push({on:'foodSacrifice',r:{...r,text:l}});return false;}
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, (creatures you control gain .+? and get .+)$/i.exec(l)){
    const r=effects(mm[1]);
    if(r?.effects.some(e=>e.t==='pumpAll'&&e.countSpec)){extra.countedTeamArrival={...r,text:l};return false;}
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, (if you cast it, )?(mill \w+ cards?\. When you do, .+)$/i.exec(l)){
    const r=effects(mm[2]);
    if(r){extra.millArrival={...r,text:l,castOnly:!!mm[1]};return false;}
   }
   if(mm=/^(?:(?:Raid|Void|Disappear|Celebration|Ferocious|Formidable|Metalcraft|Revolt|Corrupted|Coven|Threshold|Descend \d+) — )?(When CARDNAME enters(?: the battlefield)?|Whenever CARDNAME attacks|At the beginning of your (?:end step|upkeep)|At the beginning of combat on your turn), if (.+?), (.+)$/.exec(l)){
    const cond=readCondition(mm[2]),r=cond&&effects(mm[3]);
    if(r&&(r.target||!l.startsWith('Raid — When '))){extra.conditional=[...(extra.conditional||[]),{phase:mm[1].startsWith('When CARDNAME enters')?'arrival':mm[1].startsWith('Whenever')?'attack':mm[1].endsWith('upkeep')?'upkeep':mm[1].includes('combat')?'begin-combat':'end',cond,...r,text:l}];return false;}
   }
   if(mm=/^The legend rule doesn['’]t apply to (permanents|tokens) you control\.$/.exec(l)){
    extra.legendException=mm[1];return false;
   }
   if(l==='Undaunted'){
    extra.less=[...(extra.less||[]),{n:1,each:'opponents'}];return false;
   }
   if(mm=/^As long as (.+?), (?:CARDNAME|it) can attack as though it didn['’]t have defender\.$/.exec(l)){
    const cond=readCondition(mm[1]);
    if(cond){extra.conditionalStats=[...(extra.conditionalStats||[]),{cond,p:0,q:0,kw:['ignore-defender']}];return false;}
   }
   if(mm=/^During your turn, CARDNAME gets ([+-]\d+)\/([+-]\d+)\.$/.exec(l)){
    extra.conditionalStats=[...(extra.conditionalStats||[]),{cond:{kind:'yourTurn'},p:Number(mm[1]),q:Number(mm[2]),kw:[]}];return false;
   }
   if(/^CARDNAME doesn['’]t untap during your untap step unless you have an enduring story\.$/.test(l)){
    extra.conditionalStats=[...(extra.conditionalStats||[]),{cond:{kind:'enduringStory',invert:true},p:0,q:0,kw:['no-untap']}];return false;
   }
   if(mm=/^(?:(?:Descend \d+|Metalcraft|Delirium|Threshold|Infusion|Corrupted) — )?(?:As long as (.+?), (?:CARDNAME|it|he|she) (.+)|CARDNAME (.+) as long as (.+))\.$/.exec(l)){
    const cond=readCondition(mm[1]||mm[4]),words=mm[2]||mm[3];
    const stats=/^gets ([+-]\d+)\/([+-]\d+)(?: and has (.+))?$/.exec(words),hasKw=/^has (.+)$/.exec(words);
    const kw=stats?(stats[3]?kwList(stats[3]):[]):hasKw&&kwList(hasKw[1]);
    if(cond&&kw){extra.conditionalStats=[...(extra.conditionalStats||[]),{cond,p:Number(stats?.[1]||0),q:Number(stats?.[2]||0),kw}];return false;}
   }
   if(mm=/^(?:Vivid — )?CARDNAME costs \{(\d+)\} less to cast for each color among permanents you control\.$/.exec(l)){
    extra.less=[...(extra.less||[]),{n:Number(mm[1]),each:'permanent-colors'}];return false;
   }
   if(mm=/^During your turn, (equipped creature .+)\.$/.exec(l)){
    const bonus=bonusLine(mm[1][0].toUpperCase()+mm[1].slice(1)+'.');
    if(bonus){extra.ownTurnEquipBonus=bonus;return false;}
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast for each (.+)\.$/.exec(l)){
    const count=countSpec(mm[2]);
    if(count){extra.less=[...(extra.less||[]),{n:Number(mm[1]),count}];return false;}
   }
   if(mm=/^CARDNAME costs \{X\} less to cast, where X is (?:the number of )?(.+)\.$/.exec(l)){
    const count=countSpec(mm[1]);
    if(count){extra.less=[...(extra.less||[]),{n:1,count}];return false;}
   }
   if(mm=/^CARDNAME costs \{(\d+)\} less to cast if it targets a permanent with mana value (\d+)\.$/.exec(l)){
    extra.less=[...(extra.less||[]),{n:Number(mm[1]),targetMV:Number(mm[2])}];return false;
   }
   if(mm=/^(?:Void — )?CARDNAME costs \{(\d+)\} less to cast if (.+)\.$/.exec(l)){
    const cond=readCondition(mm[2]);if(cond){extra.less=[...(extra.less||[]),{n:Number(mm[1]),cond}];return false;}
   }
   if(mm=/^CARDNAME enters(?: the battlefield)? with (a|one|two|\d+) \+1\/\+1 counters? on it if a creature died this turn\.$/.exec(l)){
    extra.conditionalEntryCounters={cond:{kind:'creatureDied'},n:num(mm[1])};return false;
   }
   if(mm=/^CARDNAME enters(?: the battlefield)? with (a|one|two|\d+) \+1\/\+1 counters? on it if an opponent lost life this turn\.$/.exec(l)){
    extra.opponentLostLifeCounters=num(mm[1]);return false;
   }
   if(mm=/^(?:Disappear — )?(?:CARDNAME enters(?: the battlefield)? with (.+?) on (?:it|him|her) if (.+)|If (.+?), CARDNAME enters(?: the battlefield)? with (.+?) on (?:it|him|her))\.$/.exec(l)){
    const counters=readCounters(mm[1]||mm[4]),rule=mm[2]||mm[3],hand=/^you cast it from your hand$/i.test(rule),
     castOnly=/^you cast it$/i.test(rule),cond=!hand&&!castOnly&&readCondition(rule);
    if(counters&&(hand||castOnly||cond)){extra.entryCounterRule={counters,hand,castOnly,cond};return false;}
   }
   if(/^CARDNAME enters(?: the battlefield)? tapped (?:if it['’]s not|unless it['’]s) your turn\.$/.test(l)){
    extra.entryTappedOffTurn=true;return false;
   }
   if(/^CARDNAME enters with a number of \+1\/\+1 counters on (?:it|him|her) equal to the amount of mana spent to cast it\.$/.test(l)){
    extra.entryPaidCounters=true;return false;
   }
   if(mm=/^CARDNAME enters(?: the battlefield)? with (?:X|9999) (\+1\/\+1|[a-z]+) counters on (?:it|him|her)(?:, where X is (?:the number of )?(.+))?\.$/.exec(l)){
    const count=mm[2]&&countSpec(mm[2]);
    if(count){extra.countedArrival={count,key:mm[1],mult:1};return false;}
    if(!mm[2]){extra.enterNamed={counters:{[mm[1]]:XMARK}};return false;}
   }
   if(mm=/^CARDNAME enters( tapped)? (?:and )?with (.+) on (?:it|him|her)\.$/.exec(l)){
    const form=/^(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+) ([a-z]+(?:-[a-z]+)*) counters?$/i.exec(mm[2]);
    const counters=readCounters(mm[2])||(form?{[form[2].toLowerCase()]:num(form[1])}:null);
    if(counters&&(mm[1]||Object.keys(counters).some(k=>k!=='+1/+1'))){extra.enterNamed={counters,tapped:!!mm[1]};return false;}
   }
   if(mm=/^Whenever you commit a crime( during your turn)?, (.+)$/.exec(l)){
    const r=effects(mm[2]),once=r?.effects[0]?.t==='once',grave=r?.effects.some(e=>e.t==='payOffer'&&e.reward.effects.some(f=>f.t==='returnSource'));
    if(r&&(!r.target||once)){extra.onCrime={...r,text:l,own:!!mm[1],grave};return false;}
   }
   if(mm=/^CARDNAME can['’]t be blocked if you['’]ve committed a crime this turn\.$/.exec(l)){
    extra.conditionalStats=[...(extra.conditionalStats||[]),{cond:{kind:'crime'},p:0,q:0,kw:['unblockable']}];return false;
   }
   if(/\bLand\b/.test(type)&&((mm=/^Whenever CARDNAME attacks, (.+)$/.exec(l))||(mm=/^When CARDNAME enters untapped, (.+)$/.exec(l)))){
    const r=effects(mm[1].replace(/^you may put target (.+) on top of your library\.$/,'Put target $1 on top of your library.'));
    if(r){
     if(l.startsWith('Whenever')){if(r.target)extra.attacksT={...r,text:l};else extra.attacks=r.effects;}
     else extra.conditional=[...(extra.conditional||[]),{...r,cond:{kind:'untapped'},phase:'arrival',text:l}];
     return false;
    }
   }
   if(mm=/^Whenever CARDNAME becomes tapped, (.+)$/.exec(l)){
    const landDamage=/\bLand\b/.test(type)&&/^CARDNAME deals \d+ damage to you\.$/.test(mm[1]);
    const r=landDamage?null:effects(mm[1]);if(r){extra.onTap={...r,text:l};return false;}
   }
   if(mm=/^Whenever you cast a spell (from exile|from your graveyard|from the top of your library|from anywhere other than your hand), (.+)$/.exec(l)){
    const r=effects(mm[2]);
    const zone={'from exile':'exile','from your graveyard':'graveyard','from the top of your library':'library','from anywhere other than your hand':'not-hand'}[mm[1]];
    if(r){extra.castTriggers=[...(extra.castTriggers||[]),{...r,text:l,kind:'any',zone,min:0}];return false;}
   }
   if(mm=/^When CARDNAME leaves the battlefield, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r){extra.onLeave={...r,text:l};return false;}
   }
   if(mm=/^Whenever you cast (?:your (first|second|third|fourth) (instant or sorcery spell|spell) each turn|a spell (?:with mana value (\d+) or greater|(during an opponent['’]s turn))), (.+)$/.exec(l)){
    const r=effects(mm[5]);if(r){extra.castTriggers=[...(extra.castTriggers||[]),{...r,text:l,nth:mm[1]?['first','second','third','fourth'].indexOf(mm[1])+1:null,kind:mm[2]==='instant or sorcery spell'?'instant-sorcery':'any',min:Number(mm[3]||0),opponentTurn:!!mm[4]}];return false;}
   }
   if(/^Whenever you gain life, put a \+1\/\+1 counter on CARDNAME\.$/.test(l)){extra.lifegain=true;return false;}
   if(mm=/^CARDNAME enters(?: the battlefield)? with (?:(a|an|one|two|three|\d+) (\+1\/\+1|[-\w]+) counters? on it for each |a number of (\+1\/\+1|[-\w]+) counters? on it equal to (?:the number of )?)(.+)\.$/.exec(l)){
    const count=countSpec(mm[4]);
    if(count){extra.countedArrival={count,key:mm[2]||mm[3],mult:mm[1]?num(mm[1]):1};return false;}
   }
   if(mm=/^CARDNAME enters(?: the battlefield)? with (a|an|one|two|three|four|\d+) \+1\/\+1 counters? on it\.$/.exec(l)){extra.enterCounters=num(mm[1]);return false;}
   // Kicked permanents: extra counters, or an "enters, if it was kicked" trigger.
   if(mm=/^If CARDNAME was kicked, it enters(?: the battlefield)? with (a|an|one|two|three|four|five|\d+) (?:additional )?\+1\/\+1 counters? on it(?: and with (.+?))?\.$/.exec(l)){
    const kw=mm[2]?kwList(mm[2]):[];
    if(kw){extra.kickCounters=num(mm[1]);extra.kickKw=kw;return false;}
   }
   if(extra.kicker&&/^At the beginning of the end step, if CARDNAME wasn['’]t kicked, sacrifice it\.$/.test(l)){extra.kickEnd=true;return false;}
   if(mm=/^When you cast CARDNAME, (if it was kicked, )?(.+)$/.exec(l)){
    const r=effects(mm[2]);
    if(r){extra.selfCast=[...(extra.selfCast||[]),{...r,kicked:!!mm[1],text:l}];return false;}
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, copy the next instant or sorcery spell with mana value (\d+) or less you cast this turn when you cast it\. If CARDNAME was kicked, copy that spell twice instead\. You may choose new targets for the copies\.$/.exec(l)){
    extra.kickCopyArrival={text:l,max:Number(mm[1])};return false;
   }
   if(extra.optCost==='gift-card'&&/\bAura\b/.test(type)&&(mm=/^When CARDNAME enters(?: the battlefield)?, tap enchanted creature\. If the gift wasn['’]t promised, put (a|one|two|three|\d+) stun counters? on it\.$/.exec(l))){
    extra.tapGiftAura=num(mm[1]);return false;
   }
   if(extra.evidenceN&&/^When CARDNAME enters(?: the battlefield)?, tap target creature\. If evidence was collected, put a stun counter on it\.$/.test(l)){
    extra.evidenceArrival={text:l,target:'creature',effects:[{t:'tap'}],kicked:[{t:'stun'}]};return false;
   }
   if(mm=/^Vivid — When CARDNAME enters(?: the battlefield)?, (.+)$/.exec(l)){
    const r=effects(mm[1]);if(r&&r.effects.every(e=>e.countSpec?.measure==='permanentColors')){
     extra.vividEntry={...r,text:l};return false;
    }
   }
   if(/^When CARDNAME enters(?: the battlefield)?, you gain life equal to the mana value of the exiled card used to craft it\.$/.test(l)){
    extra.craftGainLife=l;return false;
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, distribute (.+? counters) among one, two, or three target (.+)\.$/.exec(l)){
    const counts=readCounters(mm[1]),kind=permanentTarget(mm[2].replace(/\b(creatures|artifacts|permanents)\b/g,w=>w.slice(0,-1)));
    const entries=counts&&Object.entries(counts);
    if(kind&&entries?.length===1&&entries[0][1]>=3&&entries[0][1]<=8){
     const [[counter,n]]=entries;
     extra.counterDistribution={text:l,target:[kind,'?'+kind,'?'+kind],effects:[{t:'spreadCounters',counter,n}]};return false;
    }
   }
   if(mm=/^When CARDNAME enters(?: the battlefield)?, if (?:(?:it|CARDNAME) was kicked|the gift was promised|evidence was collected), (.+)$/.exec(l)){
    const r=effects(mm[1].replace(/^(?:it|he|she) (?=deals |fights |gets |gains )/i,'CARDNAME '));
    if(r){extra.kickEtb={...r,text:l};return false;}
   }
   if(extra.kicker&&(mm=/^When CARDNAME enters(?: the battlefield)?, (.+?)\. (?:Then )?if it wasn['’]t kicked, (.+)$/i.exec(l))){
    const before=effects(mm[1]),after=effects(mm[2]);
    if(before&&after&&!before.target&&!after.target){
     extra.kickArrival={base:before.effects,unless:after.effects};return false;
    }
   }
   if(mm=new RegExp('^(?:Renew — )?'+COST+', Exile this card from your graveyard: (.+)$').exec(l)){
    const sorcery=/ Activate only as a sorcery\.$/.test(l),r=effects(mm[2].replace(/ Activate only as a sorcery\.$/,''));
    if(r&&!Array.isArray(r.target)){extra.abilities.push({zone:'graveyard',exileSelf:true,cost:mm[1],sorcery,text:l,...r});return false;}
   }
   if(mm=new RegExp('^(?:Delirium — |Descend \\d+ — )?'+COST+': Return this card from your graveyard (to your hand|to the battlefield)( tapped)?(?: with (.+?) on (?:it|him|her))?\\.(?: Activate only (.+)\\.)?$').exec(l)){
    const counters=mm[4]?readCounters(mm[4]):{},restriction=mm[5],sorcery=!!restriction?.includes('as a sorcery');
    const clause=restriction?.replace(/ and only as a sorcery$/,'').replace(/^if /,'');
    const cond=clause&&clause!=='as a sorcery'?readCondition(clause):null;
    if(counters&&(!clause||clause==='as a sorcery'||cond)){extra.abilities.push({zone:'graveyard',cost:mm[1],sorcery,cond,text:l,target:null,
     effects:[{t:'returnSource',to:mm[2]==='to your hand'?'hand':'field',tapped:!!mm[3],counters}]});return false;}
   }
   if(/^Other permanents you control have hexproof\.$/.test(l)){extra.allyHexproof=true;return false;}
   if(/^Play with the top card of your library revealed\.$/.test(l)){extra.libraryReveal=true;return false;}
   if(/^You may look at the top card of your library any time\.$/.test(l)){extra.libraryPeek=true;return false;}
   if(/^You can spend mana of any type to cast creature spells\.$/.test(l)){extra.creatureManaAny=true;return false;}
   if(mm=/^(?:(Once each turn|Once during each of your turns), y|Y)ou may (play lands and cast|play|cast) (?:(?:an?|the) )?(.+?)(?: spells?(?: of the chosen type)?)? from the top of your library\.$/.exec(l)){
    const [,once,action,raw]=mm,kind=/of the chosen type/.test(l)?'creature spells of the chosen type':raw.toLowerCase().replace(/ spells?$/,'');
    if(['any','cards','lands','spell','spells','creature','creature spells of the chosen type','artifact','artifact or colorless','instant or sorcery','creature and enchantment','ally','spider','mutant, ninja, or turtle','bird'].includes(kind)){
     extra.topPlay=[...(extra.topPlay||[]),{kind,land:action==='play lands and cast'||action==='play',spell:kind!=='lands',once:!!once,own:once==='Once during each of your turns'}];return false;
    }
   }
   if(mm=/^You may play lands and cast spells with mana value (\d+) or greater from the top of your library\.$/.exec(l)){
    extra.topPlay=[...(extra.topPlay||[]),{kind:'any',land:true,spell:true,min:Number(mm[1])}];return false;
   }
   if(/^Once each turn, you may cast an instant or sorcery spell from the top of your library\.$/.test(l)){
    extra.topPlay=[...(extra.topPlay||[]),{kind:'instant or sorcery',once:true,spell:true}];return false;
   }
   if(mm=/^Once each turn, you may cast a creature spell with power (\d+) or less from the top of your library\.$/.exec(l)){
    extra.topPlay=[...(extra.topPlay||[]),{kind:'creature',once:true,spell:true,pmax:Number(mm[1])}];return false;
   }
   if(/^As long as CARDNAME attacked this turn, you may play the top card of your library\.$/.test(l)){
    extra.topPlay=[...(extra.topPlay||[]),{kind:'any',land:true,spell:true,attacked:true}];return false;
   }
   if(l.startsWith('Power-up — ')&&/^(?:\{(?:\d+|[WUBRGC])\})+$/.test(c.mana_cost||'')){
    const ab=abilityLine(l.slice('Power-up — '.length));
    if(ab){extra.abilities.push({...ab,powerUp:true,text:l});return false;}
   }
   if(/^Power-up abilities of other creatures you control cost \{\d+\} less to activate\.$/.test(l)){
    extra.powerUpLess=Number(l.match(/\{(\d+)\}/)[1]);return false;
   }
   if(/^Each power-up ability of permanents you control can be activated an additional time\.$/.test(l)){extra.powerUpExtra=true;return false;}
   if(l.startsWith('Exhaust — ')){
    const ab=abilityLine(l.slice('Exhaust — '.length));
    if(ab){extra.abilities.push({...ab,exhaust:true,text:l});return false;}
   }
   if(l.startsWith('Boast — ')){
    const ab=abilityLine(l.slice('Boast — '.length));
    if(ab){extra.abilities.push({...ab,boast:true,once:true,text:l});return false;}
   }
   const landMana=/\bLand\b/.test(type)&&/^\{T\}(?:: Add (?:\{[WUBRGC]\} for each |\{C\}\. If you control an Urza)|, Pay \d+ life: Add (?:one mana of any color|\{[WUBRGC]\}(?: or \{[WUBRGC]\})?)\.$)/.test(l);
   if(!landMana&&!manaLine(l)&&!unitsLine(l)){const so=/ Activate only as a sorcery\./.test(l),once=/ Activate only once each turn\./.test(l),bare=l.replace(/ Activate only (?:as a sorcery|once each turn)\./g,''),ab=abilityLine(bare,once);if(ab){extra.abilities.push(so||once?{...ab,...(so?{sorcery:true}:{}),...(once?{once:true}:{}),text:l}:ab);return false;}}
   return true;});

  if(extra.kicker&&!/^(Instant|Sorcery)\b/.test(type)&&!(/\b(Creature|Artifact|Enchantment)\b/.test(type)&&(extra.kickCounters||extra.kickEtb||extra.evidenceArrival||extra.tapGiftAura||extra.kickCopyArrival||extra.kickEnd||extra.kickArrival||extra.selfCast?.some(r=>r.kicked)||extra.offspring||extra.bargainDiscount)))return manual('Rules text not automated yet','Kicker '+extra.kicker);
  if(/\bLand\b/.test(type)){
   if(/^Basic (Snow )?Land\b/.test(type)&&basics[name.replace(/^Snow-Covered /,'')]&&!lines.length)return {kind:'land',colors:[basics[name.replace(/^Snow-Covered /,'')]],color:basics[name.replace(/^Snow-Covered /,'')],tapped:false,etb:[]};
   const creatureLand=/\bCreature\b/.test(type)&&!lines.length&&/^-?\d+$/.test(c.power||'')&&/^-?\d+$/.test(c.toughness||'');
   if(/Enchantment/.test(type)||/Creature/.test(type)&&!creatureLand)return manual('Land with another card type');
   if(creatureLand)extra.creatureLand=true;
   const colors=new Set(),etb=[],unknown=[],landKw=[],landAb=[],out={etb,lords:[],etbT:null};let chooseT=false,chooseC=false,spendOnly=null,spendCols=[],eachLand=null,minLands=0,tapped=false,shock=false,etbT=null,pain=null,sticky=false,units=null,filt=null,cond=null,lifeTap=0,orchard=false;
   for(const sub of ['Plains','Island','Swamp','Mountain','Forest'])if(new RegExp('\\b'+sub+'\\b').test(type.split('—')[1]||''))colors.add(basics[sub]);
   for(const line of lines){let m;
    const mana=manaLine(line);if(mana){mana.forEach(x=>colors.add(x));continue;}
    if(m=/^\{T\}: Add \{([WUBRGC])\} for each (creature|artifact|land|basic Swamp|Swamp|Plains|Island|Mountain|Forest) you control\.$/.exec(line)){
     extra.countMana={color:m[1],type:m[2]};colors.add(m[1]);continue;
    }
    if(m=/^\{T\}: Add \{C\}\. If you control an Urza['’]s ([A-Z][A-Za-z-]+) and an Urza['’]s ([A-Z][A-Za-z-]+), add ((?:\{C\}){2,3}) instead\.$/.exec(line)){
     extra.urzaMana={types:[m[1],m[2]],n:m[3].length/3};colors.add('C');continue;
    }
    {const u=unitsLine(line);if(u&&!units){units=u;u.forEach(x=>colors.add(x[0]));continue;}}
    if(m=/^\{T\}: Add (\{[WUBRG]\}) or (\{[WUBRG]\})\. CARDNAME deals 1 damage to you\.$/.exec(line)){colors.add(m[1][1]);colors.add(m[2][1]);pain=[m[1][1],m[2][1]];continue;}
    if(m=/^\{T\}: Add (\{[WUBRG]\}) or (\{[WUBRG]\})\. CARDNAME doesn['’]t untap during your next untap step\.$/.exec(line)){colors.add(m[1][1]);colors.add(m[2][1]);sticky=true;continue;}
    if(/^As CARDNAME enters(?: the battlefield)?, choose a creature type\.$/.test(line)){chooseT=true;continue;}
    if(m=/^(CARDNAME enters(?: the battlefield)? tapped\. )?As (?:CARDNAME|it) enters(?: the battlefield)?, choose a color\.$/.exec(line)){chooseC=true;if(m[1])tapped=true;continue;}
    if(!filt&&(m=/^\{(\d)\}, \{T\}: Add one mana of any color\.$/.exec(line))){filt={n:'{'+m[1]+'}',units:[[...ANY_COLOR]]};continue;}
    if(!cond&&(m=/^\{T\}: Add (\{[WUBRG]\}) or (\{[WUBRG]\})\. Activate only if CARDNAME entered this turn or if you control a basic land\.$/.exec(line))){cond={cols:[m[1][1],m[2][1]],types:['Basic'],fresh:true};continue;}
    {const so=spendLine(line);if(so&&!spendOnly){spendCols=so.cols;spendOnly=so.only;continue;}}
    if(line==='Indestructible'){landKw.push('indestructible');continue;}
    if(line==='You have no maximum hand size.'){landKw.push('no-max-hand');continue;}
    if(/^\{T\}: Add one mana of any color that a land an opponent controls could produce\.$/.test(line)){orchard=true;continue;}
    {const add=damagingManaLine(line);if(add){colors.add(add.color);extra.damageMana=add;continue;}}
    if(m=/^\{T\}, Pay (\d+) life: Add one mana of any color\.$/.exec(line)){ANY_COLOR.forEach(k=>colors.add(k));lifeTap=Number(m[1]);continue;}
    // Ancient Tomb ("{T}: Add {C}{C}. It deals 2 damage to you"), City of Brass (hurts whenever it's tapped), the slow
    // "reveal a land card" lands, and "pay 3 life or it enters tapped" (2026-12-09).
    if(m=/^\{T\}: Add ((?:\{[WUBRGC]\}){2,3})\. CARDNAME deals (\d+) damage to you\.$/.exec(line)){units=[...m[1].matchAll(/\{([WUBRGC])\}/g)].map(x=>[x[1]]);units.forEach(x=>colors.add(x[0]));lifeTap=Number(m[2]);continue;}
    if(m=/^Whenever CARDNAME becomes tapped, CARDNAME deals (\d+) damage to you\.$/.exec(line)){lifeTap=Number(m[1]);continue;}
    if(m=/^As CARDNAME enters(?: the battlefield)?, you may reveal an? (Plains|Island|Swamp|Mountain|Forest) or (Plains|Island|Swamp|Mountain|Forest) card from your hand\. If you don['’]t, CARDNAME enters(?: the battlefield)? tapped\.$/.exec(line)){tapped={unless:'reveal:'+m[1]+'|'+m[2]};continue;}
    if(m=/^As CARDNAME enters(?: the battlefield)?, you may pay (\d+) life\. If you don['’]t, it enters(?: the battlefield)? tapped\.$/.exec(line)){shock=Number(m[1]);continue;}
    if(!filt&&(m=/^\{(\d)\}, \{T\}: Add ((?:\{[WUBRGC]\}){2,3})\.$/.exec(line))){const u=[...m[2].matchAll(/\{([WUBRGC])\}/g)].map(x=>[x[1]]);if(u.length>Number(m[1])){filt={n:'{'+m[1]+'}',units:u};continue;}}
    if(!filt&&(m=/^\{([WUBRG])\/([WUBRG])\}, \{T\}: Add \{(.)\}\{(.)\}, \{(.)\}\{(.)\}, or \{(.)\}\{(.)\}\.$/.exec(line))&&m[3]===m[1]&&m[8]===m[2]){filt={n:'{'+m[1]+'/'+m[2]+'}',units:[[m[1],m[2]],[m[1],m[2]]]};continue;}
    if(!cond&&(m=/^\{T\}: Add (\{[WUBRG]\})(?: or (\{[WUBRG]\}))?\. Activate only if you control an? (Plains|Island|Swamp|Mountain|Forest)(?: or an? (Plains|Island|Swamp|Mountain|Forest))?\.$/.exec(line))){cond={cols:[m[1][1],...(m[2]?[m[2][1]]:[])],types:[m[3],...(m[4]?[m[4]]:[])]};continue;}
    if(m=/^CARDNAME enters(?: the battlefield)? tapped unless your opponents control (eight|\d+) or more lands\.$/.exec(line)){
     tapped={unless:'opponentlands>='+num(m[1])};continue;
    }
    if(/^CARDNAME enters(?: the battlefield)? tapped unless you have two or more opponents\.$/.test(line)){tapped={unless:'opponents>=2'};continue;}
    if(/^CARDNAME enters(?: the battlefield)? tapped\.$/.test(line)){tapped=true;continue;}
    if(m=/^CARDNAME enters(?: the battlefield)? tapped unless (you control two or more other lands|you control two or fewer other lands|you control two or more basic lands|a player has (\d+) or less life|you control a planeswalker|you control an? (basic land|Plains|Island|Swamp|Mountain|Forest)(?: or an? (Plains|Island|Swamp|Mountain|Forest))?)\.$/.exec(line)){tapped={unless:m[3]?'type:'+[m[3],m[4]].filter(Boolean).map(x=>x==='basic land'?'Basic':x).join('|'):/basic lands/.test(m[1])?'basics>=2':/more/.test(m[1])?'lands>=2':/fewer/.test(m[1])?'lands<=2':m[2]?'life<='+m[2]:'planeswalker'};continue;}
    if(line==='Ascend'){landKw.push('ascend');continue;}
    if(m=/^CARDNAME enters(?: the battlefield)? tapped unless (.+)\.$/.exec(line)){
     const when=readCondition(m[1]);if(when){tapped={when};continue;}
    }
    if(m=/^\{T\}, Pay (\d+) life: Add (\{[WUBRGC]\})(?: or (\{[WUBRGC]\}))?\.$/.exec(line)){
     colors.add(m[2][1]);if(m[3])colors.add(m[3][1]);lifeTap=Number(m[1]);continue;
    }
    if(/^As CARDNAME enters(?: the battlefield)?, you may pay 2 life\. If you don['’]t, it enters(?: the battlefield)? tapped\.$/.test(line)){shock=true;continue;}
    if(m=/^When CARDNAME enters(?: the battlefield)?, (.+)$/.exec(line)){const r=effects(m[1]);if(r&&!r.target){etb.push(...r.effects);continue;}if(r&&!etbT){etbT=r;continue;}}
    if(m=/^Each land is an? (Plains|Island|Swamp|Mountain|Forest) in addition to its other land types\.$/.exec(line)){eachLand={Plains:'W',Island:'U',Swamp:'B',Mountain:'R',Forest:'G'}[m[1]];colors.add(eachLand);continue;}
    if(!units&&(m=/^\{T\}: Add ((?:\{[WUBRGC]\}){2,3})\. Activate only if you control (five|six|seven) or more lands\.$/.exec(line))){units=[...m[1].matchAll(/\{([WUBRGC])\}/g)].map(x=>[x[1]]);units.forEach(x=>colors.add(x[0]));minLands=num(m[2]);continue;}
    {const ab=abilityLine(line);if(ab){landAb.push(ab);continue;}}
    if(permanentLine(line,out))continue;
    const keys=kwList(line);if(keys){landKw.push(...keys);continue;}
    unknown.push(line);
   }
   const landRules={...out,etbT:etbT||out.etbT,...(landAb.length?{abilities:landAb}:{})};
   if(unknown.length)return manual('Land ability not automated yet',unknown[0],{colors:[...colors],tapped,unknown});
   if(filt&&!units&&!cond&&!spendOnly&&!chooseC){const base=[...colors];return {...landRules,kind:'land',colors:[...new Set([...base,...filt.units.flat()])],color:base[0]||filt.units[0][0],tapped,shock,filter:filt.n,units:filt.units,base,...(landKw.length?{kw:landKw}:{})};}
   if(filt)return manual('Land ability not automated yet','filter land with other mana');
   if(orchard&&!colors.size&&!filt&&!cond)return {...landRules,kind:'land',colors:[],tapped,shock,orchard:true,...(landKw.length?{kw:landKw}:{})};
   if(lifeTap&&colors.size&&!cond&&!filt)return {...landRules,kind:'land',colors:[...colors],color:[...colors][0],tapped,shock,lifeTap,...(units?{units}:{}),...(landKw.length?{kw:landKw}:{})};
   if(cond&&colors.size)return {...landRules,kind:'land',colors:[...colors],color:[...colors][0],tapped,shock,cond,...(landKw.length?{kw:landKw}:{})};
   if(chooseC&&!colors.has('*color'))return manual('Land ability not automated yet','chosen color without its mana');
   if(!colors.size&&!landAb.length&&!extra.abilities?.length&&!extra.chargeMana)return manual('Land with no automated mana ability');
   if(spendOnly&&/chosen/.test(spendOnly)&&!chooseT)return manual('Land ability not automated yet','spend-only mana without a chosen type');
   const free=[...colors].filter(k=>k!=='*color');spendCols.forEach(k=>colors.add(k));
   return {...landRules,kind:'land',colors:[...colors],color:[...colors].filter(k=>k!=='*color')[0],tapped,shock,...(chooseT?{chooseType:true}:{}),...(chooseC?{chooseColor:true}:{}),...(spendOnly?{spendOnly,free}:{}),...(eachLand?{eachLand}:{}),...(minLands?{minLands}:{}),...(landAb.length?{abilities:landAb}:{}),...(pain?{pain}:{}),...(sticky?{sticky}:{}),...(units&&colors.size===new Set(units.flat()).size?{units}:{}),...(landKw.length?{kw:landKw}:{})};
  }
  // PLANESWALKERS enter with their loyalty; once per turn, at sorcery speed, one loyalty ability: +N adds loyalty,
  // -N removes it. Damage to a planeswalker removes loyalty; at 0 it goes to the graveyard. An ability the engine
  // can't read is applied by hand (the game pauses with its text), so the planeswalker still plays.
  if(/\bPlaneswalker\b/.test(type)&&!/Creature|Land|Battle|Instant|Sorcery/.test(type)){
   const abilities=[],kw=[],unknown=[],out={etb:[],lords:[]};
   for(const line of lines){let m=/^([+−-]?)(\d+|X): (.+)$/.exec(line);
    if(m){
     const sign=m[1]==='+'?1:m[1]?-1:0,n=m[2]==='X'?null:Number(m[2]);
     const r=n===null?(sign===-1?effects(m[3].replace(/\bX\b/g,String(XMARK))):null):effects(m[3]);
     const loyaltyX=n===null&&!!r&&!JSON.stringify(r.target).includes(String(XMARK));
     abilities.push({cost:'',loyalty:n===null?null:sign*n,sorcery:true,text:line,
      ...(loyaltyX?{x:true,loyaltyX:true}:{}),effects:r?r.effects:[],target:r?.target||null,byHand:!r||n===null&&!loyaltyX});continue;
    }
    if(/^Compleated$/.test(line)){extra.compleated=true;continue;}const k=kwList(line);if(k){kw.push(...k);continue;}if(permanentLine(line,out))continue;unknown.push(line);}
   if(!/^\d+$/.test(String(c.loyalty))||!abilities.length)return manual('Card type not automated yet');
   if(unknown.length)return manual('Rules text not automated yet',unknown[0],{kw,unknown});
   return {kind:'planeswalker',__faces:true,kw,flash:kw.includes('flash'),loyalty:Number(c.loyalty),
    mana:[],...out,...extra,hooks:[...(out.hooks||[]),...(extra.hooks||[])],abilities:[...abilities,...extra.abilities],byHandParts:abilities.some(a=>a.byHand)};
  }
  const sagaLines=new Set(),chapters={},sagaLabels=[];
  if(/\bSaga\b/.test(type)&&!/Land|Planeswalker|Battle|Instant|Sorcery/.test(type)){
   for(const line of lines){
    const chapter=/^([IVX]+(?:, [IVX]+)*) — (.+)$/.exec(line);
    if(!chapter)continue;
    const label=/^([\p{L}\p{N} '!?’-]+) — (.+)$/u.exec(chapter[2]);
    const r=effects(chapter[2])||label&&effects(label[2]);
    const numbers=chapter[1].split(', ').map(n=>['','I','II','III','IV','V','VI','VII','VIII','IX','X'].indexOf(n));
    if(!r||numbers.some(n=>n<1))continue;
    sagaLines.add(line);for(const n of numbers)chapters[n]=r;
    if(label)sagaLabels.push(label[1]);
   }
  }
  const lastChapter=Math.max(0,...Object.keys(chapters).map(Number));
  const saga=lastChapter?{chapters,last:lastChapter,labels:sagaLabels}:null;
  const vehicle=/\bVehicle\b/.test(type)&&!/\bCreature\b/.test(type),vehicleEquipment=vehicle&&/\bEquipment\b/.test(type);
  let crew=null,equippedBonus=null;
  if((/\bCreature\b/.test(type)||vehicle&&/\bArtifact\b/.test(type))&&!/Planeswalker|Battle|Instant|Sorcery/.test(type)){
   const kw=[],etb=[],mana=new Set(),unknown=[],out={etb,lords:[],etbT:null};let landfall=null,units=null,filter=null,m;
   for(const line of lines){if(sagaLines.has(line))continue;const k=kwList(line);if(k){kw.push(...k);continue;}
    if(vehicle&&(m=/^Crew (\d+)$/.exec(line))){crew=Number(m[1]);continue;}
    if(vehicleEquipment&&(m=/^Equipped creature has (.+)\.$/.exec(line))){
     const keywords=kwList(m[1]);if(keywords){equippedBonus={p:0,q:0,kw:keywords};continue;}
    }
    if(/^CARDNAME['’]s power and toughness are each equal to 1 plus twice the number of age counters on it\.$/.test(line)){
     out.cda={measure:'age',q:true};continue;
    }
    if(/^CARDNAME['’]s power is equal to the greatest mana value among creatures you control\.$/.test(line)){
     out.cda={measure:'maxCreatureMV'};continue;
    }
    if(m=/^(?:[\p{L} '’-]+ — )?CARDNAME['’]s power (and toughness are each|is) equal to (?:the number of )?(.+?)(?: and its toughness is equal to that number plus (\d+))?\.$/u.exec(line)){
    const sp=countSpec(m[2]);if(sp){out.cda={...sp,q:!!m[3]||/toughness/.test(m[1]),qAdd:Number(m[3]||0),label:line.includes(' — ')?line.split(' — ')[0]:null};continue;}
   }
    {const so=spendLine(line);if(so&&!out.spendOnly){out.spendOnly=so.only;out.spendCols=so.cols;continue;}}
    {const add=damagingManaLine(line);if(add){mana.add(add.color);extra.damageMana=add;continue;}}
    const add=manaLine(line);if(add){add.forEach(x=>mana.add(x));continue;}
    if(!filter&&(m=/^\{(\d)\}, \{T\}: Add one mana of any color\.$/.exec(line))){filter='{'+m[1]+'}';continue;}
    const output=unitsLine(line);if(output&&!units){units=output;output.forEach(([k])=>mana.add(k));continue;}
    if(!units&&(m=/^\{T\}: Add (two|three) mana of any one color\.$/.exec(line))){units=Array.from({length:num(m[1])},()=>[...ANY_COLOR]);ANY_COLOR.forEach(k=>mana.add(k));extra.oneColor=true;continue;}
    if(m=/^CARDNAME can['’]t attack unless (?:the )?defending player controls an? (Plains|Island|Swamp|Mountain|Forest)\.$/.exec(line)){extra.attackLand=m[1];continue;}
    if(/^CARDNAME can['’]t attack or block\.$/.test(line)){kw.push('cant-attack','cant-block');continue;}
    if(/^CARDNAME can['’]t block and can['’]t be blocked\.$/.test(line)){kw.push('cant-block','unblockable');continue;}
    if(/^CARDNAME can['’]t block\.$/.test(line)){kw.push('cant-block');continue;}
    if(/^CARDNAME can['’]t attack or block alone\.$/.test(line)){kw.push('cant-alone');continue;}
    if(/^CARDNAME must be blocked if able\.$/.test(line)){kw.push('must-be-blocked');continue;}
    if(/^CARDNAME can['’]t attack\.$/.test(line)){kw.push('cant-attack');continue;}
    if(/^CARDNAME assigns combat damage equal to its toughness rather than its power\.$/.test(line)){kw.push('assign-toughness');continue;}
    if(m=/^CARDNAME can['’]t be blocked except by (white|blue|black|red|green) creatures\.$/.exec(line)){kw.push('block-only:'+COLOR_OF[m[1]]);continue;}
    if(m=/^CARDNAME can['’]t be blocked by (white|blue|black|red|green) creatures\.$/.exec(line)){kw.push('evade:'+COLOR_OF[m[1]]);continue;}
    if(/^CARDNAME can be your commander\.$/.test(line))continue;
    if(/^CARDNAME can block only creatures with flying\.$/.test(line)){kw.push('blocks-fliers');continue;}
    if(/^Creatures with power less than CARDNAME['’]s power can['’]t block it\.$/.test(line)){kw.push('evade-smaller');continue;}
    if(/^CARDNAME can['’]t be blocked\.$/.test(line)){kw.push('unblockable');continue;}
    if(/^CARDNAME can['’]t be blocked by more than one creature\.$/.test(line)){kw.push('one-blocker');continue;}
    if(m=/^CARDNAME can['’]t be blocked by creatures with power (\d+) or greater\.$/.exec(line)){kw.push('evade-strong:'+m[1]);continue;}
    if(m=/^CARDNAME can['’]t be blocked by creatures with power (\d+) or less\.$/.exec(line)){kw.push('evade:'+m[1]);continue;}
    if(line.startsWith('CARDNAME ')){
     const rule=blockingKeyword(line.slice(9,-1));if(rule){kw.push(rule);continue;}
    }
    if(m=/^\{T\}: Add an amount of \{([WUBRGC])\} equal to CARDNAME['’]s power\.$/.exec(line)){mana.add(m[1]);extra.powerMana=true;continue;}
    if(/^CARDNAME attacks each combat if able\.$/.test(line)){kw.push('must-attack');continue;}
    if(/^CARDNAME can['’]t be countered\.$/.test(line)){kw.push('uncounterable');continue;}
    if(/^CARDNAME saddles Mounts and crews Vehicles using its toughness rather than its power\.$/.test(line)){extra.toughnessContributor=true;continue;}
    if(m=/^Landfall — Whenever a land (?:you control )?enters(?: the battlefield)?(?: under your control)?, CARDNAME gets \+(\d+)\/\+(\d+) until end of turn\.$/.exec(line)){landfall={p:Number(m[1]),q:Number(m[2])};continue;}
    if(permanentLine(line,out))continue;unknown.push(line);}
   const known={kw,mana:[...mana],landfall,lords:out.lords,self:out.self};
   const statOk=(v,ok)=>/^\d+$/.test(String(v))||ok&&(String(v)==='*'||(out.cda?.measure==='age'||out.cda?.qAdd===1)&&String(v)==='1+*');
   if(!payable(c.mana_cost||'')||!statOk(c.power,!!out.cda)||!statOk(c.toughness,!!out.cda?.q))return manual('Variable cost or stats not automated yet',unknown[0],{...known,unknown});
   if(unknown.length)return manual('Rules text not automated yet',unknown[0],{...known,unknown});
   if(filter&&(units||out.spendOnly))return manual('Rules text not automated yet','Combined mana filter and alternative mana production',{...known,unknown});
   if(vehicle&&crew===null)return manual('Rules text not automated yet','Vehicle without Crew',{...known,unknown});
   if(/\bSaga\b/.test(type)&&!saga)return manual('Rules text not automated yet','Saga chapters',{...known,unknown});
   return {kind:vehicle?'permanent':'creature',...(saga?{saga}:{}),...(vehicle?{vehicle:{crew}}:{}),...(equippedBonus?{bonus:equippedBonus}:{}),kw,etb,flash:kw.includes('flash'),mana:filter?[...new Set([...mana,...ANY_COLOR])]:[...mana],...(filter?{filter,base:[...mana],units:[ANY_COLOR]}:units&&mana.size===new Set(units.flat()).size?{units,...(extra.oneColor?{oneColor:true}:{})}:{}),landfall,lords:out.lords,etbT:out.etbT,allyEnters:out.allyEnters,heroic:out.heroic,allyEntersPow:out.allyEntersPow,allyEntersMax:out.allyEntersMax,allyEntersSelf:out.allyEntersSelf,oppUpkeep:out.oppUpkeep,atT:out.atT,allyKind:out.allyKind,allyNontoken:out.allyNontoken,attackTax:out.attackTax,hooks:out.hooks,noAttackAlone:out.noAttackAlone,tokenDouble:out.tokenDouble,chooseType:out.chooseType,...(out.spendOnly?{spendOnly:out.spendOnly,free:[...mana],mana:[...new Set([...mana,...out.spendCols])]}:{}),rite:out.rite,enterPrepared:out.enterPrepared,chooseColor:out.chooseColor,fellowship:out.fellowship,kindredDraw:out.kindredDraw,chosenSelf:out.chosenSelf,mimic:out.mimic,lantern:out.lantern,landfallFx:out.landfallFx,afflict:out.afflict,attacks:out.attacks,attacksT:out.attacksT,combatHit:out.combatHit,at:out.at,onCast:out.onCast,self:out.self,entersTapped:out.entersTapped,wolf:out.wolf,exileInstead:out.exileInstead,cda:out.cda};
  }
  // ARTIFACTS AND ENCHANTMENTS (not creatures, Auras, Equipment, Vehicles, Sagas…): mana rocks, anthems, enters effects,
  // activated abilities.
  // SAGAS: a lore counter as it enters and after your draw step; each chapter triggers; sacrificed after the last.
  if(/\bSaga\b/.test(type)&&!/Creature|Land|Planeswalker|Battle|Instant|Sorcery/.test(type)){
   const unknown=[],kw=[];
   for(const line of lines){
    if(sagaLines.has(line)||/^Read ahead$/i.test(line))continue;
    const k=kwList(line);if(k)kw.push(...k);else unknown.push(line);
   }
   if(!payable(c.mana_cost||''))return manual('Variable cost not automated yet',unknown[0],{kw,unknown});
   if(unknown.length||!saga)return manual('Rules text not automated yet',unknown[0]||'Saga chapters',{kw,unknown});
   return {kind:'permanent',kw,flash:kw.includes('flash'),etb:[],lords:[],mana:[],saga};
  }
  if(/\b(Artifact|Enchantment)\b/.test(type)&&!/Creature|Land|Planeswalker|Battle|Instant|Sorcery/.test(type)){
   // AURAS ("Enchant creature") target a creature as they're cast and attach on resolving. EQUIPMENT attaches with Equip.
   if(/\b(Aura|Equipment)\b/.test(type)&&!/Vehicle|Saga|Class|Room|Case|Background|Role|Shrine/.test(type)){
    const aura=/\bAura\b/.test(type),bonus={p:0,q:0,kw:[]},kw=[],unknown=[],aetb=[];let enchant=null,exi=false,aetbT=null,eqDies=null,eqHit=null,eqAttack=null,damageLife=false,tapEnchanted=null,attachmentGrants=[],attachmentDeaths=[],attachmentHits=[],attachmentAttacks=[],attachmentUntaps=[],playerAura=[];const attachmentRules={};
    for(const line of lines){const k=kwList(line);if(k){kw.push(...k);continue;}if(aura&&line.startsWith('Enchant ')){
     const noun=line.slice(8).toLowerCase(),kind=['player','opponent'].includes(noun)?noun:permanentTarget(line.slice(8));
     if(kind&&!enchant){enchant=kind;continue;}
    }if(/^If CARDNAME would be put into a graveyard from anywhere, exile it instead\.$/.test(line)){exi=true;continue;}
     {const mm=/^When CARDNAME enters(?: the battlefield)?, (.+)$/.exec(line);
      const r=mm&&effects(mm[1].replace(/^attach it to /i,'Attach CARDNAME to '));
      if(r&&!r.target){aetb.push(...r.effects);continue;}
      if(r?.target&&!aetbT){aetbT={...r,text:line};continue;}
     }
     if(aura){
      const tap=/^When CARDNAME enters(?: the battlefield)?, tap enchanted (?:creature|permanent|artifact|land)(?: and (.+))?\.$/.exec(line);
      const rest=tap?.[1]&&effects(tap[1]);
      if(tap&&(!tap[1]||rest&&!rest.target)){
       const follow=rest?.effects||[];
       tapEnchanted={text:line,rest:follow.map(e=>e.t==='removeCounterEffect'&&e.ref?{...e,self:false,attached:true}:e)};continue;
      }
     }
     if(aura){
      const phase=/^At the beginning of enchanted player['’]s (upkeep|end step), (.+)$/.exec(line);
      const attack=/^Whenever enchanted player is attacked, (.+)$/.exec(line);
      const trigger=phase||attack;
      if(trigger){
       const body=phase?phase[2]:attack[1],r=effects(body.replace(/enchanted player/gi,'that player'));
       if(r){playerAura.push({on:phase?(phase[1]==='upkeep'?'upkeep':'end'):'attack',r:{...r,text:line}});continue;}
      }
      if(/^Enchanted player can['’]t gain life\.$/.test(line)){playerAura.push({on:'noLifeGain'});continue;}
      if(/^If a source would deal damage to enchanted player, it deals double that damage to that player instead\.$/.test(line)){
       playerAura.push({on:'doubleDamage'});continue;
      }
      const protect=/^Enchanted player has (hexproof(?: from .+)?|shroud)\.$/.exec(line);
      const protectedKw=protect&&kwList(protect[1]);
      if(protectedKw){playerAura.push({on:'protection',kw:protectedKw});continue;}
     }
     if(aura&&/^Whenever enchanted creature deals damage, you gain that much life\.$/.test(line)){damageLife=true;continue;}
     if(aura&&/^When enchanted creature becomes tapped or is dealt damage, destroy it\.$/.test(line)){
      attachmentRules.destroyOnTapOrDamage=line;continue;
     }
     const untaps=/^Whenever (?:equipped|enchanted) creature becomes untapped, (.+)$/.exec(line);
     const onUntap=untaps&&effects(untaps[1]);
     if(onUntap){attachmentUntaps.push({...onUntap,text:line});continue;}
     if(!aura&&/^Whenever equipped creature attacks, tap target creature defending player controls\.$/.test(line)){
      eqAttack={text:line,effects:[{t:'tap'}]};continue;
     }
     const death=/^(?:When|Whenever) enchanted creature dies, (.+)$/.exec(line);
     if(aura&&death){
      const rescue=/^return (?:that card|it) (?:to its owner['’]s hand|to the battlefield (?:tapped )?under (?:your|its owner['’]s) control)\.$/i.exec(death[1]);
      const r=rescue?{effects:[{t:'recoverEnchanted',to:/ hand/i.test(rescue[0])?'hand':'field',owner:!/ under your control/i.test(rescue[0]),tapped:/ tapped /i.test(rescue[0])}]}:effects(death[1]);
      if(r){attachmentDeaths.push({...r,text:line});continue;}
     }
     if(!aura){let mm=/^Whenever equipped creature dies, (.+)$/.exec(line),r=mm&&effects(mm[1]);if(r&&!r.target){eqDies=r.effects;continue;}mm=/^Whenever equipped creature deals combat damage to a player, (.+)$/.exec(line);r=mm&&effects(mm[1]);if(r){eqHit={...r,text:line};continue;}}
     if(/^When you sacrifice CARDNAME, /.test(line)&&permanentLine(line,attachmentRules))continue;
     const granted=attachedProgram(line);
     const linked=/^Whenever (?:enchanted|equipped) creature (attacks|deals combat damage to a player), (.+)$/.exec(line);
     const copied=linked&&effects(linked[2].replace(/^that player /i,'That player '));
     if(copied){
      (linked[1]==='attacks'?attachmentAttacks:attachmentHits).push({...copied,text:line});continue;
     }
     if(granted)attachmentGrants.push(...granted.grants);
     const b=granted?.bonus||bonusLine(line);if(b){bonus.p+=b.p;bonus.q+=b.q;bonus.kw.push(...b.kw);if(b.lose)bonus.lose=[...(bonus.lose||[]),...b.lose];if(b.per)bonus.per=b.per;if(b.legKw)bonus.legKw=b.legKw;if(b.proOut)bonus.proOut=true;if(b.goad)bonus.goad=true;if(b.types?.length)(bonus.types||=[]).push(...b.types);if(b.allTypes)bonus.allTypes=true;if(b.loseAll)bonus.loseAll=true;continue;}
     // Other triggered lines on Auras/Equipment: keep them only when they become plain hooks (2026-12-15).
     if(!granted&&/^(?:[A-Z][\w ]+ — )?(?:Whenever|At the beginning)/.test(line)){const probe={hooks:[...(attachmentRules.hooks||[])]};if(permanentLine(line,probe)&&Object.keys(probe).every(k=>k==='hooks')&&probe.hooks.length>(attachmentRules.hooks||[]).length){attachmentRules.hooks=probe.hooks;continue;}}
     if(!granted)unknown.push(line);}
    if(aura&&!enchant)unknown.unshift(lines.find(l=>/^Enchant /.test(l))||'Enchant');
    if(!payable(c.mana_cost||''))return manual('Variable cost not automated yet',unknown[0],{kw,unknown});
    if(unknown.length)return manual('Rules text not automated yet',unknown[0],{kw,unknown,bonus});
    return {...(aura?{kind:'aura',kw,flash:kw.includes('flash'),target:enchant===permanentTarget('creature')?'creature':enchant,enchant,bonus,effects:[],etb:aetb,etbT:aetbT,damageLifeAura:damageLife,tapEnchanted}:{kind:'permanent',kw,flash:kw.includes('flash'),etb:aetb,etbT:aetbT,lords:[],mana:[],bonus,...(eqDies?{eqDies}:{}),...(eqHit?{eqHit}:{}),...(eqAttack?{eqAttack}:{})}),...(exi?{exileInstead:true}:{}),attachmentGrants,attachmentDeaths,attachmentHits,attachmentAttacks,attachmentUntaps,playerAura,hooks:attachmentRules.hooks,destroyOnTapOrDamage:attachmentRules.destroyOnTapOrDamage};
   }
   if(/Aura|Equipment|Vehicle|Saga|Class|Room|Case|Role|Cartouche/.test(type))return manual('Card type not automated yet');
   const kw=[],mana=new Set(),unknown=[],out={etb:[],lords:[],etbT:null};let units=null,pain=null,filt=null,orchard=false,oneColor=false;
   for(const line of lines){const k=kwList(line);if(k){kw.push(...k);continue;}let pm;if(/^\{T\}: Add one mana of any color that a land an opponent controls could produce\.$/.test(line)){orchard=true;continue;}if(pm=/^\{T\}: Add (\{[WUBRG]\}) or (\{[WUBRG]\})\. CARDNAME deals 1 damage to you\.$/.exec(line)){mana.add(pm[1][1]);mana.add(pm[2][1]);pain=[pm[1][1],pm[2][1]];continue;}
    if(!filt&&(pm=/^\{(\d)\}, \{T\}: Add ((?:\{[WUBRGC]\}){2,3})\.$/.exec(line))){const u=[...pm[2].matchAll(/\{([WUBRGC])\}/g)].map(x=>[x[1]]);if(u.length>Number(pm[1])){filt={n:'{'+pm[1]+'}',units:u};u.forEach(x=>mana.add(x[0]));continue;}}
    // Gilded Lotus: three mana, all of one color.
    if(!units&&(pm=/^\{T\}: Add (two|three) mana of any one color\.$/.exec(line))){units=Array.from({length:pm[1]==='two'?2:3},()=>[...ANY_COLOR]);ANY_COLOR.forEach(x=>mana.add(x));oneColor=true;continue;}
    {const so=spendLine(line);if(so&&!out.spendOnly){out.spendOnly=so.only;out.spendCols=so.cols;continue;}}
    if(!filt&&(pm=/^\{(\d)\}, \{T\}: Add one mana of any color\.$/.exec(line))){filt={n:'{'+pm[1]+'}',units:[[...ANY_COLOR]]};ANY_COLOR.forEach(x=>mana.add(x));continue;}
    if(/^Sacrifice CARDNAME: Add one mana of any color\.$/.test(line)){ANY_COLOR.forEach(color=>mana.add(color));continue;}
   const add=manaLine(line);if(add){add.forEach(x=>mana.add(x));continue;}const u=unitsLine(line);if(u&&!units){units=u;u.forEach(x=>mana.add(x[0]));continue;}if(permanentLine(line,out))continue;unknown.push(line);}
   const known={kw,mana:[...mana],lords:out.lords};
   if(!payable(c.mana_cost||''))return manual('Variable cost not automated yet',unknown[0],{...known,unknown});
   if(unknown.length)return manual('Rules text not automated yet',unknown[0],{...known,unknown});
   return {kind:'permanent',kw,etb:out.etb,etbT:out.etbT,flash:kw.includes('flash'),mana:[...mana],...(units&&!filt&&mana.size===new Set(units.flat()).size?{units,...(oneColor?{oneColor:true}:{})}:{}),...(filt&&!units?{filter:filt.n,units:filt.units,base:[...mana].filter(k=>!filt.units.flat().includes(k)||lines.some(l=>manaLine(l)?.includes(k)))}:{}),...(pain?{pain}:{}),...(orchard?{orchard:true}:{}),lords:out.lords,allyEnters:out.allyEnters,heroic:out.heroic,allyEntersPow:out.allyEntersPow,allyEntersMax:out.allyEntersMax,allyEntersSelf:out.allyEntersSelf,oppUpkeep:out.oppUpkeep,atT:out.atT,allyKind:out.allyKind,allyNontoken:out.allyNontoken,attackTax:out.attackTax,hooks:out.hooks,noAttackAlone:out.noAttackAlone,tokenDouble:out.tokenDouble,chooseType:out.chooseType,...(out.spendOnly?{spendOnly:out.spendOnly,free:[...mana],mana:[...new Set([...mana,...out.spendCols])]}:{}),rite:out.rite,enterPrepared:out.enterPrepared,chooseColor:out.chooseColor,fellowship:out.fellowship,kindredDraw:out.kindredDraw,chosenSelf:out.chosenSelf,mimic:out.mimic,lantern:out.lantern,landfallFx:out.landfallFx,afflict:out.afflict,attacks:out.attacks,attacksT:out.attacksT,combatHit:out.combatHit,at:out.at,onCast:out.onCast,self:out.self,entersTapped:out.entersTapped,wolf:out.wolf,exileInstead:out.exileInstead};
  }
  if(/^(?:(?:Legendary|Kindred|Tribal|Snow) )*(Instant|Sorcery)\b/.test(type)&&(!/Adventure/.test(type)||c.layout==="normal"&&!c.card_faces)){
   if(!payable(c.mana_cost||''))return manual('Variable cost not automated yet');
   const spellKw=lines.flatMap(l=>kwList(l)||[]),plain=lines.filter(l=>!/^CARDNAME can['’]t be countered\.$/.test(l)&&!kwList(l)),kwU=[...spellKw,...(lines.some(l=>/^CARDNAME can['’]t be countered\.$/.test(l))?['uncounterable']:[])];
   const adamantIndex=plain.findIndex(l=>/^Adamant — /.test(l));
   if(adamantIndex>=0){
    const m=/^Adamant — If at least three (white|blue|black|red|green|colorless) mana was spent to cast CARDNAME, (.+)$/.exec(plain[adamantIndex]);
    const base=m&&effects(plain.filter((_,i)=>i!==adamantIndex).join(' ')),boost=m&&effects(m[2]);
    const damage=m&&/^(?:it|CARDNAME) deals (\d+) damage instead\.$/.exec(m[2]);
    const fighter=m&&/^the creature you control gains indestructible until end of turn\.$/.test(m[2])&&
    Array.isArray(base?.target)&&base.effects.some(e=>e.t==='fight');
    const normal=base&&adamantIndex===plain.length-1;
    const bonus=boost&&!boost.target?boost.effects:fighter?[{t:'pump',slot:0,p:0,q:0,kw:['indestructible']}]:null;
    const replacement=damage&&base?.effects.length===1&&base.effects[0].t==='damage'?[{...base.effects[0],n:Number(damage[1])}]:null;
    if(base&&(replacement&&normal||bonus&&(normal||adamantIndex===0))){
     const boosted=replacement||(normal?[...base.effects,...bonus]:[...bonus,...base.effects]);
     return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,...base,adamantColor:COLOR_OF[m[1]]||'C',adamantEffects:boosted};
    }
   }
   const blightModes=extra.blightN&&/^Choose one\. If CARDNAME['’]s additional cost was paid, choose both instead\.$/.test(plain[0]);
   if(blightModes||extra.teamwork!=null&&/^Choose one\. If CARDNAME was kicked, choose both instead\.$/.test(plain[0])){
    const modes=plain.slice(1).map(l=>{
     const line=/^• (.+)$/.exec(l)?.[1],label=/^([^.]+?) — /.exec(line||'')?.[1],r=line&&effects(label?line.slice(label.length+3):line);
     return r?{label,text:line.replace(/CARDNAME/g,name),effects:r.effects,target:r.target}:null;
    });
    if(modes.length===2&&modes.every(Boolean))return {kind:'spell',instant:/\bInstant\b/.test(type),teamworkModes:!blightModes,blightModes:!!blightModes,modes,pick:[1,2],
     target:null,effects:[],kw:kwU};
   }
   const repeat=/^Choose (up to )?(two|three|four|five)( \{P\} worth of modes)?\. You may choose the same mode more than once\.$/.exec(plain[0]||'');
   if(repeat){
    const limit=num(repeat[2]),budget=repeat[3]?limit:null;
    const modes=plain.slice(1).map(l=>{
     const m=(budget?/^((?:\{P\})+) — (.+)$/:/^(•) (.+)$/).exec(l),r=m&&effects(m[2]);
     if(!r||Array.isArray(r.target)&&r.target.length>1)return null;
     return {text:m[2].replace(/CARDNAME/g,name),weight:budget?m[1].length/3:1,effects:r.effects,target:r.target};
    });
    if(modes.length<2||modes.some(m=>!m))return manual('Rules text not automated yet',plain[1+modes.findIndex(m=>!m)]||plain[0]);
    return {kind:'spell',instant:/\bInstant\b/.test(type),repeat:true,budget,pick:[repeat[1]?1:limit,limit],modes,target:null,effects:[],kw:kwU};
   }
   if(plain[0]==='Tiered'){
    const modes=plain.slice(1).map(l=>{const m=new RegExp('^• (.+?) — '+COST+' — (.+)$').exec(l),r=m&&effects(m[3]);return r?{label:m[1],text:m[1]+' · '+m[2]+' · '+m[3].replace(/CARDNAME/g,name),cost:m[2],effects:r.effects,target:r.target}:null;});
    if(modes.length<2||modes.some(m=>!m))return manual('Rules text not automated yet',plain[1+modes.findIndex(m=>!m)]||plain[0]);
    return {kind:'spell',instant:/\bInstant\b/.test(type),modes,pick:[1,1],spree:true,tiered:true,effects:[],target:null,kw:kwU};
   }
   // SPREE: each mode has its own additional cost; choose one or more.
   if(plain[0]==='Spree'){const modes=plain.slice(1).map(l=>{const m=new RegExp('^\\+ '+COST+' — (.+)$').exec(l),r=m&&effects(m[2]);return r?{text:'+'+m[1]+' — '+m[2].replace(/CARDNAME/g,name),cost:m[1],effects:r.effects,target:r.target}:null;});
    if(modes.length<2||modes.some(x=>!x))return manual('Rules text not automated yet',plain[1+modes.findIndex(x=>!x)]||plain[0]);
    return {kind:'spell',instant:/^(?:(?:Kindred|Tribal|Snow) )*Instant\b/.test(type),modes,pick:[1,modes.length],spree:true,target:null,effects:[],kw:kwU};}
   // CHOOSE ONE: each bullet is a mode with its own effects and target; the caster picks one when casting.
   if(/^Choose one\. If you control a commander as you cast CARDNAME, you may choose both instead\.$/.test(plain[0]))plain[0]='Choose one —';
   if(/^Choose (one —|one or both —|two —|one or more —)$/.test(plain[0])){const pick=plain[0]==='Choose one —'?[1,1]:plain[0]==='Choose two —'?[2,2]:plain[0]==='Choose one or both —'?[1,2]:[1,9];const modes=plain.slice(1).map(l=>{const line=/^• (.+)$/.exec(l)?.[1],named=line&&/^([\p{L}'’-]+(?: [\p{L}'’-]+){0,6}) — (.+)$/u.exec(line),r=line&&(effects(line)||named&&effects(named[2]));return r?{text:line.replace(/CARDNAME/g,name),effects:r.effects,target:r.target,...(named?{label:named[1]}:{})}:null;});
    if(modes.length<2||modes.some(x=>!x))return manual('Rules text not automated yet',plain[1+modes.findIndex(x=>!x)]||plain[0]);
    return {kind:'spell',instant:/^(?:(?:Kindred|Tribal|Snow) )*Instant\b/.test(type),modes,pick,target:null,effects:[],kw:kwU};}
   if(extra.entwine)return manual('Rules text not automated yet','Entwine '+extra.entwine);
   // KICKER: "If this spell was kicked, <more>." or "…, it deals N damage instead."
   const all2=plain.join(' '),conditional=/^(.+?) (If CARDNAME was kicked|If the gift wasn['’]t promised), (.+)$/.exec(all2);
   if(extra.strive){
    const r=striveProgram(all2);
    if(r)return {kind:'spell',instant:/Instant/.test(type),kw:kwU,...r};
   }
   const behold=/^(.+?) If a Dragon was beheld, (.+)$/.exec(all2);
   if(extra.behold&&behold){
    const r=effects(behold[1]),bonus=effects(behold[2]),counter=/^counter that spell unless its controller pays \{(\d+)\} instead\.$/i.exec(behold[2]);
    if(r&&bonus&&!bonus.target)return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,...r,beheldEffects:[...r.effects,...bonus.effects]};
    if(r&&counter&&r.effects.length===1&&r.effects[0].t==='counter')return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,...r,beheldEffects:[{...r.effects[0],unless:Number(counter[1])}]};
   }
   const surge=/^(.+?) If CARDNAME['’]s surge cost was paid, (.+)$/.exec(all2);
   if(extra.surge&&surge){
    const base=effects(surge[1]),bonus=effects(surge[2]);
    if(base&&bonus&&!bonus.target)return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,...base,surgeEffects:bonus.effects};
   }
   const prefix=/^If CARDNAME was kicked, ([^.]+)\. (.+)$/.exec(all2);
   if(extra.kicker&&prefix){
    const first=effects(prefix[1]),base=effects(prefix[2]);
    if(first&&base&&(!first.target||!base.target))return {kind:'spell',instant:/Instant/.test(type),kw:kwU,
     target:base.target,kickedTarget:first.target||base.target,effects:base.effects,kicked:[...first.effects,...base.effects]};
   }
   if(extra.optCost?.startsWith('gift-')&&(mm=/^Choose target creature you control and target creature (?:you don['’]t control|an opponent controls)\. Put (a|one|two|three|\d+) \+1\/\+1 counters? on the creature you control if (?:the gift was promised|CARDNAME was kicked)\. Then those creatures fight each other\.$/i.exec(all2))){
    const target=['creature-own','creature-opp'],fight={t:'fight',both:true};
    return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target,effects:[fight],
     kicked:[{t:'counters',n:num(mm[1]),slot:0},fight]};
   }
   const giftCopy=/^(Return target creature card from your graveyard to the battlefield)\. Then if the gift was promised and that creature isn['’]t legendary, create a token that['’]s a copy of that creature, except it['’]s (\d+)\/(\d+)\.$/.exec(all2);
   if(extra.flexPay&&/^Destroy target nonblack creature\. It can['’]t be regenerated\.$/.test(all2))
    return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:'creature-non:black',effects:[{t:'destroy',noRegen:true}]};
   if(extra.kicker){
    const searchDepth=/^Look at the top (\w+) cards of your library\. You may reveal up to (\w+) (.+?) from among them\. If CARDNAME was kicked, put the revealed cards onto the battlefield\. Otherwise, put the revealed cards into your hand\. Then shuffle\.$/i.exec(all2);
    if(searchDepth){
     const n=num(searchDepth[1]),max=num(searchDepth[2]),spec=cardSpec(searchDepth[3]);
     if(n>0&&max>0&&spec){
      const base={t:'topSelection',n,max,spec,types:[],optional:true,reveal:true,bottom:'shuffle'};
      return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:null,effects:[{...base,to:'hand'}],kicked:[{...base,to:'field'}]};
     }
    }
    const keepDepth=/^(Look at the top .+?)\. Put (\w+) of those cards into your hand\. If CARDNAME was kicked, put (\w+) of those cards into your hand instead\. (Put the rest .+)$/.exec(all2);
    if(keepDepth){
     const selection=word=>readTopSelection(keepDepth[1]+'. Put '+word+' of those cards into your hand. '+keepDepth[4]);
     const base=selection(keepDepth[2]),paid=selection(keepDepth[3]);
     if(base&&paid&&!base.tail&&!paid.tail)return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:null,effects:[base.e],kicked:[paid.e]};
    }
    const depths=/^Look at the top (\w+) cards of your library\. If CARDNAME was kicked, look at the top (\w+) cards of your library instead\. (.+)$/i.exec(all2);
    if(depths){
     const ordinary=readTopSelection('Look at the top '+depths[1]+' cards of your library. '+depths[3]);
     const paid=readTopSelection('Look at the top '+depths[2]+' cards of your library. '+depths[3]);
     if(ordinary&&paid&&!ordinary.tail&&!paid.tail)return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:null,effects:[ordinary.e],kicked:[paid.e]};
    }
   }
   if(extra.optCost==='waterbend'){
    const instant=/\bInstant\b/.test(type);
    if(/^Draw two cards\. If CARDNAME['’]s additional cost was paid, instead shuffle your graveyard into your library, draw seven cards, and you have no maximum hand size for the rest of the game\. Exile CARDNAME\.$/.test(all2))
     return {kind:'spell',instant,kw:kwU,target:null,effects:[{t:'draw',n:2,spellZone:'exile'}],
      kicked:[{t:'shuffleGraveyard',spellZone:'exile'},{t:'draw',n:7},{t:'noHandLimit'}]};
    if(/^All creatures get -2\/-2 until end of turn\. If CARDNAME['’]s additional cost was paid, whenever a creature dies this turn, you gain 1 life\.$/.test(all2)){
     const debuff={t:'pumpAll',who:'all',p:-2,q:-2,kw:[]};
     return {kind:'spell',instant,kw:kwU,target:null,effects:[debuff],kicked:[debuff,{t:'gainOnCreatureDeath'}]};
    }
   }
   if(extra.optCost==='evidence'){
    const instant=/\bInstant\b/.test(type);
    if(/^Search your library for a basic land card\. If evidence was collected, instead search your library for a creature or land card\. Reveal that card, put it into your hand, then shuffle\.$/i.test(all2))
     return {kind:'spell',instant,kw:kwU,target:null,effects:[{t:'search',n:1,to:'hand'}],kicked:[{t:'search',n:1,to:'hand',kind:'creature|land'}]};
    if(/^Each opponent sacrifices a creature of their choice\. If evidence was collected, instead each opponent sacrifices a creature with the greatest power among creatures they control\.$/i.test(all2))
     return {kind:'spell',instant,kw:kwU,target:null,effects:[{t:'chooseSacrifice'}],kicked:[{t:'chooseSacrifice',greatest:true}]};
   }
   if(extra.evidenceN&&(mm=/^Until end of turn, target artifact or creature becomes an artifact creature with base power and toughness (\d+)\/(\d+)\. If evidence was collected, it has base power and toughness (\d+)\/(\d+) until end of turn instead\.$/.exec(all2))){
    const animate=(p,q)=>[{t:'maskArtifact',p:Number(p),q:Number(q)}];
    return {kind:'spell',instant:/\bInstant\b/.test(type),target:'perm:artifact,creature',kw:kwU,effects:animate(mm[1],mm[2]),kicked:animate(mm[3],mm[4])};
   }
   if(extra.optCost==='blight'){
    const instant=/\bInstant\b/.test(type),paid="(?:CARDNAME['’]s additional cost was paid|CARDNAME was kicked)";
    const damage=new RegExp('^(CARDNAME deals \\d+ damage to target creature)\\. It deals (\\d+) damage to that creature instead if '+paid+'\\.$','i').exec(all2);
    if(damage){const base=effects(damage[1]);return {kind:'spell',instant,kw:kwU,...base,kicked:base.effects.map(e=>({...e,n:Number(damage[2])}))};}
    const rider=new RegExp('^(.+?)\\. If '+paid+', (you gain \\d+ life)\\.$','i').exec(all2);
    if(rider){const base=effects(rider[1]),bonus=effects(rider[2]);if(base&&bonus)return {kind:'spell',instant,kw:kwU,...base,kicked:[...base.effects,...bonus.effects]};}
    const impulse=new RegExp('^Exile the top two cards of your library\\. If '+paid+', exile the top three cards instead\\. Until the end of your next turn, you may play those cards\\.$','i');
    if(impulse.test(all2))return {kind:'spell',instant,kw:kwU,target:null,effects:[{t:'impulse',n:2}],kicked:[{t:'impulse',n:3}]};
    if(extra.blightFee){const base=effects(all2);if(base)return {kind:'spell',instant,kw:kwU,...base};}
   }
   if(extra.optCost==='gift-card'&&giftCopy){
    const r=effects(giftCopy[1]);
    return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:r.target,effects:r.effects,
     kicked:[...r.effects,{t:'copyPermanent',n:1,requireNonlegendary:true,reanimated:true,p:Number(giftCopy[2]),q:Number(giftCopy[3])}]};
   }
   if(extra.teamwork!=null){
    const instant=/\bInstant\b/.test(type);
    const counter=/^Counter target spell unless its controller pays \{(\d+)\}\. Counter that spell unless its controller pays \{(\d+)\} instead if CARDNAME was kicked\.$/.exec(all2);
    if(counter)return {kind:'spell',instant,kw:kwU,target:'spell',effects:[{t:'counter',unless:Number(counter[1])}],
     kicked:[{t:'counter',unless:Number(counter[2])}]};
    const counterRider=/^(.+?)\. Also put a \+1\/\+1 counter on that creature if CARDNAME was kicked\.$/.exec(all2);
    if(counterRider){
     const base=effects(counterRider[1]);
     if(base&&base.target==='creature')return {kind:'spell',instant,kw:kwU,...base,kicked:[...base.effects,{t:'counters',n:1}]};
    }
    const top=/^(Reveal the top .+?\. You may put a creature card from among them onto the battlefield\.) If CARDNAME was kicked, put any number of creature cards from among them onto the battlefield instead\. (Put the rest into your graveyard\.)$/.exec(all2);
    if(top){
     const base=effects(top[1]+' '+top[2]),kicked=effects(top[1].replace('a creature card','any number of creature cards')+' '+top[2]);
     if(base&&kicked)return {kind:'spell',instant,kw:kwU,...base,kicked:kicked.effects};
    }
    const reanimate=/^Choose target creature card in your graveyard with mana value (\d+) or less\. If CARDNAME was kicked, instead choose target creature card in your graveyard\. Return the chosen card to the battlefield\.$/.exec(all2);
    if(reanimate)return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:'gy-own-creature:mv<='+reanimate[1],
     effects:[{t:'reanimate'}],kickedTarget:'gy-own-creature',kicked:[{t:'reanimate'}]};
    const unless=/^(.+?)\. Then (.+?) unless CARDNAME was kicked\.$/.exec(all2);
    if(unless){
     const first=effects(unless[1]),rest=effects(unless[2]);
     if(first&&rest&&!rest.target)return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:first.target,
      effects:[...first.effects,...rest.effects],kicked:first.effects};
    }
   }
   const damageReplace=extra.kicker&&conditional&&/^instead it deals (\d+) damage to that permanent and you (.+?)\. If a permanent dealt damage by CARDNAME would die this turn, exile it instead\.$/i.exec(conditional[3]);
   if(damageReplace){
    const base=effects(conditional[1]),bonus=effects(damageReplace[2]);
    if(base?.effects.length===1&&base.effects[0].t==='damage'&&bonus&&!bonus.target){
     const damage={...base.effects[0],exileIfDies:true,requiresDamage:true};
     return {kind:'spell',instant:/\bInstant\b/.test(type),kw:kwU,target:base.target,effects:[damage],
      kicked:[{...damage,n:Number(damageReplace[1])},...bonus.effects]};
    }
   }
   if(extra.kicker&&conditional){const r=effects(conditional[1]),more=conditional[3];let dm,kicked=null,kickedTarget=r?.target;
    if(r&&conditional[2]!=='If CARDNAME was kicked'){const k=effects(more);if(extra.optCost?.startsWith('gift-')&&k&&!k.target)return {kind:'spell',instant:/\bInstant\b/.test(type),target:r.target,effects:[...r.effects,...k.effects],kicked:r.effects,kw:kwU};}
    else if(r&&more.startsWith('instead ')){
     const subject=/^instead (?:that creature|it) (?:gets|gains) /i.test(more);
     const k=effects(subject?more.replace(/^instead (?:that creature|it) /i,'target creature '):more.slice(8));
     if(k&&(!subject||typeof r.target==='string'&&k.target==='creature')){kicked=k.effects;kickedTarget=subject?r.target:k.target;}
    }
    else if(r&&/^destroy that creature instead\.?$/.test(more)&&r.target?.startsWith?.('creature'))kicked=[{t:'destroy'}];
    else if(r&&(dm=/^create (two|three|four|five|\d+) of those tokens instead\.?$/i.exec(more))&&r.effects.length===1&&r.effects[0].t==='copyPermanent')kicked=[{...r.effects[0],n:num(dm[1])}];
    else if(r&&(dm=/^(?:it|CARDNAME) deals (\d+) damage(?: to that creature)? instead\.?$/.exec(more)))kicked=r.effects.map(e=>e.t==='damage'?{...e,n:Number(dm[1])}:e);
    else if(r&&r.target&&(dm=/^that creature (?:also )?(gains|gets) (.+?)( instead)?\.?$/.exec(more))){const k=effects('target creature '+dm[1]+' '+dm[2]);if(k&&(k.target===r.target||String(r.target).startsWith(k.target)))kicked=dm[3]?[...r.effects.filter(e=>!k.effects.some(q=>q.t===e.t)),...k.effects]:[...r.effects,...k.effects];}
    else{
     const k=r&&effects(more.replace(/^(?:it|CARDNAME) also deals /i,'CARDNAME deals ').replace(/\banother target\b/i,'target'));
     if(k&&(!r.target||!k.target)){kicked=[...r.effects,...k.effects];kickedTarget=r.target||k.target;}
     else if(k&&typeof r.target==='string'&&typeof k.target==='string'){
      kickedTarget=[r.target,(/\b(?:another|other) target\b/i.test(more)?'':'=')+k.target];
      kicked=[...r.effects.map(e=>({...e,slot:0})),...k.effects.map(e=>({...e,slot:1}))];
     }
    }
    if(!kicked)return manual('Rules text not automated yet',plain.find(l=>/kicked|gift/.test(l)));
    return {kind:'spell',instant:/^(?:(?:Kindred|Tribal|Snow) )*Instant\b/.test(type),target:r.target,effects:r.effects,kicked,kickedTarget,kw:kwU};}
   if(extra.kicker&&!extra.bargainDiscount&&!extra.kickSplitSecond)return manual('Rules text not automated yet','Kicker '+extra.kicker);
   const r=effects(plain.join(' '));if(!r)return manual('Rules text not automated yet',plain.find(l=>!effects(l))||plain[0]);
   return {kind:'spell',instant:/^(?:(?:Kindred|Tribal|Snow) )*Instant\b/.test(type),target:r.target,effects:r.effects,kw:kwU};
  }
  return manual('Card type not automated yet');
 }
 function support(c){
  if(c.abilitiesLost){const base=printedSupport(c);if(base.kind!=='manual')return {kind:base.kind,as:base.as,kw:[],mana:[],lords:[],hooks:[],abilities:[],effects:[],etb:[],bonus:{p:0,q:0,kw:[]},lostAll:true};}
  const p=printedSupport(c),grants=[...(c.backupGrants||[]),...(c.attachmentGrants||[])];
  if(!grants.length&&!c.walkerGrants?.length)return p;
  return {...p,abilities:[...(p.abilities||[]),...grants.flatMap(g=>g.abilities),...(c.walkerGrants||[])]};
 }
 function printedSupport(c){if(c.abilityProfile)return c.abilityProfile;
  if(c.layout==='split'&&c.card_faces?.[0]?.type_line==='Enchantment — Room'&&c.roomDoors!==undefined){
   const printed=support({...c,roomDoors:undefined});
   if(printed.room)return {...printed.room.profiles[c.roomDoors],room:printed.room};
  }
  if(c.face&&c.card_faces?.[c.face]&&(c.layout==='transform'||c.layout==='modal_dfc'||c.layout==='split')&&c.card_faces[c.face].type_line!=='Enchantment — Room')return support(faceCard(c,c.face));const key=(c.keywords||[]).join(',')+'|'+(c.name||'')+'|'+(c.type_line||'')+'|'+(c.oracle_text||'')+'|'+(c.mana_cost||'')+'|'+c.power+'/'+c.toughness+'|'+(c.layout||'')+'|'+(c.card_faces?.length||0);let p=profiles.get(key);if(!p){p=readProfile(c);if(profiles.size>3000)profiles.clear();profiles.set(key,p);}
  if(p.caseProfile&&c.caseSolved)return {...p.caseProfile.complete,caseProfile:p.caseProfile};
  if(p.leveler){
   const count=c.counters?.level||0,band=p.leveler.bands.find(b=>count>=b.min&&(b.max===null||count<=b.max));
   const profile=band?.profile||p;
   const ability={cost:p.leveler.cost,sorcery:true,text:'Level up '+p.leveler.cost,target:null,effects:[{t:'levelUp'}]};
   return {...profile,leveler:p.leveler,levelStats:band,abilities:[...(profile.abilities||[]),ability]};
  }
  if(p.classLevels){
   const i=(c.classLevel||1)-1,level=p.classLevels[i],abilities=[...(level.profile.abilities||[])];
   if(level.cost)abilities.push({cost:level.cost,sorcery:true,text:level.cost+': Level '+(i+2),target:null,effects:[{t:'classLevel',level:i+2}]});
   return {...level.profile,classLevels:p.classLevels,abilities};
  }
  if(p.speedProfile&&c.controllerSpeed===4)return {...p.speedProfile,startEngines:p.startEngines,speedProfile:p.speedProfile,speedCard:true};
  if(p.station){
   const n=c.counters?.charge||0,level=p.station.levels.findLast(l=>n>=l.n);
   if(level)return {...level.profile,station:p.station,stationCreature:p.station.creatureAt!=null&&n>=p.station.creatureAt};
  }
  return p;}
 const has=(c,k)=>!(c.lostKw||[]).includes(k)&&(c.suspected&&(k==='menace'||k==='cant-block')||k==='haste'&&(c.unearthed||c.dashHaste||c.suspendHaste||c.riotHaste||c.reanimatedHaste)||support(c).kw?.includes(k)||(c.kickGranted||[]).includes(k)||(c.tempKw||[]).includes(k)||(c.skw||[]).includes(k)||(c.grantedKw||[]).includes(k)||c.animation?.kw.includes(k)||COUNTER_KW.has(k)&&(c.counters?.[k]||0)>0);
 const kwN=(c,k)=>{const n=[...(support(c).kw||[]),...(c.tempKw||[])].filter(x=>x.startsWith(k+':')).map(x=>Number(x.split(':')[1])||0);return Math.max(0,...n);};
 const backupTriggers=(c,on)=>[...(c?.backupGrants||[]),...(c?.attachmentGrants||[])].flatMap(g=>g.triggers.filter(r=>r.on.startsWith(on)).map(r=>
  r.effects.some(e=>e.t==='offer'&&e.attachment)?{...r,effects:r.effects.map(e=>e.t==='offer'&&e.attachment?
   {...e,attachmentId:g.attachmentId,attachmentEntry:g.attachmentEntry}:e)}:r));
 // Printed power/toughness ("*" counts as 0 here), plus until-end-of-turn changes and +1/+1 / -1/-1 counters.
 const base=v=>/^-?\d+$/.test(String(v))?Number(v):0,ctr=c=>(c.counters?.['+1/+1']||0)-(c.counters?.['-1/-1']||0);
 function baseStat(c,key,stat){
  let baseEffect=c.turnBase&&c.turnBase.stamp>=(c.animation?.stamp||0)?c.turnBase:c.animation;
  if(c.fieldBase&&c.fieldBase.stamp>=(baseEffect?.stamp||0))baseEffect=c.fieldBase;
  if(c.roleBase&&c.roleBase.stamp>=(baseEffect?.stamp||0))return c.roleBase.value;
  if(baseEffect?.[key]!=null)return baseEffect[key];
  const printed=(c.caseSolved?support(c).caseCreature?.[stat]:undefined)??(c.layout==='leveler'?support(c).levelStats?.[stat]:undefined)??c[stat]??c.card_faces?.[c.face||0]?.[stat];
  return base(printed)+(c.cdaBase?.[key]||0);
 }
 const unswitchedPower=c=>baseStat(c,'p','power')+(c.boost||0)+ctr(c)+(c.sp||0);
 const unswitchedToughness=c=>baseStat(c,'q','toughness')+(c.boost||0)+(c.tboost||0)+ctr(c)+(c.sq||0);
 const pw=c=>c.switched?unswitchedToughness(c):unswitchedPower(c),tg=c=>c.switched?unswitchedPower(c):unswitchedToughness(c);
 const isCreature=c=>{if(c.notCreature||c.devotionInactive||c.impendingCast&&c.counters?.time>0)return false;if(c.animation)return true;const p=support(c);return !!p.caseCreature||p.stationCreature||p.creatureLand||p.kind==='creature'||!!p.vehicle&&!!c.crewed||p.kind==='manual'&&p.as==='creature'||!!c.token&&/\bCreature\b/.test(c.type_line||'Creature');};
 const isWalker=c=>support(c).kind==='planeswalker'||support(c).kind==='manual'&&/\bPlaneswalker\b/.test(String(c.type_line||'').split(' // ')[0])&&c.counters?.loyalty!==undefined;
 const isLand=c=>{const p=support(c);return p.kind==='land'||p.kind==='manual'&&p.as==='land';};
 const costOf=c=>String(c.abilityProfile?.advCost??(c.card_faces?.length&&(c.mana_cost===undefined||/ \/\/ /.test(c.mana_cost))?c.card_faces[c.face||0].mana_cost:c.mana_cost)??'');
 const simpleCost=c=>SIMPLE_COST.test(costOf(c))||!!support(c).x;
 function canAttack(c,defender,s){
  const {attackLand,artifactAttack,attackCondition}=support(c);
  if(attackCondition&&s&&!meetsCondition(s,s.players.findIndex(x=>x.field.some(f=>f.id===c.id)),c,attackCondition))return false;
  const mayIgnoreDefender=has(c,'ignore-defender')||!!artifactAttack&&!!s&&s.players.some(x=>x.artifactEntryTurn===s.turn&&x.field.includes(c));
  return (!attackLand||!defender||defender.field.some(f=>isLand(f)&&matchesLandSource(f,attackLand)))&&
   isCreature(c)&&!c.tapped&&(!c.sick||has(c,'haste'))&&(!has(c,'defender')||mayIgnoreDefender)&&!has(c,'cant-attack');
 }
 function sourceTypes(src){
  const solved=src.caseSolved&&support(src).caseCreature;
  if(solved){
   const [types,subtypes='']=String(src.type_line||'').split(' — ');
   return types+' Creature — '+[subtypes,solved.type].filter(Boolean).join(' ');
  }
  if(src.devotionInactive||src.impendingCast&&src.counters?.time>0)
   return String(src.card_faces?.[src.face||0]?.type_line||src.type_line||'').split('—')[0].replace(/\bCreature\b/,'').trim();
  return src.animation?[...new Set(['Creature',...(src.animation.artifact?['Artifact']:[]),...String(src.card_faces?.[src.face||0]?.type_line||src.type_line||'').split('—')[0].trim().split(/\s+/)])].join(' '):
   src.sourceType||src.card_faces?.[src.face||0]?.type_line||String(src.type_line||'').split(' // ')[0];
 }
 function hexproofFrom(target,source){
  return has(target,'hexproof')||colorsOf(source).some(color=>has(target,'hexproof:'+color));
 }
 const seatOfTarget=id=>typeof id==='string'&&/^player\d+$/.test(id)?Number(id.slice(6)):null;
 function playerAuraRules(s,seat,on){
  return s.players.flatMap((x,p)=>x.eliminated?[]:x.field.filter(c=>seatOfTarget(c.attachedTo)===seat)
   .flatMap(c=>(support(c).playerAura||[]).filter(rule=>rule.on===on).map(rule=>({p,c,rule}))));
 }
 function attachmentHost(s,id){
  const seat=seatOfTarget(id);
  return seat===null?onField(s,id):s.players[seat]&&!s.players[seat].eliminated?{id,name:who(s,seat)}:null;
 }
 function playerTargetable(s,p,seat,source){
  const x=s.players[seat];
  if(x.eliminated)return false;
  const kw=[...hooksOf(x,'playerProtection').flatMap(({h})=>h.kw),...playerAuraRules(s,seat,'protection').flatMap(({rule})=>rule.kw),...(x.protection?.turn===s.turn?x.protection.kw:[])];
  return !kw.includes('shroud')&&(p===seat||!kw.includes('hexproof')&&
   !colorsOf(source).some(color=>kw.includes('hexproof:'+color)));
 }
 function proFrom(t,src){
  if(!t||!src)return false;
  const types=sourceTypes(src).split('—')[0].trim().toLowerCase().split(/\s+/);
  return has(t,'pro:all')||types.some(type=>has(t,'pro:'+type))||colorsOf(src).some(color=>has(t,'pro:'+color));
 }
 function blocksGivenRestrictions(b,a){
  return [...(support(a).kw||[]),...(a.tempKw||[]),...(a.skw||[]),...(a.grantedKw||[])].every(k=>{
   if(k.startsWith('evade-filter:'))return !matchesPermanent(null,b,JSON.parse(k.slice(13)));
   if(k.startsWith('block-only-filter:'))return matchesPermanent(null,b,JSON.parse(k.slice(18)));
   return true;
  });
 }
 function canBlock(b,a){return isCreature(b)&&!b.tapped&&(!a||blocksGivenRestrictions(b,a))&&!(a&&!!has(a,'shadow')!==!!has(b,'shadow'))&&!(a&&has(a,'intimidate')&&!/\bArtifact\b/.test(b.type_line||'')&&!cardColors(a).some(k=>cardColors(b).includes(k)))&&!(a&&ANY_COLOR.some(k=>has(a,'evade:'+k)&&cardColors(b).includes(k)))&&!(a&&has(a,'fear')&&!/\bArtifact\b/.test(b.type_line||'')&&!cardColors(b).includes('B'))&&!(a&&ANY_COLOR.some(k=>has(a,'block-only:'+k)&&!cardColors(b).includes(k)))&&!(a&&proFrom(a,b))&&!(a&&has(a,'horsemanship')&&!has(b,'horsemanship'))&&!has(b,'cant-block')&&!Object.values(b.cantBlockUntil||{}).some(Boolean)&&!(support(b).unleash&&b.counters?.['+1/+1']>0)&&!(a&&has(a,'skulk')&&pw(b)>pw(a))&&!(a&&has(a,'evade-smaller')&&pw(b)<pw(a))&&!(a&&kwN(a,'evade-strong')&&pw(b)>=kwN(a,'evade-strong'))&&!(a&&has(b,'blocks-fliers')&&!has(a,'flying'))&&(!a||(!has(a,'flying')||has(b,'flying')||has(b,'reach'))&&!has(a,'unblockable')&&!(kwN(a,'evade')&&pw(b)<=kwN(a,'evade')));}
 // Mana a permanent can make right now: lands, and creatures with a {T} mana ability once they can tap.
 const sacForMana=c=>/^(?:\{T\}, )?Sacrifice (?:this artifact|this token|[^:]+): Add one mana of any color\.$/m.test(String(c.oracle_text||''));
 function manaColors(c){if(has(c,'cant-activate'))return [];let m=manaColorsRaw(c);if(support(c).chargeMana&&c.counters?.charge>0&&(!isCreature(c)||!c.sick||has(c,'haste')))m=[...new Set([...m,...ANY_COLOR])];if(m.includes('*color'))m=[...m.filter(x=>x!=='*color'),...(c.chosenColor?[c.chosenColor]:[])];return m.includes('*')?[...new Set([...m.filter(x=>x!=='*'),...(c.cmdColors||[])])]:m;}
 function manaColorsRaw(c){const p=support(c);if(p.variableMana)return isCreature(c)&&c.sick&&!has(c,'haste')?[]:[...new Set((c.dynamicUnits||[]).flat())];if(p.powerMana&&pw(c)<=0)return [];if(p.orchard)return c.oppCols||[];if(isLand(c)){if(c.lowLands||c.dynamicMana===0||isCreature(c)&&c.sick&&!has(c,'haste'))return [];const b=p.cond&&c.condOk?[...new Set([...(p.colors||[]),...p.cond.cols])]:p.colors||[];return c.extraCols&&!p.units?[...new Set([...b,...c.extraCols])]:b;}if((p.kind==='permanent'||p.kind==='manual'&&p.as==='permanent')&&p.mana?.length)return p.mana;if(isCreature(c)&&(p.mana?.length||c.rite)&&(!c.sick||has(c,'haste')))return c.rite?[...new Set([...(p.mana||[]),...ANY_COLOR])]:p.mana;return [];}
 function parse(text){
  if(String(text).length>60000)throw Error('Decklist is too large. Limit: 60,000 characters.');
  let section='main';const entries=[],errors=[];
  for(const [i,raw] of String(text).split(/\r?\n/).entries()){
   let line=raw.trim();if(!line||line.startsWith('//'))continue;
   if(/^(Deck|Mainboard|Commander|Sideboard|Maybeboard|Companion):?$/i.test(line)){section=/deck|mainboard/i.test(line)?'main':line.toLowerCase().replace(':','');continue;}
   if(/^SB:/i.test(line)){section='sideboard';line=line.slice(3).trim();}
   const m=/^(\d+)\s*x?\s+(.+?)\s*$/i.exec(line);if(!m){errors.push('Line '+(i+1)+': expected quantity and card name.');continue;}
   const q=Number(m[1]),printing=/\s+\(([a-z0-9]{2,8})\)\s*([a-z0-9-]+)?\s*$/i.exec(m[2]);
   const name=(printing?m[2].slice(0,printing.index):m[2]).replace(/\s+\*F\*$/,'').trim();
   if(!q||q>250||!name||name.length>150){errors.push('Line '+(i+1)+': invalid quantity or name.');continue;}
   entries.push({quantity:q,name,section,set:printing?.[1]?.toLowerCase()||'',collector:printing?.[2]||''});
  }
  if(entries.reduce((n,c)=>n+c.quantity,0)>250)throw Error('Limit: 250 total cards per deck.');
  return {entries,errors};
 }
 function shuffleRandom(state){
  state.shuffleSeed=(Math.imul(state.shuffleSeed??123456789,1664525)+1013904223)>>>0;
  return state.shuffleSeed/4294967296;
 }
 function shuffled(cards,random){const out=cards.slice(),seed={};const pick=random||(()=>shuffleRandom(seed));for(let i=out.length-1;i>0;i--){const j=Math.floor(pick()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
 // EVERY FORMAT (2026-12-04: "I need all cards and formats to work for mtg"). Legality comes from the card
 // provider's per-format list; size, sideboard, copy limits, life and the command zone from this table.
 const FORMATS={casual:{name:'Practice / custom',life:20},
  standard:{name:'Standard',life:20},pioneer:{name:'Pioneer',life:20},modern:{name:'Modern',life:20},legacy:{name:'Legacy',life:20},vintage:{name:'Vintage',life:20,restricted:true},pauper:{name:'Pauper',life:20},historic:{name:'Historic',life:20},timeless:{name:'Timeless',life:20,restricted:true},premodern:{name:'Premodern',life:20},
  commander:{name:'Commander',cmd:true,size:100,life:40},duel:{name:'Duel Commander',cmd:true,size:100,life:20},brawl:{name:'Brawl (100 cards)',cmd:true,size:100,life:25,walkers:true},standardbrawl:{name:'Standard Brawl',cmd:true,size:60,life:25,walkers:true},paupercommander:{name:'Pauper Commander',cmd:true,size:100,life:30}};
 const isCommanderFormat=f=>!!FORMATS[f]?.cmd;
 function recognizedPair(a,b){
  const text=c=>String(c.card_faces?.[0]?.oracle_text??c.oracle_text??'').replace(/\([^)]*\)/g,'').split('\n').map(line=>line.trim());
  const first=text(a),second=text(b),has=(lines,pattern)=>lines.some(line=>pattern.test(line));
  const background=(c,lines)=>/\bLegendary Enchantment — Background\b/.test(c.type_line||'')&&has(lines,/^Choose a Background$/i);
  const doctor=(c,lines)=>/^[^—]*\bLegendary\b[^—]*\bCreature\b[^—]*— Time Lord Doctor(?: \/\/|$)/.test(c.type_line||'')&&has(lines,/^Doctor['’]s companion$/i);
  if(background(a,second)||background(b,first)||doctor(a,second)||doctor(b,first))return true;
  if(first.includes('Partner with '+b.name)&&second.includes('Partner with '+a.name))return true;
  const group=lines=>lines.flatMap(l=>{
   if(/^friends forever$/i.test(l))return ['friends forever'];
   const match=/^Partner(?:[—-](Friends forever|Character select|Survivors|Father & son))?$/i.exec(l);
   return match?[(match[1]||'partner').toLowerCase()]:[];
  });
  const other=group(second);
  return group(first).some(key=>other.includes(key));
 }
 function validateDeck(deck,format='casual'){
  const errors=[],warnings=[],main=deck.filter(c=>!c.deckSection||c.deckSection==='main'),commanders=deck.filter(c=>c.deckSection==='commander'),side=deck.filter(c=>c.deckSection==='sideboard');
  const F=FORMATS[format];if(!F)errors.push('Unknown format.');
  if(!F||format==='casual')return {errors,warnings,main:main.length,commanders:commanders.length,sideboard:side.length};
  const cmd=!!F.cmd,cards=cmd?[...main,...commanders]:[...main,...side],counts=new Map();
  if(!cmd){if(main.length<60)errors.push(F.name+' needs at least 60 main-deck cards.');if(side.length>15)errors.push(F.name+' allows at most 15 sideboard cards.');if(commanders.length)errors.push(F.name+' does not use a Commander section.');}
  else{
   if(main.length+commanders.length!==F.size)errors.push(F.name+' needs exactly '+F.size+' cards including the commander(s).');
   if(commanders.length<1||commanders.length>2)errors.push('Choose one commander, or two commanders with a legal pairing.');
   if(commanders.length===2&&!recognizedPair(...commanders))warnings.push('Two-commanders pairing eligibility needs manual verification.');
   for(const c of commanders){const t=c.type_line||'',ok=format==='paupercommander'?/Creature/.test(t)&&['legal','restricted'].includes(c.legalities?.paupercommander):/Legendary/.test(t)&&(/Creature/.test(t)||F.walkers&&/Planeswalker/.test(t))||/can be your commander/i.test(c.oracle_text||'')||commanders.length===2&&/Legendary.*Background/.test(t);if(!ok)errors.push(c.name+' is not recognized as an eligible commander'+(format==='paupercommander'?' (Pauper Commander needs an uncommon creature).':'.'));}
   if(side.length)warnings.push(F.name+' sideboard entries are excluded from the match.');
   const colors=new Set(commanders.flatMap(c=>c.color_identity||[]));
   for(const c of cards){if(!Array.isArray(c.color_identity))warnings.push('Color identity unavailable for '+c.name+'.');else if(c.color_identity.some(x=>!colors.has(x))&&!(F.walkers&&/\bBasic\b/.test(c.type_line||'')))errors.push(c.name+' is outside the commanders’ color identity.');}
  }
  const restricted=new Set();
  for(const c of cards){counts.set(c.name,(counts.get(c.name)||0)+1);const legality=c.legalities?.[format];
   if(legality==='restricted'&&F.restricted)restricted.add(c.name);
   else if(legality==='restricted'&&format==='paupercommander'&&c.deckSection==='commander'){}
   else if(legality&&legality!=='legal')errors.push(c.name+' is '+legality.replace(/_/g,' ')+' in '+F.name+' according to the card provider.');
   else if(!legality)warnings.push('Provider legality unavailable for '+c.name+'.');}
  for(const [name,count] of counts){const c=cards.find(c=>c.name===name);if(/\bBasic\b/.test(c.type_line))continue;let limit=cmd?1:restricted.has(name)?1:4;
   if(/A deck can have any number of cards named/i.test(c.oracle_text||''))limit=Infinity;
   const exception=/A deck can have up to (\w+) cards named/i.exec(c.oracle_text||'');if(exception){const n=Number(exception[1])||({seven:7,nine:9})[exception[1].toLowerCase()];if(n)limit=n;else warnings.push('Review the special copy limit for '+name+'.');}
   if(count>limit)errors.push(name+' has '+count+' copies; '+(restricted.has(name)?'it is restricted in '+F.name:F.name+' allows '+limit)+'.');
  }
  return {errors:[...new Set(errors)],warnings:[...new Set(warnings)],main:main.length,commanders:commanders.length,sideboard:side.length};
 }
 function create(decks,{mode='manual',skill='regular',random,format='casual'}={}){
  if(!['manual','bot'].includes(mode)||!['learner','regular','practiced'].includes(skill))throw Error('Invalid match settings.');
  if(![2,4].includes(decks.length)||decks.length===4&&(!isCommanderFormat(format)||mode!=='manual'))throw Error('Four-player tables require a Commander-style format on the freeform table.');
  const players=decks.map((deck,p)=>{const report=validateDeck(deck,format);if(report.errors.length)throw Error((p?'Opponent: ':'Your deck: ')+report.errors.join(' '));if(report.main<7)throw Error('Both decks need at least seven main-deck cards.');if(deck.length>250)throw Error('Deck exceeds 250 cards.');const physical=deck.map((c,i)=>({...clone(c),quantity:null,id:p+'-'+i,owner:p,isCommander:isCommanderFormat(format)&&c.deckSection==='commander',commandCasts:0,tapped:false,sick:true,damage:0,boost:0}));return {life:FORMATS[format]?.life||20,turnsTaken:p===0?1:0,eliminated:false,mulligans:0,mulliganCount:0,kept:false,landPlayed:false,landPlays:0,mana:{},hand:[],field:[],phased:[],graveyard:[],exile:[],commandZone:physical.filter(c=>c.isCommander),commanderDamage:{},sideboard:physical.filter(c=>c.deckSection==='sideboard'),library:shuffled(physical.filter(c=>!c.deckSection||c.deckSection==='main'),random)};});
  for(const x of players){const ident=[...new Set(x.commandZone.flatMap(c=>c.color_identity||[]))];for(const z of ['library','commandZone','sideboard'])for(const c of x[z])c.cmdColors=ident;}
  const s={mode,skill,format,players,commanders:players.flatMap(p=>p.commandZone.map(c=>({id:c.id,name:c.name,owner:c.owner}))),active:0,priority:0,passes:0,turn:1,phase:'opening',stack:[],attackers:[],blocks:{},log:[],result:null,decisions:0};
  for(let p=0;p<players.length;p++)for(let i=0;i<7;i++)draw(s,p);s.lifeSeen=players.map(x=>x.life);
  if(mode==='bot'){
   const p=players[1],landCount=()=>p.hand.filter(c=>support(c).kind==='land').length;
   while(skill!=='learner'&&(landCount()<2||landCount()>5)&&p.mulligans<2){mulligan(s,1,random);}
   const ranked=p.hand.slice().sort((a,b)=>Number(a.cmc||0)-Number(b.cmc||0));
   keep(s,1,ranked.slice(-p.mulligans||ranked.length).map(c=>c.id));
  }
  return s;
 }
 function log(s,t){s.log.push(t);if(s.log.length>180)s.log.shift();}
 function becomeMonarch(s,p){
  if(!s.players[p]||s.players[p].eliminated||s.players[p].monarch)return;
  for(const x of s.players)x.monarch=false;
  s.players[p].monarch=true;
  log(s,(p?who(s,p)+' becomes':'You become')+' the monarch.');
 }
 function ascend(s,p,spell=false){
  const x=s.players[p];
  if(!x.cityBlessing&&x.field.length>=10&&(spell||x.field.some(c=>has(c,'ascend')))){
   x.cityBlessing=true;log(s,(p?who(s,p)+' gets':'You get')+' the city’s blessing.');
  }
 }
 function gainEnduringStory(s,p){
  const x=s.players[p];
  if(x.enduringStory||!x.field.some(c=>support(c).storied)||
   x.field.filter(c=>/\b(?:Legendary|Artifact)\b/.test(sourceTypes(c).split('—')[0])||subtype(c,'Saga')).length<3)return;
  x.enduringStory=true;log(s,(p?who(s,p)+' has':'You have')+' an enduring story.');
 }
 function eliminate(s,p,reason='Concession'){const x=s.players[p];if(!x||x.eliminated)throw Error('Player is already out.');x.eliminated=true;x.kept=true;if(x.monarch){x.monarch=false;becomeMonarch(s,p===s.active?nextPlayer(s,p):s.active);}reconcileControl(s);for(const card of [...s.players.flatMap(y=>[...y.field,...(y.phased||[])]),...s.stack.map(t=>t.card)])if(card.owner===p)revealDeparture(s,card);for(const card of x.exile)if(card.foretoldTurn!=null)log(s,who(s,p)+' reveals '+card.name+' from foretell.');for(const card of x.field.slice())if(card.owner!=null&&card.owner!==p)leaveField(s,card,'exile',true);
  for(const y of s.players)if(y!==x)y.field=y.field.filter(card=>card.owner!==p);
  s.attackers=s.attackers.filter(id=>onField(s,id));
  const successor=nextPlayer(s,p);
  for(const y of s.players){
   y.phased=(y.phased||[]).filter(c=>c.owner!==p);
   for(const c of y.phased)if(c.phaseReturnSeat===p)c.phaseReturnSeat=successor;
  }
  for(const c of x.phased){
   const seat=c.controlBase??c.owner;
   if(seat!=null&&seat!==p&&!s.players[seat].eliminated)s.players[seat].phased.push(c);
  }
  for(const z of ['hand','library','field','phased','graveyard','exile','commandZone','sideboard'])x[z]=[];s.stack=s.stack.filter(t=>t.controller!==p&&t.card.owner!==p);const alive=s.players.map((x,i)=>x.eliminated?null:i).filter(i=>i!==null);if(alive.length<2)s.result={winner:alive[0]??null,reason};else if(s.active===p){s.active=nextPlayer(s,p);s.priority=s.active;}if(s.phase==='opening'&&s.players.every(x=>x.kept))s.phase='main1';}
 function who(s,p){return s.players.length>2?'Seat '+(p+1):'Opponent';}
 function nextPlayer(s,p){for(let i=1;i<=s.players.length;i++){const n=(p+i)%s.players.length;if(!s.players[n].eliminated)return n;}return p;}
 function temporaryEvent(s,seat,phase,subject=null,details={}){
  for(const [p,player] of s.players.entries())if(!player.eliminated)for(const e of player.temporaryEvents||[]){
   if(e.turn!==s.turn||e.phase!==phase||p!==seat&&!e.types&&!e.subject||details.walker&&!e.walker||e.nontoken&&subject?.token||
    e.subject&&(!subject||e.subject!==fieldOccurrence(subject.id,subject.entrySerial))||e.alone&&!details.alone||
    e.kind&&e.kind!==details.kind&&!(e.kind==='artifact'&&details.artifact)||
    e.types&&!e.types.some(type=>subtype(subject,type)))continue;
   const r=bindEvent(e.r,subject,details.damage??0,details.defender??null);
   if(e.once){
    player.temporaryEvents=player.temporaryEvents.filter(rule=>rule!==e);
    r.effects=r.effects.map(effect=>effect.t==='markSpellArrival'?{...effect,spell:subject.id}:effect);
   }
   (s.tapTriggers||=[]).push({p,source:e.source,r});
  }
 }
 function playerEvent(s,event,seat,value,extra={}){
  for(const [p,x] of s.players.entries())if(!x.eliminated)for(const {f,h} of hooksOf(x,'playerEvent')){
   if(h.event!==event||h.scope==='own'&&p!==seat||h.scope==='opp'&&p===seat||
    h.second&&extra.nth!==2||!!h.batch!==!!extra.batch||h.first&&!extra.first||h.yourTurn&&s.active!==seat)continue;
   const effects=h.r.effects.map(e=>e.eventAmount?{...e,countSpec:{measure:'event',value}}:e);
   (s.tapTriggers||=[]).push({p,source:f,r:{...h.r,effects,thatPlayer:seat}});
  }
 }
 function appliesToSeat(scope,controller,seat){
  return !scope||(scope==='own')===(controller===seat);
 }
 function draw(s,p){const x=s.players[p];
  if(s.phase!=='opening'){
   const drawn=x.drawT===s.turn?x.drawN||0:0;
   if(s.players.some((y,seat)=>!y.eliminated&&hooksOf(y,'drawLimit').some(({h})=>
    drawn>=h.n&&appliesToSeat(h.scope,seat,p))))return;
  }
  if(!x.library.length){if(s.players.length>2)eliminate(s,p,'Last player remaining');else s.result={winner:1-p,reason:'Tried to draw from an empty library'};return;}x.hand.push(x.library.shift());if(s.phase!=='opening'){if(x.drawT!==s.turn){x.drawT=s.turn;x.drawN=0;}x.drawN++;playerEvent(s,'draw',p,1,{nth:x.drawN});
   if(x.drawN===3)for(const f of x.field)for(const r of backupTriggers(f,'draws third'))(s.tapTriggers||=[]).push({p,source:f,r});}
  if(s.phase!=='opening')s.players.forEach((y,j)=>{if(y.eliminated)return;for(const f of y.field.slice())for(const h of support(f).hooks||[]){if(h.on==='youDraw'&&j===p&&(!h.nth||x.drawN===h.nth)){if(h.r.target)trigger(s,j,f,h.r);else apply(s,j,f,h.r.effects,null);}if(h.on==='oppDraw'&&j!==p){loseLife(s,x,h.n);log(s,f.name+': '+(p?who(s,p)+' loses ':'you lose ')+h.n+' life.');}}});}
 function hooksOf(x,on){return x.field.flatMap(f=>(support(f).hooks||[]).filter(h=>h.on===on).map(h=>({f,h})));}
 function mulligan(s,p,random){const x=s.players[p];if(s.phase!=='opening'||x.kept||x.mulligans>=7)throw Error('Cannot mulligan now.');x.library=shuffled([...x.hand,...x.library],random||(()=>shuffleRandom(s)));x.hand=[];x.mulliganCount=(x.mulliganCount||0)+1;x.mulligans=s.players.length>2?Math.max(0,x.mulliganCount-1):x.mulliganCount;for(let i=0;i<7;i++)draw(s,p);log(s,(p?who(s,p)+'':'You')+' mulligans to '+(7-x.mulligans)+'.');}
 function keep(s,p,bottom=[]){const x=s.players[p];if(s.phase!=='opening'||x.kept)throw Error('Cannot keep now.');if(new Set(bottom).size!==x.mulligans||bottom.length!==x.mulligans||bottom.some(id=>!x.hand.some(c=>c.id===id)))throw Error('Choose exactly '+x.mulligans+' card(s) to bottom.');for(const id of bottom)x.library.push(x.hand.splice(x.hand.findIndex(c=>c.id===id),1)[0]);x.kept=true;if(s.players.every(x=>x.kept)){s.phase='main1';s.priority=0;log(s,s.players.length>2?'Multiplayer: the starting player also draws. Apply beginning steps manually.':'You play first; skip your first draw. Precombat main phase.');}}
 const isOn=(s,c)=>s.players.some(x=>x.field.includes(c));
 const onField=(s,id)=>s.players.flatMap(x=>x.field).find(c=>c.id===id);
 const landColors=manaColors;
 function condCheck(field){const nl=(field||[]).filter(isLand).length;
  for(const c of field||[]){
   const prof=support(c),rule=prof.countMana,variable=prof.variableMana;
   if(variable)c.dynamicUnits=variable.kind==='colors'?[...new Set(field.flatMap(colorsOf))].map(color=>[color]):
    variable.kind==='power'?Array.from({length:Math.max(0,pw(c))},()=>ANY_COLOR):
    field.filter(card=>subtype(card,variable.type)).map(()=>[variable.color]);
   if(prof.powerMana)c.dynamicMana=Math.max(0,pw(c));
   if(rule)c.dynamicMana=field.filter(f=>matchesLandSource(f,rule.type)).length;
   if(prof.urzaMana)c.dynamicMana=prof.urzaMana.types.every(t=>field.some(f=>isLand(f)&&new RegExp('\\b'+t+'\\b').test(f.type_line||'')))?prof.urzaMana.n:1;
  }
for(const c of field||[])if(isLand(c)&&support(c).minLands)c.lowLands=nl<support(c).minLands;for(const c of field||[]){const k=isLand(c)&&support(c).cond;if(k)c.condOk=!!(k.fresh&&c.fresh)||field.some(o=>isLand(o)&&k.types.some(t=>new RegExp('\\b'+t+'\\b').test(String(o.type_line||''))));}}
 function matchesLandSource(c,type){
  return type==='basic Swamp'?isLand(c)&&/\bBasic\b/.test(c.type_line||'')&&/\bSwamp\b/.test(c.type_line||''):permIs(c,[type.toLowerCase()]);
 }
 function payment(player,cost,selected=null){
  const full=String(cost||''),symbols=/\{((?:[WUBRG]\/)?[WUBRG]\/P|2\/[WUBRG])\}/g;
  const matches=[...full.matchAll(symbols)];
  if(!matches.length)return manaPayment(player,cost,selected);
  let variants=[{cost:'',life:0}],end=0;
  for(const match of matches){
   const prefix=full.slice(end,match.index),symbol=match[1],phyrexian=symbol.endsWith('/P');
   variants=variants.flatMap(plan=>{
    const next=plan.cost+prefix,colored=phyrexian?symbol.slice(0,-2):symbol.slice(2);
    return [{cost:next+'{'+colored+'}',life:plan.life},
     {cost:next+(phyrexian?'':'{2}'),life:plan.life+(phyrexian?2:0)}];
   });
   end=match.index+match[0].length;
  }
  const suffix=full.slice(end);
  for(const plan of variants.sort((a,b)=>a.life-b.life)){
   if(plan.life>(player.life??0))continue;
   const used=manaPayment(player,plan.cost+suffix,selected);
   if(used){
    Object.defineProperties(used,{lifePaid:{value:plan.life},manaCost:{value:plan.cost+suffix}});
    return used;
   }
  }
  return null;
 }
 function waterbendCost(c,opts){
  const p=support(c);return p.waterbend&&(p.optCost!=='waterbend'||opts?.kicked)?p.waterbend:0;
 }
 function canWaterbend(c){return isCreature(c)||/\bArtifact\b/.test(sourceTypes(c).split('—')[0]);}
 function manaPayment(player,cost,selected=null){condCheck(player.field);
  if(String(cost).includes('{any-type}'))cost=cost.replace('{any-type}','').replace(/\{([WUBRGC](?:\/[WUBRG])?)\}/g,'{any-$1}');
  const fl=(player.field||[]).filter(c=>!c.tapped&&support(c).filter&&manaColors(c).length);if(!fl.length)return paymentBase(player,cost,selected);
  const tryWith=sub=>{const r=paymentBase(player,String(cost||'')+sub.map(c=>support(c).filter).join(''),selected,sub);return r&&sub.every(c=>r.includes(c.id))&&(!sub.length||r.some(id=>!sub.some(c=>c.id===id)))?r:null;};
  if(selected!==null)return Array.isArray(selected)?tryWith(fl.filter(c=>selected.includes(c.id))):null;
  for(let size=0;size<=Math.min(fl.length,3);size++){const pick=(from,k)=>k?from.flatMap((c,i)=>pick(from.slice(i+1),k-1).map(r=>[c,...r])):[[]];for(const sub of pick(fl,size)){const r=tryWith(sub);if(r)return r;}}
  return null;}
 function paymentBase(player,cost,selected=null,active=null){const sp=c=>c.__pool?{}:support(c),fbase=c=>c.__pool?null:support(c).filter&&!(active||[]).includes(c)?support(c).base||[]:null;
  if(selected!==null&&(!Array.isArray(selected)||new Set(selected).size!==selected.length||selected.some(id=>typeof id!=='string')))return null;
  const convoke=/\{convoke\}/.test(String(cost||'')),improvise=/\{improvise\}/.test(String(cost||''));cost=String(cost||'').replace('{convoke}','').replace('{improvise}','');
  const bend=Number(/\{waterbend:(\d+)\}/.exec(cost)?.[1]||0);
  cost=cost.replace(/\{waterbend:\d+\}/,'');
  let forId=null;cost=cost.replace(/\{for:([^}]*)\}/,(a,id)=>{forId=id;return '';});const forCard=forId?[...(player.hand||[]),...(player.commandZone||[]),...(player.exile||[]),...(player.graveyard||[]),...(player.library||[]).slice(0,1)].find(c=>c.id===forId):null;
  const okFor=c=>spendOk(c,forCard,forId!==null),only=c=>!c.__pool&&!!support(c).spendOnly&&!okFor(c);
  const art=c=>improvise&&/\bArtifact\b/.test(String(c.type_line||''));
  const available=player.field.filter(c=>!c.tapped&&(bend&&canWaterbend(c)||!(only(c)&&!(support(c).free||[]).length)&&(manaColors(c).length&&(fbase(c)===null||fbase(c).length)||convoke&&isCreature(c)||art(c))));const cols=new Map(available.map(c=>[c.id,fbase(c)?.length?fbase(c):manaColors(c).length&&fbase(c)===null?manaColors(c):convoke&&isCreature(c)?cardColors(c):[]]));for(const c of available)if(only(c))cols.set(c.id,cols.get(c.id).filter(k=>(support(c).free||[]).includes(k)));
  if(selected!==null&&selected.some(id=>!available.some(c=>c.id===id)))return null;
  // Floating mana is always spent first, whether the sources are picked by hand or not.
  const pool=(player.pool||[]).map(u=>({id:u.id,name:'Floating mana',type_line:'Mana',__pool:u.cols}));for(const u of pool)cols.set(u.id,u.__pool);
  const lands=[...pool,...(selected===null?available:selected.map(id=>available.find(c=>c.id===id)))].slice().sort((a,b)=>(b.__pool?1:0)-(a.__pool?1:0)||0).sort((a,b)=>(isCreature(a)?9:0)+cols.get(a.id).length-(isCreature(b)?9:0)-cols.get(b.id).length);
  let generic=0,spellGeneric=0;const colored=[];
  const symbols=[...String(cost||'').matchAll(/\{([^}]+)\}/g)].map(m=>m[1]);
  const filterSymbols=(active||[]).reduce((count,source)=>count+[...support(source).filter.matchAll(/\{[^}]+\}/g)].length,0);
  const castSymbolCount=symbols.length-filterSymbols;
  for(const [index,symbol] of symbols.entries()){
   const cast=index<castSymbolCount;
   if(/^\d+$/.test(symbol)){generic+=Number(symbol);if(cast)spellGeneric+=Number(symbol);}
   else if(/^(?:any-)?(?:[WUBRG](?:\/[WUBRG])?|C)$/.test(symbol))colored.push({symbol,cast});
   else return null;
  }
  colored.sort((a,b)=>a.symbol.length-b.symbol.length);
  // Each source gives units of mana (most give one; Sol Ring gives {C}{C}, a bounce land {W}{U}).
  const units=lands.flatMap(l=>{if(l.__pool)return [{id:l.id,cols:l.__pool,k:0,src:l}];const u=fbase(l)===null&&(!bend||!only(l))&&manaColors(l).length&&(l.dynamicUnits||support(l).units);return u?u.map((c,k)=>({id:l.id,cols:c,k,src:l})):Array.from({length:l.dynamicMana??1},(_,k)=>({id:l.id,cols:cols.get(l.id),k,src:l}));});
  if(colored.length+generic>units.length)return null;
  const waterOnly=u=>bend&&!u.src.__pool&&canWaterbend(u.src)&&!u.cols.length&&!(convoke&&isCreature(u.src)||art(u.src));
  // Colored symbols go to units that make them; with dual lands a choice can be undone when a later symbol runs out.
  // Only one unit of each color set is tried per symbol, so the search stays small.
  const used=new Set(),chosen=[],asg=[];
  const accepted=(u,symbol)=>symbol.startsWith('any-')&&(u.src.__pool||manaColors(u.src).length)?u.cols:
   u.cols.filter(k=>symbol.replace(/^any-/,'').split('/').includes(k));
  const fit=i=>{
   if(i===colored.length)return true;
   const tried=new Set();
   for(let j=0;j<units.length;j++){
    const u=units[j],profile=sp(u.src);
    const key=profile.oneColor?u.id:u.cols.join('')+
     (isCreature(u.src)&&!manaColors(u.src).length?'*':'')+(u.k?'+':'')+
     (profile.chargeMana?'|'+manaColorsRaw(u.src).join(''):'');
    if(used.has(j)||tried.has(key))continue;
    const options=accepted(u,colored[i].symbol);
    if(!options.length)continue;
    tried.add(key);
    const previous=profile.oneColor?chosen.find(k=>units[k].id===u.id):undefined;
    const assignments=profile.oneColor?(previous===undefined?options:options.filter(color=>color===asg[previous])):[null];
    used.add(j);chosen.push(j);
    for(const color of assignments){asg[j]=color;if(fit(i+1))return true;}
    delete asg[j];used.delete(j);chosen.pop();
   }
   return false;
  };
  if(!fit(0))return null;
  // Generic: first the rest of sources already tapped, then whole sources, smallest first.
  const tapped=new Set([...chosen.map(j=>units[j].id),...pool.map(u=>u.id)]),rest=units.map((u,j)=>j).filter(j=>!used.has(j)).sort((a,b)=>(tapped.has(units[b].id)?1:0)-(tapped.has(units[a].id)?1:0)||(sp(units[a].src).units?.length||1)-(sp(units[b].src).units?.length||1));
  const gen=[],water=new Set();
  const waterPay=j=>{
   gen.push(j);water.add(units[j].id);tapped.add(units[j].id);
  };
  for(const j of rest){
   if(gen.length>=generic)break;
   const u=units[j];
   if(water.has(u.id))continue;
   const spare=water.size<bend&&!tapped.has(u.id)&&!u.src.__pool&&canWaterbend(u.src);
   if(waterOnly(u)){if(spare)waterPay(j);continue;}
   if(spare&&(sacForMana(u.src)||support(u.src).lifeTap)&&!support(u.src).units&&u.k===0){
    waterPay(j);continue;
   }
   gen.push(j);tapped.add(u.id);
  }
  if(gen.length<generic)return null;
  const ids=[...new Set([...chosen,...gen].map(j=>units[j].id))];
  const chargeUses=[],manaDamageIds=new Set();
  for(const [i,j] of chosen.entries()){
   const {id,src}=units[j],damage=sp(src).damageMana,options=accepted(units[j],colored[i].symbol);
   if(damage&&options.every(color=>color===damage.color))manaDamageIds.add(id);
   if(sp(src).chargeMana&&!options.some(k=>manaColorsRaw(src).includes(k)))chargeUses.push(id);
  }
  for(const j of gen){
   if(water.has(units[j].id))continue;
   const {id,src,cols}=units[j],damage=sp(src).damageMana;
   if(damage&&cols.length&&cols.every(color=>color===damage.color))manaDamageIds.add(id);
   if(sp(src).chargeMana&&!manaColorsRaw(src).length)chargeUses.push(id);
  }
  if(chargeUses.length)Object.defineProperty(ids,'chargeUses',{value:chargeUses});
  if(manaDamageIds.size)Object.defineProperty(ids,'manaDamageIds',{value:manaDamageIds});
  if(selected!==null&&ids.filter(id=>!String(id).startsWith('pool-')).length!==lands.length-pool.length)return null;
  const manaUnits=[...chosen,...gen].filter(j=>!water.has(units[j].id)&&(units[j].src.__pool||manaColors(units[j].src).length));
  if(water.size)Object.defineProperty(ids,'waterbendIds',{value:water});
  const assignments=manaUnits.map(j=>{
   const u=units[j],i=chosen.indexOf(j),same=sp(u.src).oneColor?chosen.find(k=>units[k].id===u.id&&asg[k]):undefined;
   const options=same!==undefined?[asg[same]]:sp(u.src).oneColor?[u.cols[0]]:i>=0?accepted(u,colored[i].symbol):u.cols;
   const safe=options.filter(k=>k!==sp(u.src).damageMana?.color);
   return (safe.length?safe:options).filter(k=>ANY_COLOR.includes(k));
  });
  const colors=new Map();
  function useColor(index,seen){
   for(const color of assignments[index]){
    if(seen.has(color))continue;
    seen.add(color);
    if(!colors.has(color)||useColor(colors.get(color),seen)){colors.set(color,index);return true;}
   }
   return false;
  }
  for(let i=0;i<assignments.length&&colors.size<5;i++)useColor(i,new Set());
  const preference=forCard&&support(forCard).adamantColor;
  let adamant=false;
  if(preference){
   const options=manaUnits.map(j=>{
    const u=units[j],i=chosen.indexOf(j),same=sp(u.src).oneColor?chosen.find(k=>units[k].id===u.id&&asg[k]):undefined;
    const allowed=same!==undefined?[asg[same]]:i>=0?accepted(u,colored[i].symbol):u.cols;
    const safe=allowed.filter(k=>k!==sp(u.src).damageMana?.color);
    return safe.length?safe:allowed;
   });
   const qualifying=preference==='same'?ANY_COLOR:[preference];
   adamant=qualifying.some(color=>options.filter(unit=>unit.includes(color)).length>=3);
  }
  const assignedColors=new Map([...colors].map(([color,index])=>[index,color]));
  const castMana=new Set([...chosen.filter((_,index)=>colored[index].cast),...gen.slice(0,spellGeneric)]);
  const manaPaid={};
  for(const [index,unit] of manaUnits.entries())if(castMana.has(unit)){
   const color=assignedColors.get(index)||assignments[index][0]||'C';
   manaPaid[color]=(manaPaid[color]||0)+1;
  }
  Object.defineProperties(ids,{manaSpent:{value:manaUnits.length},colorsSpent:{value:colors.size},manaPaid:{value:manaPaid},adamant:{value:adamant}});
  return ids;
 }
 // Leaving the battlefield: tokens cease to exist; cards go to their owner's zone as new objects.
 const permanentCard=c=>!c.token&&/\b(?:Artifact|Battle|Creature|Enchantment|Land|Planeswalker)\b/.test(String(c.type_line||'').split(' // ')[0]);
 function shuffleInstead(s,x,c){
  const owner=s.players[c.owner]||x;
  owner.library=shuffled([...owner.library,c],()=>shuffleRandom(s));
  log(s,c.name+' is revealed and shuffled into its owner’s library.');
 }
 function removeFromGraveyard(s,x,cards=x.graveyard){
  const selected=new Set(cards),removed=x.graveyard.filter(c=>selected.has(c));
  if(!removed.length)return removed;
  x.graveLeftTurn=s.turn;
  x.graveyard.splice(0,x.graveyard.length,...x.graveyard.filter(c=>!selected.has(c)));
  const p=s.players.indexOf(x);
  if(p<0||x.eliminated)return removed;
  for(const {f,h} of hooksOf(x,'graveDeparture')){
   if(h.ownTurn&&s.active!==p)continue;
   const count=removed.filter(c=>cardMatchesSpec(c,h.spec)).length;
   for(let i=0;i<(h.batch?Number(count>0):count);i++)
    (s.tapTriggers||=[]).push({p,source:f,r:bindEvent(h.r,null,h.batch?count:1,null)});
  }
  return removed;
 }
 function placeInGraveyard(s,x,cards){
  const grave=[];
  for(const c of cards){
   delete c.cipherHost;delete c.copyExileOccurrence;delete c.linkedExile;delete c.blinkExile;delete c.craftMark;delete c.airbent;delete c.exilePermission;delete c.graveCastTurn;delete c.discardTurn;delete c.flashbackTurn;delete c.colorChanges;
   if(support(c).shuffleInstead)shuffleInstead(s,x,c);
   else if(x.graveExileTurn===s.turn){x.exile.push(c);log(s,c.name+' is exiled.');}
   else{
    c.graveEntry=(s.graveEntry=(s.graveEntry||0)+1);
    grave.push(c);
   }
  }
  const n=grave.filter(permanentCard).length;
  if(n){x.descendedCount=x.descendedTurn===s.turn?(x.descendedCount||0)+n:n;x.descendedTurn=s.turn;}
  if(grave.length){
   const cards=grave.map(c=>({type_line:c.card_faces?.[0]?.type_line||c.type_line,cmc:c.cmc,colors:colorsOf(c),mana_cost:costOf(c)}));
   x.graveArrivals={turn:s.turn,cards:[...(x.graveArrivals?.turn===s.turn?x.graveArrivals.cards:[]),...cards]};
  }
  x.graveyard.push(...grave);
 }
 function withDepartingCounters(r,counters){
  return r.effects.some(e=>e.t==='transferCounters')?{...r,effects:r.effects.map(e=>e.t==='transferCounters'?{...e,counters}:e)}:r;
 }
 function leaveField(s,c,zone,keepExiled=false){
  if(isOn(s,c))(s.lastFieldStats||={})[fieldOccurrence(c.id,c.entrySerial)]={power:pw(c),toughness:tg(c),counters:{...c.counters}};
 const wasCre=isCreature(c),leave=support(c).onLeave||support(c).arriveAndLeave,exileIfDies=c.exileIfDies,lastCounters={...c.counters};
  const controller=s.players.findIndex(x=>x.field.includes(c)),profile=support(c),earthbends=c.earthbends||[];
  delete c.earthbends;
  const observers=controller<0?[]:hooksOf(s.players[controller],'typedDeath').filter(({f,h})=>f===c&&h.self|| (f!==c||h.selfTyped)&&h.types.some(t=>permIs(c,[t]))&&(!h.subtype||subtype(c,h.subtype)));
  const deathWatch=controller<0?[]:s.players.flatMap((x,p)=>x.eliminated?[]:hooksOf(x,'permanentDeath')
   .filter(({f,h})=>(h.spec.owner!=='own'||p===controller)&&(h.spec.owner!=='opp'||p!==controller)&&
    (!h.spec.other||f!==c)&&matchesPermanent(s,c,h.spec)).map(({f,h})=>({p,f,r:h.r})));
  const departureWatch=controller<0?[]:s.players.flatMap((x,p)=>x.eliminated?[]:hooksOf(x,'filteredDeparture')
   .filter(({f,h})=>(h.spec.owner!=='own'||p===controller)&&(h.spec.owner!=='opp'||p!==controller)&&
    (!h.spec.other||f!==c)&&(!h.counter||Object.values(lastCounters).some(n=>n>0))&&matchesPermanent(s,c,h.spec))
   .map(({f,h})=>({p,f,h})));
  const deathCopy=!c.token&&profile.deathCopy?copyValues(c):null;
  const inheritedDeath=backupTriggers(c,'dies'),blitzed=c.blitzed,deathTriggers=c.trackDeath||[];delete c.blitzed;delete c.trackDeath;
 const lastPower=observers.some(({h})=>h.gainBy==='power')?pw(c):0;
  const lastToughness=observers.some(({h})=>h.gainBy==='toughness')?tg(c):0;
  const modular=profile.modular!=null?c.counters?.['+1/+1']||0:0;
  if(c.unearthed)zone='exile';
  delete c.unearthed;delete c.goaded;delete c.cantBlockUntil;delete c.encoreAttack;delete c.blinkExile;delete c.reanimatedHaste;delete c.blockedTurn;delete c.riotHaste;delete c.devoured;delete c.suspected;delete c.roleBase;delete c.fieldBase;delete c.fieldBaseKw;delete c.baseEffectStamp;delete c.cdaBase;delete c.saddledTurn;delete c.saddleRiders;delete c.endDeparture;
  delete c.controlUntil;delete c.controlPermanent;delete c.controlBase;delete c.controlHost;delete c.controlStamp;
  const damageSources=c.damageSources?.turn===s.turn?c.damageSources.cards:[];delete c.damageSources;delete c.damagedTurn;delete c.switched;delete c.turnBase;delete c.tempSubtypes;delete c.phantomDamageEvent;delete c.amassTypes;delete c.dashHaste;delete c.suspendHaste;
  delete c.echoSettledBy;delete c.timeSeen;delete c.detained;
  delete c.preventDamage;delete c.exileIfDies;delete c.wasKicked;delete c.kickGranted;
  delete c.escaped;
  delete c.backupGrants;delete c.attachmentGrants;delete c.attachedAllTypes;delete c.untapLocks;delete c.tappedOnTurn;delete c.onceTapRules;delete c.walkerGrants;delete c.onceAb;delete c.triggeredOnce;delete c.arrivalGroup;
  for(const item of s.stack)for(const effect of item.card.abilityProfile?.effects||[])
   if(effect.t==='stationCounters'&&effect.worker===c.id&&effect.workerEntry===c.entrySerial||
    effect.t==='mentor'&&item.card.source===c.id&&effect.entry===c.entrySerial)effect.lki=pw(c);
   else if(effect.t==='attachedEffect'&&item.card.source===c.id&&effect.entry===c.entrySerial)effect.last=attachment(s,c);
  if(controller>=0)releaseHeld(s,c);if(zone==='graveyard'){if(profile.shuffleInstead)zone='shuffle-library';else if(profile.exileInstead||exileIfDies||wasCre&&s.players.some((x,p)=>p!==controller&&!x.eliminated&&x.exileOpponentDeathsTurn===s.turn)||c.counters?.finality>0||s.players[c.owner??controller]?.graveExileTurn===s.turn)zone='exile';}if(isCreature(c)&&zone==='graveyard'){const x=s.players[controller];if(x)x.creaturesDied=x.creaturesDied?.turn===s.turn?{turn:s.turn,n:x.creaturesDied.n+1}:{turn:s.turn,n:1};s.diedThisTurn=true;s.diedCount=s.diedCount?.turn===s.turn?{turn:s.turn,n:s.diedCount.n+1}:{turn:s.turn,n:1};}const x=s.players.find(x=>x.field.includes(c));if(!x)return;delete c.warpPending;delete c.timedBoosts;delete c.attachedSubtypes;delete c.monstrous;delete c.animation;delete c.powerUps;delete c.exhaustUsed;delete c.classLevel;delete c.caseSolved;delete c.roomDoors;delete c.topUses;delete c.freeCastUsedTurn;delete c.attackedTurn;delete c.crimeTriggerTurn;x.leftTurn=s.turn;if(!isLand(c))s.nonlandLeftTurn=s.turn;x.field.splice(x.field.indexOf(c),1);s.attackers=s.attackers.filter(id=>id!==c.id);const dies=zone==='graveyard'&&support(c).dies,ctl=s.players.indexOf(x);const back=zone==='graveyard'&&!c.token&&isCreature(c)?(has(c,'undying')&&!(c.counters?.['+1/+1']>0)?'+1/+1':has(c,'persist')&&!(c.counters?.['-1/-1']>0)?'-1/-1':null):null;delete c.impendingCast;delete c.devotionInactive;resetPrototype(c);revealDeparture(s,c);if(!c.token){Object.assign(c,{damage:0,boost:0,tboost:0,tempKw:[],deathtouched:false,tapped:false,counters:{},sp:0,sq:0,skw:[],attachedTo:null,xPaid:0,face:0,crewed:false,renowned:false,chosenType:null,isChosen:false,chosenColor:null,notCreature:false,prepared:false});const toCmd=c.isCommander&&!keepExiled&&['graveyard','exile','library','shuffle-library'].includes(zone);const owner=s.players[c.owner??ctl];if(!toCmd&&zone==='shuffle-library')shuffleInstead(s,owner,c);else if(!toCmd&&zone==='graveyard')placeInGraveyard(s,owner,[c]);else owner[toCmd?'commandZone':zone].push(c);if(toCmd)log(s,c.name+' returns to the command zone.');}if(back){const o=s.players[c.owner??ctl],i=o.graveyard.indexOf(c);if(i>=0){removeFromGraveyard(s,o,[c]);c.counters={[back]:1};c.sick=true;o.field.push(c);log(s,c.name+' returns with a '+back+' counter ('+(back==='+1/+1'?'undying':'persist')+').');entered(s,s.players.indexOf(o),c);}}
  if(leave)queueRulesTrigger(s,ctl,c,withDepartingCounters(leave,lastCounters));
  if(zone==='graveyard'&&wasCre){
   temporaryEvent(s,ctl,'death',c);
   for(const d of deathTriggers)if(d.turn===s.turn&&!s.players[d.p].eliminated)queueRulesTrigger(s,d.p,d.source,d.reward);
  }
  if(earthbends.length&&!c.token&&(zone==='exile'||zone==='graveyard')){
   const owner=c.owner??ctl;
   if(s.players[owner][zone].includes(c)){
    const serial=s.earthbendSerial=(s.earthbendSerial||0)+1;
    c.earthbendExit=serial;
    for(const {p,source} of earthbends)if(!s.players[p].eliminated)
     queueRulesTrigger(s,p,source,{text:'Return the earthbent land tapped.',effects:[{t:'earthbendReturn',id:c.id,owner,zone,serial}]});
   }
  }
  if(zone==='graveyard'&&blitzed)queueRulesTrigger(s,ctl,c,{text:'Blitz — draw a card.',effects:[{t:'draw',n:1}]});
  if(zone==='graveyard')for(const r of inheritedDeath)queueRulesTrigger(s,ctl,c,withDepartingCounters(r,lastCounters));
  if(profile.linkedArrival)queueRulesTrigger(s,ctl,c,{text:'Return the exiled card.',effects:[{t:'linkedReturn',entry:c.entrySerial}]});
  if(profile.ageDeparture&&(!profile.ageDeparture.dies||zone==='graveyard')){
   const {text,effects}=profile.ageDeparture;
   queueRulesTrigger(s,ctl,c,{text,effects:effects.map(({perAge,...e})=>({...e,n:(lastCounters.age||0)*perAge}))});
  }
  if(zone==='graveyard'&&wasCre)for(const [seat,x] of s.players.entries())
   if(!x.eliminated&&x.deathLife?.turn===s.turn)for(const source of x.deathLife.sources)
    queueRulesTrigger(s,seat,source,{text:'A creature died. You gain 1 life.',effects:[{t:'gain',n:1}]});
  if(zone==='graveyard')for(const {on,r} of profile.modalHooks||[])if(on==='dies')trigger(s,ctl,c,r);
  if(zone==='graveyard'&&deathCopy)queueRulesTrigger(s,ctl,c,{...profile.deathCopy,effects:profile.deathCopy.effects.map(e=>({...e,copy:deathCopy}))});
  if(zone==='graveyard'&&profile.conditionalDeath&&meetsCondition(s,ctl,c,profile.conditionalDeath.cond))
   queueRulesTrigger(s,ctl,c,profile.conditionalDeath);
  for(const {p,f,h} of departureWatch)if(h.leave||zone==='graveyard'){
   const counters=Object.values(lastCounters).reduce((sum,n)=>sum+n,0);
   const r=h.counter?bindEvent(h.r,c,counters,null):h.r;
   queueOnceTrigger(s,p,f,r);
  }
  if(zone==='graveyard')for(const {p,f,r} of deathWatch)queueRulesTrigger(s,p,f,r);
  if(zone==='graveyard'&&profile.modular!=null)(s.tapTriggers||=[]).push({p:ctl,source:{id:c.id,name:c.name},r:{text:'Modular',target:permanentTarget('artifact creature'),optional:true,effects:[{t:'counters',n:modular}]}});
  if(zone==='graveyard'&&wasCre)for(const hit of damageSources){
   const source=onField(s,hit.id),n=source&&support(source).damageKill;
   if(n&&source.entrySerial===hit.entry)queueRulesTrigger(s,s.players.findIndex(x=>x.field.includes(source)),source,
    {text:'Put +1/+1 counters on '+source.name+'.',effects:[{t:'counters',self:true,entry:hit.entry,n}]});
  }
  {const grant=c.deathReturnGrant;c.deathReturnGrant=null;
   if(zone==='graveyard'&&wasCre&&!c.token&&grant?.turn===s.turn&&grant.entry===c.entrySerial)
    queueRulesTrigger(s,ctl,c,{text:'Return '+c.name+' to the battlefield.',effects:[{t:'grantedReturn',id:c.id,owner:c.owner??ctl,tapped:grant.tapped,counter:grant.counter}]});}
  if(zone==='graveyard'&&!c.token&&profile.deathReturn)queueRulesTrigger(s,ctl,c,{text:'Return this card to its owner’s hand.',effects:[{t:'deathReturn',owner:c.owner??ctl,entry:c.entrySerial}]});
  if(zone==='graveyard'&&profile.arriveAndDie)queueRulesTrigger(s,ctl,c,profile.arriveAndDie);
  const soulshift=zone==='graveyard'&&wasCre?profile.soulshift:null;
  if(soulshift!=null)queueRulesTrigger(s,ctl,c,{text:'Soulshift '+soulshift,target:'gy-own-spirit:mv<='+soulshift,optional:true,effects:[{t:'regrow'}]});
  if(zone==='graveyard')for(const {f,h} of observers){
   const r=h.gainBy?{...h.r,effects:[{t:'gain',n:Math.max(0,h.gainBy==='power'?lastPower:lastToughness)}]}:h.r;
   queueRulesTrigger(s,ctl,f,r);
  }
  if(zone==='graveyard'&&wasCre)for(const [seat,player] of s.players.entries())if(!player.eliminated)for(const a of player.field)
   if(a.attachedTo===c.id)for(const r of support(a).attachmentDeaths||[])
    queueRulesTrigger(s,seat,a,{...r,effects:r.effects.map(e=>e.t==='recoverEnchanted'?{...e,card:c.id,graveEntry:c.graveEntry}:e)});
  if(zone==='graveyard'&&wasCre&&!s.result)s.players.forEach((y,j)=>{for(const a of y.field.slice())if(a.attachedTo===c.id&&support(a).eqDies){log(s,a.name+' triggers ('+c.name+' died).');apply(s,j,a,support(a).eqDies,null);}});
  if(dies?.length){log(s,c.name+' dies: its ability triggers.');
   if(dies.some(e=>e.t==='borrowTop'))queueRulesTrigger(s,ctl,c,{text:'When CARDNAME dies.',effects:dies});
   else apply(s,ctl,{...c,counters:lastCounters},dies,null);}
  if(zone==='graveyard'&&wasCre&&!s.result)s.players.forEach((y,j)=>{if(y.eliminated)return;for(const f of [...y.field,...(j===ctl&&!y.field.includes(c)?[c]:[])])for(const h of (f===c?profile:support(f)).hooks||[]){if(h.on!=='dies'||h.who==='ally'&&j!==ctl||h.nontoken&&c.token)continue;if(f===c?!h.self:false)continue;if(f!==c&&!y.field.includes(f))continue;log(s,f.name+' triggers ('+c.name+' died).');if(h.r.target)trigger(s,j,f,h.r);else apply(s,j,f,h.r.effects,null);}});const dT=zone==='graveyard'&&profile.diesT;if(dT){log(s,c.name+' dies: its ability triggers.');trigger(s,ctl,c,withDepartingCounters(dT,lastCounters));}
  // ENDURING ("It's an enchantment"): back on the battlefield, no longer a creature.
  if(zone==='graveyard'&&wasCre&&!c.token&&profile.enduring){const o=s.players[c.owner??ctl],i=o.graveyard.indexOf(c);if(i>=0){removeFromGraveyard(s,o,[c]);c.notCreature=true;c.sick=true;o.field.push(c);log(s,c.name+' returns to the battlefield as an enchantment.');entered(s,s.players.indexOf(o),c);}}}
 function regenerates(s,c){if(c.regen!==s.turn)return false;c.regen=0;tapPermanent(s,s.players.findIndex(x=>x.field.includes(c)),c);c.damage=0;c.deathtouched=false;s.attackers=s.attackers.filter(id=>id!==c.id);log(s,c.name+' regenerates.');return true;}
 function lifeWatch(s){if(!s.lifeSeen){s.lifeSeen=s.players.map(x=>x.life);return;}for(let k=0;k<20;k++){const lost=s.players.map((x,i)=>Math.max(0,(s.lifeSeen[i]??x.life)-x.life));s.lifeSeen=s.players.map(x=>x.life);if(!lost.some(Boolean))return;let any=false;s.players.forEach((y,j)=>{if(y.eliminated)return;for(const {f} of hooksOf(y,'oppLose')){const n=lost.reduce((t,v,i)=>t+(i!==j?v:0),0);if(n>0){any=true;log(s,f.name+': '+(j?who(s,j)+' gains ':'you gain ')+n+' life.');gainLife(s,j,n);}}});if(!any)return;}}
 function loseLife(s,x,n){
  const active=s.players[s.active];
  if(n>0&&active!==x)n*=2**hooksOf(active,'opponentLifeDouble').length;
  x.life-=n;
  const firstLoss=x.lifeLostTurn!==s.turn;
  if(n>0)x.lifeLostTurn=s.turn;
  const seat=s.players.indexOf(x);
  if(n>0)playerEvent(s,'lose',seat,n);
  if(n>0)for(const {f,h} of hooksOf(x,'youLose'))if(!h.first||firstLoss)(s.tapTriggers||=[]).push({p:seat,source:f,r:h.r});
  if(n>0&&x!==active&&active?.speed>0&&active.speed<4&&active.speedTurn!==s.turn){
   active.speedTurn=s.turn;active.speedTrigger=true;
  }
 }
 function syncSpeed(x){
  for(const c of [...x.field,...x.graveyard])if(support(c).speedCard)c.controllerSpeed=x.speed||0;
 }
 function startEngines(s,p,c){
  const x=s.players[p];
  if(!support(c).speedCard)return;
  if(!x.speed&&support(c).startEngines){x.speed=1;log(s,c.name+' starts the engines.');}
  c.controllerSpeed=x.speed||0;
 }
 function removeOlderRoles(s){
  for(const x of s.players){
   const newest=new Map();
   for(const aura of x.field.slice().reverse())if(aura.role&&aura.attachedTo){
    if(!newest.has(aura.attachedTo))newest.set(aura.attachedTo,aura);
    else{
     const newer=newest.get(aura.attachedTo),remove=(aura.roleStamp||0)>(newer.roleStamp||0)?newer:aura;
     if(remove===newer)newest.set(aura.attachedTo,aura);
     leaveField(s,remove,'graveyard');log(s,remove.name+' is replaced by a more recent Role.');
    }
   }
  }
 }
 function phaseOutCards(s,cards,defer=false){
  if(!cards.length)return [];
  const ids=new Set(cards.map(c=>c.id)),events=[];
  const field=s.players.flatMap((x,p)=>x.field.map(c=>({c,p})));
  const byId=new Map(field.map(row=>[row.c.id,row]));
  const attachments=new Map();
  for(const row of field)if(row.c.attachedTo){
   if(!attachments.has(row.c.attachedTo))attachments.set(row.c.attachedTo,[]);
   attachments.get(row.c.attachedTo).push(row.c);
  }
  for(const seed of cards){
   if(ids.has(seed.attachedTo)||!byId.has(seed.id))continue;
   const returnSeat=byId.get(seed.id).p,group=[seed];
   for(const c of group){
    const row=byId.get(c.id);if(!row)continue;
    byId.delete(c.id);group.push(...(attachments.get(c.id)||[]));
    const x=s.players[row.p],profile=support(c);
    x.field.splice(x.field.indexOf(c),1);
    c.phaseReturnSeat=returnSeat;(x.phased||=[]).push(c);
    endControlledPermissions(s,c);
    s.attackers=s.attackers.filter(id=>id!==c.id);
    if(Object.values(s.blocks||{}).some(ids=>ids.includes(c.id)))s.removedBlockers=[...(s.removedBlockers||[]),c.id];
    log(s,c.name+' phases out.');
    if(profile.onPhaseOut)events.push({p:row.p,c,r:profile.onPhaseOut});
   }
  }
  if(!defer)for(const e of events)queueRulesTrigger(s,e.p,e.c,e.r);
  return events;
 }
 function phaseAtUntap(s){
  const arrivals=s.players.flatMap((x,p)=>(x.phased||[]).filter(c=>c.phaseReturnSeat===s.active).map(c=>({c,p})));
  const departures=s.players[s.active].field.filter(c=>support(c).phasing);
  if(!departures.length&&!arrivals.length)return {arrivals,departures:[]};
  const outgoing=phaseOutCards(s,departures,true);
  for(const {c,p} of arrivals){
   const x=s.players[p];x.phased.splice(x.phased.indexOf(c),1);delete c.phaseReturnSeat;x.field.push(c);
   log(s,c.name+' phases in.');
  }
  reconcileControl(s);statics(s);
  return {arrivals,departures:outgoing};
 }
 function reconcileControl(s){
  const live=s.players.flatMap((x,p)=>x.field.map(c=>({p,c}))),auraEffects=new Map();
  for(const {p,c} of live){
   if(s.players[p].eliminated||!c.attachedTo||!support(c).controlsAttached)continue;
   if(c.controlHost!==c.attachedTo){c.controlHost=c.attachedTo;c.controlStamp=(s.controlSerial=(s.controlSerial||0)+1);}
   const effects=auraEffects.get(c.attachedTo)||[];
   effects.push({player:p,stamp:c.controlStamp});auraEffects.set(c.attachedTo,effects);
  }
  for(const {p,c} of live){
   const effects=auraEffects.get(c.id)||[];
   if(c.controlUntil?.turn===s.turn&&!s.players[c.controlUntil.player]?.eliminated)effects.push(c.controlUntil);
   if(c.controlPermanent&&!s.players[c.controlPermanent.player]?.eliminated)effects.push(c.controlPermanent);
   const latest=effects.reduce((best,e)=>!best||e.stamp>best.stamp?e:best,null);
   if(latest&&c.controlBase==null)c.controlBase=p;
   const next=latest?.player??c.controlBase??p;
   if(!latest)delete c.controlBase;
   if(next===p||s.players[next].eliminated)continue;
   const from=s.players[p].field;
   from.splice(from.indexOf(c),1);s.players[next].field.push(c);
   endControlledPermissions(s,c);
   c.sick=true;s.attackers=s.attackers.filter(id=>id!==c.id);
   if(Object.values(s.blocks||{}).some(ids=>ids.includes(c.id)))s.removedBlockers=[...(s.removedBlockers||[]),c.id];
   log(s,who(s,next)+' takes control of '+c.name+'.');
  }
 }
 function legendGroups(s){
  const groups=[];
  for(let k=0;k<s.players.length;k++){
   const p=(s.active+k)%s.players.length,x=s.players[p];
   if(x.eliminated)continue;
   const exceptions=x.field.map(c=>support(c).legendException);
   if(exceptions.includes('permanents'))continue;
   const byName=new Map();
   for(const c of x.field){
    if(c.faceDown||!/\bLegendary\b/.test(sourceTypes(c).split('—')[0])||c.token&&exceptions.includes('tokens'))continue;
    const name=c.card_faces?.[c.face||0]?.name||c.name;
    if(!byName.has(name))byName.set(name,[]);
    byName.get(name).push(c.id);
   }
   for(const [name,ids] of byName)if(ids.length>1)groups.push({p,name,ids});
  }
  return groups;
 }
 function chooseLegends(s,groups,removed=[]){
  for(const [i,{p,name,ids}] of groups.entries()){
   if(s.mode==='bot'&&p===1){
    const cards=ids.map(id=>onField(s,id)).sort((a,b)=>(b.counters?.loyalty||0)-(a.counters?.loyalty||0)||pw(b)+tg(b)-pw(a)-tg(a));
    removed.push(...cards.slice(1).map(c=>c.id));
   }else{
    s.pending={kind:'look',mode:'legendKeep',controller:p,name,ids,remaining:groups.slice(i+1),removed};
    return true;
   }
  }
  for(const id of removed){
   const card=onField(s,id);
   if(card){leaveField(s,card,'graveyard');log(s,card.name+' goes to the graveyard under the legend rule.');}
  }
  return false;
 }
 function check(s){
  if(s.result?.reason==='Alternative win condition')return;
  for(const [p,x] of s.players.entries())if(!x.eliminated)for(const {f,h} of hooksOf(x,'counterThresholdExile')){
   if(!(f.counters?.[h.key]>=h.n)||s.stack.some(item=>item.card.sourceOccurrence===fieldOccurrence(f.id,f.entrySerial)&&
    item.card.abilityProfile?.effects.some(e=>e.t==='counterThresholdExile')))continue;
   queueRulesTrigger(s,p,f,{text:h.text,effects:[{t:'counterThresholdExile',entry:f.entrySerial,life:h.life}]});
  }
  processHeldAuras(s);
  const damage=s.damageTriggers||[];s.damageTriggers=[];
  flushTapTriggers(s);lifeWatch(s);
  for(const {p,source,kind,n,rule,subject,seat} of damage)if(!s.players[p].eliminated)
   queueRulesTrigger(s,p,source,rule?bindEvent(rule,subject,n,seat):kind==='gain'?{text:'Gain '+n+' life.',effects:[{t:'gain',n}]}:
    {text:'Target opponent loses '+n+' life.',target:'opponent',effects:[{t:'drain',who:'target',n}]});
  for(const it of s.stack)for(const e of it.card.abilityProfile?.effects||[])
   if(e.t==='ninjutsu'&&!s.players[it.controller][e.zone].some(c=>c.id===it.card.source&&c.ninjutsuMark===e.mark))e.mark=null;
  const active=s.players[s.active];
  if(active?.speedTrigger){
   active.speedTrigger=false;
   queueRulesTrigger(s,s.active,{id:'speed-'+s.active,name:'Speed'},{text:'Increase your speed.',effects:[{t:'speedUp'}]});
  }
  processHeldAuras(s);
  while(!s.pending&&s.castContinuations?.length){const L=s.castContinuations.shift();apply(s,L.p,L.source,L.rest,L.target);}
  if(!s.pending&&s.trigQueue?.length)flushTriggers(s);
  for(const [p,x] of s.players.entries())for(const c of x.field){
   if(support(c).vanishing==null)continue;
   if(c.timeSeen&&!(c.counters?.time>0))queueRulesTrigger(s,p,c,{text:'Vanishing — sacrifice this permanent.',
    effects:[{t:'depart',zone:'graveyard',entry:c.entrySerial}]});
   c.timeSeen=!!(c.counters?.time>0);
  }
  for(let k=0;k<6;k++){for(const x of s.players)for(const a of x.field.slice()){const h=a.attachedTo&&attachmentHost(s,a.attachedTo);if((a.attachedTo||a.role)&&!(h&&canAttachAura(s,s.players.indexOf(x),a,h))){if(support(a).kind==='aura'||support(a).as==='permanent'&&/\bAura\b/.test(a.type_line||'')){const gone=support(a).exileInstead?' is exiled.':' goes to the graveyard.';leaveField(s,a,'graveyard');log(s,a.name+gone);}else a.attachedTo=null;}}
   for(const x of s.players)for(const c of x.field.slice()){const sg=support(c).saga;if(sg&&(c.counters?.lore||0)>=sg.last&&!s.stack.some(i=>i.card.source===c.id)&&s.pending?.ability?.source!==c.id){sacrificePermanent(s,c);log(s,c.name+' is sacrificed (final chapter).');}}
   for(const x of s.players)for(const c of x.field.slice())if(isWalker(c)&&(c.counters?.loyalty||0)<=0&&!(s.pending?.choice?.t==='empowerJace'&&s.pending.ids.includes(c.id))){leaveField(s,c,'graveyard');log(s,c.name+' has no loyalty left and goes to the graveyard.');}
   reconcileControl(s);removeOlderRoles(s);statics(s);let died=false;
   if(!s.pending){
    const legends=legendGroups(s);
    if(legends.length){
     if(chooseLegends(s,legends))return;
     died=true;
    }
   }
   for(const x of s.players)for(const c of x.field.slice()){if(!isCreature(c)||!c.token&&!c.animation&&!support(c).caseCreature&&!support(c).cda?.q&&!/^-?\d+$/.test(String(c.toughness??c.card_faces?.[c.face||0]?.toughness)))continue;const t=tg(c);if(t<=0||!has(c,'indestructible')&&(c.damage>=t||c.deathtouched&&c.damage>0)&&!regenerates(s,c)){const ex=c.exileIfDies;leaveField(s,c,ex?'exile':'graveyard');log(s,c.name+(ex?' is exiled.':' dies.'));died=true;}}
   let countersRemoved=false;
   for(const x of s.players)for(const c of x.field){
    const counters=c.counters,paired=Math.min(counters?.['+1/+1']||0,counters?.['-1/-1']||0);
    if(paired){counters['+1/+1']-=paired;counters['-1/-1']-=paired;countersRemoved=true;}
   }
   if(!died&&!countersRemoved)break;}
  for(const [p,x] of s.players.entries())for(const c of x.field){
   const land=support(c).requiresLand;
   if(!land||x.field.some(f=>isLand(f)&&matchesLandSource(f,land)))continue;
   if(s.stack.some(it=>it.card.source===c.id&&it.card.abilityProfile?.effects.some(e=>e.landDependency&&e.entry===c.entrySerial)))continue;
   const plural=land==='Plains'?land:land+'s';
   queueRulesTrigger(s,p,c,{text:'When you control no '+plural+', sacrifice '+c.name+'.',
    effects:[{t:'depart',zone:'graveyard',entry:c.entrySerial,landDependency:true}]});
  }
  processHeldAuras(s);
  flushTapTriggers(s);
  const cmdOut=p=>Object.values(p.commanderDamage||{}).some(n=>n>=21),out=p=>p.life<=0||(p.poison||0)>=10||cmdOut(p);
  if(s.players.length>2){for(let i=0;i<s.players.length&&!s.result;i++){const x=s.players[i];if(x.eliminated||!out(x))continue;const act=s.active===i;eliminate(s,i,x.life<=0?'Life reached zero':cmdOut(x)?'21 commander damage':'Ten poison counters');log(s,'Seat '+(i+1)+' loses the game.');if(s.blockQueue)s.blockQueue=s.blockQueue.filter(j=>j!==i);if(act&&!s.result&&s.phase!=='opening'){s.active=i;nextTurn(s);}}if(!s.result&&s.players[s.priority]?.eliminated){s.priority=nextPlayer(s,s.priority);s.passes=0;}return;}
  if(s.players.every(out))s.result={winner:null,reason:'Both players lost at once'};else for(let i=0;i<2;i++)if(out(s.players[i]))s.result={winner:1-i,reason:s.players[i].life<=0?'Life reached zero':cmdOut(s.players[i])?'21 commander damage':'Ten poison counters'};
 }
 const subtype=(c,t)=>c.attachedAllTypes||c.caseSolved&&support(c).caseCreature?.type===t||(c.tempSubtypes||[]).includes(t)||(c.attachedSubtypes||[]).includes(t)||(c.animation?.replaceType?c.animation.type===t:c.animation?.all||c.animation?.type===t||(c.amassTypes||[]).includes(t)||has(c,'changeling')||c.isChosen&&c.chosenType===t||new RegExp('\\b'+t+'\\b').test(String(c.type_line||'').split(' // ')[0].split('—')[1]||''));
 // Lords and anthems, recomputed whenever the battlefield is checked: sp/sq/skw on each creature.
 function simpleCountSpec(t){let m;const types=w=>{const k=String(w).toLowerCase().replace(/\bcards?\b/,'').trim();if(!k)return {types:[],any:false};
   const any=/ and | or /.test(k);const parts=k.split(/ and | or |, | /).filter(Boolean).map(x=>x.replace(/ies$/,'y').replace(/(?<=[a-z]{3})s$/,''));
   if(parts.some(x=>!/^(creature|land|artifact|enchantment|instant|sorcery|planeswalker|plains|island|swamp|mountain|forest)$/.test(x)))return null;return {types:parts,any};};
  if(/^colorless creatures you control$/.test(t))return {zone:'field',types:['creature'],colorless:true};
  if(m=/^(white|blue|black|red|green) permanents you control$/.exec(t))return {zone:'field',color:COLOR_OF[m[1]],types:[]};
  if(m=/^other (creature|land|artifact|enchantment) cards in your graveyard$/.exec(t))return {zone:'graveyard',other:true,types:[m[1]]};
  if(m=/^(.+?) you control$/.exec(t)){const r=types(m[1]);return r&&r.types.length?{zone:'field',...r}:null;}
  if(m=/^(.*?)cards? in your graveyard$/.exec(t)){const r=types(m[1]);return r&&{zone:'graveyard',...r};}
  if(/^cards in your opponents['’] graveyards$/.test(t))return {zone:'oppgy',types:[],any:false};
  if(/^cards in your hand$/.test(t))return {zone:'hand',types:[],any:false};return null;}
 function affinityCount(noun){
  const types=noun==='outlaws'?'Assassin creature or Mercenary creature or Pirate creature or Rogue creature or Warlock creature':null;
  if(types)return {measure:'permanent-count',spec:JSON.parse(permanentTarget(types).slice(12)),scope:'you control'};
  return countSpec(noun+' you control');
 }
 function countSpec(text){
  const known=simpleCountSpec(text);
  if(known)return known;
  const t=String(text).trim();
  if(/^basic land types among lands you control$/i.test(t))return {measure:'domain'};
  if(/^experience counters you have$/i.test(t))return {measure:'player-counter',key:'experience'};
  if(/^(?:the amount of )?\{E\} you have$/i.test(t))return {measure:'player-counter',key:'energy'};
  if(/^noncreature,? nonland cards in your graveyard$/i.test(t))return {measure:'grave-card-spec',spec:cardSpec('noncreature nonland cards')};
  if(/^instant and sorcery cards in your graveyard$/i.test(t))return {zone:'graveyard',types:['instant','sorcery'],any:true};
  const totalMV=/^(?:the )?total mana value (?:of|among) (other )?(permanents|creatures|artifacts) you control$/i.exec(t);
  if(totalMV)return {measure:'total-mv',other:!!totalMV[1],type:totalMV[2].toLowerCase().slice(0,-1)};
  if(/^colors among permanents you control$/i.test(t))return {measure:'permanentColors'};
  const range=/^(colors?|different mana values?) among (.+?) you control$/i.exec(t);
  if(range){
   const noun=range[2].replace(/\b(creatures|artifacts|enchantments|lands|permanents|planeswalkers)\b/gi,w=>w.slice(0,-1));
   const filter=permanentTarget(noun);
   if(filter)return {measure:'distinct-characteristics',color:/color/i.test(range[1]),spec:JSON.parse(filter.slice(12))};
  }
  if(/^attacking creatures?(?: you control)?$/i.test(t))return {measure:'attackers',own:/you control/i.test(t)};
  const attacking=/^attacking ([A-Z][a-z'-]+?)s? you control$/.exec(t);
  if(attacking)return {measure:'attackers',own:true,subtype:attacking[1]};
  if(/^differently named lands you control$/i.test(t))return {measure:'distinct-lands'};
  if(/^transformed permanents you control$/i.test(t))return {measure:'transformed'};
  if(/^opponents? whose life total is less than half their starting life total$/i.test(t))return {measure:'opponents-below-half'};
  if(/^opponents? you have$/i.test(t))return {measure:'opponents'};
  if(/^cards you own in exile$/i.test(t))return {measure:'own-exile-cards'};
  if(/^card types among (?:other )?nonland permanents you control$/i.test(t))
   return {measure:'field-card-types',other:/\bother\b/i.test(t)};
  if(/^card types among (?:cards in )?(?:all graveyards|your graveyard)$/i.test(t))return {measure:'grave-card-types',own:/your/i.test(t)};
  if(/^differently named creature tokens you control$/i.test(t))return {measure:'named-creature-tokens'};
  if(/^dilemmas? you(?:['’]ve)? faced this turn$/i.test(t))return {measure:'dilemmas'};
  if(/^cards you(?:['’]ve)? discarded this turn$/i.test(t))return {measure:'turn-discards'};
  if(/^creatures that died this turn$/i.test(t))return {measure:'turn-deaths'};
  if(/^creatures that died under your control this turn$/i.test(t))return {measure:'turn-own-deaths'};
  if(/^cards you(?:['’]ve)? drawn this turn$/i.test(t))return {measure:'turn-draws'};
  if(/^(?:the amount of )?life you(?:['’]ve)? gained this turn$/i.test(t))return {measure:'turn-gain'};
  if(/^(?:the number of )?spells you(?:['’]ve)? cast this turn$/i.test(t))return {measure:'turn-spells'};
  if(/^(?:the )?total (power|toughness) of creatures you control$/i.test(t))
   return {measure:'sum-stat',power:/power/i.test(t)};
  const half=/^half (?:the number of )?(.+?),? rounded (up|down)$/i.exec(t);
  if(half){const spec=countSpec(half[1]);if(spec)return {measure:'half',spec,up:half[2].toLowerCase()==='up'};}
  const summed=/^([\w+/-]+) counters? (?:among|on) (.+?) you control$/i.exec(t);
  if(summed){
   const filter=permanentTarget(summed[2].replace(/\b(creatures|artifacts|enchantments|lands|permanents)\b/gi,w=>w.slice(0,-1)));
   if(filter)return {measure:'counter-sum',spec:JSON.parse(filter.slice(12)),key:summed[1].toLowerCase()};
  }
  const postScope=/^(.+?) (you control|your opponents control) ((?:with|without) .+)$/i.exec(t);
  if(postScope)return countSpec(postScope[1]+' '+postScope[3]+' '+postScope[2]);
  const filtered=/^(.+?) (you control|your opponents control|on the battlefield)$/i.exec(t);
  if(filtered&&/\b(?:with|without|modified|equipped|enchanted|multicolored|noncreature)\b/i.test(filtered[1])){
   const filter=permanentTarget(filtered[1].replace(/\b(creatures|artifacts|enchantments|lands|permanents|planeswalkers)\b/gi,w=>w.slice(0,-1)));
   if(filter)return {measure:'permanent-count',spec:JSON.parse(filter.slice(12)),scope:filtered[2].toLowerCase()};
  }
  const leading=/^(\w+) plus (?:the number of )?(.+)$/i.exec(t);
  if(leading){const add=num(leading[1]),spec=countSpec(leading[2]);if(Number.isInteger(add)&&spec)return {measure:'arithmetic',spec,mult:1,add};}
  const math=/^(twice )?(?:the number of )?(.+?)(?: (plus|minus) (\d+))?$/i.exec(t);
  if(math&&(math[1]||math[3])){
   const spec=countSpec(math[2]);
   if(spec)return {measure:'arithmetic',spec,mult:math[1]?2:1,add:Number(math[4]||0)*(math[3]==='minus'?-1:1)};
  }
  const playerValue=/^your (life total|devotion to (white|blue|black|red|green)(?: and (white|blue|black|red|green))?)$/i.exec(t);
  if(playerValue)return playerValue[2]?{measure:'devotion',colors:playerValue.slice(2).filter(Boolean).map(w=>COLOR_OF[w.toLowerCase()])}:{measure:'life'};
  const sum=/^(.+?) and (?:for )?each (.+)$/i.exec(t);
  if(sum){const parts=sum.slice(1).map(countSpec);if(parts.every(Boolean))return {measure:'sum',parts};}
  const namedGrave=/^cards named (.+?) in your graveyard$/i.exec(t);
  if(namedGrave)return {measure:'named-grave',name:namedGrave[1]};
  const sourceAttached=/^(Auras|Equipment) attached to (?:CARDNAME|it|him|her)$/i.exec(t);
  if(sourceAttached)return {measure:'attachments',type:sourceAttached[1].toLowerCase()==='auras'?'Aura':'Equipment'};
  const counter=/^([\w+/-]+) counters? on (?:CARDNAME|it)$/i.exec(t);
  if(counter)return {measure:'source-counter',key:counter[1].toLowerCase()};
  if(/^(?:the )?greatest power among creature cards in your graveyard$/i.test(t))return {measure:'greatest-grave-power'};
  if(/^(?:the )?greatest mana value among cards in your graveyard$/i.test(t))return {measure:'greatest-grave-mv'};
  const greatest=/^(?:the )?greatest (power|toughness|mana value) among (other )?(creatures|permanents|artifacts|enchantments|lands) you control$/i.exec(t);
  if(greatest)return {measure:'greatest',value:greatest[1].toLowerCase(),type:greatest[3].toLowerCase().slice(0,-1),other:!!greatest[2]};
  const stat=/^CARDNAME['’]s (power|toughness)$/i.exec(t);
  if(stat)return {measure:'source-stat',value:stat[1].toLowerCase()};
  const zone=/^(.+?) (you control|your opponents control|on the battlefield|in your graveyard|in all graveyards|in your hand)$/i.exec(t);
  if(!zone)return null;
  const [,noun,location]=zone;
  const atoms=noun.replace(/ cards?$/i,'').split(/ and\/or | or /i).map(phrase=>{
   const words=phrase.split(/\s+/);
   const head=words.pop();
   const word=head==='Plains'?head:head.replace(/ies$/,'y').replace(/s$/,'');
   const type=/^(creature|permanent|land|artifact|enchantment|instant|sorcery|planeswalker|battle|token|plains|island|swamp|mountain|forest)$/i.test(word)?word.toLowerCase():null;
   const subtype=type?null:/^[A-Z][A-Za-z'-]+$/.test(word)?word:null;
   const flags=words.map(w=>w.toLowerCase());
   if(!type&&!subtype||flags.some(w=>!['other','basic','nonbasic','legendary','nonlegendary','tapped','untapped','nontoken','token','snow','artifact','enchantment',...Object.keys(COLOR_OF)].includes(w)))return null;
   return {type,subtype,flags};
  });
  if(atoms.some(a=>!a))return null;
  const zones={'you control':'field','your opponents control':'oppfield','on the battlefield':'allfield','in your graveyard':'graveyard','in all graveyards':'allgy','in your hand':'hand'};
  return {zone:zones[location.toLowerCase()],atoms};
 }
 function devotion(field,colors){
  return field.reduce((n,c)=>n+[...costOf(c).matchAll(/\{([^}]+)\}/g)]
   .filter(([,symbol])=>symbol.split('/').some(color=>colors.includes(color))).length,0);
 }
 function updateDevotion(field){
  for(const c of field){
   const rule=support(c).creatureDevotion;
   if(rule)c.devotionInactive=devotion(field,rule.colors)<rule.n;
  }
 }
 const fieldOccurrence=(id,entry)=>id+'@'+(entry??'');
 function countOf(s,x,sp,source){
  if(sp.measure==='permanentColors')return new Set(x.field.flatMap(cardColors)).size;
  if(sp.measure==='attackers')return s.attackers.filter(id=>{
   const c=onField(s,id);return c&&isCreature(c)&&(!sp.own||x.field.includes(c))&&(!sp.subtype||subtype(c,sp.subtype));
  }).length;
  if(sp.measure==='event')return sp.value;
  if(sp.measure==='distinct-lands')return new Set(x.field.filter(isLand).filter(c=>!c.faceDown).map(c=>c.card_faces?.[c.face||0]?.name||c.name)).size;
  if(sp.measure==='transformed')return x.field.filter(c=>c.face===1&&['transform','double_faced_token'].includes(c.layout)).length;
  if(sp.measure==='opponents-below-half')return s.players.filter(y=>!y.eliminated&&y!==x&&y.life*2<(FORMATS[s.format]?.life||20)).length;
  if(sp.measure==='named-grave'){
   const name=(sp.name==='CARDNAME'?source?.name:sp.name)?.toLowerCase();
   return x.graveyard.filter(c=>String(c.name).toLowerCase()===name).length;
  }
  if(sp.measure==='dilemmas')return x.dilemmas?.turn===s.turn?x.dilemmas.n:0;
  if(sp.measure==='turn-discards')return x.discardedTurn===s.turn?x.discardCount||0:0;
  if(sp.measure==='turn-deaths')return s.diedCount?.turn===s.turn?s.diedCount.n:0;
  if(sp.measure==='turn-own-deaths')return x.creaturesDied?.turn===s.turn?x.creaturesDied.n:0;
  if(sp.measure==='turn-draws')return x.drawT===s.turn?x.drawN||0:0;
  if(sp.measure==='turn-gain')return x.lifeGained?.turn===s.turn?x.lifeGained.n:0;
  if(sp.measure==='turn-spells')return x.spellTurn===s.turn?x.spellsCast||0:0;
  if(sp.measure==='sum-stat')return Math.max(0,x.field.filter(isCreature).reduce((n,c)=>n+(sp.power?pw(c):tg(c)),0));
  if(sp.measure==='sum')return sp.parts.reduce((n,part)=>n+countOf(s,x,part,source),0);
  if(sp.measure==='half')return (sp.up?Math.ceil:Math.floor)(countOf(s,x,sp.spec,source)/2);
  if(sp.measure==='distinct-characteristics'){
   const cards=x.field.filter(c=>(!sp.spec.other||c.id!==source?.id)&&matchesPermanent(s,c,sp.spec));
   return new Set(sp.color?cards.flatMap(colorsOf):cards.map(detainManaValue)).size;
  }
  if(sp.measure==='counter-sum')return x.field.reduce((n,c)=>n+(matchesPermanent(s,c,sp.spec)?c.counters?.[sp.key]||0:0),0);
  if(sp.measure==='permanent-count')return s.players.filter(y=>!y.eliminated&&
   (sp.scope==='you control'?y===x:sp.scope==='your opponents control'?y!==x:true)).reduce((n,y)=>
    n+y.field.filter(c=>(!sp.spec.other||c.id!==source?.id)&&matchesPermanent(s,c,sp.spec)).length,0);
  if(sp.measure==='arithmetic')return Math.max(0,sp.mult*countOf(s,x,sp.spec,source)+sp.add);
  if(sp.measure==='life')return Math.max(0,x.life);
  if(sp.measure==='devotion')return devotion(x.field,sp.colors||[sp.color]);
  if(sp.measure==='attachments')return s.players.reduce((n,y)=>n+y.field.filter(a=>a.attachedTo===source.id&&subtype(a,sp.type)).length,0);
  if(sp.measure==='player-counter')return x[sp.key]||0;
  if(sp.measure==='domain')return Object.keys(basics).filter(type=>type!=='Wastes'&&x.field.some(c=>isLand(c)&&matchesLandSource(c,type))).length;
  if(sp.measure==='source-counter'||sp.measure==='source-stat'){
   if(source.sourceOccurrence){
    const stats=s.lastFieldStats?.[source.sourceOccurrence];
    if(stats)return sp.measure==='source-counter'?stats.counters?.[sp.key]||0:Math.max(0,stats[sp.value]);
   }
   const live=onField(s,source.id),same=live&&(source.sourceOccurrence?fieldOccurrence(live.id,live.entrySerial)===source.sourceOccurrence:
    source.entrySerial==null||live.entrySerial===source.entrySerial),card=same?live:source;
   return sp.measure==='source-counter'?card.counters?.[sp.key]||0:Math.max(0,sp.value==='power'?pw(card):tg(card));
  }
  if(sp.measure==='grave-card-spec')return x.graveyard.filter(c=>cardMatchesSpec(c,sp.spec)).length;
  if(sp.measure==='total-mv')return x.field.reduce((total,c)=>total+((!sp.other||c.id!==source?.id)&&permIs(c,[sp.type])?detainManaValue(c):0),0);
  if(sp.measure==='greatest-grave-power')return Math.max(0,...x.graveyard.filter(isCreature).map(card=>{
   const formula=support(card).cda;
   return formula?countOf(s,x,formula,card):pw(card);
  }));
  if(sp.measure==='greatest-grave-mv')return Math.max(0,...x.graveyard.map(evidenceManaValue));
  if(sp.measure==='greatest')return Math.max(0,...x.field.filter(c=>(!sp.other||c.id!==source?.id)&&permIs(c,[sp.type||'permanent']))
   .map(c=>sp.value==='power'?pw(c):sp.value==='toughness'?tg(c):detainManaValue(c)));
  if(sp.measure==='opponents')return s.players.filter(player=>player!==x&&!player.eliminated).length;
  if(sp.measure==='own-exile-cards')return allExile(s).filter(c=>c.owner===s.players.indexOf(x)).length;
  if(sp.measure==='named-creature-tokens')return new Set(x.field.filter(c=>c.token&&isCreature(c)).map(c=>c.name)).size;
  if(sp.measure==='field-card-types'){
   const types=x.field.filter(c=>(!sp.other||c.id!==source.id)&&!/\bLand\b/.test(sourceTypes(c).split('—')[0]))
    .flatMap(c=>sourceTypes(c).split('—')[0].match(/\b(?:Artifact|Battle|Creature|Enchantment|Kindred|Planeswalker|Tribal)\b/g)||[]);
   return new Set(types.map(type=>type==='Tribal'?'Kindred':type)).size;
  }
  if(sp.measure==='grave-card-types'){
   const grave=sp.own?x.graveyard:s.players.flatMap(player=>player.graveyard);
   const types=grave.flatMap(c=>String(c.type_line||'').split(' // ').slice(0,c.layout==='split'?2:1)
    .flatMap(line=>line.split('—')[0].toLowerCase().match(/\b(?:artifact|battle|creature|enchantment|instant|kindred|land|planeswalker|sorcery|tribal)\b/g)||[]));
   return new Set(types.map(type=>type==='tribal'?'kindred':type)).size;
  }
  if(sp.atoms){
   const zones={field:x.field,oppfield:s.players.filter(player=>player!==x&&!player.eliminated).flatMap(player=>player.field),
    allfield:s.players.flatMap(player=>player.field),graveyard:x.graveyard,allgy:s.players.flatMap(player=>player.graveyard),hand:x.hand};
   return zones[sp.zone].filter(c=>sp.atoms.some(({type,subtype:name,flags})=>{
    const tl=sourceTypes(c),words=tl.split('—')[0];
    if(type&&!permIs(c,[type])||name&&!String(tl.split('—')[1]||'').split(/\s+/).includes(name)&&!(isCreature(c)&&subtype(c,name)))return false;
    return flags.every(w=>w==='other'?c.id!==source?.id:w==='tapped'?!!c.tapped:w==='untapped'?!c.tapped:
     w==='nontoken'?!c.token:w==='token'?!!c.token:COLOR_OF[w]?colorsOf(c).includes(COLOR_OF[w]):
     w==='nonbasic'?!/\bBasic\b/.test(words):w==='nonlegendary'?!/\bLegendary\b/.test(words):new RegExp('\\b'+w+'\\b','i').test(words));
   })).length;
  }

  if(sp.measure==='age')return 1+2*(source.counters?.age||0);
  if(sp.measure==='maxCreatureMV')return Math.max(0,...x.field.filter(isCreature).map(c=>Number(c.cmc??manaValueOfCost(costOf(c)))));
  const is=c=>{if(sp.other&&c===source||sp.color&&!colorsOf(c).includes(sp.color)||sp.colorless&&colorsOf(c).length)return false;if(!sp.types.length)return true;const tl=sp.zone==='field'&&c.card_faces?.[c.face||0]?.type_line||String(c.type_line||'').split(' // ').slice(0,c.layout==='split'?2:1).join(' ');const hit=k=>k==='creature'&&x.field.includes(c)?isCreature(c):new RegExp('\\b'+k+'\\b','i').test(tl);return sp.any?sp.types.some(hit):sp.types.every(hit);};
  const pool=sp.zone==='field'?x.field:sp.zone==='graveyard'?x.graveyard:sp.zone==='hand'?x.hand:s.players.filter(o=>o!==x).flatMap(o=>o.graveyard);return pool.filter(is).length;}
 const detainManaValue=c=>c.roomDoors!=null?manaValueOfCost(roomCosts(c)):Number(c.face&&c.layout==='modal_dfc'?manaValueOfCost(costOf(c)):c.cmc??manaValueOfCost(costOf(c)));
 function fieldBaseEffects(s){
  for(const [p,x] of s.players.entries()){
   const creatures=x.field.filter(isCreature);
   for(const source of x.field){
    const profile=support(source),rule=profile.teamBase,self=profile.selfBase,stamp=source.baseEffectStamp||0;
    if(self&&isCreature(source)&&meetsCondition(s,p,source,self.cond)&&(!source.fieldBase||source.fieldBase.stamp<=stamp))
     source.fieldBase={p:self.p,q:self.q,stamp};
    if(!rule)continue;
    for(const c of creatures){
     if(rule.enchanted&&(c===source||!x.field.some(a=>a.attachedTo===c.id&&support(a).kind==='aura')))continue;
     if(rule.kw?.length)(c.fieldBaseKw||=[]).push(...rule.kw);
     if(!c.fieldBase||c.fieldBase.stamp<=stamp)c.fieldBase={p:rule.count?creatures.length:rule.p,q:rule.count?creatures.length:rule.q,stamp};
    }
   }
  }
 }
 function statics(s){for(let p=0;p<s.players.length;p++)if(!s.players[p].eliminated){ascend(s,p);gainEnduringStory(s,p);}{const types=[...new Set(s.players.flatMap(y=>y.field.flatMap(f=>isLand(f)&&support(f).eachLand?[support(f).eachLand]:[])))];s.players.forEach(x=>{const lan=x.field.some(f=>support(f).lantern),n=x.field.filter(isLand).length;for(const l of x.field)if(isLand(l)){const e=[...types,...(lan?ANY_COLOR:[])];l.extraCols=e.length?e:undefined;l.lowLands=!!support(l).minLands&&n<support(l).minLands;}});}s.players.forEach((x,i)=>{if(!x.field.some(f=>support(f).orchard))return;const cols=[...new Set(s.players.flatMap((y,j)=>j===i||y.eliminated?[]:y.field.filter(isLand).flatMap(l=>support(l).orchard?[]:manaColors(l))))].filter(k=>k!=='C');for(const f of x.field)if(support(f).orchard)f.oppCols=cols;});
  const field=s.players.flatMap(x=>x.field);
  for(const [p,player] of s.players.entries()){
   updateDevotion(player.field);
   const bonus=player.field.filter(c=>{const cond=support(c).conditionalLand;return cond&&meetsCondition(s,p,c,cond);}).length;
   if(bonus)player.conditionalLandBonus=bonus;else delete player.conditionalLandBonus;
  }
  for(const c of field){delete c.roleBase;delete c.fieldBase;delete c.fieldBaseKw;delete c.attachmentGrants;delete c.attachedSubtypes;delete c.attachedAllTypes;delete c.walkerGrants;}
  fieldBaseEffects(s);
  for(const a of field)if(a.attachedTo){
   const h=onField(s,a.attachedTo),grants=printedSupport(a).attachmentGrants;
   if(h&&grants?.length)(h.attachmentGrants||=[]).push(...grants.map(g=>({...g,attachmentId:a.id,attachmentEntry:a.entrySerial})));
  }
  for(const aura of field)if(aura.role==='Cursed'){
   const host=onField(s,aura.attachedTo);
   if(host&&(!host.roleBase||aura.roleStamp>=host.roleBase.stamp))host.roleBase={value:1,stamp:aura.roleStamp||0};
  }
  for(const x of s.players){
   const abilities=x.field.flatMap(c=>printedSupport(c).walkerGrant||[]);
   if(abilities.length)for(const c of x.field)if(isWalker(c))c.walkerGrants=abilities;
  }
  const globalLords=s.players.flatMap(x=>x.field.flatMap(c=>(support(c).lords||[]).filter(L=>L.all||L.opponents).map(L=>[c,L])));
  for(const x of s.players){condCheck(x.field);{const rite=x.field.some(f=>support(f).rite);for(const c of x.field)c.rite=rite&&isCreature(c);}const lords=[...globalLords,...x.field.flatMap(c=>(support(c).lords||[]).filter(L=>!L.all&&!L.opponents).map(L=>[c,L]))],protect=x.field.filter(c=>support(c).allyHexproof);for(const c of x.field){let p=0,q=0;const kw=[...(protect.some(f=>f!==c)?['hexproof']:[]),...(c.fieldBaseKw||[])];
   if(c.timedBoosts){
    c.timedBoosts=c.timedBoosts.filter(b=>b.combat?!['main1','main2','end','upkeep','draw','cleanup-priority'].includes(s.phase):
     !s.players[b.seat].eliminated&&(s.players[b.seat].turnsTaken||0)<b.through);
    for(const b of c.timedBoosts){p+=b.p;q+=b.q;kw.push(...b.kw);}
   }
   if(Object.entries(c.detained||{}).some(([seat,until])=>!s.players[seat].eliminated&&(s.players[seat].turnsTaken||0)<until))
    kw.push('cant-attack','cant-block','cant-activate');
  for(const [l,L] of lords){if((L.spec?!matchesPermanent(s,c,L.spec):!isCreature(c))||L.opponents&&x.field.includes(l)||L.cond&&!meetsCondition(s,s.players.findIndex(seat=>seat.field.includes(l)),l,L.cond)||L.withTopColors&&!colorsOf(c).some(color=>colorsOf(x.library[0]).includes(color))||L.other&&l===c||L.counter&&!(c.counters?.[L.counter]>0)||L.color&&!colorsOf(c).includes(L.color)||L.colorless&&colorsOf(c).length||L.type&&!(L.includeSelf&&l===c)&&!(L.type==='*chosen'?l.chosenType&&subtype(c,l.chosenType):L.type==='*color'?l.chosenColor&&colorsOf(c).includes(l.chosenColor):subtype(c,L.type))||L.withKw&&!(support(c).kw||[]).includes(L.withKw)&&!(c.tempKw||[]).includes(L.withKw))continue;{const k=L.per?(l.counters?.[L.per]||0):1;p+=L.p*k;q+=L.q*k;}kw.push(...L.kw);}const me=isCreature(c)&&support(c).self;if(me&&(me.life===null||x.life>=me.life)&&(!me.gy||x.graveyard.length>=me.gy)&&(!me.turn||s.players[s.active]===x)){p+=me.p;q+=me.q;kw.push(...me.kw);}for(const stat of support(c).conditionalStats||[])if(meetsCondition(s,s.players.indexOf(x),c,stat.cond)){p+=stat.p;q+=stat.q;kw.push(...stat.kw);}const countBoost=isCreature(c)&&support(c).countBoost;if(countBoost){const n=countOf(s,x,countBoost.spec,c);p+=countBoost.p*n;q+=countBoost.q*n;}const age=isCreature(c)&&support(c).perAgeStats;if(age){p+=age.p*(c.counters?.age||0);q+=age.q*(c.counters?.age||0);}const cd=isCreature(c)&&!c.copiedFixedStats&&support(c).cda;if(cd){const n=countOf(s,x,cd,c);c.cdaBase={p:n,q:cd.q?n+(cd.qAdd||0):0};}else delete c.cdaBase;c.sp=p;c.sq=q;c.skw=kw;c.lostKw=[...(c.tempLost||[]),...(c.timedBoosts||[]).flatMap(b=>b.lose||[])];c.abilitiesLost=false;}}
  for(const a of s.players[s.active].field){
   const bonus=a.attachedTo&&support(a).ownTurnEquipBonus,host=bonus&&onField(s,a.attachedTo);
   if(host){host.sp+=bonus.p;host.sq+=bonus.q;host.skw.push(...bonus.kw);}
  }
  for(const x of s.players)for(const a of x.field){const b=a.attachedTo&&support(a).bonus,h=b&&onField(s,a.attachedTo);if(h){h.sp+=b.p;h.sq+=b.q;h.skw.push(...b.kw);if(b.types?.length)(h.attachedSubtypes||=[]).push(...b.types);if(b.allTypes)h.attachedAllTypes=true;if(b.per){const n=countOf(s,x,b.per.spec,a);h.sp+=b.per.n[0]*n;h.sq+=b.per.n[1]*n;}if(b.lose)h.lostKw=[...(h.lostKw||[]),...b.lose];if(b.loseAll)h.abilitiesLost=true;if(b.legKw&&/\bLegendary\b/.test(h.type_line||''))h.skw.push(...b.legKw);if(b.proOut)h.skw.push(...ANY_COLOR.filter(k=>!(a.cmdColors||[]).includes(k)).map(k=>'pro:'+k));}}}
 const permIs=(c,ts)=>ts.some(k=>k==='snow-or-colorless-land'?isLand(c)&&(/\bSnow\b/.test(sourceTypes(c))||support(c).colors?.includes('C')||manaColors(c).includes('C')):k==='permanent'||k==='non-aura'&&!/\bAura\b/.test(sourceTypes(c).split('—')[1]||'')||k==='token'&&c.token||k==='flier'&&isCreature(c)&&has(c,'flying')||(k==='nonland'?!isLand(c):k==='creature'?isCreature(c):k==='artifact'?/\bArtifact\b/.test(sourceTypes(c).split('—')[0]):new RegExp('\\b'+k+'\\b','i').test(String(c.type_line||'').split(' // ')[0])));
 // Every legal target for a card's one target (hexproof: not by opponents).
 // A modal spell's target depends on the chosen mode.
 const entwineAll=(prof,mode)=>!!prof.entwine&&modeList(mode).length===prof.modes?.length;
 const modeList=m=>Array.isArray(m)?m.slice().sort((a,b)=>a-b):m===null||m===undefined?[]:[m];
 function modalTargets(prof,mode){
  const kinds=modeList(mode).map(i=>prof.modes[i]?.target).filter(Boolean);
  if((prof.teamworkModes||prof.blightModes||prof.entwine)&&kinds.length>1)return kinds.flatMap((k,i)=>[].concat(k).map(slot=>{
   const opt=slot.startsWith('?')?'?':'',name=slot.slice(opt.length);
   return opt+(name.startsWith('=')?name:'@'+i+':'+name);
  }));
  if(!prof.repeat||kinds.length<=1)return kinds[0]||null;
  return kinds.map(k=>{const name=Array.isArray(k)?k[0]:k;return name.startsWith('?')?'?='+name.slice(1):'='+name;});
 }
 function fusedView(c){
  if(c.abilityProfile?.fused)return c;
  if(!support({...c,face:0}).fuse)return null;
  const faces=[faceCard(c,0),faceCard(c,1)],modes=faces.map(face=>support(face));
  if(modes.some(p=>p.kind!=='spell'||p.modes||p.extraCost||p.strive||p.kicker||p.aftermath))return null;
  const combined={modes,teamworkModes:true};
  const target=modalTargets(combined,[0,1]),effects=fxOf({card:{abilityProfile:combined},mode:[0,1]});
  const fusedTypes=[...new Set(faces.flatMap(face=>face.type_line.split('—')[0].trim().split(/\s+/)))].join(' ');
  return {...c,face:0,abilityProfile:{kind:'spell',fused:true,fusedTypes,fusedColors:[...new Set(faces.flatMap(cardColors))],
   instant:fusedTypes.includes('Instant'),advCost:faces.map(face=>face.mana_cost).join(''),target,effects,kw:modes.flatMap(p=>p.kw||[])}};
 }
 function awakenView(c){
  const prof=support(c);
  if(prof.isAwaken||!prof.awaken)return c;
  const normal=[].concat(prof.target||[]),land='perm-own:land';
  const target=normal.length?[...normal.map((k,i)=>k.startsWith('?')?'?@'+i+':'+k.slice(1):'@'+i+':'+k),'@'+normal.length+':'+land]:land;
  const effects=(prof.effects||[]).map(e=>normal.length&&e.slot==null?{...e,slot:0}:e);
  return {...c,abilityProfile:{...prof,target,effects:[...effects,{t:'awakenLand',n:prof.awakenCounters,...(normal.length?{slot:normal.length}:{})}],isAwaken:true}};
 }
 function striveView(c,count){
  const prof=support(c),target=prof.striveTarget||prof.target,base=prof.striveEffects||prof.effects;
  return {...c,abilityProfile:{...prof,striveTarget:target,striveEffects:base,strivePaid:count,target:count?Array(count).fill(target):null,
   effects:base.flatMap(e=>e.group?[{...e,groupSlots:Array.from({length:count},(_,i)=>i)}]:
    Array.from({length:count},(_,slot)=>({...e,slot})))}};
 }
 function striveTargets(s,p,c){
  const prof=support(c);return targetsOfKind(s,p,c,prof.striveTarget||prof.target);
 }
 function targetKind(c,mode,kicked=false){const prof=support(c);return prof.modes?modalTargets(prof,mode):kicked&&prof.kickedTarget!==undefined?prof.kickedTarget:prof.target;}
 function fxOf(item){
  const prof=support(item.card);
  if(!prof.modes){
   if(item.viaMayhem&&prof.mayhemEffects)return prof.mayhemEffects;
   const selected=item.beheld&&prof.beheldEffects?prof.beheldEffects:item.kicked&&prof.kicked?prof.kicked:prof.effects||[];
   if(item.adamant&&prof.adamantEffects)return prof.adamantEffects;
   const counted=selected.filter(e=>!e.requiresGraveCast||item.fromGrave).map(e=>e.converge?xify([e],item.colorsSpent||0)[0]:e);
   const base=item.fromGrave?counted.map(e=>e.twiceFromGrave?{...e,count:2}:e.toIfFromGrave?{...e,to:e.toIfFromGrave}:e):counted;
   const extra=item.alt==='prowl'?prof.prowlEffects:item.alt==='surge'?prof.surgeEffects:null;
   return extra?[...base,...extra]:base;
  }
  const selected=modeList(item.mode).map(i=>prof.modes[i]).filter(Boolean);
  if(!prof.repeat&&!prof.teamworkModes&&!prof.blightModes&&!prof.entwine||selected.filter(m=>m.target).length<=1)return selected.flatMap(m=>m.effects.filter(e=>!e.requiresGraveCast||item.fromGrave));
  let slot=0;
  return selected.flatMap(m=>{
   if(!m.target)return m.effects;
   const index=slot,arity=Array.isArray(m.target)?m.target.length:1;
   slot+=arity;
   return m.effects.filter(e=>!e.requiresGraveCast||item.fromGrave).map(e=>arity>1&&e.slot===undefined?{...e,groupSlots:Array.from({length:arity},(_,i)=>index+i)}:
    {...e,slot:index+(e.slot||0)});
  });
 }
 // A legal choice of modes: the right count, no repeats, at most one with a target.
 function modesOk(prof,mode,kicked){
  const l=modeList(mode),[lo,hi]=prof.pick||[1,1];
  if(!l.every(i=>Number.isInteger(i)&&prof.modes[i]))return false;
  if(prof.entwine)return new Set(l).size===l.length&&(l.length===prof.modes.length||l.length>=lo&&l.length<=hi);
  if(l.length<lo||l.length>hi)return false;
  if(prof.teamworkModes||prof.blightModes)return new Set(l).size===l.length&&(kicked===undefined||l.length===(kicked?2:1));
  if(prof.repeat)return !prof.budget||l.reduce((n,i)=>n+prof.modes[i].weight,0)<=prof.budget;
  return new Set(l).size===l.length&&l.filter(i=>prof.modes[i].target).length<=1;
 }
 function repeatModes(s,p,c,prof){
  const candidates=modesNow(s,p,c),sets=[];
  const append=(from,chosen,budget)=>{
   if(modesOk(prof,chosen))sets.push(chosen);
   if(chosen.length===prof.pick[1])return;
   for(let i=from;i<candidates.length;i++){
    const mode=candidates[i],left=budget-prof.modes[mode].weight;
    if(left>=0)append(i,[...chosen,mode],left);
   }
  };
  append(0,[],prof.budget||prof.pick[1]);
  return sets.sort((a,b)=>b.length-a.length);
 }
 // Modes that can be chosen now (a mode with a target needs one). Non-modal cards: [null] when castable.
 function additionalLife(c,opts){
  if(opts?.alt==='flexPay')return support(c).flexPay?.life||0;
  const prof=support(c);
  return (opts?.extra==='pay-life'?prof.discardOrLife||0:0)+(prof.extraLife===XMARK?Math.max(0,Number(opts?.x)||0):prof.extraLife||0);
 }
 function wardLife(s,p,target){
  return [...new Set([].concat(target||[]))].map(id=>onField(s,id)).filter(c=>c&&!s.players[p].field.includes(c))
   .reduce((total,c)=>total+kwN(c,'wardlife'),0);
 }
 function maxX(s,p,c,target,opts){
  if(!support(c).x||c.plottedTurn!=null||opts?.warp||opts?.sneak||opts?.offer||['airbend','freeCast'].includes(opts?.alt))return 0;
  let limit=s.mode==='bot'&&p===1&&support(c).extraLife===XMARK?Math.min(30,s.players[p].life-1):30;
  if(exileCost(c,opts)?.n===XMARK||support(c).additionalSelection?.n===XMARK)limit=Math.min(limit,extraChoices(s,p,c,opts)?.length||0);
  let x=0;
  while(x<limit){
   const trial={...opts,x:x+1,target};
   if(additionalLife(c,trial)+wardLife(s,p,target)>s.players[p].life||!payment(payingPlayer(s,p,c,trial),costFor(s,p,c,target,trial)))break;
   x++;
  }
  return x;
 }
 function evidenceCards(s,p,c){return s.players[p].graveyard.filter(card=>card.id!==c?.id);}
 function evidenceManaValue(c){return Number(c.cmc??manaValueOfCost(costOf(c)));}
 function evidenceValue(s,p,ids){return s.players[p].graveyard.reduce((n,c)=>n+(ids?.includes(c.id)?evidenceManaValue(c):0),0);}
 function evidencePlan(s,p,c,n){
  const cards=evidenceCards(s,p,c).sort((a,b)=>evidenceManaValue(b)-evidenceManaValue(a)),ids=[];
  let total=0;
  for(const card of cards){if(total>=n)break;ids.push(card.id);total+=evidenceManaValue(card);}
  return total>=n?ids:null;
 }
 function validEvidence(s,p,c,ids,n){
  return Array.isArray(ids)&&new Set(ids).size===ids.length&&ids.every(id=>evidenceCards(s,p,c).some(card=>card.id===id))&&evidenceValue(s,p,ids)>=n;
 }
 function exileEvidence(s,p,ids){
  const x=s.players[p],selected=new Set(ids);
  x.exile.push(...removeFromGraveyard(s,x,x.graveyard.filter(c=>selected.has(c.id))));
  log(s,(p?who(s,p)+' collects ':'You collect ')+'evidence by exiling '+ids.length+' card'+(ids.length===1?'.':'s.'));
 }
 function evidenceTriggers(s,p){for(const {f,h} of hooksOf(s.players[p],'evidenceCollected'))queueRulesTrigger(s,p,f,h.r);}
 function exileCost(c,opts){return opts?.grave==='escape'?support(c).escape:support(c).extraExile;}
 function extraPickCount(c,opts){
  const prof=support(c);
  if(opts?.alt==='flexPay')return prof.flexPay?.n||1;
  if(opts?.alt==='pitch'||['retrace','jumpstart'].includes(opts?.grave))return 1;
  const n=exileCost(c,opts)?.n??prof.additionalSelection?.n??prof.additionalPayment?.n??1;
  return n===XMARK?Number(opts?.x??0):n;
 }
 function extraChoices(s,p,c,opts){
  const prof=support(c),x=s.players[p],grave=opts?.grave,exile=exileCost(c,opts);
  if(opts?.alt==='flexPay')return flexPayChoices(s,p,c);
  if(opts?.alt==='pitch')return pitchChoices(s,p,c);
  if(exile)return x.graveyard.filter(f=>f.id!==c.id&&(!exile.type||
   (exile.type==='permanent'?permanentCard(f):permIs(f,exile.type.split(' or '))))).map(f=>f.id);
  if(grave==='beam')return x.field.filter(f=>isCreature(f)&&!support(f).cantBeam).map(f=>f.id);
  if(grave==='retrace'||grave==='jumpstart'||prof.extraCost==='discard'){
   const options=x.hand.filter(h=>h.id!==c.id&&(grave!=='retrace'||isLand(h))&&
    (['retrace','jumpstart'].includes(grave)||!prof.additionalSelection||cardMatchesSpec(h,prof.additionalSelection.spec))).map(h=>h.id);
   if(prof.discardOrLife!=null&&x.life>=prof.discardOrLife)options.push('pay-life');
   return options;
  }
  if(prof.extraCost==='choosePayment'){
   const rule=prof.additionalPayment,fromHand=['discard','sacrificeOrDiscard','behold'].includes(rule.action)?x.hand.filter(card=>card.id!==c.id&&
     (rule.action==='sacrificeOrDiscard'||cardMatchesSpec(card,rule.handSpec||rule.spec))):[],
    fromField=rule.spec&&rule.action!=='discard'?x.field.filter(card=>(rule.action!=='tap'||!card.tapped)&&matchesPermanent(s,card,rule.spec)):[];
   return [...fromField,...fromHand].map(card=>card.id).concat(rule.mana?['pay-mana']:[],rule.action==='life'&&x.life>=prof.discardOrLife?['pay-life']:[]);
  }
  if(prof.extraCost==='sacrifice'&&prof.additionalSelection)return x.field.filter(f=>
   matchesPermanent(s,f,prof.additionalSelection.spec)).map(f=>f.id);
  if(prof.extraCost==='sacrifice')return x.field.filter(f=>prof.extraSac==='land'?isLand(f):prof.extraSac==='artifact-only'?permIs(f,['artifact']):isCreature(f)||prof.extraSac==='artifact'&&permIs(f,['artifact'])).map(f=>f.id);
  return null;
 }
 function graveCasting(s,p,c,kind){
  const physical=s.players[p].graveyard.find(f=>f.id===c.id);
  if(!physical)return null;
  if(kind==='aftermath')return typeof support({...physical,face:0}).aftermath==='object'?{...physical,face:1}:null;
  const prof=support(physical);
  if(kind==='flashback')return prof.flashback?physical:null;
  if(kind==='granted-flashback')return spellCard(physical)&&(physical.flashbackTurn===s.turn||s.players[p].field.some(f=>support(f).graveFlashback==='all'||support(f).graveFlashback==='own'&&s.active===p))?physical:null;
  if(kind==='harmonize')return prof.kind!=='manual'&&prof.harmonize?physical:null;
  if(kind==='mayhem')return prof.kind!=='manual'&&prof.mayhem!=null&&physical.discardTurn===s.turn?physical:null;
  if(kind==='native'){
   const rule=prof.graveCast;if(prof.kind==='manual')return null;
   if(physical.graveCastTurn===s.turn)return physical;
   if(!rule)return null;
   const field=s.players[p].field;
   return (!rule.colors||field.some(c=>colorsOf(c).some(k=>rule.colors.includes(k))))&&
    (!rule.subtype||field.some(c=>permIs(c,[rule.subtype.toLowerCase()])))?physical:null;
  }
  return ['retrace','jumpstart','escape','beam'].includes(kind)&&prof.kind!=='manual'&&prof[kind]&&!prof.extraCost?physical:null;
 }
 function modesNow(s,p,c){const prof=support(c);const ex=extraChoices(s,p,c);if(ex&&ex.length<extraPickCount(c))return [];if(!prof.modes)return hasTargets(s,p,c)?[null]:[];return prof.modes.map((m,i)=>hasTargets(s,p,c,i)?i:-1).filter(i=>i>=0);}
 function hasTargets(s,p,c,mode=null,kicked=false){
  const prof=support(c);if(prof.strive&&prof.strivePaid==null)return true;
  const kind=targetKind(c,mode,kicked);
  return !kind||Array.isArray(kind)&&kind.every(k=>k.startsWith('?'))||targets(s,p,c,mode,kicked).length>0;
 }
 function targets(s,p,c,mode=null,kicked=false,selected=[]){
  const kind=targetKind(c,mode,kicked);
  return Array.isArray(kind)?pairOptions(s,p,c,kind,selected):targetsOfKind(s,p,c,kind);
 }
 function pairOptions(s,p,c,kinds,selected){
  if(selected.length>=kinds.length)return [];
  const slot=kinds[selected.length],next=slotOptions(s,p,c,slot,selected).filter(id=>repeatTargetOk(kinds,selected,id));
  const following=kinds.slice(selected.length+1);
  if(following.every(k=>k.startsWith('?')))return next;
  if(following.every(k=>k===slot)&&!slot.startsWith('='))return next.length>following.length?next:[];
  if(following.every(k=>/^\??=/.test(k)))return following.every(k=>k.startsWith('?')||slotOptions(s,p,c,k,selected).length)?next:[];
  return next.filter(id=>{
   const prior=[...selected,id];
   return pairOptions(s,p,c,kinds,prior).length||kinds[prior.length].startsWith('?')&&pairOptions(s,p,c,kinds,[...prior,null]).length;
  });
 }
 function repeatTargetOk(kinds,selected,id){
  const slot=kinds[selected.length];
  if(/^\??=/.test(slot))return true;
  const group=/^\??(@\d+:)/.exec(slot)?.[1];
  return selected.every((prior,i)=>prior!==id||group&&!kinds[i].replace(/^\?/,'').startsWith(group));
 }
 function slotOptions(s,p,c,slot,prior){
  const kind=slot.replace(/^\?/,'').replace(/^(?:=|@\d+:)/,'');
  if(kind!=='same-graveyard')return targetsOfKind(s,p,c,kind);
  const first=inGy(s,prior[0]);
  return targetsOfKind(s,p,c,'gy-any').filter(id=>!first||inGy(s,id)?.x===first.x);
 }
 function legalTarget(s,p,c,kind,target){
  if(!kind)return target;
  if(!Array.isArray(kind))return targetsOfKind(s,p,c,kind).includes(target)?target:null;
  if(!Array.isArray(target)||target.length!==kind.length)return null;
  const chosen=target.filter(Boolean);
  if(target.some((id,i)=>id&&!repeatTargetOk(kind,target.slice(0,i),id)))return null;
  const legal=target.map((id,i)=>slotOptions(s,p,c,kind[i],target.slice(0,i)).includes(id)?id:null);
  return legal.some(Boolean)||!chosen.length&&kind.every(k=>k.startsWith('?'))?legal:null;
 }
 function matchesPermanent(s,c,{parts,value,keyword,counter,event}){
  if(keyword&&!!has(c,keyword.key)!==keyword.present)return false;
  if(counter){
   const count=counter.key?c.counters?.[counter.key]||0:Object.values(c.counters||{}).reduce((n,v)=>n+Math.max(0,v),0);
   if((count>0)!==counter.present)return false;
  }
  if(event==='damaged'&&c.damagedTurn!==s.turn||event==='combat'&&c.attackedTurn!==s.turn&&c.blockedTurn!==s.turn)return false;
  if(value){
   const n=value.stat==='power'?pw(c):value.stat==='toughness'?tg(c):c.roomDoors!=null?
    [...roomCosts(c).matchAll(/\{([^}]+)\}/g)].reduce((n,[,symbol])=>n+(/^\d+$/.test(symbol)?Number(symbol):1),0):Number(c.cmc||0);
   if(value.op?value.op==='greater than'?n<=value.n:value.op==='less than'?n>=value.n:n!==value.n:
    value.max?n>value.n:n<value.n)return false;
  }
  return parts.some(({type,qualifier:q,subtype:name})=>{
   if(name&&!String(sourceTypes(c).split('—')[1]||'').trim().split(/\s+/).includes(name)&&!(isCreature(c)&&subtype(c,name)))return false;
   if(!permIs(c,[type]))return false;
   if(!q)return true;
   if(q==='attacking')return s.attackers.includes(c.id);
   if(q==='blocking')return Object.values(s.blocks||{}).some(ids=>ids.includes(c.id));
   if(q==='tapped'||q==='untapped')return !!c.tapped===(q==='tapped');
   if(q==='nontoken')return !c.token;
   if(q==='legendary'||q==='nonlegendary')return /\bLegendary\b/.test(sourceTypes(c))===(q==='legendary');
   if(q==='snow')return /\bSnow\b/.test(sourceTypes(c));
   if(q==='historic')return /\b(?:Legendary|Artifact)\b/.test(sourceTypes(c).split('—')[0])||subtype(c,'Saga');
   if(q==='modified')return meetsCondition(s,s.players.findIndex(x=>x.field.includes(c)),c,{kind:'sourceStatus',status:'modified'});
   if(q==='equipped'||q==='enchanted')return s.players.some(x=>x.field.some(a=>a.attachedTo===c.id&&
    (q==='equipped'?subtype(a,'Equipment'):subtype(a,'Aura'))));
   if(q==='colorless')return !colorsOf(c).length;
   if(q==='multicolored')return colorsOf(c).length>1;
   if(q==='monocolored')return colorsOf(c).length===1;
   if(q==='token')return !!c.token;
   if(q.startsWith('non-')&&COLOR_OF[q.slice(4)])return !colorsOf(c).includes(COLOR_OF[q.slice(4)]);
   if(q==='nonland')return !isLand(c);
   if(q==='basic')return /\bBasic\b/.test(sourceTypes(c));
   if(q==='nonbasic')return !/\bBasic\b/.test(c.type_line||'');
   if(q==='noncreature')return !isCreature(c);if(q==='noncreature nonland')return !isCreature(c)&&!isLand(c);if(q==='non-saga nonland')return !isLand(c)&&!subtype(c,'Saga');if(q==='artifact'||q==='enchantment')return permIs(c,[q]);
   if(q==='non-outlaw')return !['Assassin','Mercenary','Pirate','Rogue','Warlock'].some(t=>subtype(c,t));
   if(q.startsWith('non-'))return !subtype(c,cap(q.slice(4)))&&!new RegExp('\\b'+q.slice(4)+'\\b','i').test(sourceTypes(c));
   return colorsOf(c).includes({white:'W',blue:'U',black:'B',red:'R',green:'G'}[q]);
  });
 }
 function spellCard(c){return /\b(?:Instant|Sorcery)\b/.test(String(c.type_line||'').split(' // ')[0]);}
 function targetBound(s,p,c,n){
  return n===XMARK?(c.targetX??s.stack.find(item=>item.card===c)?.x??maxX(s,p,c)):n;
 }
 function targetsOfKind(s,p,c,kind){if(!kind)return [];const targetingSource=c.source?onField(s,c.source)||c:c;
  if(kind==='saddle-rider'){
   const riders=targetingSource.saddleRiders?.turn===s.turn?targetingSource.saddleRiders.cards:[];
   return targetsOfKind(s,p,c,'creature').filter(id=>riders.some(r=>r.id===id&&r.entry===onField(s,id)?.entrySerial));
  }
  if(kind==='damaged-creature'||kind==='damaged-creature-opp')
   return targetsOfKind(s,p,c,kind.endsWith('-opp')?'creature-opp':'creature').filter(id=>onField(s,id)?.damagedTurn===s.turn);
  if(kind.startsWith('either:'))return [...new Set(kind.slice(7).split('|').flatMap(k=>targetsOfKind(s,p,c,k)))];
  if(kind.startsWith('seat-permanent:')){
   const [,seat,...filter]=kind.split(':');
   return targetsOfKind(s,p,c,filter.join(':')).filter(id=>s.players[Number(seat)]?.field.some(f=>f.id===id));
  }
  if(kind.startsWith('seat-creature:')){
   const seat=Number(kind.slice('seat-creature:'.length));
   return targetsOfKind(s,p,c,'creature').filter(id=>s.players[seat]?.field.some(f=>f.id===id));
  }
  if(kind==='mentor'){
   const e=support(c).effects.find(e=>e.t==='mentor'),source=onField(s,c.source);
   const power=source&&source.entrySerial===e.entry?pw(source):e.lki;
   return targetsOfKind(s,p,c,'creature-attacking').filter(id=>id!==c.source&&pw(onField(s,id))<power);
  }
  if(kind.startsWith('perm-filter:')){
   const spec=JSON.parse(kind.slice(12)),src=c.source?onField(s,c.source)||c:c;
   if(spec.value?.n===XMARK)spec.value.n=targetBound(s,p,c,XMARK);
   return s.players.flatMap((x,i)=>spec.owner==='own'&&i!==p||spec.owner==='opp'&&i===p?[]:x.field.filter(t=>
    (!spec.other||t.id!==src.id)&&(i===p||!hexproofFrom(t,targetingSource))&&!has(t,'shroud')&&!proFrom(t,src)&&matchesPermanent(s,t,spec)).map(t=>t.id));
  }
  if(kind.startsWith('counter-kinds:')){
   const kinds=kind.slice(14).split(',');
   return s.stack.filter(it=>it.card.id!==c.id&&(it.ability?kinds.includes(it.activated?'activated ability':'triggered ability'):
    kinds.some(k=>/ spell$/.test(k)&&spellTypes(it.card).toLowerCase().split(/\s+/).includes(k.replace(/ spell$/,''))))).map(it=>it.card.id);
  }
  if(kind.startsWith('ability-filter:')){
   const type=kind.slice(15);
   return s.stack.filter(it=>it.card.id!==c.id&&it.ability&&
    (type==='all'||(type==='activated')===!!it.activated)).map(it=>it.card.id);
  }
  if(kind==='spell-controller-gy')return s.stack.filter(item=>!item.ability&&item.card.id!==c.id&&
   stackManaValue(item)<=s.players[item.controller].graveyard.length).map(item=>item.card.id);
  if(kind==='creature-controller-gy')return targetsOfKind(s,p,c,'creature').filter(id=>s.players.some(player=>
   player.field.some(card=>card.id===id&&detainManaValue(card)<=player.graveyard.length)));
  if(kind.startsWith('spell-spec:')){
   const spec=JSON.parse(kind.slice(11)),limit=targetBound(s,p,c,spec.limit?.n);
   return s.stack.filter(it=>!it.ability&&it.card.id!==c.id&&cardMatchesSpec({...it.card,card_faces:null,
    type_line:spellTypes(it.card),cmc:stackManaValue(it),colors:colorsOf(it.card)},spec,limit)).map(it=>it.card.id);
  }
  if(kind.startsWith('spell-mv:')||kind.startsWith('spell-mv-max:')){
   const [limit,value]=kind.split(':'),n=targetBound(s,p,c,Number(value));
   return s.stack.filter(t=>!t.ability&&t.card.id!==c.id&&(limit==='spell-mv-max'?stackManaValue(t)<=n:stackManaValue(t)===n)).map(t=>t.card.id);
  }
  if(kind.startsWith('copy-stack-ability:')){
   const [,owner,spells]=kind.split(':');
   return s.stack.filter(it=>it.card.id!==c.id&&(owner!=='own'||it.controller===p)&&
    (it.ability||spells&&/\b(?:Instant|Sorcery)\b/.test(spellTypes(it.card)))).map(it=>it.card.id);
  }
  if(kind.startsWith('redirect-single:')){
   const type=kind.slice('redirect-single:'.length);
   return s.stack.filter(it=>it.card.id!==c.id&&[].concat(it.target||[]).filter(Boolean).length===1&&
    (type==='spell or ability'||(type==='spell'?!it.ability:it.activated===true))).map(it=>it.card.id);
  }
  if(kind.startsWith('spell-copy-filter:')){
   const {type,owner,notCast,limit}=JSON.parse(kind.slice('spell-copy-filter:'.length)),maximum=targetBound(s,p,c,limit);
   return s.stack.filter(item=>{
    if(item.ability||item.card.id===c.id||owner==='own'&&item.controller!==p||owner==='opp'&&item.controller===p||notCast&&(!item.copy||(item.card.isPrepCopy||item.card.isParadigmCopy||item.card.isCipherCopy)&&!item.spellCopy))return false;
    if(maximum!=null&&stackManaValue(item)>maximum)return false;
    const types=spellTypes(item.card).split(/\s+/).map(t=>t.toLowerCase());
    return !type||(type==='permanent'?types.some(t=>['creature','artifact','enchantment','planeswalker','battle'].includes(t)):type.split(' or ').some(t=>types.includes(t)));
   }).map(it=>it.card.id);
  }
  if(kind.startsWith('spell-color:'))return s.stack.filter(t=>!t.ability&&t.card.id!==c.id&&kind.slice(12).split(',').some(color=>colorsOf(t.card).includes(color))).map(t=>t.card.id);
  if(kind.startsWith('perm-color:'))return s.players.flatMap((x,i)=>x.field.filter(t=>!(i!==p&&hexproofFrom(t,targetingSource))&&!has(t,'shroud')&&!proFrom(t,c.source?onField(s,c.source)||c:c)&&colorsOf(t).includes(kind.slice(11))).map(t=>t.id));
  if(kind==='snow-or-colorless-land')return targetsOfKind(s,p,c,'perm:land').filter(id=>permIs(onField(s,id),[kind]));
  if(kind==='spell-opp')return s.stack.filter(t=>!t.ability&&t.controller!==p&&t.card.id!==c.id).map(t=>t.card.id);
  if(kind.startsWith('attacker-non-color:'))return targetsOfKind(s,p,c,'creature-attacking').filter(id=>!cardColors(onField(s,id)).includes(kind.slice('attacker-non-color:'.length)));
  if(kind==='creature-attacking-grounded')return targetsOfKind(s,p,c,'creature-attacking').filter(id=>!has(onField(s,id),'flying'));
  if(kind==='unblocked-attacker')return targetsOfKind(s,p,c,'creature-attacking').filter(id=>!s.blocks?.[id]);
  if(kind==='creature-blocking'){
   const blocking=Object.values(s.blocks||{}).flat();
   return targetsOfKind(s,p,c,'creature-combat').filter(id=>blocking.includes(id)&&!s.removedBlockers?.includes(id));
  }
  if(kind==='creature-opp-grounded')return targetsOfKind(s,p,c,'creature-opp').filter(id=>!has(onField(s,id),'flying'));
  if(kind==='spell-or-ability')return s.stack.filter(t=>t.card.id!==c.id).map(t=>t.card.id);
  if(kind.startsWith('spell'))return s.stack.filter(t=>!t.ability&&t.card.id!==c.id&&(kind==='spell'||(kind.startsWith('spell-of:')?permIs(t.card,kind.slice(9).split(',')):(kind==='spell-creature')===isCreature(t.card)))).map(t=>t.card.id);
  const players=s.players.map((_,i)=>i).filter(i=>playerTargetable(s,p,i,targetingSource));
  if(kind==='player')return players.map(i=>'player'+i);
  if(kind==='opponent')return players.filter(i=>i!==p).map(i=>'player'+i);
  if(kind==='player-or-walker'||kind==='opponent-or-walker')return [...players.filter(i=>kind==='player-or-walker'||i!==p).map(i=>'player'+i),...s.players.flatMap((x,i)=>x.field.filter(t=>isWalker(t)&&!(i!==p&&hexproofFrom(t,targetingSource))&&!has(t,'shroud')&&!proFrom(t,c)).map(t=>t.id))];
  if(kind==='gy-own-other-creature')return targetsOfKind(s,p,c,'gy-own-creature').filter(id=>id!==(c.source||c.id));
  if(kind==='gy-own-spirit')return s.players[p].graveyard.filter(c=>subtype(c,'Spirit')).map(c=>c.id);
  if(kind.startsWith('gy-')&&kind.includes(':mv<=')){
   const [base,mv]=kind.split(':mv<='),limit=targetBound(s,p,c,Number(mv));
   return targetsOfKind(s,p,c,base).filter(id=>evidenceManaValue(inGy(s,id).c)<=limit);
  }
  if(kind.startsWith('gy-spec:')){
   const {spec,own,opp,other}=JSON.parse(kind.slice(8)),limit=targetBound(s,p,c,spec.limit?.n);
   return s.players.flatMap((x,i)=>own&&i!==p||opp&&i===p?[]:x.graveyard.filter(card=>(!other||card.id!==(c.source||c.id))&&cardMatchesSpec(card,spec,limit)).map(card=>card.id));
  }
  if(kind.startsWith('gy-')){const own=kind.startsWith('gy-own'),opp=kind.startsWith('gy-opp'),want=kind.endsWith('creature')?c2=>isCreature(c2):kind.endsWith('perm')?c2=>permanentCard(c2):kind.endsWith('nonlandperm')?c2=>permanentCard(c2)&&!isLand(c2):kind.endsWith('spell')?spellCard:kind.endsWith('sorcery')?c2=>/\bSorcery\b/.test(String(c2.type_line||'').split(' // ')[0]):/-(artifact|enchantment|land)$/.test(kind)?c2=>new RegExp('\\b'+kind.split('-').pop()+'\\b','i').test(c2.type_line||''):()=>true;return s.players.flatMap((x,i)=>own&&i!==p||opp&&i===p?[]:x.graveyard.filter(want).map(g=>g.id));}
  if(kind.startsWith('perm-own:')){
   const ts=kind.slice(9).split(',');return s.players[p].field.filter(t=>!has(t,'shroud')&&!proFrom(t,c.source?onField(s,c.source)||c:c)&&permIs(t,ts)).map(t=>t.id);
  }
  if(kind.startsWith('perm-opp:')){const ts=kind.slice(9).split(',');return s.players.flatMap((x,i)=>i===p?[]:x.field.filter(t=>!hexproofFrom(t,targetingSource)&&!has(t,'shroud')&&!proFrom(t,c.source?onField(s,c.source)||c:c)&&permIs(t,ts)).map(t=>t.id));}
  if(kind.startsWith('perm:')){const ts=kind.slice(5).split(',');return s.players.flatMap((x,i)=>x.field.filter(t=>!(i!==p&&hexproofFrom(t,targetingSource))&&!has(t,'shroud')&&!proFrom(t,c.source?onField(s,c.source)||c:c)&&permIs(t,ts)).map(t=>t.id));}
  const fighting=['attack-priority','block','block-priority','end-combat'].includes(s.phase);
  const creatures=s.players.flatMap((x,i)=>x.field.filter(t=>isCreature(t)&&!(i!==p&&hexproofFrom(t,targetingSource))&&!has(t,'shroud')&&!proFrom(t,c.source?onField(s,c.source)||c:c)&&(kind!=='creature-opp'||i!==p)&&(kind!=='creature-own'||i===p)&&(kind!=='creature-own-legendary'||i===p&&/\bLegendary\b/.test(t.type_line||''))&&(kind!=='creature-own-commander'||i===p&&!!t.isCommander)&&(kind!=='creature-own-other'||i===p&&t.id!==(c.source||c.id))&&(kind!=='creature-tapped'||t.tapped)&&(!kind.startsWith('creature-non:')||!(['white','blue','black','red','green'].includes(kind.slice(13))?cardColors(t).includes({white:'W',blue:'U',black:'B',red:'R',green:'G'}[kind.slice(13)]):new RegExp('\\b'+kind.slice(13)+'\\b','i').test(t.type_line||'')))&&(kind!=='creature-flying'||has(t,'flying'))&&(!kind.startsWith('creature-pow>=')||pw(t)>=Number(kind.slice(14)))&&(!kind.startsWith('creature-pow<=')||pw(t)<=Number(kind.slice(14)))&&(!kind.startsWith('creature-mv<=')||Number(t.cmc||0)<=Number(kind.slice(13)))&&(kind!=='creature-attacking'||fighting&&s.attackers.includes(t.id))&&(kind!=='creature-combat'||fighting&&(s.attackers.includes(t.id)||Object.values(s.blocks||{}).flat().includes(t.id)))).map(t=>t.id));
  const walkers=kind==='any'?s.players.flatMap((x,i)=>x.field.filter(t=>isWalker(t)&&!(i!==p&&hexproofFrom(t,targetingSource))&&!has(t,'shroud')&&!proFrom(t,c.source?onField(s,c.source)||c:c)).map(t=>t.id)):[];
  return kind==='any'||kind==='creature-or-player'?[...players.map(i=>'player'+i),...creatures,...walkers]:creatures;
 }
 // Ward {N}: a spell that targets an opponent's creature with ward costs {N} more (paid up front, as Arena asks).
 function lessGeneric(cost,n,force){if(n<=0&&!force)return cost;let gen=0;const rest=String(cost).replace(/\{(\d+)\}/g,(a,d)=>{gen+=Number(d);return '';});return (gen-n>0?'{'+(gen-n)+'}':'')+rest;}
 function matchesDiscountTarget(s,p,id,rule){
  if(rule.spellSpec){
   const item=s.stack.find(item=>!item.ability&&item.card.id===id);
   return !!item&&cardMatchesSpec({type_line:spellTypes(item.card),cmc:stackManaValue(item),colors:colorsOf(item.card)},rule.spellSpec);
  }
  const card=onField(s,id),spec=rule.targetSpec;
  if(!card||rule.attackingNontoken&&!s.attackers.includes(id))return false;
  const own=s.players[p].field.includes(card);
  return (!spec.owner||own===(spec.owner==='own'))&&matchesPermanent(s,card,spec);
 }
 function nextDiscountMatches(rule,c){
  const types=spellTypes(c);
  switch(rule.scope){
   case 'noncreature':return !/\bCreature\b/.test(types);
   case 'instant or sorcery':return /\b(?:Instant|Sorcery)\b/.test(types);
   case 'face-down creature':return !!c.faceDown&&/\bCreature\b/.test(types);
   case 'subtype':return !support(c).isAdventure&&subtype(c,rule.subtype);
   default:return true;
  }
 }
 function reduction(s,p,c,target,kicked){const prof=support(c),x=s.players[p];let n=kicked?(prof.bargainDiscount||0):0;const t=target&&!String(target).startsWith('player')?onField(s,target):null;
  for(const L of prof.less||[]){if((L.spellSpec||L.targetSpec)&&[].concat(target||[]).some(id=>matchesDiscountTarget(s,p,id,L)))n+=L.n;else if(L.count)n+=L.n*countOf(s,x,L.count,c);else if(L.targetMV!=null&&[].concat(target||[]).some(id=>{const card=onField(s,id);return card&&detainManaValue(card)===L.targetMV;}))n+=L.n;else if(L.cond&&meetsCondition(s,p,c,L.cond))n+=L.n;else if(L.each==='creature-all')n+=L.n*s.players.reduce((k,y)=>k+y.field.filter(isCreature).length,0);else if(L.each==='opponents')n+=L.n*s.players.filter((o,i)=>i!==p&&!o.eliminated).length;else if(L.each==='opponents-damaged')n+=L.n*s.players.filter((o,i)=>i!==p&&!o.eliminated&&s.hurt?.[i]===s.turn).length;else if(L.each==='permanent-colors')n+=L.n*new Set(x.field.flatMap(colorsOf)).size;else if(L.each==='artifact')n+=x.field.filter(f=>/\bArtifact\b/.test(f.type_line||'')).length;else if(L.each==='attacked')n+=L.n*(s.declaredAttackers?.turn===s.turn?s.declaredAttackers.ids.length:0);else if(L.each==='party')n+=L.n*['Cleric','Rogue','Warrior','Wizard'].filter(k=>x.field.some(f=>isCreature(f)&&subtype(f,k))).length;else if(L.priorSpell&&x.spellTurn===s.turn||L.target&&t&&(L.target==='tapped'?t.tapped:L.target==='attacking'?s.attackers.includes(t.id):Object.values(s.blocks||{}).flat().includes(t.id)))n+=L.n;}
  for(const rule of x.nextSpellDiscounts||[])if(nextDiscountMatches(rule,c))
   n+=rule.affinity?countOf(s,x,rule.affinity,c):rule.n;
  for(const {f,h} of hooksOf(x,'affinityGrant'))if(castMatches(h.kind,c,kicked))n+=countOf(s,x,h.count,f);
  for(const y of s.players)for(const f of y.field){const r=support(f).reduce;if(!r||y!==x&&!r.all||r.otherOwner&&(c.ownerSeat??c.owner??p)===p||r.second&&(x.spellTurn!==s.turn||x.spellsCast!==1)||r.chosen&&!(f.chosenType&&subtype(c,f.chosenType)))continue;if((r.color?cardColors(c).includes(r.color):castMatches(r.kind,c,false)&&!(r.pow&&!(Number(c.power)>=r.pow))))n+=r.n*(r.count?countOf(s,y,r.count,f):1);}return n;}
 function hasConvoke(s,p,c){return support(c).convoke||isCreature(c)&&s.players[p].field.some(f=>support(f).grantsCreatureConvoke);}
 function costFor(s,p,c,target,opts){if(!opts?.alt&&!['flashback','granted-flashback'].includes(opts?.grave)&&support(c).freeCmd&&s.players[p]?.field.some(f=>f.isCommander))return '';return manaPaymentPlan(s,p,c,target,opts).cost;}
 function topPermission(s,p,c){
  const x=s.players[p];if(!c||x.library[0]?.id!==c.id)return null;
  const land=isLand(c),available=[];
  for(const source of x.field)for(const [i,rule] of (support(source).topPlay||[]).entries()){
   if(land?!rule.land:!rule.spell||rule.min&&Number(c.cmc||0)<rule.min||rule.pmax!==undefined&&base(c.power)>rule.pmax)continue;
   if(rule.own&&s.active!==p||rule.once&&source.topUses?.[i]===s.turn||rule.attacked&&source.attackedTurn!==s.turn)continue;
   if(!land){
    const kind=rule.kind,type=String(c.type_line||'').split(' // ')[0];
    if(kind==='creature spells of the chosen type'&&!(isCreature(c)&&source.chosenType&&subtype(c,source.chosenType)))continue;
    if(kind==='creature and enchantment'&&!permIs(c,['creature','enchantment']))continue;
    if(kind==='instant or sorcery'&&!/\b(?:Instant|Sorcery)\b/.test(type))continue;
    if(kind==='artifact or colorless'&&!permIs(c,['artifact'])&&cardColors(c).length)continue;
    if(kind==='mutant, ninja, or turtle'&&!['Mutant','Ninja','Turtle'].some(t=>subtype(c,t)))continue;
    if(['creature','artifact','ally','spider','bird'].includes(kind)&&!permIs(c,[kind]))continue;
   }
   available.push({source,i,once:rule.once});
  }
  return available.find(r=>!r.once)||available[0]||null;
 }
 function revealedTop(s,p){
  const x=s.players[p],c=x.library[0];
  return c&&!c.hidden&&x.field.some(f=>support(f).libraryReveal)?c:null;
 }
 function visibleTop(s,p){
  const x=s.players[p],c=x.library[0];
  return revealedTop(s,p)||(c&&!c.hidden&&(x.field.some(f=>support(f).libraryPeek)||topPermission(s,p,c))?c:null);
 }
 function replicateCost(s,p,c){
  return support(c).replicate||(costOf(c)&&subtype(c,'Sliver')&&s.players[p].field.some(f=>support(f).sliverReplicate)?costOf(c):null);
 }
 function manaPaymentPlan(s,p,c,target,opts){const helper=opts?.grave==='harmonize'&&opts.harmony&&harmonizeChoices(s,p).find(f=>f.id===opts.harmony);
  const prof=support(c),count=prof.strivePaid??(Array.isArray(target)?target.length:target?1:0);
  const replicate=replicateCost(s,p,c);
  const revealTax=prof.revealCost&&!beholdChoices(s,p,c).some(card=>card.id===opts?.behold)?'{'+prof.revealCost.mana+'}':'';
  const beholdTax=prof.beholdTax&&!beholdChoices(s,p,c).some(card=>card.id===opts?.behold)?'{'+prof.beholdTax+'}':'';
  const bend=waterbendCost(c,opts);
  const squad=prof.squad?prof.squad.repeat(Math.min(30,Math.max(0,opts?.squad|0))):'';
  const paidExtra=opts?.extra==='pay-mana'?prof.additionalPayment?.mana||'':'';
  const tax=s.players[p].commandZone?.some(card=>card.id===c.id)?2*(c.commandCasts||0):0;
  const printed=(costForBase(s,p,c,target,opts)+(tax?'{'+tax+'}':'')+paidExtra+(bend?'{'+bend+'}':'')+squad+beholdTax+revealTax+(prof.strive?prof.strive.repeat(Math.max(0,count-1)):'')+
   (replicate?replicate.repeat(Math.min(30,Math.max(0,opts?.replicate|0))):'')).replaceAll('{X}',prof.x?'{'+Math.max(0,opts?.x|0)+'}':'{X}');
  const raw=lessGeneric(printed,reduction(s,p,c,target,opts?.kicked)+(helper?Math.max(0,pw(helper)):0),tax>0)+(opts?.kicked&&support(c).kicker?support(c).kicker:'')+(opts?.buyback&&support(c).buyback?support(c).buyback:'')+(entwineAll(support(c),opts?.mode)?support(c).entwine:'');const sp=support(c).spree?(opts?.mode!==null&&opts?.mode!==undefined?modeList(opts.mode).map(i=>support(c).modes[i]?.cost||'').join(''):support(c).modes.map(m=>m.cost).sort((a,b)=>a.length-b.length)[0]):'';const amount=sp?lessGeneric(raw+sp,0,true):raw;
  const flexible=isCreature(c)&&s.players[p].field.some(f=>support(f).creatureManaAny);
  const cost=flexible?lessGeneric(amount.replace(/\{[WUBRGC](?:\/[WUBRG])?\}/g,'{1}'),0,true):amount;
  const delve=delved(s,p,c,cost);
  const markers=(c.exilePermission?.anyMana&&impulsePlayable(s,c,p)?'{any-type}':'')+(bend?'{waterbend:'+bend+'}':'')+
   (hasConvoke(s,p,c)?'{convoke}':'')+(prof.improvise?'{improvise}':'')+
   (prof.isAdventure||c.faceDown?s.players[p]?.field.some(f=>support(f).spendOnly==='powerstone')?'{for:!}':'':
    (prof.adamantColor||s.players[p]?.field.some(f=>support(f).spendOnly))?'{for:'+c.id+'}':'');
  return {cost:delve.cost+markers,delve:delve.n};
 }
 function delveCards(s,p,c){const rank=g=>(/\bLand\b/.test(g.type_line||'')?0:support(g).flashback||g.layout==='transform'?3:/\bCreature\b/.test(g.type_line||'')?2:1);return s.players[p].graveyard.filter(g=>g.id!==c.id).slice().sort((a,b)=>rank(a)-rank(b));}
 function delved(s,p,c,cost){if(!support(c).delve)return {cost,n:0};let gen=0;const rest=String(cost).replace(/\{(\d+)\}/g,(a,d)=>{gen+=Number(d);return '';});const n=Math.min(gen,delveCards(s,p,c).length);return {cost:(gen-n?'{'+(gen-n)+'}':'')+rest,n};}
 function cardColors(c){
  const printed=c.abilityProfile?.fusedColors||printedOrAnimatedColors(c);
  const colors=c.animation?.colors?.length||!c.copiedAddedColors?printed:[...new Set([...printed,...c.copiedAddedColors])];
  const after=c.animation?.colors?.length?c.animation.stamp||0:0;
  return (c.colorChanges||[]).reduce((current,change)=>change.stamp<=after?current:
   change.add?[...new Set([...current,...change.colors])]:change.colors,colors);
 }
 const colorsOf=c=>{const k=cardColors(c);return k.length?k:(c.colors||[]).filter(x=>ANY_COLOR.includes(x));};
 const isRoomCard=c=>c.layout==='split'&&c.card_faces?.every(face=>face.type_line==='Enchantment — Room');
 const unlockedRoomNames=c=>isRoomCard(c)?c.card_faces.filter((_,i)=>(c.roomDoors||0)&(1<<i)).map(face=>face.name):[];
 const roomCosts=c=>c.card_faces.filter((f,i)=>c.roomDoors&(1<<i)).map(f=>f.mana_cost).join('');
 const printedOrAnimatedColors=c=>c.animation?.colors?.length?c.animation.colors:c.copiedColor?[c.copiedColor]:(support(c).kw||[]).includes('devoid')?[]:c.token_color!=null?
  [...new Set(String(c.token_color).toLowerCase().split(/[^a-z]+/).map(color=>COLOR_OF[color]).filter(Boolean))]:[...new Set([...(c.roomDoors!==undefined?roomCosts(c):costOf(c)).matchAll(/\{([^}]+)\}/g)]
  .flatMap(m=>m[1].split('/').filter(k=>ANY_COLOR.includes(k))))];
 function costForBase(s,p,c,target,opts){
  const wards=[...new Set([].concat(target||[]))].map(id=>onField(s,id)).filter(t=>t&&!s.players[p].field.includes(t)).reduce((n,t)=>n+kwN(t,'ward'),0);
  const flashExtra=!opts?.offer&&needsFlashSurcharge(s,p,c)?support(c).flashSurcharge:'';
  const alt=opts?.alt==='prototype'?support(c).prototypeCost?.mana_cost:ALT_MANA.includes(opts?.alt)?support(c)[opts.alt]:null;
  const offerCost=opts?.offer&&(s.pending?.card===c.id?s.pending.costOverride:opts.offerCost);
  const blightFee=opts?.kicked?'':support(c).blightFee||'';
  return (opts?.faceDown?'{3}':opts?.offer?offerCost||'':c.plottedTurn!=null?'':c.foretoldTurn!=null?support(c).foretell:opts?.grave==='flashback'?support(c).flashback:opts?.grave==='escape'?support(c).escape.cost:opts?.grave==='beam'?support(c).beam:opts?.grave==='mayhem'?support(c).mayhem:opts?.grave==='harmonize'?support(c).harmonize:opts?.warp?support(c).warp:opts?.sneak?support(c).sneak:opts?.alt==='airbend'?'{2}':opts?.alt==='pitch'||opts?.alt==='freeCast'?'':opts?.alt==='flexPay'?support(c).flexPay.cost||'':alt||costOf(c))+flashExtra+blightFee+(wards?'{'+wards+'}':'');
 }
 const sorceryTime=(s,p)=>s.active===p&&['main1','main2'].includes(s.phase)&&!s.stack.length;
 const ownsExiled=(s,p,c)=>s.players[p]?.exile.some(card=>card.id===c.id);
 function grantExilePlay(s,p,card,e,source){
  if(e.duration==='controlled'){
   const live=s.players[p].field.find(c=>c.id===source.id);
   if(!live||(source.sourceOccurrence&&source.sourceOccurrence!==fieldOccurrence(live.id,live.entrySerial)))return;
  }
  const endStep=e.duration==='nextEndStep',beforeOwnEnd=s.active===p&&!['end','discard','cleanup-priority'].includes(s.phase);
  card.exilePermission={seat:p,duration:e.duration||'turn',turn:s.turn,ownTurn:(s.players[p].turnsTaken||0)+(endStep&&beforeOwnEnd?0:1),
   spellOnly:e.spellOnly,...(e.group?{group:e.group}:{}),
   ...(e.duration==='controlled'?{source:source.id,sourceEntry:source.entrySerial}:{})};
 }
 function endControlledPermissions(s,source){
  for(const x of s.players){
   for(const c of x.exile)if(c.exilePermission?.duration==='controlled'&&c.exilePermission.source===source.id)delete c.exilePermission;
   for(const c of [...x.field,...(x.phased||[])])if(c.untapLocks)c.untapLocks=c.untapLocks.filter(lock=>lock.id!==source.id);
  }
 }
 function impulsePlayable(s,c,p=null){
  const rule=c.exilePermission;
  if(rule&&(p===null||rule.seat===p)){
   const turns=s.players[rule.seat].turnsTaken||0;
   if(rule.duration==='indefinite'||rule.duration==='turn'&&rule.turn===s.turn||
    rule.duration==='controlled'&&s.players[rule.seat].field.some(source=>source.id===rule.source&&source.entrySerial===rule.sourceEntry)||
    rule.duration==='nextStart'&&turns<rule.ownTurn||
    rule.duration==='nextEndStep'&&(turns<rule.ownTurn||turns===rule.ownTurn&&s.active===rule.seat&&!['end','discard','cleanup-priority'].includes(s.phase))||
    rule.duration==='nextEnd'&&
    (turns<rule.ownTurn||turns===rule.ownTurn&&s.active===rule.seat))return true;
  }
  if(p!==null&&!ownsExiled(s,p,c))return false;
  if(!c.mayPlayThrough)return c.mayPlay>=s.turn;
  const {seat,ownTurn}=c.mayPlayThrough,n=s.players[seat].turnsTaken||0;
  return n<ownTurn||n===ownTurn&&s.active===seat;
 }
 function exileCastable(s,c,p=null){
  if(impulsePlayable(s,c,p))return !isLand(c)||!c.exilePermission?.spellOnly;
  if(p!==null&&!ownsExiled(s,p,c))return false;
  if(!c.hidden&&!c.faceDown&&support(c).castFromExile)return !isLand(c);
  return c.foretoldTurn!=null?c.foretoldTurn<s.turn:c.onAdventure||c.warpExiledTurn!=null&&c.warpExiledTurn<s.turn||c.plottedTurn!=null&&c.plottedTurn<s.turn;
 }
 const allExile=s=>s.players.flatMap(x=>x.exile);
 function consumeSharedExilePlay(s,p,c){
  const group=c.exilePermission?.group;
  if(!group||!impulsePlayable(s,c,p))return;
  for(const other of allExile(s))if(other.exilePermission?.group===group)delete other.exilePermission;
 }
 const exileLands=(s,p,face=0)=>allExile(s).filter(c=>(face?support({...c,face:0}).modal?.kind==='land':isLand(c))&&
  !c.exilePermission?.spellOnly&&impulsePlayable(s,c,p));
 function canPlot(s,p,c){return !!(support(c).plot&&support(c).kind!=='manual'&&s.players[p].hand.includes(c)&&!s.pending&&!s.result&&s.priority===p&&sorceryTime(s,p)&&payment(s.players[p],support(c).plot));}
 function canUnlock(s,p,c,door){
  const x=s.players[p],room=c&&support(c).room,chosen=room?.doors[door];
  return !!(chosen&&Number.isInteger(door)&&!(c.roomDoors&(1<<door))&&x.field.includes(c)&&!s.result&&!s.pending&&
   s.priority===p&&sorceryTime(s,p)&&payment(x,chosen.cost));
 }
 function doorOpened(s,p,c,door){
  const prof=support(c),chosen=prof.room.doors[door];c.roomDoors=(c.roomDoors||0)|(1<<door);
  if(!prof.teamBase&&support(c).teamBase)c.baseEffectStamp=(s.continuousSerial=(s.continuousSerial||0)+1);
  log(s,(p?who(s,p)+' unlocks ':'You unlock ')+chosen.name+'.');
  if(chosen.unlock)queueRulesTrigger(s,p,c,chosen.unlock);
  if(c.roomDoors===3)queueEerie(s,p);
 }
 function unlock(s,p,id,door){
  const x=s.players[p],c=x.field.find(f=>f.id===id);
  if(!canUnlock(s,p,c,door))throw Error('You cannot unlock that door now.');
  const cost=support(c).room.doors[door].cost;spend(s,x,payment(x,cost),cost);doorOpened(s,p,c,door);check(s);
 }
 function plot(s,p,id){
  const x=s.players[p],c=x.hand.find(f=>f.id===id);
  if(!c||!canPlot(s,p,c))throw Error('You cannot plot that card now.');
  const cost=support(c).plot;
  spend(s,x,payment(x,cost),cost);x.hand.splice(x.hand.indexOf(c),1);x.exile.push(c);
  markPlotted(s,p,c);check(s);
 }
 function markPlotted(s,p,c){
  c.plottedTurn=s.turn;
  log(s,(p?who(s,p)+' plots ':'You plot ')+c.name+'.');
  const r=support(c).plotTrigger;
  if(r)queueRulesTrigger(s,p,c,r);
 }
 function canSuspend(s,p,c){
  const x=s.players[p],rule=support(c).suspend;
  return !!rule&&support(c).kind!=='manual'&&x.hand.includes(c)&&!s.result&&!s.pending&&s.priority===p&&
   !['opening','attack','block','discard'].includes(s.phase)&&canCastNow(s,p,c,{suspending:true})&&!!payment(x,rule.cost);
 }
 function canForetell(s,p,c){
  const x=s.players[p],prof=support(c);
  return prof.kind!=='manual'&&!!prof.foretell&&x.hand.includes(c)&&s.active===p&&s.priority===p&&
   !s.result&&!s.pending&&!['opening','attack','block','discard'].includes(s.phase)&&!!payment(x,'{2}');
 }
 function foretell(s,p,id){
  const x=s.players[p],c=x.hand.find(h=>h.id===id);
  if(!c||!canForetell(s,p,c))throw Error('That card cannot be foretold now.');
  spend(s,x,payment(x,'{2}'),'{2}');x.hand.splice(x.hand.indexOf(c),1);x.exile.push(c);
  c.foretoldTurn=s.turn;log(s,(p?who(s,p)+' foretells ':'You foretell ')+'a card.');check(s);
 }
 function suspend(s,p,id){
  const x=s.players[p],c=x.hand.find(h=>h.id===id);
  if(!c||!canSuspend(s,p,c))throw Error('That card cannot be suspended now.');
  const {n,cost}=support(c).suspend;
  spend(s,x,payment(x,cost),cost);x.hand.splice(x.hand.indexOf(c),1);x.exile.push(c);
  c.suspended=true;
  addCounters(s,c,{time:n});log(s,c.name+' is suspended with '+n+' time counters.');check(s);
 }
 function sneakAttackers(s,p){
  if(s.active!==p||s.phase!=='block-priority'||s.priority!==p||s.pending||s.result)return [];
  return s.players[p].field.filter(c=>isCreature(c)&&s.attackers.includes(c.id)&&!s.blocks?.[c.id]);
 }
 function ninjutsuChoices(s,p,c){
  const x=s.players[p],prof=support(c),ability=prof.ninjutsu;
  if(!ability||prof.kind==='manual'||s.active!==p||s.priority!==p||s.pending||s.result||
   !['block-priority','first-strike-priority','end-combat'].includes(s.phase)||
   !(x.hand.includes(c)||ability.command&&x.commandZone.includes(c))||
   splitSecondOnStack(s))return [];
  return x.field.filter(f=>isCreature(f)&&s.attackers.includes(f.id)&&!s.blocks?.[f.id]&&
   payment(sacForMana(f)?{...x,field:x.field.filter(g=>g!==f)}:x,ability.cost));
 }
 function ninjutsu(s,p,id,attackerId){
  const x=s.players[p],c=[...x.hand,...x.commandZone].find(f=>f.id===id);
  const attacker=c&&ninjutsuChoices(s,p,c).find(f=>f.id===attackerId);
  if(!attacker)throw Error('Choose an unblocked attacker and pay the ninjutsu cost.');
  const ability=support(c).ninjutsu,zone=x.hand.includes(c)?'hand':'commandZone';
  const payer=sacForMana(attacker)?{...x,field:x.field.filter(f=>f!==attacker)}:x;
  const defender=s.defOf?.[attacker.id]??nextPlayer(s,p),walker=s.attackAt?.[attacker.id];
  c.ninjutsuMark??=(s.ninjutsuSerial=(s.ninjutsuSerial||0)+1);
  spend(s,x,payment(payer,ability.cost),ability.cost);
  leaveField(s,attacker,'hand');log(s,attacker.name+' returns to its owner’s hand for ninjutsu.');
  queueRulesTrigger(s,p,c,{text:ability.command?'Commander ninjutsu':'Ninjutsu',
   effects:[{t:'ninjutsu',zone,mark:c.ninjutsuMark,defender,walker}]});
  check(s);
 }
 const FACE_FIELDS=['name','type_line','oracle_text','layout','mana_cost','cmc','power','toughness','loyalty',
  'card_faces','keywords','colors','color_identity','image_uris','scryfall_uri','abilityProfile'];
 function faceDownView(c,mode){
  const prof=support(c);
  if(!mode&&(prof.kind==='manual'||!prof.conceal))return null;
  const view={...c},ward=mode==='cloak'||!mode&&prof.conceal.kind==='disguise';
  view.hiddenFace=Object.fromEntries(FACE_FIELDS.filter(k=>c[k]!==undefined).map(k=>[k,c[k]]));
  for(const k of FACE_FIELDS)delete view[k];
  Object.assign(view,{faceDown:true,faceDownMode:mode||prof.conceal.kind,name:'Face-down creature',type_line:'Creature',mana_cost:'',cmc:0,
   oracle_text:ward?'Ward {2}':'',power:'2',toughness:'2',face:0});
  return view;
 }
 function makeFaceDown(c,mode){
  const view=faceDownView(c,mode);for(const k of FACE_FIELDS)delete c[k];Object.assign(c,view);
 }
 function revealFace(c){
  if(!c.hiddenFace)return;
  const printed=c.hiddenFace;
  delete c.hiddenFace;delete c.faceDown;delete c.faceDownMode;
  for(const k of FACE_FIELDS)delete c[k];
  Object.assign(c,printed);
 }
 function revealDeparture(s,c){
  delete c.colorChanges;
  if(!c.hiddenFace)return;
  revealFace(c);log(s,'Face-down card revealed: '+c.name+'.');
 }
 function canCastFaceDown(s,p,c){
  const x=s.players[p],view=faceDownView(c);
  return !!(view&&s.priority===p&&!s.pending&&!s.result&&!['opening','attack','block','discard'].includes(s.phase)&&
   (x.hand.includes(c)||x.commandZone.includes(c)||x.exile.includes(c)&&impulsePlayable(s,c)||topPermission(s,p,c))&&
   canCastNow(s,p,view)&&payment(x,costFor(s,p,view,null,{faceDown:true})));
 }
 function turnUpOptions(s,p,c){
  if(!c?.hiddenFace||!s.players[p].field.includes(c)||s.priority!==p||s.pending||s.result||
   ['opening','attack','block','discard'].includes(s.phase)||p!==s.active&&s.players[s.active].field.some(f=>support(f).preventOpponentTurnUp))return [];
  const original=c.hiddenFace,options=[support(original).conceal],mana=original.card_faces?.[0]?.mana_cost??original.mana_cost;
  if(['manifest','cloak'].includes(c.faceDownMode)&&/\bCreature\b/.test(original.card_faces?.[0]?.type_line||original.type_line||'')&&mana)
   options.push({kind:'mana',cost:mana.replaceAll('{X}','{0}')});
  return options.filter(Boolean);
 }
 function turnUpCost(s,p,c,kind){
  return turnUpOptions(s,p,c).find(x=>(!kind||x.kind===kind)&&payment(s.players[p],x.cost))||null;
 }
 function turnFaceUp(s,p,id,kind){
  const x=s.players[p],c=x.field.find(f=>f.id===id),choice=turnUpCost(s,p,c,kind);
  if(!choice)throw Error('This permanent cannot be turned face up now.');
  const pay=payment(x,choice.cost);spend(s,x,pay,choice.cost);revealFace(c);
  if(choice.kind==='megamorph')addCounters(s,c,{'+1/+1':1});
  log(s,c.name+' turns face up.');
  const rule=support(c);
  if(rule.turnUpCounters)addCounters(s,c,rule.turnUpCounters);
  if(rule.onFaceUp)queueRulesTrigger(s,p,c,rule.onFaceUp);
  for(const {f,h} of hooksOf(x,'turnFaceUp')){
   const counters=[{t:'counters',subject:c.id,entry:c.entrySerial,n:1}];
   if(h.alsoSelf)counters.push({t:'counters',subject:f.id,entry:f.entrySerial,n:1});
   queueRulesTrigger(s,p,f,{text:h.text,effects:counters});
  }
  check(s);
 }
 const ALT_MANA=['freeCast','airbend','awaken','dash','blitz','impending','evoke','prowl','freerunning','surge','prototype','pitch','flexPay'];
 function flexPayChoices(s,p,c){
  const rule=support(c).flexPay;
  if(!rule||['life','mana'].includes(rule.action))return null;
  const zone=rule.action==='discard'?'hand':'field';
  if(rule.web)return s.players[p].field.filter(f=>isCreature(f)&&(f.tapped||!sacForMana(f)&&manaColors(f).length))
   .sort((a,b)=>Number(b.tapped)-Number(a.tapped)).map(f=>f.id);
  return s.players[p][zone].filter(c=>rule.land?isLand(c)&&(rule.land==='basic'?/\bBasic\b/.test(sourceTypes(c)):matchesLandSource(c,rule.land)):
   isCreature(c)&&(rule.color?!c.token&&colorsOf(c).includes(rule.color):!c.tapped)).map(c=>c.id);
 }
 function flexPayAvailable(s,p,c){
  const rule=support(c).flexPay,x=s.players[p];
  if(!rule||x.life<(rule.life||0)||rule.requireLand&&!x.field.some(f=>isLand(f)&&matchesLandSource(f,rule.requireLand)))return false;
  const attacking=['attack-priority','block','block-priority','first-strike-priority','end-combat'].includes(s.phase)?s.attackers.length:0;
  if(rule.need==='four or more creatures are attacking'&&attacking<4||
   rule.need==='exactly one creature is attacking'&&attacking!==1||
   rule.need==='an opponent drew three or more cards this turn'&&!s.players.some((o,i)=>i!==p&&o.drawT===s.turn&&o.drawN>=3))return false;
  return (flexPayChoices(s,p,c)?.length??1)>=(rule.n||1);
 }
 function pitchChoices(s,p,c){
  const pitch=support(c).pitch;
  return pitch?s.players[p].hand.filter(h=>h.id!==c.id&&colorsOf(h).includes(pitch.color)).map(h=>h.id):[];
 }
 function prototypeView(c){
  const characteristics=support(c).prototypeCost;
  return characteristics?{...c,...characteristics,cmc:manaValueOfCost(characteristics.mana_cost)}:c;
 }
 function becomePrototype(c){
  const view=prototypeView(c);
  if(view===c)return;
  const {mana_cost,power,toughness,cmc}=c;c.prototypeOriginal={mana_cost,power,toughness,cmc};
  Object.assign(c,{mana_cost:view.mana_cost,power:view.power,toughness:view.toughness,cmc:view.cmc});
 }
 function resetPrototype(c){if(c.prototypeOriginal){Object.assign(c,c.prototypeOriginal);delete c.prototypeOriginal;}}
 const creatureSubtypes=c=>[...new Set([...String(c.animation?.type||String(c.card_faces?.[c.face||0]?.type_line||c.type_line||'').split(' // ')[0].split('—')[1]||'').trim().split(/\s+/).filter(Boolean),...(c.tempSubtypes||[]),...(c.attachedSubtypes||[])])];
 function freeCastSource(s,p,c){
  const x=s.players[p],profile=support(c);
  if(isLand(c)||profile.kind==='manual'||c.plottedTurn!=null||c.foretoldTurn!=null)return null;
  const hand=x.hand.some(card=>card.id===c.id),exile=allExile(s).some(card=>card.id===c.id&&exileCastable(s,card,p));
  const type=profile.isAdventure?c.card_faces?.[1]?.type_line||spellTypes(c):sourceTypes(c);
  return x.field.find(source=>{
   const r=support(source).freeCastGrant;
   if(!r||r.once&&source.freeCastUsedTurn===s.turn||r.zone==='hand'&&!hand||r.zone==='exile'&&!exile)return false;
   if(r.creatureLimit&&manaValueOfCost(costOf(c))>x.field.filter(isCreature).length)return false;
   return !r.subtype||String(type.split('—')[1]||'').trim().split(/\s+/).includes(r.subtype)||
    !profile.isAdventure&&subtype(c,r.subtype);
  })||null;
 }
 function canAlt(s,p,c,kind){
  const prof=support(c),hit=s.players[p].combatCast;
  if(kind==='freeCast')return !!freeCastSource(s,p,c);
  if(kind==='airbend')return !!c.airbent&&s.players[p].exile.some(card=>card.id===c.id)&&!isLand(c)&&prof.kind!=='manual';
  if(!ALT_MANA.includes(kind)||!(kind==='prototype'?prof.prototypeCost:prof[kind])||prof.kind==='manual'||c.plottedTurn!=null||c.foretoldTurn!=null)return false;
  if(kind==='awaken')return !prof.modes&&!prof.strive&&s.players[p].field.some(isLand);
  if(kind==='flexPay')return !prof.extraCost&&flexPayAvailable(s,p,c);
  if(kind==='pitch')return !prof.extraCost&&(!prof.pitch.notOwnTurn||s.active!==p)&&pitchChoices(s,p,c).length>0;
  if(kind==='surge')return s.players[p].spellTurn===s.turn;
  if(kind==='freerunning')return hit?.turn===s.turn&&hit.freerunning;
  if(kind==='prowl')return hit?.turn===s.turn&&(hit.all||has(c,'changeling')||creatureSubtypes(c).some(t=>hit.types.includes(t)));
  return true;
 }
 function needsFlashSurcharge(s,p,c){
  const prof=support(c);
  return !!(prof.flashSurcharge&&!prof.flash&&!prof.instant&&!sorceryTime(s,p)&&!s.players[p].field.some(f=>has(f,'flash-all')));
 }
 function passesCombatTiming(s,p,c){
  const {defenseTiming,combatTiming}=support(c);
  if(defenseTiming)return s.phase==='attack-priority'&&s.attackedPlayers?.includes(p);
  if(!combatTiming)return true;
  const {step,turn,blockers}=combatTiming,phase=s.phase;
  if(turn&&(s.active===p)!==(turn==='your'))return false;
  if(step==='the declare attackers step')return phase==='attack-priority';
  if(step==='the declare blockers step')return phase==='block-priority';
  const before=['begin-combat','attack-priority'].includes(phase);
  const after=['block-priority','first-strike-priority'].includes(phase)||phase==='end-combat'&&s.combatDeclared;
  return blockers==='before'?before:blockers==='after'?after:before||after||phase==='end-combat';
 }
 function spellTypes(c){const prof=support(c);return prof.fusedTypes||(prof.isAdventure?(prof.instant?'Instant':'Sorcery'):sourceTypes(c).split('—')[0]);}
 function castingLimited(s,p,c){
  const x=s.players[p],types=spellTypes(c);
  const reached={all:x.spellTurn===s.turn,noncreature:x.ncTurn===s.turn&&!/\bCreature\b/.test(types),
   nonartifact:x.nonartifactTurn===s.turn&&!/\bArtifact\b/.test(types)};
  return s.players.some(y=>hooksOf(y,'castLimit').some(({h})=>reached[h.kind]));
 }
 function legendarySpellAllowed(s,p,c){
  return !/^Legendary (?:Instant|Sorcery)\b/.test(spellTypes(c))||
   s.players[p].field.some(f=>/\bLegendary\b/.test(sourceTypes(f))&&(isCreature(f)||isWalker(f)));
 }
 function splitSecondOnStack(s){
  return s.stack.some(it=>!it.ability&&(has(it.card,'split second')||it.kicked&&support(it.card).kickSplitSecond));
 }
 function canCastNow(s,p,c,opts){
  if(!legendarySpellAllowed(s,p,c))return false;
  if(castingLimited(s,p,c)||!passesCombatTiming(s,p,c))return false;if(support(c).aftermath===true&&opts?.grave!=='aftermath')return false;if(support(c).suspend&&!costOf(c)&&!opts?.suspending&&opts?.alt!=='freeCast')return false;if(c.plottedTurn!=null&&(c.plottedTurn>=s.turn||!sorceryTime(s,p)))return false;if(splitSecondOnStack(s))return false;if(s.active!==p&&s.players[s.active]?.field.some(f=>has(f,'silence-my-turn')))return false;if(opts?.sneak)return !!(support(c).sneak&&support(c).kind!=='manual'&&c.plottedTurn==null&&sneakAttackers(s,p).some(a=>a.id===opts.sneak));if(!isLand(c)&&support(c).kind!=='manual'&&s.players[p].field.some(f=>has(f,'flash-all')))return true;const prof=support(c);if(s.players[p].sorceryFlashTurn===s.turn&&(prof.isAdventure?!prof.instant:/\bSorcery\b/.test(sourceTypes(c))))return true;if(prof.beholdFlash&&beholdChoices(s,p,c).some(card=>card.id===opts?.behold))return true;if(prof.flashSurcharge&&prof.kind!=='manual')return true;if(prof.flashCondition&&meetsCondition(s,p,c,prof.flashCondition))return true;if(s.players[p].field.some(f=>support(f).flashSpells?.some(spec=>cardMatchesSpec({type_line:spellTypes(c)},spec))))return true;if(prof.kind==='manual'){if(prof.as==='land')return false;if(prof.as==='instant'||prof.flash)return true;return s.active===p&&['main1','main2'].includes(s.phase)&&!s.stack.length;}if(['creature','permanent','aura','planeswalker'].includes(prof.kind)&&!prof.flash||prof.kind==='spell'&&!prof.instant)return s.active===p&&['main1','main2'].includes(s.phase)&&!s.stack.length;return ['creature','permanent','aura','spell','planeswalker'].includes(prof.kind);}
 function painFrom(x,ids,cost){const used=ids.filter(id=>!ids.waterbendIds?.has(id)).map(id=>x.field.find(c=>c.id===id)).filter(Boolean),pains=used.filter(f=>support(f).pain),free=used.filter(f=>!support(f).pain);
  let need=[...String(cost||'').matchAll(/\{([WUBRG](?:\/[WUBRG])?)\}/g)].map(m=>m[1]);const left=free.slice();
  need=need.filter(sym=>{const i=left.findIndex(f=>sym.split('/').some(k=>manaColors(f).includes(k)));if(i<0)return true;left.splice(i,1);return false;});return Math.min(need.length,pains.length);}
 function addedCounters(s,c,adds){
  if(c.addingEntryCounters)return;
  if(Object.values(adds||{}).some(n=>n>0)){c.counterPutTurn=s.turn;const q=s.players.findIndex(x=>x.field.includes(c));if(q>=0&&isCreature(c))s.players[q].counterCreatureTurn=s.turn;}
  {const p=s.players.findIndex(x=>x.field.includes(c));if(p>=0)for(const {f,h} of hooksOf(s.players[p],'otherCounterAdded'))
   if((h.key==='*'?Object.values(adds||{}).some(n=>n>0):adds?.[h.key]>0)&&!(h.other&&f.id===c.id)&&matchesPermanent(s,c,h.spec))(s.tapTriggers||=[]).push({p,source:f,r:h.r});}
  const hooks=(support(c).hooks||[]).filter(h=>h.on==='counterAdded'&&(h.key==='*'?Object.values(adds||{}).some(n=>n>0):adds?.[h.key]>0)&&
   (h.at==null||c.counters[h.key]>=h.at&&c.counters[h.key]-adds[h.key]<h.at));
  if(!hooks.length)return;
  const p=s.players.findIndex(x=>x.field.includes(c));
  if(p<0)return;
  for(const h of hooks){
   const n=h.key==='*'?Object.values(adds).reduce((a,b)=>a+b,0):adds[h.key];
   for(let i=0;i<(h.batch?1:n);i++)(s.tapTriggers||=[]).push({p,source:c,r:bindEvent(h.r,null,h.batch?n:1,null)});
  }
 }
 function addCounters(s,c,adds){
  if(adds?.['+1/+1']>0){
   const controller=s.players.find(player=>player.field.includes(c));
   const extra=controller?hooksOf(controller,'extraPlusCounter').filter(({f,h})=>
    (!c.addingEntryCounters||f.incomingEvent!==c.incomingEvent)&&(!h.creature||isCreature(c))).length:0;
   if(extra)adds={...adds,'+1/+1':adds['+1/+1']+extra};
  }
  c.counters||={};
  for(const [kind,n] of Object.entries(adds||{}))c.counters[kind]=(c.counters[kind]||0)+n;
  addedCounters(s,c,adds);
 }
 function spendShield(c){if(!(c.counters?.shield>0))return false;c.counters.shield--;return true;}
 function damageTrigger(s,p,c,kind,n,rule=null,subject=null,seat=null){
  const triggers=s.damageTriggers||=[];
  const existing=triggers.find(t=>t.event===s.damageEvent&&t.p===p&&t.source.id===c.id&&t.kind===kind&&t.subject?.id===subject?.id&&t.seat===seat);
  if(existing)existing.n+=n;
  else triggers.push({event:s.damageEvent,p,source:{id:c.id,name:c.name,entrySerial:c.entrySerial,sourceType:sourceTypes(c),colors:colorsOf(c)},kind,n,rule,subject:subject?{id:subject.id,entrySerial:subject.entrySerial}:null,seat});
 }
 function noteDamage(s,target,n,source,controller,combat=false){
  if(n<=0)return;
  if(target.id)target.damagedTurn=s.turn;
  const live=source&&onField(s,source.id),c=live&&(source.entrySerial==null||live.entrySerial===source.entrySerial)?live:null,p=c?s.players.findIndex(x=>x.field.includes(c)):controller;
  if(source?.id&&p>=0&&s.players[p]){
   const x=s.players[p],ids=x.sourcesDealtDamage?.turn===s.turn?x.sourcesDealtDamage.ids:[],id=source.id+'@'+(c?.entrySerial??'');
   if(!ids.includes(id))ids.push(id);
   x.sourcesDealtDamage={turn:s.turn,ids};
  }
  if(c){
   const prof=support(c),seat=s.players.indexOf(target);
   if(seat>=0)for(const h of prof.hooks||[])if(h.on==='damageToPlayer'&&(!h.opponent||p!==seat))
    (s.tapTriggers||=[]).push({p,source:c,r:{...h.r,thatPlayer:seat}});
   for(const [i,h] of (prof.hooks||[]).entries())if(h.on==='dealtDamage'&&(!h.combat||combat)&&
    (h.kind==='a creature'?target.id&&isCreature(target):seat>=0&&(h.kind!=='an opponent'||p!==seat)))
     damageTrigger(s,p,c,'dealt-'+i,n,h.r,h.kind==='a creature'?target:null,seat<0?null:seat);
   if(prof.damageLife||has(c,'damage-gain'))damageTrigger(s,p,c,'gain',n);
   for(const [seat,x] of s.players.entries())for(const aura of x.field)
    if(aura.attachedTo===c.id&&support(aura).damageLifeAura)damageTrigger(s,seat,aura,'gain',n);
   if(prof.damageKill&&target.id&&isCreature(target)){
    const hits=target.damageSources?.turn===s.turn?target.damageSources.cards:[];
    if(!hits.some(h=>h.id===c.id&&h.entry===c.entrySerial))hits.push({id:c.id,entry:c.entrySerial});
    target.damageSources={turn:s.turn,cards:hits};
   }
  }
  if(target.id){
   attachedTapOrDamage(s,target,true);
   const seat=s.players.findIndex(x=>x.field.includes(target));
   if(seat>=0)for(const [i,h] of (support(target).hooks||[]).entries())
    if(h.on==='receivedDamage')damageTrigger(s,seat,target,'received-'+i,n,h.r);
  }
  if(target.id&&support(target).damageReceived){
   const p=s.players.findIndex(x=>x.field.includes(target));
   if(p>=0)damageTrigger(s,p,target,'drain',n);
  }
 }
 function remainingDamage(s,to,n,source,controller,combat=false){
  if(n<=0||!to)return 0;
  const live=source&&onField(s,source.id),dealer=live?s.players.findIndex(x=>x.field.includes(live)):controller;
  if(live&&isCreature(live)&&live.enteredTurn===s.turn&&dealer>=0)
   n*=2**hooksOf(s.players[dealer],'newCreatureDamageDouble').length;
  const defended=s.players.indexOf(to);
  if(defended>=0)n*=2**playerAuraRules(s,defended,'doubleDamage').length;
  if(to.preventAttackDamage===s.turn&&s.attackers.includes(source?.id))return 0;
  if(to.id&&source&&proFrom(to,source))return 0;
  const pool=to.preventDamage;
  if(pool?.turn===s.turn&&pool.n===null)return 0;
  const blocked=pool?.turn===s.turn?Math.min(n,pool.n):0;
  if(n>blocked&&to.id&&spendShield(to))return 0;
  if(blocked)pool.n-=blocked;
  if(n>blocked&&to.id&&support(to).phantomPrevention){
   if(to.phantomDamageEvent!==s.damageEvent){
    to.phantomDamageEvent=s.damageEvent;
    if(to.counters?.['+1/+1']>0)to.counters['+1/+1']--;
   }
   return 0;
  }
  noteDamage(s,to,n-blocked,source,controller,combat);
  return n-blocked;
 }
 function damagePlayer(s,p,n,source,controller){
  const x=s.players[p],dealt=remainingDamage(s,x,n,source,controller);
  if(dealt){(s.hurt||={})[p]=s.turn;loseLife(s,x,dealt);}
  return dealt;
 }
 function attachedTapOrDamage(s,victim,damage){
  if(!isOn(s,victim))return;
  for(const [p,x] of s.players.entries())for(const source of x.field){
   const text=source.attachedTo===victim.id&&support(source).destroyOnTapOrDamage;
   if(!text)continue;
   const r={text,effects:[{t:'destroy',eventSubject:true,subjectId:victim.id,subjectEntry:victim.entrySerial}]};
   if(damage)damageTrigger(s,p,source,'attachment-tap-or-damage',1,r,victim);
   else (s.tapTriggers||=[]).push({p,source,r});
  }
 }
 function untapLocked(s,c,step){
  return (c.untapLocks||[]).some(lock=>(!lock.stepOnly||step)&&s.players[lock.seat].field.some(source=>
   source.id===lock.id&&source.entrySerial===lock.entry));
 }
 function untapPermanent(s,c,step=false){
  if(c.tapped&&untapLocked(s,c,step))return false;
  if(c.tapped&&c.counters?.stun>0){c.counters.stun--;return false;}
  if(c.tapped){
   for(const [p,x] of s.players.entries())for(const source of x.field)if(source.attachedTo===c.id)
    for(const r of support(source).attachmentUntaps||[])(s.tapTriggers||=[]).push({p,source,r});
  }
  c.tapped=false;return true;
 }
 function tapPermanent(s,p,c,actor=p){
  if(c.tapped)return;
  const first=c.tappedOnTurn!==s.turn;c.tappedOnTurn=s.turn;
  c.tapped=true;attachedTapOrDamage(s,c,false);
  for(const h of support(c).hooks||[])if(h.on==='selfTap'&&(!h.own||s.active===p)&&(!h.counter||c.counters?.[h.counter]>0)&&
   (!h.r.cond||meetsCondition(s,p,c,h.r.cond))){
   const seen=c.onceTapRules||={};
   if(h.once&&seen[h.r.text]===s.turn)continue;
   if(h.once)seen[h.r.text]=s.turn;
   (s.tapTriggers||=[]).push({p,source:c,r:h.r});
  }
  if(first&&s.active===p&&isCreature(c))for(const {f,h} of hooksOf(s.players[p],'firstFriendlyTap'))
   (s.tapTriggers||=[]).push({p,source:f,r:{text:h.text,effects:[{t:'untapTarget',eventSubject:true,subjectId:c.id,subjectEntry:c.entrySerial}]}});
  if(actor!==p&&actor>=0)for(const {f,h} of hooksOf(s.players[actor],'tapOpponent'))if(permIs(c,[h.kind]))
   (s.tapTriggers||=[]).push({p:actor,source:f,r:h.r});
  const r=support(c).onTap;
  for(const trigger of [r,...backupTriggers(c,'becomes tapped')].filter(Boolean))
   (s.tapTriggers||=[]).push({p,source:{id:c.id,name:c.name,oracle_text:c.oracle_text,image_uris:c.image_uris},r:trigger});
 }
 function flushTapTriggers(s){
  const queue=s.tapTriggers||[];s.tapTriggers=[];
  for(const {p,source,r} of queue)if(p>=0&&!s.players[p].eliminated)queueRulesTrigger(s,p,source,r);
 }
 function expend(s,p,paid){
  if(!paid)return;
  const x=s.players[p],prior=x.expendedTurn===s.turn?x.expended||0:0;
  x.expendedTurn=s.turn;x.expended=prior+paid;
  for(const {f,h} of hooksOf(x,'expend'))if(prior<h.n&&x.expended>=h.n)
   (s.tapTriggers||=[]).push({p,source:f,r:h.r});
 }
 function spend(s,x,ids,cost){
  const p=s.players.indexOf(x);
  if(ids.lifePaid){loseLife(s,x,ids.lifePaid);log(s,(p?who(s,p)+' pays ':'You pay ')+ids.lifePaid+' life for Phyrexian mana.');}
  cost=ids.manaCost??cost;
  if(cost!==undefined){const n=painFrom(x,ids,cost);if(n){const dealt=damagePlayer(s,p,n);if(dealt)log(s,(p?who(s,p)+' takes ':'You take ')+dealt+' damage from painlands.');}}
  for(const id of ids){
   if(String(id).startsWith('pool-')){x.pool=(x.pool||[]).filter(u=>u.id!==id);continue;}
   const f=x.field.find(c=>c.id===id);if(!f)continue;
   tapPermanent(s,p,f);
   if(ids.waterbendIds?.has(id))continue;
   if(ids.chargeUses?.includes(id))f.counters.charge--;
   if(ids.manaDamageIds?.has(id)){
    const dealt=damagePlayer(s,p,support(f).damageMana.n,f,p);
    if(dealt)log(s,f.name+' deals '+dealt+' damage to '+(p?who(s,p):'you')+'.');
   }
   if(support(f).lifeTap){loseLife(s,x,support(f).lifeTap);log(s,f.name+': '+(p?who(s,p)+' pays ':'you pay ')+support(f).lifeTap+' life.');}
   if(support(f).sticky)f.frozen=true;
   if(sacForMana(f)){sacrificePermanent(s,f);log(s,f.name+' is sacrificed for mana.');}
  }
 }
 // Cast a copy of a prepared creature's spell; the creature stops being prepared.
 function castPrepared(s,p,id,target,selected,opts){const x=s.players[p],src=x.field.find(f=>f.id===id&&f.prepared&&support(f).prepare);if(!src)throw Error('That creature is not prepared.');const pr=support(src).prepare,f1=src.card_faces?.[1]||{};
  const cp={name:f1.name||pr.advName,type_line:f1.type_line||'',mana_cost:pr.advCost,oracle_text:f1.oracle_text||'',id:src.id+'-prep'+(s.prepSerial=(s.prepSerial||0)+1),owner:p,isPrepCopy:true,abilityProfile:pr,tapped:false,damage:0,boost:0};
  x.hand.push(cp);try{castInner(s,p,cp.id,target,selected,{...opts,prepared:false});}catch(e){const i=x.hand.indexOf(cp);if(i>=0)x.hand.splice(i,1);throw e;}src.prepared=false;log(s,src.name+' is no longer prepared.');}
 function stackManaValue(item){
  const cost=costOf(item.card);
  return manaValueOfCost(cost)+(item.x||0)*(cost.match(/\{X\}/g)||[]).length;
 }
 function manaValueOfCost(cost){
  return [...String(cost||'').matchAll(/\{([^}]+)\}/g)].reduce((n,[,v])=>n+(/^\d+$/.test(v)?Number(v):v==='X'?0:v.startsWith('2/')?2:1),0);
 }
 function offerFaces(s,p,c){
  const L=s.pending;
  if(L?.mode!=='castOffer'||L.controller!==p||L.card!==c?.id||s.result||
   splitSecondOnStack(s)||
   s.active!==p&&s.players[s.active].field.some(f=>has(f,'silence-my-turn')))return [];
  const base={...c,face:0,abilityProfile:undefined},prof=support(base);
  const faces=[{face:0,card:base}];
  if(prof.modal)faces.push({face:1,card:{...base,face:1}});
  if(prof.prototypeCost&&prof.kind!=='manual')faces.push({face:0,alt:'prototype',card:prototypeView(base)});
  if(prof.adventure)faces.push({face:0,adventure:true,card:{...base,abilityProfile:prof.adventure}});
  return faces.filter(({card})=>!isLand(card)&&legendarySpellAllowed(s,p,card)&&!castingLimited(s,p,card)&&passesCombatTiming(s,p,card)&&(L.cap==null||manaValueOfCost(costOf(card))<=L.cap));
 }
 function castOffered(s,p,id,target,selected,opts){
  const x=s.players[p],L=s.pending;
  const c=(L?.zone==='graveyard'?s.players[L.owner]?.graveyard:x.exile)?.find(g=>g.id===id);
  const face=c&&offerFaces(s,p,c).find(f=>f.face===(opts.face||0)&&!!f.adventure===!!opts.adventure&&f.alt===opts.alt);
  if(!face||opts.faceDown||opts.flashback||opts.warp||opts.sneak||opts.overload||opts.prepared||opts.disturb)
   throw Error('This card cannot be cast for this effect.');
  const oldFace=c.face,oldProfile=c.abilityProfile;
  c.face=face.face;c.abilityProfile=face.card.abilityProfile;
  if(face.alt==='prototype')becomePrototype(c);
  s.pending=null;
  try{castInner(s,p,id,target,selected,{...opts,x:0},L);}
  catch(e){c.face=oldFace;c.abilityProfile=oldProfile;resetPrototype(c);s.pending=L;throw e;}
  finishCastOffer(s,p,L,true);
 }
 function cast(s,p,id,target,selected=null,opts={}){
  if(opts.fuse){
   if(opts.alt||opts.warp||opts.sneak||opts.grave||opts.flashback||opts.offer||opts.disturb||opts.adventure||opts.overload||opts.prepared||opts.faceDown||opts.face)
    throw Error('Fuse is only available when casting both halves from your hand.');
   const card=s.players[p].hand.find(c=>c.id===id),view=card&&fusedView(card);
   if(!view)throw Error('Choose a split card with Fuse from your hand.');
   const profile=card.abilityProfile;card.abilityProfile=view.abilityProfile;
   try{return castInner(s,p,id,target,selected,opts);}
   catch(error){if(profile)card.abilityProfile=profile;else delete card.abilityProfile;throw error;}
  }
  if(opts?.offer)return castOffered(s,p,id,target,selected,opts);if(opts?.prepared)return castPrepared(s,p,id,target,selected,opts);
  const x=s.players[p],c=[...x.hand,...allExile(s),...(x.commandZone||[]),...(topPermission(s,p,x.library[0])?[x.library[0]]:[])].find(c=>c.id===id&&(x.library[0]===c||x.hand.includes(c)||x.commandZone?.includes(c)||(exileCastable(s,c,p)||opts?.alt==='airbend'&&c.airbent&&ownsExiled(s,p,c))&&!opts?.adventure));
  if(opts?.faceDown){
   if(!c||opts.alt||opts.adventure||opts.face||opts.warp||opts.sneak||opts.disturb||opts.flashback||opts.grave||opts.overload||!canCastFaceDown(s,p,c))
    throw Error('This card cannot be cast face down now.');
   makeFaceDown(c);
   try{castInner(s,p,id,target,selected,{faceDown:true});}catch(e){revealFace(c);throw e;}return;
  }
  if(opts?.adventure){const adv=c?.abilityProfile?.isAdventure?c.abilityProfile:c&&support(c).adventure;if(!c||!x.hand.includes(c)||!adv)throw Error('That card has no Adventure.');c.abilityProfile=adv;}
  if(opts?.grave==='aftermath'){
   const g=x.graveyard.find(g=>g.id===id),view=g&&graveCasting(s,p,g,'aftermath');
   if(!view)throw Error('That card has no aftermath spell in your graveyard.');
   g.face=1;try{castInner(s,p,id,target,selected,opts);}catch(e){g.face=0;throw e;}return;
  }
  if(opts?.disturb){const g=x.graveyard.find(g=>g.id===id),d=g&&support({...g,face:0}).disturb;if(!d||g.layout!=='transform')throw Error('That card has no disturb.');g.face=1;g.disturbCost=d;
   try{castInner(s,p,id,target,selected,{...opts,flashback:true});}catch(e){g.face=0;delete g.disturbCost;throw e;}delete g.disturbCost;return;}
  if(opts?.overload){const ov=c&&support(c).overload;if(!c||!x.hand.includes(c)||!ov)throw Error('That card has no overload.');c.abilityProfile={...support(c),target:null,effects:ov.effects,advCost:ov.cost,isOverload:true,overload:null};target=null;}
  if(c&&(x.hand.includes(c)||support(c).room)&&(c.layout==='modal_dfc'||c.layout==='split')){if(opts?.face){if(!support({...c,face:0}).modal)throw Error('That card has one face.');c.face=1;}else c.face=0;}
  if(opts?.alt==='prototype'&&c&&canAlt(s,p,c,'prototype'))becomePrototype(c);
  try{castInner(s,p,id,target,selected,opts);}catch(e){if(c&&opts?.alt==='prototype')resetPrototype(c);if((opts?.adventure||opts?.overload)&&c)delete c.abilityProfile;if(opts?.face&&c)c.face=0;throw e;}
 }
 function castInner(s,p,id,target,selected=null,opts={},offer=null){
  const x=s.players[p],c=(offer?.zone==='graveyard'?s.players[offer.owner].graveyard:
   [...x.hand,...allExile(s),...x.graveyard,...(x.commandZone||[]),...x.library.slice(0,1)]).find(c=>c.id===id);
  if(c&&opts.alt==='awaken'){
   const previous=c.abilityProfile;
   c.abilityProfile=awakenView(c).abilityProfile;
   try{return castResolved(s,p,id,target,selected,opts,offer);}
   catch(error){if(previous)c.abilityProfile=previous;else delete c.abilityProfile;throw error;}
  }
  if(!c||!support(c).strive)return castResolved(s,p,id,target,selected,opts,offer);
  const picks=target==null?[]:[].concat(target);
  if(picks.length>striveTargets(s,p,c).length||picks.some(id=>typeof id!=='string'))throw Error('Choose distinct legal targets.');
  const previous=c.abilityProfile;
  c.abilityProfile=striveView(c,picks.length).abilityProfile;
  try{return castResolved(s,p,id,picks.length?picks:null,selected,opts,offer);}
  catch(error){if(previous)c.abilityProfile=previous;else delete c.abilityProfile;throw error;}
 }
 function castResolved(s,p,id,target,selected=null,opts={},offer=null){
  const fb=!!opts?.flashback,grave=opts?.grave,fromGrave=fb||!!grave||offer?.zone==='graveyard',x=s.players[p];
  const graveyard=()=>offer?.zone==='graveyard'?s.players[offer.owner].graveyard:x.graveyard;
  const c=(fromGrave?graveyard():[...x.hand,...allExile(s).filter(e=>e.id===offer?.card&&ownsExiled(s,p,e)||(exileCastable(s,e,p)||opts?.alt==='airbend'&&e.airbent&&ownsExiled(s,p,e))&&!opts?.adventure),...(x.commandZone||[]),...(topPermission(s,p,x.library[0])?[x.library[0]]:[])]).find(c=>c.id===id);if(fb&&c&&!support(c).flashback&&!c.disturbCost)throw Error('That card has no flashback.');if(!c||!offer&&s.priority!==p||['opening','attack','block','discard'].includes(s.phase)||s.result)throw Error('You do not have priority.');
  if(grave&&(!graveCasting(s,p,c,grave)||fb||opts?.warp||opts?.alt&&!(opts.alt==='freeCast'&&['native','retrace','jumpstart','aftermath'].includes(grave))||opts?.sneak||opts?.overload||opts?.adventure||offer))
   throw Error('That graveyard casting cost is unavailable.');
  busy(s);const prof=support(c);if(isLand(c))throw Error('Play lands with a land drop.');
  const beheld=opts.behold==null?null:beholdChoices(s,p,c).find(card=>card.id===opts.behold);
  if(opts.behold!=null&&!beheld)throw Error(prof.revealCost?'Choose a '+prof.revealCost.label+' from your hand.':'Choose a Dragon you control or a Dragon card from your hand.');
  if(!legendarySpellAllowed(s,p,c))throw Error('A legendary spell requires a legendary creature or planeswalker you control.');
  if(castingLimited(s,p,c))throw Error('A permanent limits the spells you may cast this turn.');
  if(!passesCombatTiming(s,p,c))throw Error('This spell can only be cast during its specified combat step.');
  if(!offer&&!canCastNow(s,p,c,opts))throw Error(prof.kind==='creature'?'Cast creatures in your main phase with an empty stack.':'Cast sorceries in your main phase with an empty stack.');
  const X=prof.x&&c.plottedTurn==null&&!opts.warp&&!opts.sneak&&!offer&&!['airbend','freeCast'].includes(opts.alt)?Number(opts.x??0):0;
  if(!Number.isInteger(X)||X<0||X>30)throw Error('Choose X.');
  // Additional cost: the card to discard or the creature to sacrifice is chosen with the spell.
  const flex=opts.alt==='flexPay'?prof.flexPay:null;
  const ec=flex?'flexPay':opts.alt==='pitch'?'pitch':grave==='escape'?'exile':grave==='beam'?'beam':['retrace','jumpstart'].includes(grave)?'discard':prof.extraCost,pick=ec?opts.extra:null;
  const extraPicks=[].concat(pick??[]);
  if(ec==='discard'||ec==='sacrifice'){
   const choices=extraChoices(s,p,c,opts)||[],n=extraPickCount(c,{...opts,x:X});
   if(extraPicks.length!==n||new Set(extraPicks).size!==n||extraPicks.some(id=>!choices.includes(id))){
    if(!prof.additionalSelection)throw Error(ec==='discard'?(grave==='retrace'?'Choose a land card to discard.':prof.discardOrLife!=null?'Choose a discard or pay the life cost.':'Choose a card to discard.'):
     prof.extraSac==='land'?'Choose a land to sacrifice.':prof.extraSac==='artifact-only'?'Choose an artifact to sacrifice.':prof.extraSac?'Choose an artifact or creature to sacrifice.':'Choose a creature to sacrifice.');
    throw Error('Choose '+n+' eligible '+(ec==='discard'?'card'+(n===1?'':'s')+' to discard':'permanent'+(n===1?'':'s')+' to sacrifice')+'.');
   }
  }
  if(ec==='choosePayment'){
   const choices=extraChoices(s,p,c,opts),n=extraPickCount(c,opts);
   if(n===1&&typeof pick!=='string'||extraPicks.length!==n||new Set(extraPicks).size!==n||extraPicks.some(id=>!choices.includes(id)))
    throw Error('Choose a permitted additional cost.');
  }
  const beamReturn=ec==='beam'&&x.field.find(f=>f.id===pick&&extraChoices(s,p,c,opts).includes(f.id));
  if(ec==='beam'&&!beamReturn)throw Error('Choose a creature you control to return for Beam me up.');
  const flexCard=flex&&flexPayChoices(s,p,c);
  const flexPicks=flexCard?[].concat(pick??[]):[];
  if(flexCard&&(flexPicks.length!==(flex.n||1)||new Set(flexPicks).size!==flexPicks.length||flexPicks.some(id=>!flexCard.includes(id))))
   throw Error('Choose '+(flex.n||1)+' eligible card'+(flex.n>1?'s':'')+' for the alternative cost.');
  if(ec==='pitch'&&!pitchChoices(s,p,c).includes(pick))throw Error('Choose a card of the required color from your hand to exile.');
  if(ec==='exile'){
   const ids=extraChoices(s,p,c,opts),n=extraPickCount(c,{...opts,x:X});
   if((n>0&&!Array.isArray(pick))||extraPicks.length!==n||new Set(extraPicks).size!==n||extraPicks.some(id=>!ids.includes(id)))
    throw Error('Choose '+n+' '+(grave==='escape'?'other graveyard cards for escape':'eligible graveyard cards to exile')+'.');
  }
  const helper=opts.harmony&&grave==='harmonize'&&harmonizeChoices(s,p).find(f=>f.id===opts.harmony);
  if(opts.harmony&&!helper)throw Error('Choose an untapped creature you control for harmonize.');
  const warp=!!opts?.warp,sneak=opts?.sneak;
  const alt=opts?.alt;
  if(c.foretoldTurn!=null&&(alt||warp||sneak||fb||offer||opts?.overload||opts?.adventure))
   throw Error('The foretold card uses its foretell cost.');
  const freeSource=alt==='freeCast'?freeCastSource(s,p,c):null;
  if(alt&&(!canAlt(s,p,c,alt)||['flexPay','freeCast'].includes(alt)&&offer||warp||sneak||fb||opts?.overload||opts?.adventure&&alt!=='freeCast'))
   throw Error('That alternative casting cost is unavailable.');
  if(sneak&&(warp||fb||opts?.overload||opts?.adventure))throw Error('Sneak is an alternative casting cost.');
  const returning=sneak?sneakAttackers(s,p).find(a=>a.id===sneak):null;
  const sneakCombat=returning?{defender:s.defOf?.[sneak]??nextPlayer(s,p),attackAt:s.attackAt?.[sneak]}:null;
  if(warp&&(!prof.warp||!x.hand.includes(c)||prof.kind==='manual'||opts?.adventure||opts?.overload))throw Error('Warp can only be paid from your hand.');
  const evidence=opts?.kicked&&prof.evidenceN?(opts.evidence??(s.mode==='bot'&&p===1?evidencePlan(s,p,c,prof.evidenceN):null)):null;
  if(opts?.kicked&&prof.evidenceN&&!validEvidence(s,p,c,evidence,prof.evidenceN))throw Error('Select graveyard cards with total mana value '+prof.evidenceN+' or more.');
  const blightVictim=opts?.kicked&&prof.blightN?blightCreatures(s,p,prof.blightN).find(f=>f.id===opts.kickSac||opts.kickSac==null&&s.mode==='bot'&&p===1):null;
  if(opts?.kicked&&prof.blightN&&!blightVictim)throw Error('Choose a creature you control to blight.');
  const needsSac=opts?.kicked&&['bargain','sacrifice'].includes(prof.optCost);
  const choices=needsSac?kickerChoices(s,p,c):[],chosenId=opts?.kickSac||opts?.bargain;
  const kickerVictim=chosenId?choices.find(f=>f.id===chosenId):choices[0];
  if(needsSac&&!kickerVictim)throw Error(prof.optCost==='bargain'?'Bargain needs an artifact, enchantment or token to sacrifice.':'Choose a permanent to sacrifice for kicker.');
  const contributors=opts?.kicked&&prof.teamwork!=null?teamworkPlan(s,p,c,opts.team):[];
  if(!contributors)throw Error('Choose untapped creatures with enough total power for teamwork.');
  const squad=opts.squad??0;
  if(!Number.isInteger(squad)||squad<0||squad>30||squad&&!prof.squad)throw Error('Choose a valid number of Squad payments.');
  const replicates=opts.replicate??0;
  if(!Number.isInteger(replicates)||replicates<0||replicates>30||replicates&&!replicateCost(s,p,c))throw Error('Choose a valid number of Replicate payments.');
  const conspirators=conspirePlan(s,p,c,opts.conspire);
  if(!conspirators||conspirators.some(f=>f===helper||f===returning||contributors.includes(f)))
   throw Error('Choose two different eligible creatures to tap for each Conspire payment.');
  const casualty=opts.casualty?casualtyChoices(s,p,c).find(f=>f.id===opts.casualty):null;
  if(opts.casualty&&!casualty)throw Error('Choose a creature with enough power to sacrifice for Casualty.');
  if(casualty&&(casualty===kickerVictim||ec==='sacrifice'&&extraPicks.includes(casualty.id)))throw Error('Choose a different creature for each sacrifice cost.');
  if(ec==='sacrifice'&&kickerVictim&&extraPicks.includes(kickerVictim.id))
   throw Error('Choose a different permanent for each sacrifice cost.');
  const mode=prof.modes?opts?.mode:null,kicked=!!(opts?.kicked&&prof.kicker),tk=targetKind(c,mode,kicked);if(prof.modes&&!modesOk(prof,mode,kicked))throw Error('Choose '+((prof.pick||[1,1])[0]===(prof.pick||[1,1])[1]?(prof.pick||[1,1])[0]===2?'two modes':'a mode':'one or more modes')+'.');
  if(tk){
   const legal=legalTarget(s,p,prof.x?{...c,targetX:X}:c,tk,target);
   if(!legal||Array.isArray(legal)&&legal.some((id,i)=>!id&&!(target[i]===null&&tk[i].startsWith('?'))))throw Error('Choose a legal target for each part of the spell.');
  }
  // A cost the engine can't read ({X}, hybrid, Phyrexian…) is paid by hand: tap whichever lands the card asks for.
  const costOptions={kicked,x:X,mode,warp,sneak,alt,grave,extra:opts.extra,harmony:opts.harmony,behold:beheld?.id,replicate:replicates,squad,faceDown:opts.faceDown,offer:!!offer,offerCost:offer?.costOverride,buyback:!!opts?.buyback};
  const cost=fb?(c.disturbCost||prof.flashback)+costForBase(s,p,c,tk?target:null).slice(costOf(c).length)+(pick==='pay-mana'?prof.additionalPayment?.mana||'':''):costFor(s,p,c,tk?target:null,costOptions),avail=x.field.filter(f=>!f.tapped&&manaColors(f).length).map(f=>f.id);
  const paymentOpts={...opts,x:X,target:tk?target:null},extraLife=additionalLife(c,paymentOpts);
  if(extraLife+wardLife(s,p,paymentOpts.target)>x.life)throw Error('You do not have enough life for the cost.');
  const manaPlayer=payingPlayer(s,p,c,paymentOpts);
  const pay=opts.faceDown||fb||grave||warp||sneak||alt||offer||c.plottedTurn!=null||simpleCost(c)?payment(manaPlayer,cost,selected):Array.isArray(selected)&&new Set(selected).size===selected.length&&selected.every(id=>avail.includes(id))?selected:selected===null?[]:null;if(!pay)throw Error(costForBase(s,p,c,tk?target:null)!==costOf(c)?'Ward: this target makes the spell cost '+cost+'.':'Not enough untapped lands of the required colors for '+cost.replace(/\{for:[^}]*\}/,'')+'.');
  const webCreature=flex?.web&&onField(s,flexPicks[0]);
  if(webCreature&&(webCreature===casualty||webCreature===kickerVictim||contributors.includes(webCreature)))throw Error('Choose a different creature for Web-slinging.');
  if(webCreature&&!webCreature.tapped&&!pay.includes(webCreature.id)&&!conspirators.includes(webCreature))throw Error('Web-slinging requires a tapped creature.');
  const webMV=webCreature?detainManaValue(webCreature):null;
  for(const id of tk?new Set([].concat(target)):[]){
   const wt=onField(s,id),life=wt&&!x.field.includes(wt)?kwN(wt,'wardlife'):0;
   if(life){loseLife(s,x,life);log(s,'Ward: '+(p?'opponent pays ':'you pay ')+life+' life.');}
  }
  const dn=prof.delve&&!fb?manaPaymentPlan(s,p,c,tk?target:null,costOptions).delve:0;
  const fromTop=!fb&&x.library[0]===c?topPermission(s,p,c):null;
  const fromHand=x.hand.includes(c);
  const fromZone=fromHand?'hand':fromGrave?'graveyard':fromTop?'library':x.commandZone?.includes(c)?'command':'exile';
  if(fromHand)x.handSpellTurn=s.turn;
  if(warp)s.warpCastTurn=s.turn;
  if(x.nextSpellDiscounts)x.nextSpellDiscounts=x.nextSpellDiscounts.filter(rule=>!nextDiscountMatches(rule,c));
  x.spellsCast=x.spellTurn===s.turn?(x.spellsCast||0)+1:1;x.spellTurn=s.turn;
  {const mv=Number(c.cmc??manaValueOfCost(costOf(c)));if(!(x.bigCast?.turn===s.turn&&x.bigCast.mv>=mv))x.bigCast={turn:s.turn,mv};}
  const types=spellTypes(c);
  if(!/\bCreature\b/.test(types))x.noncreatureCastTurn=s.turn;else x.creatureCastTurn=s.turn;
  if(!/\bArtifact\b/.test(types))x.nonartifactTurn=s.turn;
  if(!/\bCreature\b/.test(types)){x.ncTurn===s.turn?x.nc++:(x.ncTurn=s.turn,x.nc=1);}
  if(castMatches('instant-sorcery',c,kicked)){x.isCasts=x.isCastTurn===s.turn?(x.isCasts||0)+1:1;x.isCastTurn=s.turn;}
  s.spellsThisTurn=(s.spellsThisTurn||0)+1;if(p===s.active)s.activeSpellsThisTurn=(s.activeSpellsThisTurn||0)+1;
  {const cav=pay.map(id=>x.field.find(f=>f.id===id)).find(f=>f&&/cavern/.test(support(f).spendOnly||'')&&spendOk(f,c));if(cav){c.tempKw=[...(c.tempKw||[]),'uncounterable'];log(s,c.name+' can’t be countered ('+cav.name+').');}}
  if(fromTop){x.library.shift();if(fromTop.once)fromTop.source.topUses={...(fromTop.source.topUses||{}),[fromTop.i]:s.turn};}
  if(beheld)beholdDragon(s,p,beheld);
  if(freeSource&&support(freeSource).freeCastGrant?.once)freeSource.freeCastUsedTurn=s.turn;
  expend(s,p,pay.manaSpent);spend(s,x,pay,cost);
  for(const creature of conspirators)tapPermanent(s,p,creature);
  if(dn){const ex=delveCards(s,p,c).slice(0,dn);x.exile.push(...removeFromGraveyard(s,x,ex));log(s,(p?who(s,p)+' exiles ':'You exile ')+dn+' card'+(dn>1?'s':'')+' from the graveyard (delve).');}if(ec==='discard'&&pick!=='pay-life')doDiscard(s,p,extraPicks);if(extraLife){loseLife(s,x,extraLife);log(s,(p?who(s,p)+' pays ':'You pay ')+extraLife+' life.');}if(ec==='sacrifice')sacrificeGroup(s,p,extraPicks);
  if(casualty){sacrificePermanent(s,casualty);log(s,casualty.name+' is sacrificed (Casualty).');}
  if(evidence)exileEvidence(s,p,evidence);
  if(blightVictim)addCounters(s,blightVictim,{'-1/-1':prof.blightN});
  if(kickerVictim){sacrificePermanent(s,kickerVictim);log(s,kickerVictim.name+' is sacrificed ('+(prof.optCost==='bargain'?'bargain':'kicker')+').');}
  if(flex?.action==='discard')doDiscard(s,p,flexPicks);
  else for(const id of flexPicks){
   const f=x.field.find(card=>card.id===id);
   if(flex.action==='tap')tapPermanent(s,p,f);
   else{if(flex.action==='return')leaveField(s,f,'hand');else sacrificePermanent(s,f);log(s,f.name+(flex.action==='return'?' returns to its owner’s hand.':' is sacrificed.'));}
  }
  if(ec==='pitch'){
   const i=x.hand.findIndex(f=>f.id===pick);x.exile.push(...x.hand.splice(i,1));
  }
  if(ec==='exile'){
   const ids=new Set(pick);x.exile.push(...removeFromGraveyard(s,x,x.graveyard.filter(f=>ids.has(f.id))));
  }
  if(ec==='choosePayment'&&!['pay-mana','pay-life'].includes(pick)){
   const action=prof.additionalPayment.action;
   if(action==='tap'){
    for(const id of extraPicks)tapPermanent(s,p,x.field.find(card=>card.id===id));
   }else if(action==='behold'){
    const hand=x.hand.find(card=>card.id===pick),card=hand||x.field.find(card=>card.id===pick);
    if(prof.additionalPayment.noun==='Dragon')beholdDragon(s,p,card);
    else log(s,(p?who(s,p)+' beholds ':'You behold ')+card.name+(hand?' from hand.':'.'));
   }else{
    const permanent=x.field.find(card=>card.id===pick);
    if(!permanent)doDiscard(s,p,[pick]);
    else if(action==='return')leaveField(s,permanent,'hand');
    else sacrificePermanent(s,permanent);
   }
  }
  if(beamReturn){leaveField(s,beamReturn,'hand');log(s,beamReturn.name+' returns to its owner’s hand (Beam me up).');}
  if(helper)tapPermanent(s,p,helper);
  for(const ally of contributors)tapPermanent(s,p,ally);
  if(returning){leaveField(s,returning,'hand');log(s,returning.name+' returns to its owner’s hand (sneak).');}
  const giftTo=kicked&&prof.optCost?.startsWith('gift-')?nextPlayer(s,p):null;
  const fromCmd=!fb&&!!x.commandZone?.includes(c);
  const zone=fromGrave?graveyard():x.hand.includes(c)?x.hand:fromCmd?x.commandZone:fromTop?x.library:s.players.find(player=>player.exile.includes(c)).exile;
  if(!fromGrave&&allExile(s).includes(c))consumeSharedExilePlay(s,p,c);
  if(fromGrave)removeFromGraveyard(s,offer?.zone==='graveyard'?s.players[offer.owner]:x,[c]);
  else if(!fromTop)zone.splice(zone.indexOf(c),1);
  delete c.cipherHost;
  delete c.graveCastTurn;delete c.discardTurn;delete c.flashbackTurn;delete c.airbent;delete c.exilePermission;
  if(fromCmd){c.commandCasts=(c.commandCasts||0)+1;log(s,c.name+' is cast from the command zone.');}c.onAdventure=false;c.mayPlay=0;delete c.mayPlayThrough;delete c.warpExiledTurn;delete c.plottedTurn;delete c.foretoldTurn;
  delete c.copyExileOccurrence;delete c.linkedExile;delete c.craftMark;
  const protectedSpell=x.protectNextSpell===s.turn;
  if(protectedSpell)delete x.protectNextSpell;
  s.stack.push({card:c,controller:p,...(protectedSpell?{protectedSpell:true}:{}),...(pay.adamant?{adamant:true}:{}),...(squad?{squad}:{}),target:tk?target:null,...(fromHand?{fromHand:true}:{}),...(prof.entryPaidCounters?{manaSpent:pay.manaSpent||0}:{}),...(fromGrave?{fromGrave:true}:{}),...(offer?.exileInstead?{graveyardExile:true}:{}),...(pay.lifePaid?{phyrexianPaid:pay.lifePaid}:{}),...(pay.colorsSpent?{colorsSpent:pay.colorsSpent}:{}),...((prof.paidManaArrival||prof.unpaidEntryCounters)?{manaPaid:pay.manaPaid}:{}),...(grave==='mayhem'?{viaMayhem:true}:{}),...(c.isPrepCopy||c.isParadigmCopy||c.isCipherCopy?{copy:true}:{}),...(fb||['flashback','granted-flashback','jumpstart','aftermath','harmonize','beam'].includes(grave)?{flashback:true}:{}),...(grave==='escape'?{escaped:true}:{}),...(prof.modes?{mode}:{}),...(kicked?{kicked:true}:{}),...(beheld?{beheld:true}:{}),...(giftTo!==null?{giftTo}:{}),...(warp?{warp:true}:{}),...(alt?{alt}:{}),...(webMV!=null?{webMV}:{}),...(offer?.kindName==='suspend'?{suspendedCast:true}:{}),...(prof.rebound&&fromHand?{rebound:true}:{}),...(sneakCombat?{sneakCombat}:{}),...(opts?.buyback&&prof.buyback&&!fb&&!['flashback','granted-flashback'].includes(grave)?{buyback:true}:{}),...(prof.x?{x:X}:{})});if(prof.x)c.xPaid=X;s.passes=0;{for(const id of tk?new Set([].concat(target)):[]){const ht=x.field.find(f=>f.id===id),hr=ht&&support(ht).heroic;if(hr){log(s,ht.name+' heroic triggers.');apply(s,p,ht,hr,null);}}}log(s,(p?who(s,p)+' casts ':'You cast ')+c.name+(fromTop?' from the top of the library':'')+(grave?grave==='native'?' from the graveyard':' ('+(grave==='jumpstart'?'jump-start':grave)+')':'')+(fb?(c.disturbCost?' with disturb ('+c.card_faces[1].name+')':' with flashback'):'')+(opts?.adventure?' (Adventure: '+support(c).advName+')':'')+(c.face&&c.layout==='modal_dfc'?' ('+c.card_faces[1].name+')':'')+(warp?' (warp)':'')+(alt?' ('+alt+')':'')+(sneak?' (sneak)':'')+(kicked?' (kicked)':'')+(prof.x?' with X = '+X:'')+(prof.modes?': '+modeList(mode).map(i=>prof.modes[i].text).join(' + '):'.'));
  if(prof.modes&&modeList(mode).length)faceDilemma(s,p);
  if(casualty){
   const spell=s.stack.find(it=>it.card===c);
   if(spell)queueRulesTrigger(s,p,c,{text:'Casualty '+prof.casualty,effects:[{t:'copySpell',spell:clone(spell)}]});
  }
  const original=s.stack.find(it=>it.card===c);
  if(evidence)evidenceTriggers(s,p);
  for(let i=0;original&&i<conspirators.length/2;i++)
   queueRulesTrigger(s,p,c,{text:'Conspire',effects:[{t:'copySpell',spell:clone(original)}]});
  if(original&&x.nextSpellCopies?.length){
   const manaValue=manaValueOfCost(costOf(c))+(original.x||0)*(costOf(c).match(/\{X\}/g)||[]).length;
   x.nextSpellCopies=x.nextSpellCopies.filter(rule=>{
    if(rule.turn!==s.turn)return false;
    if(!castMatches(rule.spellKind,c,kicked)||rule.max!=null&&manaValue>rule.max)return true;
    queueRulesTrigger(s,p,rule.source,{text:'Copy the spell.',effects:[{t:'copySpell',spell:clone(original),count:rule.n}]});
    return false;
   });
  }
  if(original&&prof.commanderSpellCopies)queueRulesTrigger(s,p,c,{text:'Copy for each cast of your commander.',effects:[{t:'commanderSpellCopies',spell:clone(original)}]});
  if(replicates&&original)queueRulesTrigger(s,p,c,{text:'Replicate',effects:[{t:'copySpell',spell:clone(original),count:replicates}]});
  if(has(c,'storm')&&s.spellsThisTurn>1&&original)
   queueRulesTrigger(s,p,c,{text:'Storm',effects:[{t:'copySpell',spell:clone(original),count:s.spellsThisTurn-1}]});
  for(const f of x.field)for(let i=0;i<(support(f).extort||0);i++)
   queueRulesTrigger(s,p,f,{text:'Extort',effects:[{t:'payOffer',cost:'{W/B}',life:0,reward:{effects:[{t:'extort'}]}}]});
  const spellColors=colorsOf(c);
  s.players.forEach((y,j)=>{if(!y.eliminated)for(const {f,h} of hooksOf(y,'colorCast'))
   if(!(h.scope==='own'&&j!==p||h.scope==='opp'&&j===p)){
    const colors=cardColors(c);
    if(h.colors?h.colors.some(k=>colors.includes(k)):h.color==='multicolored'?colors.length>1:h.color==='colorless'?!colors.length:colors.includes(h.color==='chosen'?f.chosenColor:h.color))queueRulesTrigger(s,j,f,h.r);
   }});
  if(original){
   const castMV=stackManaValue(original);
   for(const {f,h} of hooksOf(x,'spellManaValue'))if(castMatches(h.kind,c,kicked))queueRulesTrigger(s,p,f,bindEvent(h.r,null,castMV,p));
   const view={...c,type_line:spellTypes(c),card_faces:null,cmc:castMV,colors:spellColors};
   const history=x.castHistory?.turn===s.turn?x.castHistory.cards:[];
   const publicSpell={type_line:view.type_line,cmc:castMV,colors:spellColors,mana_cost:costOf(c)};
   history.push(publicSpell);x.castHistory={turn:s.turn,cards:history};
   for(const [seat,player] of s.players.entries())if(!player.eliminated)for(const {f,h} of hooksOf(player,'filteredCast')){
    if(h.scope==='own'&&seat!==p||h.scope==='opp'&&seat===p||h.spec&&!cardMatchesSpec(view,h.spec))continue;
    if(h.limit!==null&&(h.order==='less'?castMV>h.limit:h.order==='greater'?castMV<h.limit:castMV!==h.limit))continue;
    if(h.nth&&(h.spec?history.filter(card=>cardMatchesSpec(card,h.spec)).length:history.length)!==h.nth)continue;
    const zones={'your hand':'hand','their hand':'hand','a graveyard':'graveyard','your graveyard':'graveyard',
     'your library':'library','the top of your library':'library',exile:'exile','anywhere other than your hand':'not-hand'};
    if(h.zone&&(zones[h.zone]==='not-hand'?fromZone==='hand':zones[h.zone]!==fromZone))continue;
    if(h.phase&&(h.phase===' during your turn')!==(s.active===seat))continue;
    queueRulesTrigger(s,seat,f,{...h.r,thatPlayer:p});
   }
   x.castColors={turn:s.turn,colors:[...new Set([...(x.castColors?.turn===s.turn?x.castColors.colors:[]),...spellColors])]};
  }
  const manaSpent=pay.manaSpent||0;
  const noncreatureSpell=!!support(c).isAdventure||castMatches('noncreature',c,kicked);
  temporaryEvent(s,p,'cast',c,{kind:noncreatureSpell?'noncreature':'creature',artifact:/\bArtifact\b/.test(types)});
  if(noncreatureSpell)for(const {f,h} of hooksOf(x,'paidNoncreatureCast'))if(manaSpent>=h.min)queueRulesTrigger(s,p,f,h.r);
  for(const {f,h} of hooksOf(x,'noncreatureOrSubtypeCast'))if(noncreatureSpell||
   String(sourceTypes(c).split('—')[1]||'').trim().split(/\s+/).includes(h.subtype))queueRulesTrigger(s,p,f,h.r);
  for(const f of x.field)if(support(f).increment&&(manaSpent>pw(f)||manaSpent>tg(f)))
   queueRulesTrigger(s,p,f,{text:'Increment',effects:[{t:'increment',n:manaSpent,entry:f.entrySerial}]});
  for(const {f,h} of hooksOf(x,'subtypeCast'))if(h.types.some(type=>subtype(c,type)||
   String(types.split('—')[1]||'').trim().split(/\s+/).includes(type)))queueRulesTrigger(s,p,f,h.r);
  if(!/\bCreature\b/.test(types)&&x.nc===1)for(const {f,h} of hooksOf(x,'empowerCast'))queueRulesTrigger(s,p,f,h.r);
  if(castMatches('instant-sorcery',c,kicked))for(const {f,h} of hooksOf(x,'opus'))
   queueRulesTrigger(s,p,f,{...(manaSpent>=5?h.increased:h.normal),text:h.text});
  for(const r of prof.selfCast||[])if(!r.kicked||kicked)queueRulesTrigger(s,p,c,r);
  if(prof.cascade){
   const cap=manaValueOfCost(costOf(c))+X-1;
   for(let i=0;i<prof.cascade;i++)queueRulesTrigger(s,p,c,{text:'Cascade',effects:[{t:'revealCast',kind:'cascade',cap}]});
  }

  taxStep(s,p,s.players.flatMap((y,j)=>j===p||y.eliminated?[]:hooksOf(y,'oppCast').filter(({h})=>castMatches(h.kind,c,kicked)&&!(h.first&&x.nc!==1)).map(o=>({id:o.f.id,owner:j}))));
  s.players.forEach((y,j)=>{if(y.eliminated)return;for(const {f,h} of hooksOf(y,'anyCast'))if(castMatches(h.kind,c,kicked)){log(s,f.name+' triggers.');apply(s,j,f,h.effects,null);}});
  if(fromZone==='exile')for(const {f,h} of hooksOf(x,'playedFromExile'))queueRulesTrigger(s,p,f,h.r);
  for(const f of x.field.slice())for(const r of support(f).castTriggers||[]){
   const nth=r.kind==='instant-sorcery'?x.isCasts:x.spellsCast;
   const mv=[...costOf(c).matchAll(/\{([^}]+)\}/g)].reduce((n,[,symbol])=>n+(/^\d+$/.test(symbol)?Number(symbol):symbol==='X'?X:1),0);
   if(castMatches(r.kind,c,kicked)&&(!r.nth||nth===r.nth)&&(!r.opponentTurn||s.active!==p)&&
    (!r.zone||r.zone===fromZone||r.zone==='not-hand'&&fromZone!=='hand')&&mv>=r.min)queueRulesTrigger(s,p,f,r);
  }
  for(const t of x.tempCastTriggers||[])queueRulesTrigger(s,p,t.source,t.r);
  if(tk&&castMatches('instant-sorcery',c,kicked)&&[].concat(target||[]).some(id=>{
   const target=onField(s,id);return target&&isCreature(target);
  }))for(const {f,h} of hooksOf(x,'repartee'))queueRulesTrigger(s,p,f,h.r);
  if(noncreatureSpell)for(const f of x.field)for(const r of backupTriggers(f,'casts noncreature'))queueRulesTrigger(s,p,f,r);
  onTargets(s,p,tk?target:null,c.id,true);
  if(tk&&target!=null){const mine=[].concat(target).map(id=>onField(s,id)).filter(t=>t&&isCreature(t)&&s.players[p].field.includes(t));
   if(mine.length)for(const {f,h} of hooksOf(s.players[p],'castTargetsAlly'))queueRulesTrigger(s,p,f,h.r);}
  if(/\{X\}/.test(costOf(c)))for(const {f,h} of hooksOf(x,'castXLook'))
   queueRulesTrigger(s,p,f,{...h.r,effects:h.r.effects.map(e=>({...e,n:X}))});
  for(const f of x.field.slice()){const oc=support(f).onCast;if(oc&&castMatches(oc.kind,c,kicked)&&!(oc.chosen&&!(f.chosenType&&subtype(c,f.chosenType)))){log(s,f.name+' triggers.');if(oc.target)trigger(s,p,f,oc);else apply(s,p,f,oc.effects,null);}}
  // Prowess: each noncreature spell gives +1/+1 until end of turn.
  if(!isCreature(c))for(const f of x.field)if(has(f,'prowess')){f.boost=(f.boost||0)+1;log(s,f.name+' gets +1/+1 (prowess).');}
  flushTapTriggers(s);
  if(pay.lifePaid||extraLife||blightVictim||wardLife(s,p,paymentOpts.target))check(s);
 }
 const cap=w=>String(w).replace(/\b[a-z]/g,m=>m.toUpperCase());
 const ROLES={
  Cursed:{bonus:{p:0,q:0,kw:[],base:1},text:'Enchanted creature has base power and toughness 1/1.'},
  Monster:{bonus:{p:1,q:1,kw:['trample']},text:'Enchanted creature gets +1/+1 and has trample.'},
  Royal:{bonus:{p:1,q:1,kw:['ward:1']},text:'Enchanted creature gets +1/+1 and has ward {1}.'},
  Sorcerer:{bonus:{p:1,q:1,kw:[]},attack:{text:'Scry 1.',effects:[{t:'scry',n:1}]},
   text:'Enchanted creature gets +1/+1 and has "Whenever this creature attacks, scry 1."'},
  Wicked:{bonus:{p:1,q:1,kw:[]},dies:[{t:'drain',n:1}],
   text:'Enchanted creature gets +1/+1. When this Aura is put into a graveyard from the battlefield, each opponent loses 1 life.'},
  'Young Hero':{bonus:{p:0,q:0,kw:[]},attack:{text:'Add a +1/+1 counter.',cond:{kind:'toughnessMax',n:3},effects:[{t:'counters',self:true,n:1}]},
   text:'Enchanted creature has "Whenever this creature attacks, if its toughness is 3 or less, put a +1/+1 counter on it."'},
  Virtuous:{bonus:{p:0,q:0,kw:[],per:{n:[1,1],spec:{zone:'field',types:['enchantment']}}},
   text:'Enchanted creature gets +1/+1 for each enchantment you control.'}
 };
 const ARTIFACT_TOKENS={Treasure:'{T}, Sacrifice this artifact: Add one mana of any color.',Food:'{2}, {T}, Sacrifice this artifact: You gain 3 life.',Clue:'{2}, Sacrifice this artifact: Draw a card.',Map:'{1}, {T}, Sacrifice this artifact: Target creature you control explores. Activate only as a sorcery.',Lander:'{2}, {T}, Sacrifice this artifact: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.',
  Blood:'{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card.',
  Powerstone:'{T}: Add {C}. This mana can’t be spent to cast a nonartifact spell.',
  Gold:'Sacrifice this artifact: Add one mana of any color.',
  Heartwood:'{T}: Add {R} or {G}.',Mutagen:'{1}, {T}, Sacrifice this artifact: Put a +1/+1 counter on target creature. Activate only as a sorcery.'};
 function makeArtifactToken(s,p,kind){return {id:'token-'+p+'-'+(s.tokenSerial=(s.tokenSerial||0)+1),owner:p,token:true,name:kind,type_line:'Token Artifact — '+kind,mana_cost:'',oracle_text:ARTIFACT_TOKENS[kind],...(kind==='Heartwood'?{token_color:'red green'}:{}),tapped:false,sick:false,damage:0,boost:0};}
 // Bargain: sacrifice an artifact, enchantment or token (tokens first, then the cheapest).
 function bargainChoices(s,p){return s.players[p].field.filter(f=>f.token||/\b(Artifact|Enchantment)\b/.test(String(f.type_line||'').split(' // ')[0])).sort((a,b)=>(b.token?1:0)-(a.token?1:0)||(a.cmc||0)-(b.cmc||0));}
 function casualtyChoices(s,p,c){
  const minimum=support(c).casualty;
  return minimum==null?[]:s.players[p].field.filter(f=>isCreature(f)&&pw(f)>=minimum)
   .sort((a,b)=>Number(!a.token)-Number(!b.token)||pw(a)+tg(a)-pw(b)-tg(b));
 }
 function dragonsToBehold(s,p,except){
  const x=s.players[p];
  return [...x.field,...x.hand].filter(card=>card.id!==except&&subtype(card,'Dragon'));
 }
 function beholdChoices(s,p,c){
  const prof=support(c);
  return prof.revealCost?s.players[p].hand.filter(h=>h.id!==c.id&&cardMatchesSpec(h,prof.revealCost.spec)):
   prof.behold?dragonsToBehold(s,p,c.id):[];
 }
 function beholdDragon(s,p,card){
  const verb=s.players[p].hand.includes(card)?' reveals ':' chooses ';
  log(s,who(s,p)+verb+card.name+' to behold a Dragon.');
 }
 function conspireCount(s,p,c){
  const colors=colorsOf(c),granted=castMatches('instant-sorcery',c,false)&&colors.some(k=>k==='R'||k==='G')?
   s.players[p].field.filter(f=>support(f).grantsConspire).length:0;
  return (support(c).conspire||0)+granted;
 }
 function conspireChoices(s,p,c){
  if(!conspireCount(s,p,c))return [];
  const colors=colorsOf(c);
  return s.players[p].field.filter(f=>isCreature(f)&&!f.tapped&&colorsOf(f).some(k=>colors.includes(k)));
 }
 function conspirePlan(s,p,c,ids){
  if(ids==null)return [];
  if(!Array.isArray(ids)||ids.length%2||ids.length>2*conspireCount(s,p,c)||new Set(ids).size!==ids.length)return null;
  if(!ids.length)return [];
  const available=conspireChoices(s,p,c),selected=ids.map(id=>available.find(f=>f.id===id));
  return selected.every(Boolean)?selected:null;
 }
 function kickerChoices(s,p,c){
  const prof=support(c);
  if(prof.optCost==='bargain')return bargainChoices(s,p);
  if(prof.blightN)return blightCreatures(s,p,prof.blightN);
  return s.players[p].field.filter(f=>prof.kickSacTypes&&permIs(f,prof.kickSacTypes))
   .sort((a,b)=>Number(!a.token)-Number(!b.token)||(a.cmc||0)-(b.cmc||0));
 }
 function teamworkChoices(s,p){return s.players[p].field.filter(c=>isCreature(c)&&!c.tapped);}
 function teamworkPlan(s,p,c,ids){
  const required=support(c).teamwork,available=teamworkChoices(s,p);
  if(required==null)return [];
  if(ids!==undefined&&ids!==null){
   if(!Array.isArray(ids)||new Set(ids).size!==ids.length)return null;
   const selected=ids.map(id=>available.find(f=>f.id===id));
   return selected.every(Boolean)&&selected.reduce((n,f)=>n+pw(f),0)>=required?selected:null;
  }
  const selected=[];
  let power=0;
  for(const ally of available.filter(f=>pw(f)>0).sort((a,b)=>pw(b)-pw(a))){
   if(power>=required)break;
   selected.push(ally);power+=pw(ally);
  }
  return power>=required?selected:null;
 }
 function harmonizeChoices(s,p){return s.players[p].field.filter(c=>isCreature(c)&&!c.tapped);}
 function harmonizePlan(s,p,c,target,opts){
  const choices=[null,...harmonizeChoices(s,p).sort((a,b)=>pw(b)-pw(a)).map(f=>f.id)];
  return choices.find(harmony=>{
   const trial={...opts,harmony};return payment(payingPlayer(s,p,c,trial),costFor(s,p,c,target,trial));
  });
 }
 function payingPlayer(s,p,c,opts){
  const x=s.players[p],cands=opts?.kicked?kickerChoices(s,p,c):[];
  const id=opts?.kickSac||opts?.bargain,victim=id?cands.find(f=>f.id===id):cands[0];
  const excluded=opts?.kicked?teamworkPlan(s,p,c,opts.team)||[]:[];
  if(victim&&sacForMana(victim))excluded.push(victim);
  if(opts?.alt==='flexPay'&&opts.extra){
   const ids=[].concat(opts.extra);
   for(const chosen of x.field)if(ids.includes(chosen.id)&&(support(c).flexPay?.action==='tap'||sacForMana(chosen)))excluded.push(chosen);
  }
  const casualty=opts?.casualty&&x.field.find(f=>f.id===opts.casualty);
  if(casualty&&sacForMana(casualty))excluded.push(casualty);
  if(opts?.grave==='beam'&&opts.extra){
   const chosen=x.field.find(f=>f.id===opts.extra);if(chosen&&sacForMana(chosen))excluded.push(chosen);
  }
  if(support(c).extraCost==='sacrifice'&&!['flexPay','pitch'].includes(opts?.alt)&&!['escape','retrace','jumpstart'].includes(opts?.grave)){
   const ids=[].concat(opts?.extra??[]);
   excluded.push(...x.field.filter(f=>ids.includes(f.id)&&sacForMana(f)));
  }
  if(support(c).extraCost==='choosePayment'&&opts?.extra){
   const ids=[].concat(opts.extra),tap=support(c).additionalPayment.action==='tap';
   excluded.push(...x.field.filter(f=>ids.includes(f.id)&&(tap||sacForMana(f))));
  }
  if(opts?.grave==='harmonize'&&opts.harmony)excluded.push(x.field.find(c=>c.id===opts.harmony));
  if(Array.isArray(opts?.conspire))excluded.push(...x.field.filter(f=>opts.conspire.includes(f.id)));
  const life=additionalLife(c,opts)+wardLife(s,p,opts?.target);
  const foreign=allExile(s).find(card=>card.id===c.id&&!x.exile.includes(card)&&exileCastable(s,card,p));
  return excluded.length||life||foreign?{...x,life:x.life-life,field:x.field.filter(f=>!excluded.includes(f)),...(foreign?{exile:[...x.exile,foreign]}:{})}:x;
 }
 // Gift: the next opponent gets a card, a tapped Fish or a Food.
 function giveGift(s,j,what){if(s.players[j]?.eliminated||!s.players[j])return;
  if(what==='card'){draw(s,j);log(s,(j?who(s,j):'You')+' draw'+(j?'s':'')+' a card (gift).');}
  else if(what==='fish')apply(s,j,{id:'gift',name:'Gift'},[{t:'tokens',n:1,name:'Fish',kw:[],p:1,q:1,color:'blue',tapped:true}],null);
  else apply(s,j,{id:'gift',name:'Gift'},[{t:'artifactTokens',n:1,kind:cap(what)}],null);}
 function copyValues(c){
  const f=c.layout==='transform'&&c.face?c.card_faces[c.face]:c;
  return Object.fromEntries(['name','type_line','oracle_text','mana_cost','power','toughness','loyalty','layout','card_faces','keywords','image_uris','token_color','copiedColor','copiedAddedColors','copiedFixedStats','role','cmc'].filter(k=>f[k]!==undefined).map(k=>[k,clone(f[k])]));
 }
 function cloneToken(s,p,c,e){
  const token={...copyValues(c),
   id:'token-'+p+'-'+(s.tokenSerial=(s.tokenSerial||0)+1),owner:p,token:true,tapped:!!e.tapped,sick:true,damage:0,boost:0,counters:{}};
  if(token.role){const host=onField(s,c.attachedTo);if(host)token.attachedTo=host.id;}
  if(e.p!=null&&e.q!=null){token.power=String(e.p);token.toughness=String(e.q);token.copiedFixedStats=true;}
  if(e.nonlegendary)token.type_line=token.type_line.replace(/\bLegendary /,'');
  if(e.artifact&&!/\bArtifact\b/.test(token.type_line))token.type_line='Artifact '+token.type_line;
  if(e.addCreature&&!/\bCreature\b/.test(token.type_line.split('—')[0])){
   const [types,subtypes]=token.type_line.split('—').map(part=>part.trim());
   token.type_line=types+' Creature'+(subtypes?' — '+subtypes:'');
  }
  if(e.subtype&&!subtype(token,e.subtype))token.type_line+=(token.type_line.includes('—')?' ':' — ')+e.subtype;
  if(e.kw)token.oracle_text=[...[].concat(e.kw).map(cap),token.oracle_text||''].join('\n');
  if(e.addColor)token.copiedAddedColors=[...new Set([...(token.copiedAddedColors||[]),e.addColor])];
  if(e.granted)token.grantedKw=[e.granted];
  if(e.intrinsicSac)token.oracle_text=(token.oracle_text||'')+'\nAt the beginning of the end step, sacrifice this '+(isCreature(token)?'creature':'artifact')+'.';
  if(e.expires)token.copyExpires={zone:e.expires,turn:s.turn+(s.phase==='end'?1:0)};
  return token;
 }
 function tokenCard(e){
  const type=e.baseType||'Creature',subtype=e.types||(type==='Creature'?e.name:'');
  return {token:true,name:e.named||e.name+' token',type_line:'Token '+(e.legendary?'Legendary ':'')+(e.extraType?cap(e.extraType.toLowerCase())+' ':'')+type+(subtype?' — '+subtype:''),
   mana_cost:'',oracle_text:e.oracle||(e.kw||[]).map(k=>cap(k.replace(/^firebending:(\d+)$/,'firebending $1'))).join(', '),
   ...(type==='Creature'?{power:String(e.p),toughness:String(e.q)}:{}),token_color:e.color};
 }
 function makeToken(s,p,e){return {...tokenCard(e),id:'token-'+p+'-'+(s.tokenSerial=(s.tokenSerial||0)+1),owner:p,tapped:!!e.tapped,sick:!e.baseType,damage:0,boost:0};}
 // What a resolving spell or "enters" ability does.
 function gainLife(s,p,n){if(n<=0||s.players[p].noLifeGainTurn===s.turn||playerAuraRules(s,p,'noLifeGain').length||s.players.some((x,seat)=>!x.eliminated&&
  hooksOf(x,'lifeGainRestriction').some(({h})=>!h.scope||h.scope==='own'&&seat===p||h.scope==='opp'&&seat!==p)))return;n*=2**s.players[p].field.reduce((k,f)=>k+(has(f,'double-gain')?1:0),0);const x=s.players[p];x.life+=n;playerEvent(s,'gain',p,n,{first:x.lifeGained?.turn!==s.turn});x.lifeGained={turn:s.turn,n:(x.lifeGained?.turn===s.turn?x.lifeGained.n:0)+n};s.gainDepth=(s.gainDepth||0)+1;if(s.gainDepth<40)for(const {f,h} of hooksOf(s.players[p],'youGain')){const opp=s.players.map((y,j)=>j!==p&&!y.eliminated?j:null).filter(j=>j!==null);for(const j of h.who==='each'?opp:opp.slice(0,1).map(()=>s.players.length>2?nextPlayer(s,p):opp[0])){loseLife(s,s.players[j],n);log(s,f.name+': '+(j?who(s,j)+' loses ':'you lose ')+n+' life.');}}s.gainDepth--;for(const {f,h} of hooksOf(x,'youGainFixed'))(s.tapTriggers||=[]).push({p,source:f,r:h.r});for(const c of s.players[p].field)if(support(c).lifegain){addCounters(s,c,{'+1/+1':1});}}
 function mill(s,p,n){const x=s.players[p],cards=x.library.splice(0,n);placeInGraveyard(s,x,cards);if(cards.length)log(s,(p?who(s,p)+' mills ':'You mill ')+cards.length+'.');}
 // SCRY / SURVEIL: look at the top cards and choose which go to the bottom (scry) or graveyard (surveil). The practice
 // opponent decides at once; you get a pick screen, and the rest of the spell finishes after it.
 function look(s,p,e,source,rest,target){
  const x=s.players[p],top=x.library.slice(0,e.n);if(e.n>0&&(e.t==='scry'||e.t==='surveil'))x.scryTurn=s.turn;if(!top.length){if(e.n>0)libraryLookEvent(s,p,e.t);apply(s,p,source,rest,target);return;}
  if(s.mode==='bot'&&p===1){const lands=x.field.filter(isLand).length+x.hand.filter(isLand).length,away=top.filter(c=>isLand(c)?lands>=5:Number(c.cmc||0)>lands+2).map(c=>c.id);finishLook(s,p,e.t,away);apply(s,p,source,rest,target);return;}
  s.pending={kind:'look',mode:e.t,n:top.length,name:source.name+' · '+(e.t==='scry'?'Scry ':e.t==='explore'?'Explore ':'Surveil ')+top.length,controller:p,ids:top.map(c=>c.id),source:source.id,rest,target};
 }
 function libraryLookEvent(s,p,mode){
  if(mode!=='scry'&&mode!=='surveil')return;
  for(const {f,h} of hooksOf(s.players[p],'libraryLook'))if(!h.mode||h.mode===mode)
   (s.tapTriggers||=[]).push({p,source:f,r:h.r});
 }
 function finishLook(s,p,mode,away){libraryLookEvent(s,p,mode);const x=s.players[p];const moved=x.library.filter(c=>away.includes(c.id));x.library=x.library.filter(c=>!away.includes(c.id));if(mode==='scry')x.library.push(...moved);else placeInGraveyard(s,x,moved);log(s,(p?who(s,p)+' ':'You ')+(mode==='scry'?'scried ':mode==='explore'?'put ':'surveilled ')+moved.length+' card'+(moved.length===1?'':'s')+(mode==='scry'?' to the bottom.':' into the graveyard.'));}
 // DISCARD: the practice opponent throws away its most expensive cards; you pick yours on a pick screen, then the
 // rest of the effect finishes. Returns true when it is waiting for you.
 function botDiscard(x,n){const lands=x.field.filter(isLand).length;return x.hand.slice().sort((a,b)=>(isLand(a)?(lands>=5?99:-1):Number(b.cmc||0))-(isLand(b)?(lands>=5?99:-1):Number(a.cmc||0))).slice(0,n).map(c=>c.id).reverse();}
 function conniveDone(s,me,g){if(me&&g&&!isLand(g)&&isOn(s,me)){addCounters(s,me,{'+1/+1':1});log(s,me.name+' gets a +1/+1 counter.');}}
 function doDiscard(s,q,ids){
  const x=s.players[q];let discarded=0;
  for(const id of ids){
   const i=x.hand.findIndex(c=>c.id===id);if(i<0)continue;
   discarded++;
   const [c]=x.hand.splice(i,1),cost=support(c).madness;
   if(!cost){placeInGraveyard(s,x,[c]);if(support(c).mayhem!=null)c.discardTurn=s.turn;continue;}
   x.exile.push(c);
   (s.tapTriggers||=[]).push({p:q,source:{id:c.id,name:c.name},r:{text:'Madness '+cost,effects:[{t:'revealCast',kind:'madness',card:c.id,costOverride:cost}]}});
  }
  if(!discarded)return;
  x.discardCount=(x.discardedTurn===s.turn?x.discardCount||0:0)+discarded;
  x.discardedTurn=s.turn;
  for(let i=0;i<discarded;i++)playerEvent(s,'discard',q,1);
  playerEvent(s,'discard',q,discarded,{batch:true});
  log(s,(q?who(s,q)+' discards ':'You discard ')+discarded+' card'+(discarded===1?'':'s')+'.');
  for(const {f,h} of hooksOf(x,'discardCounters'))
   (s.tapTriggers||=[]).push({p:q,source:f,r:{text:h.text,effects:[{t:'discardCounters',n:discarded,entry:f.entrySerial}]}});

 }
 function recruitEffects(discarded){
  return [...(discarded.some(c=>!isLand(c))?[{t:'tokens',n:1,p:1,q:1,color:'white',name:'Human Soldier',kw:[]}]:[]),{t:'recruitDone'}];
 }
 function discardFollowup(rule,cards){
  if(rule.recruit)return recruitEffects(cards);
  const reward=rule.discardReward;
  if(!reward)return [];
  const n=cards.filter(c=>cardMatchesSpec(c,reward.spec)).length;
  return [...rule.afterDiscard,...Array.from({length:n},()=>reward.effects).flat()];
 }
 function discardStep(s,p,who,n,source,rest,target,rule={}){
  for(const [k,q] of who.entries()){
   const x=s.players[q],hand=x.hand.filter(c=>(!rule.spec||cardMatchesSpec(c,rule.spec))&&(!rule.ids||rule.ids.includes(c.id)));
   const m=Math.min(n??hand.length,hand.length),alternate=rule.alternative&&m>1?hand.filter(c=>cardMatchesSpec(c,rule.alternative)):[];
   if(!m){if(rule.drawShort)draw(s,p);if(rule.recruit||rule.discardReward){apply(s,p,source,[...discardFollowup(rule,[]),...rest],target);return true;}continue;}
   if(s.mode==='bot'&&q===1||!rule.optional&&m===hand.length&&!alternate.length){
    const picks=alternate.length?botDiscard({...x,hand:alternate},1):m===hand.length?hand.map(c=>c.id):botDiscard({...x,hand},m);
    doDiscard(s,q,picks);
    if(rule.recruit||rule.discardReward){apply(s,p,source,[...discardFollowup(rule,hand.filter(c=>picks.includes(c.id))),...rest],target);return true;}
    if(rule.drawDiscarded)for(let i=0;i<m;i++)draw(s,q);
    continue;
   }
   s.pending={kind:'look',mode:'discard',n:m,name:source.name+' · discard',controller:q,caster:p,ids:hand.map(c=>c.id),
    source:source.id,rest,target,who:who.slice(k+1),count:n,optional:rule.optional,discardRule:rule,
    ...(alternate.length?{alternateIds:alternate.map(c=>c.id),alternativeLabel:rule.alternativeLabel}:{})};
   return true;
  }
  return false;
 }
 function searchZones(e){return e.zones||['library'];}
 function searchPool(player,e){return searchZones(e).flatMap(zone=>player[zone]);}
 function searchStep(s,p,e,source,rest,target){const x=s.players[p],seen=new Map(),ids=[];
  if(e.pickZones&&!e.zones){
   if(s.mode==='bot'&&p===1)e={...e,zones:['library','graveyard']};
   else{
    const choices=[{id:'library',label:'Search the library'},{id:'graveyard',label:'Search the graveyard'},{id:'both',label:'Search both'}];
    if(e.optionalZones)choices.push({id:'decline',label:'Decline'});
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Choose where to search',
     choices,ids:choices.map(c=>c.id),choice:{t:'searchZones',effect:e},source,rest,target};
    return true;
   }
  }
  const pool=searchPool(x,e),max=e.n??pool.length;
  const noAbility=c=>!String(c.card_faces?.[0]?.oracle_text||c.oracle_text||'').replace(/\([^)]*\)/g,'').trim()&&
   !/\bLand\b.*—.*\b(?:Plains|Island|Swamp|Mountain|Forest)\b/.test(c.card_faces?.[0]?.type_line||c.type_line||'');
  const kindFits=c=>new RegExp('\\b(?:'+e.kind+')\\b','i').test(String(c.type_line||'').split(' // ')[0]);
  const existingRooms=e.roomNew?new Set(x.field.flatMap(unlockedRoomNames)):null;
  const fits=c=>e.roomNew?isRoomCard(c)&&c.card_faces.every(face=>!existingRooms.has(face.name)):e.bySourceName?c.name===source.name:e.subtypes?e.subtypes.every(type=>subtype(c,type)):
   e.cardSpec?cardMatchesSpec(c,e.cardSpec,e.exactMV)||e.flash&&has(c,'flash'):(e.cardName||e.cardNames)?c.name?.split(' // ').slice(0,c.layout==='split'?2:1).some(name=>(e.cardNames||[e.cardName]).includes(name)):e.tribe?permanentCard(c)&&subtype(c,e.tribe):
   e.any||e.kind&&kindFits(c)||!e.kind&&/\bLand\b/.test(c.type_line||'')&&(e.type?new RegExp('\\b'+e.type+'\\b').test(c.type_line||'')&&(!e.basic||/\bBasic\b/.test(c.type_line||'')):/\bBasic\b/.test(c.type_line||''));
  for(const c of pool)if(fits(c)&&(!e.noAbilities||noAbility(c))){
   const mv=Number(c.cmc??manaValueOfCost(costOf(c)));
   if(e.maxMV!=null&&mv>e.maxMV||!e.cardSpec&&e.exactMV!=null&&mv!==e.exactMV)continue;
   const count=(seen.get(c.name)||0)+1;seen.set(c.name,count);
   if(e.zones||count<=(e.names&&s.mode==='bot'&&p===1?1:max))ids.push(c.id);}
  if(!ids.length){
   if(searchZones(e).includes('library'))x.library=shuffled(x.library,()=>shuffleRandom(s));
   log(s,(p?who(s,p)+' finds':'You find')+(e.any||e.kind||e.tribe||e.cardName||e.cardNames||e.roomNew||e.bySourceName||e.subtypes||e.cardSpec?' nothing.':' no basic land.'));
   if(e.onMiss){apply(s,p,source,[...e.onMiss,...rest],target);return true;}
   return false;
  }
  const landSearch=e.cardSpec?.alternatives?.every(a=>a.type==='land'||['Plains','Island','Swamp','Mountain','Forest'].includes(a.subtype));
  if((e.any||e.kind||e.tribe||e.cardName||e.cardNames||e.roomNew||e.cardSpec&&!landSearch)&&s.mode==='bot'&&p===1){const cards=ids.map(id=>pool.find(c=>c.id===id)).sort((a,b)=>Number(b.cmc||0)-Number(a.cmc||0));finishSearch(s,p,e,cards.slice(0,max).map(c=>c.id));return false;}
  if(s.mode==='bot'&&p===1){const want={};for(const h of x.hand)for(const m of costOf(h).matchAll(/\{([WUBRG])\}/g))want[m[1]]=(want[m[1]]||0)+1;const cards=ids.map(id=>pool.find(c=>c.id===id)).sort((a,b)=>(want[support(b).colors?.[0]]||0)-(want[support(a).colors?.[0]]||0));finishSearch(s,p,e,cards.slice(0,e.n).map(c=>c.id));return false;}
  s.pending={...e,kind:'look',mode:'search',required:e.required||!!e.zones?.includes('graveyard')&&ids.some(id=>x.graveyard.some(c=>c.id===id)),
   n:e.cardName?Math.min(max,ids.length):max,name:source.name+' · search',controller:p,ids,source:source.id,rest,target};
  return true;
 }
 function canAttachAura(s,p,aura,host){
  const enchant=support(aura).enchant,seat=seatOfTarget(host.id);
  if(['player','opponent'].includes(enchant))return seat!==null&&!s.players[seat]?.eliminated&&(enchant==='player'||seat!==p);
  if(seat!==null||proFrom(host,aura))return false;
  if(!enchant)return isCreature(host);
  const spec=JSON.parse(enchant.slice(12)),own=s.players[p].field.includes(host);
  return !(spec.owner==='own'&&!own||spec.owner==='opp'&&own)&&(!spec.other||host.id!==aura.id)&&matchesPermanent(s,host,spec);
 }
 function auraHosts(s,p,aura){
  const enchant=support(aura).enchant;
  const hosts=['player','opponent'].includes(enchant)?s.players.map((_,seat)=>attachmentHost(s,'player'+seat)).filter(Boolean):
   s.players.flatMap(x=>x.field);
  return hosts.filter(c=>canAttachAura(s,p,aura,c));
 }
 function preferredAuraHost(s,p,aura,hosts){
  const rules=support(aura),b=rules.bonus,hostile=rules.controlsAttached||b.p+b.q<0||b.kw.some(k=>k.startsWith('cant-'));
  return hosts.find(c=>s.players[p].field.includes(c)!==!!hostile)||hosts[0];
 }
 function searchDestination(e,c,first){
  if(e.to==='split')return first?'field':'hand';
  if(e.to==='handOrGraveyard')return 'hand';
  if(!e.route)return e.to;
  const field=e.route.land?isLand(c):Number(c.cmc??manaValueOfCost(costOf(c)))<=e.route.mv;
  return field?'field':'hand';
 }
 function finishSearch(s,p,e,ids,attachedTo=null){
  const x=s.players[p],got=[],arrivals=[];
  if(ids.length===1&&!attachedTo){
   const aura=searchPool(x,e).find(c=>c.id===ids[0]);
   if(aura&&e.to==='handOrGraveyard'&&!(s.mode==='bot'&&p===1)){
    const choices=[{id:'hand',label:'Put into your hand'},{id:'gy',label:'Put into your graveyard'}];
    log(s,(p?who(s,p)+' reveals ':'You reveal ')+aura.name+'.');
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:aura.name,ids:choices.map(c=>c.id),choices,
     choice:{t:'searchDestination',card:aura.id,effect:e}};
    return true;
   }
   if(aura&&(e.tribe||searchDestination(e,aura,true)==='field')&&/\bAura\b/.test(aura.type_line||'')&&support(aura).kind==='aura'){
    const choices=auraHosts(s,p,aura);
    if(!choices.length)ids=[];
    else if(s.mode==='bot'&&p===1)attachedTo=preferredAuraHost(s,p,aura,choices).id;
    else{
     s.pending={...e,kind:'look',mode:'recruitAura',controller:p,card:aura.id,name:aura.name+' · choose a creature to enchant',
      ids:choices.map(c=>c.id),choices:choices.map(c=>({id:c.id,label:c.name}))};
     return true;
    }
   }
  }
  for(const id of ids){
   const zone=searchZones(e).find(zone=>x[zone].some(c=>c.id===id));
   if(!zone)continue;
   const i=x[zone].findIndex(c=>c.id===id),[c]=zone==='graveyard'?removeFromGraveyard(s,x,[x.graveyard[i]]):x[zone].splice(i,1);
   const to=searchDestination(e,c,id===ids[0]);
   if(to==='top'||to==='gy'){
    if(to==='top'&&e.reveal)log(s,(p?who(s,p)+' reveals ':'You reveal ')+c.name+'.');
    got.push(c);continue;
   }
   if(to==='hand')x.hand.push(c);
   else{
    c.tapped=e.to==='split'||!!e.tapped;c.sick=isCreature(c);
    if(attachedTo)c.attachedTo=attachedTo;
    if(e.entryWithX&&e.maxMV>0)c.searchEntryCounters=e.maxMV;
    if(e.hasteThreshold!=null&&e.maxMV>=e.hasteThreshold)(c.tempKw||=[]).push('haste');
    x.field.push(c);arrivals.push(c);s.lastFetched=c.id;
   }
   log(s,(p?who(s,p)+' puts ':'You put ')+c.name+(to==='hand'?' into '+(p?'its':'your')+' hand.':' onto the battlefield'+(c.tapped?' tapped.':'.')));
  }
  if(searchZones(e).includes('library'))x.library=shuffled(x.library,()=>shuffleRandom(s));
  if(e.to==='top')x.library.unshift(...got);
  if(e.to==='gy')placeInGraveyard(s,x,got);
  for(const c of got)log(s,(p?who(s,p)+' puts ':'You put ')+(e.to==='top'?'a card on top of '+(p?'its':'your')+' library.':c.name+' into '+(p?'its':'your')+' graveyard.'));
  enterGroup(s,p,arrivals);
  return false;
 }
 // BRAINSTORM: put cards from your hand on top (the first one you pick ends up on top).
 function finishPutBack(s,p,ids,to='top'){const x=s.players[p],got=[];for(const id of ids){const i=x.hand.findIndex(c=>c.id===id);if(i>=0)got.push(x.hand.splice(i,1)[0]);}if(to==='bottom')x.library.push(...got);else x.library.unshift(...got);if(got.length)log(s,(p?who(s,p)+' puts ':'You put ')+got.length+' card'+(got.length>1?'s':'')+' from hand on the '+to+' of '+(p?'its':'your')+' library.');}
 function putBackStep(s,p,e,source,rest,target){const x=s.players[p],n=Math.min(e.n,x.hand.length);if(!n)return false;
  if(s.mode==='bot'&&p===1||n===x.hand.length){finishPutBack(s,p,n===x.hand.length?x.hand.map(c=>c.id):botDiscard(x,n).reverse(),e.to);return false;}
  s.pending={kind:'look',mode:'putback',n,to:e.to,name:source.name+' · put back '+n,controller:p,ids:x.hand.map(c=>c.id),source:source.id,rest,target};return true;}
 // PONDER: look at the top cards and put them back in the order you pick (pick none to shuffle, when allowed).
 function finishArrange(s,p,L,ids){const x=s.players[p];if(!ids.length&&L.shuffle){x.library=shuffled(x.library,()=>shuffleRandom(s));log(s,(p?who(s,p)+' shuffles':'You shuffle')+'.');return;}
  const top=x.library.slice(0,L.n),order=[...ids.map(id=>top.find(c=>c.id===id)),...top.filter(c=>!ids.includes(c.id))];x.library.splice(0,top.length,...order);log(s,(p?who(s,p)+' puts ':'You put ')+'the top '+top.length+' back'+(ids.length?' in a new order.':'.'));}
 function arrangeStep(s,p,e,source,rest,target){const x=s.players[p],top=x.library.slice(0,e.n);if(!top.length)return false;
  if(s.mode==='bot'&&p===1){const lands=x.field.filter(isLand).length+x.hand.filter(isLand).length,bad=c=>isLand(c)?lands>=5:Number(c.cmc||0)>lands+2,good=top.filter(c=>!bad(c));finishArrange(s,p,{n:e.n,shuffle:e.shuffle},e.shuffle&&good.length<top.length/2?[]:[...good,...top.filter(bad)].map(c=>c.id));return false;}
  s.pending={kind:'look',mode:'arrange',n:top.length,shuffle:e.shuffle,name:source.name+' · top '+top.length,controller:p,ids:top.map(c=>c.id),source:source.id,rest,target};return true;}
 // "Unless that player pays": the practice opponent pays when it can; you get Pay / Don't pay.
 function taxStep(s,q,list){const x=s.players[q];while(list.length){const it=list.shift(),f=onField(s,it.id);if(!f)continue;const h=(support(f).hooks||[]).find(h=>h.on==='oppCast'),n=h.n==='power'?Math.max(0,pw(f)):h.n,cost='{'+n+'}';log(s,f.name+' triggers.');
   if(n>0&&payment(x,cost)){if(s.mode==='bot'&&q===1){spend(s,x,payment(x,cost),cost);log(s,who(s,q)+' pays '+cost+'.');continue;}s.pending={kind:'look',mode:'tax',n,name:f.name+' · pay '+cost+' or '+(it.owner?who(s,it.owner):'you')+' draw'+(it.owner?'s':'')+' a card',controller:q,ids:['pay'],source:f.id,owner:it.owner,more:list,rest:[],target:null};return true;}
   if(n===0){log(s,'It costs nothing to pay.');continue;}apply(s,it.owner,f,h.effects,null);}return false;}
 function topEligible(c,e){
  if(e.spec&&!cardMatchesSpec(c,e.spec))return false;
  if(e.stat){
   const value=e.stat.field==='mana value'?Number(c.cmc||0):base(e.stat.field==='power'?c.power:c.toughness);
   if(value>e.stat.n)return false;
  }
  return !e.types.length||e.types.some(type=>{
   if(type==='permanent')return permanentCard(c);
   if(type==='noncreature nonland permanent')return permanentCard(c)&&!isLand(c)&&!isCreature(c);
   if(type==='nonland permanent')return permanentCard(c)&&!isLand(c);
   return type.split(' ').every(t=>permIs(c,[t]));
  });
 }
 function finishTopSelection(s,p,L,chosen,order){
  const x=s.players[p],e=L.selection,seen=L.shown.map(id=>x.library.find(c=>c.id===id)).filter(Boolean);
  const picked=chosen.map(id=>seen.find(c=>c.id===id)).filter(Boolean),rest=seen.filter(c=>!chosen.includes(c.id));
  if(picked.length===1&&e.fieldChoice){
   const [card]=picked,rule=e.fieldChoice;
   const legal=rule.land?isLand(card):rule.ownTurn?s.active===p:evidenceManaValue(card)<=rule.maxMV;
   if(legal){
    if(e.reveal)log(s,(p?who(s,p)+' reveals ':'You reveal ')+card.name+'.');
    const selection={...e,fieldChoice:null};
    if(s.mode==='bot'&&p===1){
     finishTopSelection(s,p,{...L,selection:{...selection,to:rule.tapped?'tapped':'field',giveHaste:rule.haste}},chosen,order);
    }else{
     const choices=[{id:'battlefield',label:'Put onto the battlefield'+(rule.tapped?' tapped':'')},{id:'hand',label:'Put into your hand'}];
     s.pending={kind:'look',mode:'effectChoice',controller:p,name:card.name,ids:choices.map(option=>option.id),choices,
      choice:{t:'topDestination',look:{...L,selection},chosen,order,rule}};
    }
    return;
   }
  }
  if(!picked.length&&seen.length&&e.onEmptyMove){
   const ids=seen.map(c=>c.id),selection={...e,to:e.onEmptyMove,bottom:'top',onEmptyMove:null,spec:null,reveal:false};
   const next={...L,selection,ids,max:1,min:0,destination:selection.to,fallbackMove:true};
   if(s.mode==='bot'&&p===1)finishTopSelection(s,p,next,ids.slice(0,1),null);
   else s.pending=next;
   return;
  }
  const ordered=order?.length?order.map(id=>rest.find(c=>c.id===id)).filter(Boolean):e.bottom==='random'?shuffled(rest,()=>shuffleRandom(s)):rest;
  const set=new Set(L.shown);x.library=x.library.filter(c=>!set.has(c.id));
  if(e.keepOnDecline&&!picked.length&&L.ids.length)x.library.unshift(...rest);
  else if(e.bottom==='gy')placeInGraveyard(s,x,rest);
  else if(e.bottom==='hand')x.hand.push(...rest);
  else if(e.bottom==='top')x.library.unshift(...rest);
  else x.library.push(...ordered);
  if(e.bottom==='shuffle')x.library=shuffled(x.library,()=>shuffleRandom(s));
  if(e.to==='top')x.library.unshift(...picked);
  else if(e.to==='hand')x.hand.push(...picked);
  else if(e.to==='gy')placeInGraveyard(s,x,picked);
  else if(e.to==='exile'||e.to==='plot'){
   x.exile.push(...picked);
   if(e.to==='plot')for(const card of picked)markPlotted(s,p,card);
  }
  else if(e.to==='bottom')x.library.push(...picked);
  else if(e.to==='manifest'||e.to==='cloak'){
   for(const card of picked){
    makeFaceDown(card,e.to);card.sick=true;card.tapped=false;x.field.push(card);
    if(e.counters&&!e.sequence)addCounters(s,card,{'+1/+1':e.counters});
    const equipment=e.attach&&onField(s,L.source.id);
    if(equipment&&equipment.entrySerial===L.source.entry&&!isCreature(equipment))equipment.attachedTo=card.id;
    log(s,(p?who(s,p)+' puts ':'You put ')+'a card onto the battlefield face down.');
    entered(s,p,card);
    if(e.markers&&isOn(s,card))addCounters(s,card,e.markers);
   }
  }
  else{
   for(const card of picked){card.sick=!isLand(card);card.tapped=e.to==='tapped';
    if(e.giveHaste)(card.tempKw||=[]).push('haste');
    x.field.push(card);
   }
   enterGroup(s,p,picked);
  }
  if(e.sequence){
   const done=[...(e.sequence.done||[]),...picked.map(c=>({id:c.id,entry:c.entrySerial}))];
   if(e.sequence.n>1&&x.library.length){apply(s,p,L.source,[{...e.sequence,n:e.sequence.n-1,done},...L.rest],L.target);return;}
   for(const {id,entry} of done){const c=onField(s,id);if(c?.entrySerial===entry)addCounters(s,c,{'+1/+1':e.counters});}
  }
  if(picked.length&&!['manifest','cloak'].includes(e.to))log(s,(p?who(s,p)+' takes ':'You take ')+(e.shown||e.reveal||e.to!=='hand'?picked.map(c=>c.name).join(', '):picked.length+' card'+(picked.length===1?'':'s'))+'.');
  const fallback=picked.length?[]:(e.onEmpty||[]).flatMap(effect=>effect.self?
   L.source.entry!=null?[{...effect,entry:L.source.entry}]:[]:[effect]);
  apply(s,p,L.source,[...fallback,...L.rest],L.target);check(s);
 }
 function startTopSelection(s,p,e,source,rest,target){
  const x=s.players[p],stop=e.untilSpec?x.library.findIndex(c=>cardMatchesSpec(c,e.untilSpec)):-1;
  const n=e.untilSpec?(stop<0?x.library.length:stop+1):e.dynamic?x.field.filter(c=>permIs(c,[e.dynamic])).length*e.times:e.n;
  const top=x.library.slice(0,n);
  if(!top.length&&!e.onEmpty)return false;
  if(e.afterLife&&x.lifeGained?.turn===s.turn)e=e.afterLife;
  const eligible=top.filter(c=>topEligible(c,e)),max=Math.min(e.max??Infinity,eligible.length),min=e.optional?0:max;
  const L={kind:'look',mode:'selectTop',controller:p,ids:eligible.map(c=>c.id),shown:top.map(c=>c.id),min,max,budget:e.total,selection:e,destination:e.to,
   name:source.name,source:{id:source.id,name:source.name,xPaid:source.xPaid,entry:onField(s,source.id)?.entrySerial},rest,target};
  if(e.shown)log(s,(p?who(s,p)+' reveals ':'You reveal ')+top.map(c=>c.name).join(', ')+'.');
  if(!max||e.all){
   const chosen=e.all?L.ids:[],remainder=L.shown.filter(id=>!chosen.includes(id));
   if(e.bottom==='order'&&remainder.length>1&&!(s.mode==='bot'&&p===1))
    s.pending={...L,mode:'orderTop',ids:remainder,chosen};
   else finishTopSelection(s,p,L,chosen,null);
   return true;
  }
  if(s.mode==='bot'&&p===1){
   const rank=c=>['manifest','cloak'].includes(e.to)?(isCreature(c)?12+pw(c)-Number(c.cmc||0):-1):isLand(c)?(x.field.filter(isLand).length<4?4:1):Math.max(1,8-Math.abs((x.field.filter(isLand).length+1)-Number(c.cmc||0)));
   const picks=[];let spent=0;
   for(const card of eligible.slice().sort((a,b)=>rank(b)-rank(a))){
    const mv=Number(card.cmc||0);
    if(picks.length<max&&(e.total===null||e.total===undefined||spent+mv<=e.total)){picks.push(card.id);spent+=mv;}
   }
   finishTopSelection(s,p,L,picks,null);return true;
  }
  s.pending=L;return true;
 }
 function finishPayOffer(s,p,L,pay){
  const e=L.offer,x=s.players[p],mana=pay&&payment(x,e.cost),caster=L.caster??p;
  if(!mana||x.life<e.life||(x.energy||0)<(e.energy||0)){apply(s,caster,L.source,[...(e.decline||[]),...L.rest],L.target);return;}
  spend(s,x,mana,e.cost);loseLife(s,x,e.life);if(e.energy)x.energy-=e.energy;
  if(e.reflexive){queueRulesTrigger(s,p,L.source,e.reward);apply(s,p,L.source,L.rest,L.target);}
  else apply(s,caster,L.source,[...e.reward.effects,...L.rest],L.target);
 }
 function finishOffer(s,p,L,id){
  const {offer,source,rest,target,thatPlayer}=L,caster=L.caster??p,x=s.players[p],card=x[offer.zone||(offer.discard?'hand':'field')].find(c=>c.id===id);
  if(!card){apply(s,caster,source,[...(offer.decline||[]),...rest],target,thatPlayer);return;}
  const live=offer.exploit&&onField(s,source.id),earned=!offer.exploit||live?.entrySerial===offer.entry;
  const amount=offer.measuredPower?Math.max(0,pw(card)):null;
  if(offer.discard||offer.verb==='discard')doDiscard(s,p,[id]);
  else if(offer.verb==='exile'){x.exile.push(...removeFromGraveyard(s,x,[card]));log(s,card.name+' is exiled.');}
  else if(offer.verb==='tap'){tapPermanent(s,p,card);log(s,card.name+' is tapped.');}
  else if(offer.verb==='return'){leaveField(s,card,'hand');log(s,card.name+' returns to its owner’s hand.');}
  else sacrificeGroup(s,p,[id]);
  if(!earned){apply(s,caster,source,rest,target,thatPlayer);return;}
  let reward=offer.exploit?offer.reward:{...offer.reward,text:'When you do, '+offer.reward.text};
  if(amount!==null)reward={...reward,effects:reward.effects.map(effect=>!effect.countSpec&&
   (countFields.some(key=>Math.abs(effect[key])===COUNT)||Object.values(effect.counters||{}).includes(COUNT))?
   {...effect,countSpec:{measure:'event',value:amount}}:effect)};
  if(offer.reflexive&&reward.effects.length)queueRulesTrigger(s,caster,source,{...reward,thatPlayer});
  const remaining=offer.reflexive?rest:[...reward.effects,...rest];
  if(s.pending){if(remaining.length)(s.castContinuations||=[]).push({p:caster,source,rest:remaining,target,thatPlayer});}
  else apply(s,caster,source,remaining,target,thatPlayer);
 }
 function revealHandChoice(s,q,id,exile){
  const x=s.players[q],i=x.hand.findIndex(c=>c.id===id);
  if(i<0)return;
  const card=x.hand[i];
  if(exile){x.hand.splice(i,1);x.exile.push(card);log(s,card.name+' is exiled from '+(q?who(s,q)+'’s':'your')+' hand.');}
  else doDiscard(s,q,[id]);
  return card;
 }
 function lookDone(s,p,away){const L=s.pending;if(!L||L.kind!=='look'||L.controller!==p)throw Error('Nothing to look at.');if(!Array.isArray(away)||away.some(id=>!L.ids.includes(id)))throw Error('Choose from the cards you are looking at.');
  if(L.mode==='legendKeep'){
   if(away.length!==1)throw Error('Choose one legendary permanent to keep.');
   s.pending=null;
   const removed=[...L.removed,...L.ids.filter(id=>id!==away[0])];
   if(!chooseLegends(s,L.remaining,removed))check(s);
   return;
  }
  if(L.mode==='encodeCipher'){
   const host=away.length&&s.players[p].field.find(c=>c.id===away[0]&&isCreature(c));
   if(away.length>1||away.length&&!host)throw Error('Choose one creature to encode, or decline.');
   s.pending=null;finishCipher(s,p,L.card,host);check(s);return;
  }
  if(L.mode==='craft'){
   if(away.length&&(away.length!==L.n||new Set(away).size!==away.length))throw Error('Choose '+L.n+' different materials.');
   s.pending=null;
   if(away.length){const {id,i,selected}=L.activation;activate(s,p,id,i,null,selected,away);}
   return;
  }
  if(L.mode==='activationX'){
   if(away.length>1)throw Error('Choose one value for X.');
   s.pending=null;
   if(away.length){
    const a=L.activation;
    try{activate(s,p,a.id,a.i,a.target,a.selected,a.sacId,Number(away[0]));}
    catch(error){s.pending=L;throw error;}
   }
   return;
  }
  if(L.mode==='activationDiscard'){
   if(away.length>1)throw Error('Choose one card to discard.');
   s.pending=null;
   if(away.length){const {id,i,target,selected,paidX}=L.activation;activate(s,p,id,i,target,selected,away[0],paidX);}
   return;
  }
  if(L.mode==='evidence'){
   const decline=!away.length&&L.optional;
   if(!decline&&!validEvidence(s,p,null,away,L.n))throw Error('Choose distinct graveyard cards with total mana value '+L.n+' or more.');
   s.pending=null;
   if(L.activation){if(!decline){const {id,i,target,selected,paidX}=L.activation;activate(s,p,id,i,target,selected,away,paidX);}return;}
   finishEvidence(s,p,L,decline?null:away);check(s);return;
  }
  if(L.mode==='castOffer'){s.pending=null;finishCastOffer(s,p,L,false);check(s);return;}
  if(L.mode==='viewHand'){s.pending=null;apply(s,p,L.source,L.rest,L.target);check(s);return;}
  if(L.mode==='revealHand'){
   if(away.length>1||!L.optional&&!away.length)throw Error('Choose one revealed card.');
   s.pending=null;
   const chosen=away.length&&revealHandChoice(s,L.victim,away[0],L.exile);
   const linked=chosen&&evidenceManaValue(chosen)<=L.linkedMax?L.linkedEffects:[];
   apply(s,p,L.source,[...linked,...L.rest],L.target);check(s);return;
  }
  if(L.mode==='entryChoice'||L.mode==='devour'){
   if(L.mode==='entryChoice'&&away.length!==1||new Set(away).size!==away.length)throw Error('Choose the permitted entries.');
   const item=s.stack.at(-1);if(item?.card.id!==L.card)throw Error('That permanent is no longer resolving.');
   item.entryDecisions.push(L.mode==='devour'?away:away[0]);s.pending=null;resolve(s);return;
  }
  if(L.mode==='effectChoice'){
   if(away.length!==1)throw Error('Choose one option.');
   s.pending=null;
   resolveEffectChoice(s,p,L,away[0]);check(s);return;
  }
  if(L.mode==='selectTop'){
   const spent=away.reduce((n,id)=>n+Number(s.players[p].library.find(c=>c.id===id)?.cmc||0),0);
   if(new Set(away).size!==away.length||away.length<L.min||away.length>L.max||L.budget!=null&&spent>L.budget)throw Error('Choose the permitted number and mana value of cards.');
   const remainder=L.shown.filter(id=>!away.includes(id));
   if(L.selection.bottom==='order'&&remainder.length>1){s.pending={...L,mode:'orderTop',ids:remainder,chosen:away};return;}
   s.pending=null;finishTopSelection(s,p,L,away,null);return;
  }
  if(L.mode==='orderTop'){
   if(away.length&&(away.length!==L.ids.length||new Set(away).size!==away.length))throw Error('Order all remaining cards, or keep their order.');
   s.pending=null;finishTopSelection(s,p,L,L.chosen,away);return;
  }
  if(L.mode==='untapOptional'){
   if(new Set(away).size!==away.length)throw Error('Choose each permanent once.');
   if(L.limits&&!validUntapSelection(s,s.players[p],L.limits,new Set(away)))throw Error('Leave enough permanents tapped to meet the limits.');
   s.pending=null;finishUntap(s,p,L.phasing,false,new Set(away));check(s);return;
  }
  if(L.mode==='removeCounterEffect'){
   const card=onField(s,L.card),options=card&&card.entrySerial===L.entry?counterChoices([card],L.counterRule.kind,L.n):[];
   const chosen=away.map(id=>options.find(option=>option.id===id));
   if(away.length<L.min||away.length>L.n||new Set(away).size!==away.length||chosen.some(option=>!option))
    throw Error('Choose eligible counters to remove.');
   s.pending=null;finishRemoveCounters(s,p,L.source,L.counterRule,chosen,L.rest,L.target);check(s);return;
  }
  if(L.mode==='activationSelection'){
   if(away.length&&(away.length!==L.n||new Set(away).size!==L.n))throw Error('Choose '+L.n+' distinct '+(L.payUnit||'cards')+'.');
   if(L.onePermanent&&new Set(away.map(id=>JSON.parse(id)[0])).size>1)throw Error('Choose counters from one eligible permanent.');
   s.pending=null;
   if(away.length){
    const a=L.activation;activate(s,p,a.id,a.i,a.target,a.selected,away,a.paidX);
   }
   check(s);return;
  }
  if(L.mode==='sacrificeGroup'){
   if(away.length!==L.n||new Set(away).size!==L.n)throw Error('Choose '+L.n+' distinct permanents.');
   s.pending=null;
   sacrificeGroup(s,p,away);
   if(!chooseSacrifices(s,L.caster,L.effect,L.source,L.rest,L.target,L.seats))
    apply(s,L.caster,L.source,L.rest,L.target);
   check(s);return;
  }
  if(L.mode==='untapGroup'){
   if(away.length>L.n||new Set(away).size!==away.length)throw Error('Choose up to '+L.n+' distinct permanents.');
   s.pending=null;
   for(const id of away){const c=onField(s,id);if(c&&untapPermanent(s,c))log(s,c.name+' untaps.');}
   apply(s,p,L.source,L.rest,L.target);check(s);return;
  }
  if(L.mode==='payOffer'){s.pending=null;finishPayOffer(s,p,L,away.includes('pay'));check(s);return;}
  if(L.mode==='offer'){if(away.length>1)throw Error('Choose at most one card.');s.pending=null;finishOffer(s,p,L,away[0]);check(s);return;}
  if(L.mode==='search'||L.mode==='recruitAura'){
   if(L.required&&!away.length&&L.ids.length)throw Error('Choose an eligible card.');
   const aura=L.mode==='recruitAura';
   if(aura&&away.length!==1)throw Error('Choose one creature to enchant.');
   if(!aura&&away.length>L.n)throw Error('Choose up to '+L.n+'.');
   if(new Set(away).size!==away.length)throw Error('Choose distinct cards.');
   if(L.names){
    const pool=searchPool(s.players[p],L),names=new Set(away.map(id=>pool.find(c=>c.id===id)?.name));
    if(names.size!==away.length)throw Error('Choose cards with different names.');
   }
   s.pending=null;
   if(finishSearch(s,p,L,aura?[L.card]:away,aura?away[0]:null))return;
   const source=s.players.flatMap(x=>[...x.field,...x.graveyard,...x.exile,...x.hand]).find(c=>c.id===L.source)||{id:L.source,name:'Effect'};
   const rest=!away.length&&L.onMiss?[...L.onMiss,...L.rest]:L.rest;
   if(s.pending&&rest.length)(s.castContinuations||=[]).push({p,source,rest,target:L.target});
   else apply(s,p,source,rest,L.target);
   check(s);return;
  }
  if(L.mode==='chooseColors'){
   if(!away.length||away.length>L.n||new Set(away).size!==away.length)throw Error('Choose '+(L.n===1?'one color':'one or more distinct colors')+'.');
   s.pending=null;changeColors(s,L.card,L.choice,away);
   apply(s,p,L.source,L.rest,L.target);check(s);return;
  }
  if(L.mode==='forageCards'){
   if(away.length&&(new Set(away).size!==3||away.length!==3))throw Error('Choose three different graveyard cards.');
   s.pending=null;finishForage(s,p,L,away.length?away:null);check(s);return;
  }
  if(L.mode==='recoverMilled'){
   if(away.length>L.n||away.length<(L.min||0)||new Set(away).size!==away.length)throw Error(L.min?'Choose '+L.min+' distinct cards.':'Choose up to '+L.n+' distinct cards.');
   s.pending=null;
   const reward=finishMillRecovery(s,p,away,L.reward);
   apply(s,p,L.source,[...reward,...L.rest],L.target);check(s);return;
  }
  if(L.mode==='handland'){
   if(away.length>L.n||new Set(away).size!==away.length)throw Error('Choose up to '+L.n+' distinct cards.');
   s.pending=null;
   putHandOntoField(s,p,away,L.tapped);
   const src=onField(s,L.source)||{id:L.source,name:L.name};
   apply(s,p,src,L.rest,L.target);check(s);return;
  }
  if(L.mode==='tax'){s.pending=null;const x=s.players[p],cost='{'+L.n+'}',f=onField(s,L.source);if(away.includes('pay')&&payment(x,cost)){spend(s,x,payment(x,cost),cost);log(s,(p?who(s,p)+' pays ':'You pay ')+cost+'.');}else if(f)apply(s,L.owner,f,(support(f).hooks||[]).find(h=>h.on==='oppCast').effects,null);taxStep(s,p,L.more||[]);check(s);return;}
  if(L.mode==='putback'||L.mode==='arrange'){if(L.mode==='putback'?away.length!==L.n||new Set(away).size!==L.n:away.length&&away.length!==L.n||!away.length&&!L.shuffle)throw Error(L.mode==='putback'?'Choose '+L.n+' card'+(L.n>1?'s':'')+' to put back.':'Put all '+L.n+' cards in order'+(L.shuffle?', or none to shuffle.':'.'));s.pending=null;if(L.mode==='putback')finishPutBack(s,p,away,L.to);else finishArrange(s,p,L,away);const src=s.players.flatMap(x=>[...x.field,...x.graveyard,...x.exile,...x.hand]).find(c=>c.id===L.source)||{id:L.source,name:'Effect'};apply(s,p,src,L.rest,L.target);check(s);return;}
  if(L.mode==='discard'){if(new Set(away).size!==away.length||(L.optional?away.length>L.n:away.length!==L.n)&&!(away.length===1&&(L.alternateIds?.includes(away[0])||L.creatureAlternative&&s.players[p].hand.some(c=>c.id===away[0]&&isCreature(c)))))throw Error('Choose '+L.n+' card'+(L.n>1?'s':'')+' to discard.');s.pending=null;const cards=away.map(id=>s.players[p].hand.find(c=>c.id===id)).filter(Boolean);doDiscard(s,p,away);if(L.discardRule?.drawDiscarded)for(let i=0;i<cards.length;i++)draw(s,p);if(L.connive)conniveDone(s,onField(s,L.connive),cards[0]);const src=s.players.flatMap(x=>[...x.field,...x.graveyard,...x.exile,...x.hand]).find(c=>c.id===L.source)||{id:L.source,name:'Effect'};if(!discardStep(s,L.caster,L.who,L.count,src,L.rest,L.target,L.discardRule)){apply(s,L.caster,src,[...discardFollowup(L.discardRule||{},cards),...L.rest],L.target);check(s);}return;}
  s.pending=null;finishLook(s,p,L.mode,away);const src=s.players.flatMap(x=>[...x.field,...x.graveyard,...x.exile,...x.hand]).find(c=>c.id===L.source)||{id:L.source,name:'Effect'};apply(s,p,src,L.rest,L.target);check(s);}
 const inGy=(s,id)=>{for(const x of s.players){const c=x.graveyard.find(g=>g.id===id);if(c)return {x,c};}return null;};
 function markSaddled(s,mount,riders=[]){
  const first=mount.saddledTurn!==s.turn;
  mount.saddledTurn=s.turn;
  if(riders.length){
   const cards=mount.saddleRiders?.turn===s.turn?mount.saddleRiders.cards:[];
   mount.saddleRiders={turn:s.turn,cards:[...cards,...riders.filter(r=>!cards.some(c=>c.id===r.id&&c.entry===r.entry))]};
  }
  log(s,mount.name+' becomes saddled.');
  const trigger=support(mount).firstSaddled;
  if(first&&trigger)queueRulesTrigger(s,s.players.findIndex(x=>x.field.includes(mount)),mount,trigger);
 }
 function markGoad(s,p,creature){
  (creature.goaded||={})[p]=(s.players[p].turnsTaken||0)+1;
  log(s,creature.name+' is goaded.');
 }
 function finishCipher(s,p,id,host){
  const record=s.resolvingCipher?.[id];
  if(!record)return;
  const {card,otherwise}=record,owner=s.players[card.owner??p];
  delete s.resolvingCipher[id];
  if(host){
   card.cipherHost={id:host.id,entry:host.entrySerial};
   owner.exile.push(card);
   log(s,card.name+' is encoded on '+host.name+'.');
  }else if(otherwise==='graveyard')placeInGraveyard(s,owner,[card]);
  else owner[otherwise].push(card);
 }
 function finishCastOffer(s,p,L,cast){
  const x=s.players[p],ids=new Set(L.skipped);
  if(!cast){
   if(L.kindName==='cascade')ids.add(L.card);
   if(['paradigm','cipher'].includes(L.kindName))x.exile=x.exile.filter(c=>c.id!==L.card);
   if(L.kindName==='discover'||L.kindName==='madness'){
    const i=x.exile.findIndex(c=>c.id===L.card);
    if(i>=0){
     const [c]=x.exile.splice(i,1);
     if(L.kindName==='discover')x.hand.push(c);
     else placeInGraveyard(s,x,[c]);
    }
   }
  }
  const bottom=x.exile.filter(c=>ids.has(c.id));
  x.exile=x.exile.filter(c=>!ids.has(c.id));
  x.library.push(...shuffled(bottom,()=>shuffleRandom(s)));
  if(!L.rest.length)return;
  if(s.pending)(s.castContinuations||=[]).push({p,...L});
  else apply(s,p,L.source,L.rest,L.target);
 }
 function revealCast(s,p,source,e,rest,target){
  const x=s.players[p];
  const kindName=e.kind,skipped=[];
  const zone=e.zone==='graveyard'?s.players[e.owner].graveyard:x.exile;
  let card=e.card?zone.find(c=>c.id===e.card):null;
  if(!e.card)while(x.library.length){
   const c=x.library.shift();x.exile.push(c);
   if(!isLand(c)&&Number(c.cmc||0)<=e.cap){card=c;break;}
   skipped.push(c.id);
  }
  const L={kind:'look',mode:'castOffer',controller:p,ids:[],card:card?.id,cap:e.cap,kindName,costOverride:e.costOverride,
   name:cap(kindName),skipped,zone:e.zone,owner:e.owner,exileInstead:e.exileInstead,source:{id:source.id,name:source.name,xPaid:source.xPaid},rest,target};
  if(card)log(s,L.name+' finds '+card.name+'.');
  if(!card){finishCastOffer(s,p,L,false);return;}
  s.pending=L;
  const options=offerFaces(s,p,card);
  if(!options.length){s.pending=null;finishCastOffer(s,p,L,false);return;}
  if(s.mode!=='bot'||p!==1)return;
  for(const {card:view,face,adventure,alt} of options){
   const prof=support(view),modes=prof.repeat?repeatModes(s,p,view,prof):modesNow(s,p,view);
   for(const mode of modes){
    if(prof.modes&&!modesOk(prof,mode))continue;
    const tk=targetKind(view,mode),viewWithMode={...view,abilityProfile:{...prof,modes:null,target:tk,effects:fxOf({card:view,mode})}};
    const plan=botPlan(s,viewWithMode,true),choices=extraChoices(s,p,view),exile=exileCost(view);
    const n=extraPickCount(view),extra=exile||n>1?choices?.slice(0,n):choices?.[0];
    if(plan===false||prof.extraCost&&(!extra||Array.isArray(extra)&&extra.length!==n)||!payment(payingPlayer(s,p,view,{extra,target:plan}),costFor(s,p,view,plan,{offer:true,mode})))continue;
    castOffered(s,p,card.id,plan,null,{offer:true,mode,face,adventure,alt,extra});
    return;
   }
  }
  s.pending=null;finishCastOffer(s,p,L,false);
 }
 function chooseMyriad(s,p,source,e,rest,target){
  const opponents=e.opponents.filter(i=>!s.players[i].eliminated);
  if(opponents.length){
   const [opponent,...remaining]=opponents,choices=[{id:'attack-player',text:'Attack '+who(s,opponent),seat:opponent},
    ...s.players[opponent].field.filter(isWalker).map(c=>({id:c.id,text:'Attack '+c.name})),{id:'decline',text:'Skip '+who(s,opponent)}];
   s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Myriad',ids:choices.map(x=>x.id),choices,
    choice:{...e,opponent,opponents:remaining},source:{id:source.id,name:source.name},rest,target};
   return true;
  }
  const original=onField(s,source.id),copy=original&&original.entrySerial===e.entry?original:e.copy,x=s.players[p];
  const n=2**x.field.filter(c=>support(c).tokenDouble).length,created=[];
  for(const [opponent,walker] of e.attacks||[]){
   const defender=s.players[opponent];
   if(defender.eliminated||walker&&!defender.field.some(c=>c.id===walker&&isWalker(c)))continue;
   for(let i=0;i<n;i++){
    const token=cloneToken(s,p,copy,{tapped:true});
    x.field.push(token);created.push(token);s.attackers.push(token.id);
    s.defOf[token.id]=opponent;if(walker)s.attackAt[token.id]=walker;
   }
  }
  if(created.length){
   (s.myriadGroups||=[]).push({p,ids:created.map(c=>c.id),source:{id:source.id,name:source.name}});
   log(s,source.name+' creates '+created.length+' attacking token'+(created.length===1?'':'s')+'.');
   enterGroup(s,p,created);
  }
  return false;
 }
 function moveToLibrary(s,p,id,position){
  const owner=s.players[p],field=onField(s,id),index=s.stack.findIndex(i=>!i.ability&&i.card.id===id),g=inGy(s,id);
  const card=field||s.stack[index]?.card||g?.c;
  if(!card)return;
  if(field)leaveField(s,card,'library');
  else if(g){removeFromGraveyard(s,g.x,[card]);owner.library.push(card);}
  else{
   const [item]=s.stack.splice(index,1);
   if(!item.copy){
    delete card.abilityProfile;delete card.xPaid;card.face=0;resetPrototype(card);revealDeparture(s,card);
    owner[item.flashback?'exile':card.isCommander?'commandZone':'library'].push(card);
   }
  }
  const at=owner.library.indexOf(card);
  if(at<0)return;
  if(position==='top'||position==='third from the top'){
   owner.library.splice(at,1);owner.library.splice(position==='top'?0:2,0,card);
  }
  log(s,card.name+(position==='third from the top'?' goes ':' goes on the ')+position+' of its owner’s library.');
 }
 function learnDone(s,p,L,id){
  const x=s.players[p],selected=x.sideboard?.find(c=>c.id===id),rest=L.rest;
  if(selected){
   x.sideboard.splice(x.sideboard.indexOf(selected),1);x.hand.push(selected);
   log(s,(p?who(s,p)+' reveals ':'You reveal ')+selected.name+' and put it into hand.');
  }
  if(id!=='decline'&&!selected){
   doDiscard(s,p,[id]);
   const remaining=[{t:'draw',n:1},...rest];
   if(s.pending)(s.castContinuations||=[]).push({p,source:L.source,rest:remaining,target:L.target});
   else apply(s,p,L.source,remaining,L.target);
   return;
  }
  apply(s,p,L.source,rest,L.target);
 }
 function exileFromHand(s,p,id){
  const x=s.players[p],i=x.hand.findIndex(c=>c.id===id);
  if(i<0)return;
  const [c]=x.hand.splice(i,1);x.exile.push(c);log(s,who(s,p)+' exiles '+c.name+' from hand.');
 }
 function finishMillRecovery(s,p,ids,reward){
  const x=s.players[p],returned=[];
  for(const id of ids){
   const i=x.graveyard.findIndex(c=>c.id===id);
   if(i>=0){const [c]=removeFromGraveyard(s,x,[x.graveyard[i]]);x.hand.push(c);returned.push(c);log(s,c.name+' goes to hand.');}
  }
  return reward&&(returned.some(c=>cardMatchesSpec(c,reward.card))||x.field.some(c=>matchesPermanent(s,c,reward.controls)))?reward.effects:[];
 }
 function finishMillLand(s,p,source,e,id){
  const x=s.players[p],i=id==='decline'?-1:x.graveyard.findIndex(c=>c.id===id);
  if(i>=0){const [c]=removeFromGraveyard(s,x,[x.graveyard[i]]);x.hand.push(c);log(s,c.name+' goes to hand.');}
  else{
   const c=onField(s,source.id);
   if(c&&c.entrySerial===e.entry)addCounters(s,c,{'+1/+1':e.counters});
  }
 }
 function changeColors(s,id,e,colors){
  const card=onField(s,id)||s.stack.find(item=>!item.ability&&item.card.id===id)?.card;
  if(!card)return;
  (card.colorChanges||=[]).push({colors,add:e.add,temporary:e.temporary,stamp:(s.continuousSerial=(s.continuousSerial||0)+1)});
  if(e.p||e.q){card.boost=(card.boost||0)+e.p;card.tboost=(card.tboost||0)+e.q-e.p;}
  if(e.kw.length)(card.tempKw||=[]).push(...e.kw);
 }
 function exileCreatureAndGrave(s,seat,id){
  const x=s.players[seat],creature=x.field.find(c=>c.id===id);
  if(creature)leaveField(s,creature,'exile');
  x.exile.push(...removeFromGraveyard(s,x));
  log(s,(seat?who(s,seat)+' exiles ':'You exile ')+(creature?creature.name+' and ':'')+'their graveyard.');
 }
 function finishEvidence(s,p,L,ids){
  const {source,choice,rest,target}=L;
  if(ids){
   exileEvidence(s,p,ids);evidenceTriggers(s,p);
   if(choice.when)queueRulesTrigger(s,p,source,{...choice.reward,text:'When you do, '+choice.reward.text});
  }
  const remaining=ids&&!choice.when?[...(choice.reward?.effects||[]),...rest]:rest;
  if(s.pending&&remaining.length)(s.castContinuations||=[]).push({p,source,rest:remaining,target});
  else if(!s.pending)apply(s,p,source,remaining,target);
 }
 function blightCreatures(s,p,n){
  return s.players[p].field.filter(isCreature).sort((a,b)=>Number(tg(a)<=n)-Number(tg(b)<=n)||Number(!a.token)-Number(!b.token)||pw(a)-pw(b));
 }
 function finishBlight(s,p,L,id){
  const {choice,source,rest,target}=L,creature=s.players[p].field.find(c=>c.id===id);
  if(!creature){apply(s,p,source,[...(choice.decline||[]),...rest],target);return;}
  addCounters(s,creature,{'-1/-1':choice.n});
  log(s,creature.name+' gets '+choice.n+' -1/-1 counter'+(choice.n===1?'.':'s.'));
  if(choice.when)queueRulesTrigger(s,p,source,{...choice.reward,text:'When you do, '+choice.reward.text});
  apply(s,p,source,choice.when?rest:[...(choice.reward?.effects||[]),...rest],target);
 }
 function finishHiddenBorrow(s,p,seat,rule,id){
  const x=s.players[seat],shown=x.library.slice(0,rule.n),card=shown.find(c=>c.id===id);
  if(!card)return;
  if(rule.restToGrave){x.library.splice(0,shown.length);placeInGraveyard(s,x,shown.filter(c=>c!==card));}
  else x.library.splice(x.library.indexOf(card),1);
  card.exilePermission={seat:p,hidden:true,duration:'indefinite',spellOnly:rule.spellOnly,anyMana:rule.anyMana};
  x.exile.push(card);
  log(s,'A card from '+who(s,seat)+"'s library is exiled face down.");
 }
 function forageFoods(s,p){
  return s.players[p].field.filter(c=>/\bFood\b/.test(sourceTypes(c).split('—')[1]||''));
 }
 function payForage(s,p,paid){
  const x=s.players[p];
  if(Array.isArray(paid)){
   const cards=x.graveyard.filter(c=>paid.includes(c.id));
   if(cards.length!==3||paid.length!==3)throw Error('Choose three different graveyard cards.');
   x.exile.push(...removeFromGraveyard(s,x,cards));
  }else{
   const food=forageFoods(s,p).find(c=>c.id===paid);
   if(!food)throw Error('Choose a Food you control.');
   sacrificeGroup(s,p,[food.id]);
  }
  log(s,p?who(s,p)+' forages.':'You forage.');
  for(const {f,h} of hooksOf(x,'foraged'))(s.tapTriggers||=[]).push({p,source:f,r:h.r});
 }
 function forageOptions(s,p){
  const choices=forageFoods(s,p).map(c=>({id:c.id,label:'Sacrifice '+c.name}));
  if(s.players[p].graveyard.length>=3)choices.push({id:'graveyard',label:'Exile three graveyard cards'});
  choices.push({id:'decline',label:'Decline'});
  return choices;
 }
 function botForage(s,p){
  return forageFoods(s,p)[0]?.id||s.players[p].graveyard.slice().sort((a,b)=>evidenceManaValue(a)-evidenceManaValue(b)).slice(0,3).map(c=>c.id);
 }
 function finishForage(s,p,L,paid){
  if(L.activation){
   const {id,i,target,selected,paidX}=L.activation;
   if(paid)activate(s,p,id,i,target,selected,paid,paidX);
   return;
  }
  const {source,choice,rest,target,thatPlayer}=L;
  if(paid){
   payForage(s,p,paid);
   if(choice.when)queueRulesTrigger(s,p,source,choice.reward);
  }
  const remaining=paid&&!choice.when?[...(choice.reward?.effects||[]),...rest]:rest;
  if(s.pending&&remaining.length)(s.castContinuations||=[]).push({p,source,rest:remaining,target});
  else if(!s.pending)apply(s,p,source,remaining,target,thatPlayer);
 }
 function resolveEffectChoice(s,p,L,id){
  if(L.choice.t==='chooseKeyword'){
   const host=onField(s,L.choice.host);
   if(host&&host.entrySerial===L.choice.entry)boostCard(s,p,host,{p:0,q:0,kw:[id]});
   apply(s,p,L.source,L.rest,L.target,L.thatPlayer);return;
  }
  if(L.choice.t==='forage'){
   if(id==='graveyard'){s.pending={...L,mode:'forageCards',ids:s.players[p].graveyard.map(c=>c.id)};return;}
   finishForage(s,p,L,id==='decline'?null:id);return;
  }
  if(L.choice.t==='counterDistribution'){
   const {card,target,activated,partitions}=L.choice;
   assignCounterDistribution(card,target,partitions[Number(id)]);
   pushTargetedAbility(s,p,card,target,activated);
   return;
  }
  if(L.choice.t==='sacrificeOrDiscard'){
   const rule=L.choice,x=s.players[p],card=x.field.find(c=>c.id===id&&(!rule.spec.other||c.id!==L.source.id)&&matchesPermanent(s,c,rule.spec)),
    discarded=x.hand.some(c=>c.id===id);
   if(card)sacrificeGroup(s,p,[id]);
   else if(discarded)doDiscard(s,p,[id]);
   if((card||discarded)&&rule.reflexive)queueRulesTrigger(s,p,L.source,rule.reward);
   apply(s,p,L.source,[...((card||discarded)&&!rule.reflexive?rule.reward.effects:[]),...L.rest],L.target,L.thatPlayer);
   return;
  }
  if(L.choice.t==='borrowHiddenTop'){
   finishHiddenBorrow(s,p,L.choice.seat,L.choice,id);
   apply(s,p,L.source,L.rest,L.target,L.choice.seat);return;
  }
  if(L.choice.t==='chooseSacrifice'){
   const [next,...remaining]=L.rest;
   apply(s,L.caster,L.source,[{...next,picked:[...next.picked,{seat:p,id}]},...remaining],L.target);
   return;
  }
  if(L.choice.t==='blight'){finishBlight(s,p,L,id);return;}
  if(L.choice.t==='exileCreatureAndGrave'){
   exileCreatureAndGrave(s,p,id);
   apply(s,L.caster,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='beholdOffer'){
   const dragon=dragonsToBehold(s,p).find(c=>c.id===id);
   if(dragon)beholdDragon(s,p,dragon);
   apply(s,p,L.source,dragon?[...L.choice.reward,...L.rest]:L.rest,L.target);return;
  }
  if(L.choice.t==='exileOwnHandCard'){
   exileFromHand(s,p,id);
   apply(s,L.caster,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='millLandOrCounters'){
   finishMillLand(s,p,L.source,L.choice,id);
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='returnByColor'){
   const c=s.players[p].field.find(c=>c.id===id);
   if(c){leaveField(s,c,'hand');log(s,c.name+' returns to its owner’s hand.');}
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='impulseChoice'){
   const c=s.players[p].exile.find(c=>c.id===id);
   if(c)grantExilePlay(s,p,c,L.choice,L.source);
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='amass'){
   const c=onField(s,id);
   if(c)amassArmy(s,p,c,L.choice);
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='chooseProtection'){
   const c=onField(s,L.choice.card);
   if(c&&c.entrySerial===L.choice.entry)(c.tempKw||=[]).push('pro:'+id);
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='optionalGain'){
   if(id==='gain')gainLife(s,p,L.choice.n);
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='wheel'){
   const [next,...rest]=L.rest;
   apply(s,L.caster,L.source,[{...next,accepted:id==='redraw'?[...next.accepted,p]:next.accepted},...rest],L.target);return;
  }
  if(L.choice.t==='triggerMode'){
   const mode=L.choice.modes[Number(id)];
   queueRulesTrigger(s,p,L.source,{...mode,dilemma:true,thatPlayer:L.choice.thatPlayer});return;
  }
  if(L.choice.t==='topDestination'){
   const {look,chosen,order,rule}=L.choice;
   const to=id==='hand'?'hand':rule.tapped?'tapped':'field';
   finishTopSelection(s,p,{...look,selection:{...look.selection,to,giveHaste:to!=='hand'&&rule.haste}},chosen,order);
   return;
  }
  if(L.choice.t==='searchZones'){
   const zones=id==='both'?['library','graveyard']:[id];
   apply(s,p,L.source,id==='decline'?L.rest:[{...L.choice.effect,zones},...L.rest],L.target);
   return;
  }
  if(L.choice.t==='searchDestination'){
   const e=L.choice.effect;
   finishSearch(s,p,{...e,to:id},[L.choice.card]);
   const source=onField(s,e.source)||{id:e.source,name:'Search'};
   apply(s,p,source,e.rest,e.target);
   return;
  }
  if(L.choice.t==='optionalInstruction'){
   const use=id==='accept',target=L.choice.instructionTarget;
   if(use&&target!==undefined){
    apply(s,p,L.source,[L.choice.effect],target);
    if(s.pending){if(L.rest.length)(s.castContinuations||=[]).push({p,source:L.source,rest:L.rest,target:L.target});return;}
   }
   const rest=!use&&L.choice.effect.onMiss?[...L.choice.effect.onMiss,...L.rest]:L.rest;
   apply(s,p,L.source,use&&target===undefined?[L.choice.effect,...rest]:rest,L.target);return;
  }
  if(L.choice.t==='heldAuraReturn'){
   returnHeldAura(s,p,L.choice.record,id);return;
  }
  if(L.choice.t==='linkedExile'){
   const card=onField(s,id);
   if(card)exileLinked(s,card,L.source,L.choice.entry);
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='blinkAura'){
   const e=L.choice.effect,card=s.players[e.owner].exile.find(c=>c.id===e.id);
   if(card)putBlinkOntoField(s,card,e,id);
   if(s.pending&&L.rest.length)(s.castContinuations||=[]).push({p:L.caster,source:L.source,rest:L.rest,target:L.target});
   else if(!s.pending)apply(s,L.caster,L.source,L.rest,L.target);
   return;
  }
  if(L.choice.t==='linkedReturn'){
   const card=s.players[p].exile.find(c=>c.id===L.choice.card);
   if(card)returnLinked(s,p,card,id);
   apply(s,L.caster,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='goad'){
   const creature=onField(s,L.choice.id);
   if(id==='goad'&&creature&&isCreature(creature))markGoad(s,p,creature);
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='tapOrUntap'){
   const c=onField(s,L.target);
   if(c&&id==='tap')tapPermanent(s,s.players.findIndex(x=>x.field.includes(c)),c);
   if(c&&id==='untap')untapPermanent(s,c);
   apply(s,p,L.source,L.rest,L.allTargets??L.target);return;
  }
  if(L.choice.t==='recoverCreature'){
   const y=s.players[p],i=y.graveyard.findIndex(c=>c.id===id);
   if(i>=0){
    if(L.choice.battlefield)reanimateCard(s,p,{x:y,c:y.graveyard[i]},{counters:{'+1/+1':1}});
    else{const [card]=removeFromGraveyard(s,y,[y.graveyard[i]]);y.hand.push(card);log(s,card.name+' returns to hand.');}
   }
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='reanimateAura'){
   const g=inGy(s,L.choice.card);if(g)reanimateCard(s,p,g,L.choice.effect,id);
   apply(s,L.caster??p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='suspect'){
   if(id==='suspect'){const card=onField(s,L.choice.card);if(card)card.suspected=true;}
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='wardDiscard'){
   if(id==='decline')apply(s,L.owner,L.source,[{t:'counter'}],L.choice.spell);
   else doDiscard(s,p,[id]);
   return;
  }
  if(L.choice.t==='learn'){learnDone(s,p,L,id);return;}
  if(L.choice.t==='libraryChoice'){
   moveToLibrary(s,p,L.choice.card,id);apply(s,L.caster,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='myriad'){
   const e=L.choice;
   if(id!=='decline')e.attacks=[...(e.attacks||[]),[e.opponent,id==='attack-player'?null:id]];
   if(chooseMyriad(s,p,L.source,e,L.rest,L.target))return;
   apply(s,p,L.source,L.rest,L.target);return;
  }
  if(L.choice.t==='empowerJace'){
   const token=onField(s,id);
   if(token)addCounters(s,token,{loyalty:L.choice.n});
  }
  else if(L.choice.t==='namedSearch'){
   if(id==='search'&&searchStep(s,p,L.choice.search,L.source,L.rest,L.target))return;
  }
  else if(L.choice.t==='countedManaColor')addFixedMana(s,p,L.source,L.choice.n,id);
  else if(L.choice.t==='typeChoice')apply(s,p,L.source,[{t:'mass',how:'destroy',ts:[id]}],null);
  else if(L.choice.t==='counterOffer'){
   const c=onField(s,L.source.id);
   if(id==='put'&&c&&c.entrySerial===L.choice.entry)addCounters(s,c,{'+1/+1':L.choice.n});
  }
  else if(L.choice.t==='fabricate'){
   const c=onField(s,L.source.id),n=L.choice.n;
   if(id==='counters'&&c&&c.entrySerial===L.choice.entry)addCounters(s,c,{'+1/+1':n});
   else apply(s,p,L.source,[{t:'tokens',n,p:1,q:1,name:'Servo',color:null,extraType:'artifact',kw:[]}],null);
  }
  else apply(s,p,L.source,L.choice.reward,id);
  apply(s,p,L.source,L.rest,L.target);
 }
 function putHandOntoField(s,p,ids,tapped){
  const x=s.players[p],cards=x.hand.filter(c=>ids.includes(c.id));
  x.hand=x.hand.filter(c=>!ids.includes(c.id));
  for(const c of cards){
   const prof=support(c);c.tapped=!!(tapped||prof.tapped===true||prof.entersTapped);c.sick=isCreature(c);
   if(prof.kind==='planeswalker')addCounters(s,c,{loyalty:prof.loyalty});
   x.field.push(c);
  }
  for(const c of cards){
   log(s,who(s,p)+' puts '+c.name+' onto the battlefield.');entered(s,p,c);
  }
 }
 function putBlinkOntoField(s,card,e,host=null){
  const x=s.players[e.owner],i=x.exile.indexOf(card);
  if(i<0||card.blinkExile!==e.mark)return;
  x.exile.splice(i,1);delete card.blinkExile;
  if(e.counters)addCounters(s,card,{'+1/+1':e.counters});
  const prof=support(card);
  card.attachedTo=host;card.sick=isCreature(card);card.tapped=!!(e.tapped||prof.entersTapped||prof.tapped===true);
  x.field.push(card);log(s,card.name+' returns to the battlefield.');entered(s,e.owner,card);
 }
 function blinkReturn(s,p,source,e,rest,target){
  const card=s.players[e.owner].exile.find(c=>c.id===e.id&&c.blinkExile===e.mark);
  if(!card||s.players[e.owner].eliminated)return false;
  if(support(card).kind!=='aura'){putBlinkOntoField(s,card,e);return false;}
  const hosts=auraHosts(s,e.owner,card);
  if(!hosts.length)return false;
  if(s.mode==='bot'&&e.owner===1){putBlinkOntoField(s,card,e,preferredAuraHost(s,e.owner,card,hosts).id);return false;}
  const choices=hosts.map(c=>({id:c.id,label:c.name}));
  s.pending={kind:'look',mode:'effectChoice',controller:e.owner,caster:p,name:card.name+' · Choose what it enchants',
   ids:choices.map(c=>c.id),choices,source:{id:source.id,name:source.name},choice:{t:'blinkAura',effect:e},rest,target};
  return true;
 }
 function reanimateCard(s,p,g,e,attachedTo){
  const {x,c}=g;
  removeFromGraveyard(s,x,[c]);
  Object.assign(c,{tapped:!!e.tapped,sick:true,damage:0,boost:0});
  if(attachedTo)c.attachedTo=attachedTo;
  if(e.hasteAndSacrifice){(c.tempKw||=[]).push('haste');c.endDeparture='graveyard';}
  if(e.counters)addCounters(s,c,e.counters);
  if(e.creatureEntryCounters&&isCreature(c))addCounters(s,c,e.creatureEntryCounters);
  if(e.haste)c.reanimatedHaste=true;
  s.players[p].field.push(c);log(s,c.name+' returns to the battlefield.');entered(s,p,c);
  if(e.departure)(s.departures||=[]).push({p,turn:s.turn+(['end','cleanup-priority'].includes(s.phase)?1:0),id:c.id,entry:c.entrySerial,...e.departure});
 }
 function amassArmy(s,p,army,e){
  if(!subtype(army,e.type))(army.amassTypes||=[]).push(e.type);
  if(e.n>0)addCounters(s,army,{'+1/+1':e.n});
  log(s,(p?who(s,p)+' amasses ':'You amass ')+e.type+'s '+e.n+'.');
 }
 function uncounterable(s,item){
  return !item.ability&&(item.protectedSpell||s.players[item.controller]?.uncounterableTurn===s.turn||has(item.card,'uncounterable')||s.players[item.controller]?.field.some(f=>has(f,'uncounterable-mine')||support(f).uncounterableCreatures&&isCreature(item.card))||
   s.players.some(x=>x.field.some(f=>has(f,'uncounterable-all'))));
 }
 function sacrificePermanent(s,c,watchers,foodBatch=new Set()){
  const p=s.players.findIndex(x=>x.field.includes(c));
  if(p<0)return;
  {const x=s.players[p];if(x.sacrificedTurn!==s.turn){x.sacrificedTurn=s.turn;x.sacrificedTypes=[];}x.sacrificedTypes.push(sourceTypes(c));}
  const observers=watchers||hooksOf(s.players[p],'sacrificed');
  const events=observers.filter(({f,h})=>h.self?f===c:(!h.spec.other||f!==c)&&matchesPermanent(s,c,h.spec));
  const food=/\bFood\b/.test(sourceTypes(c).split('—')[1]||'')?hooksOf(s.players[p],'foodSacrifice'):[];
  leaveField(s,c,'graveyard');
  for(const {f,h} of events)(s.tapTriggers||=[]).push({p,source:f,r:h.r});
  for(const {f,h} of food)if(!foodBatch.has(f.id)){
   foodBatch.add(f.id);(s.tapTriggers||=[]).push({p,source:f,r:h.r});
  }
 }
 function sacrificeGroup(s,p,ids){
  const watchers=hooksOf(s.players[p],'sacrificed'),foodBatch=new Set();
  for(const id of ids){
   const card=s.players[p].field.find(c=>c.id===id);if(!card)continue;
   sacrificePermanent(s,card,watchers,foodBatch);log(s,(p?who(s,p)+' sacrifices ':'You sacrifice ')+card.name+'.');
  }
 }
 function chooseSacrifices(s,p,e,source,rest,target,seats){
  for(const [i,seat] of seats.entries()){
   const eligible=s.players[seat].field.filter(c=>(!e.spec.other||c.id!==source.id)&&matchesPermanent(s,c,e.spec));
   const n=Math.min(e.n,eligible.length);
   if(!n)continue;
   if(n===eligible.length||s.mode==='bot'&&seat===1){
    const rank=c=>(c.token?-100:0)+Number(c.cmc||0)+(isCreature(c)?Math.max(0,pw(c)):0);
    sacrificeGroup(s,seat,eligible.slice().sort((a,b)=>rank(a)-rank(b)).slice(0,n).map(c=>c.id));
    continue;
   }
   s.pending={kind:'look',mode:'sacrificeGroup',name:source.name,controller:seat,caster:p,n,
    ids:eligible.map(c=>c.id),choices:eligible.map(c=>({id:c.id,label:c.name})),
    source,rest,target,effect:e,seats:seats.slice(i+1)};
   return true;
  }
  return false;
 }
 function boostCard(s,p,c,e){
  if(e.duration){
   (c.timedBoosts||=[]).push({p:e.p,q:e.q,kw:e.kw,lose:e.lose,seat:p,
    ...(e.duration==='combat'?{combat:true}:{through:(s.players[p].turnsTaken||0)+1})});
   return;
  }
  c.boost=(c.boost||0)+e.p;c.tboost=(c.tboost||0)+e.q-e.p;c.tempKw=[...(c.tempKw||[]),...e.kw];
 }
 function apply(s,p,source,list,allTargets,that){if(that!==undefined)s.thatPlayer=that;
  if(source&&(list||[]).some(e=>JSON.stringify(e).includes(String(XMARK))||JSON.stringify(e).includes(String(2*XMARK))))list=xify(list,source.xPaid||0);
  const scaleEffect=(e,target)=>{
   if(!e.countSpec)return e;
   const recipient=seatOfTarget(target),player=recipient==null?null:s.players[recipient];
   const aimed=e.countSpec.measure==='target-stat'?onField(s,[].concat(target||[])[0]):null;
   const count=e.countSpec.measure==='target-stat'?(aimed?(e.countSpec.value==='power'?pw(aimed):tg(aimed)):0):e.countSpec.measure==='target-player-count'?(player?(e.countSpec.what==='hand'?player.hand.length:player.field.filter(isCreature).length):0):
    countOf(s,s.players[p],e.countSpec,source),scaled={...e};
   delete scaled.countSpec;
   for(const key of countFields){
    const raw=scaled[key];
    if(Number.isInteger(raw)&&raw!==0&&raw%COUNT===0)scaled[key]=raw/COUNT*count;
   }
   if(scaled.counters&&typeof scaled.counters==='object')scaled.counters=Object.fromEntries(
    Object.entries(scaled.counters).map(([k,n])=>[k,n&&n%COUNT===0?n/COUNT*count:n]));
   return scaled;
  };
  const each=fn=>s.players.forEach((x,i)=>{if(i!==p&&!x.eliminated)fn(x);});
  const originalTargets=new Map([].concat(allTargets||[]).map(id=>{
   const card=onField(s,id),controller=card?s.players.findIndex(x=>x.field.includes(card)):s.stack.find(it=>it.card.id===id)?.controller??-1;
   return [id,{card,controller,power:card&&isCreature(card)?pw(card):0}];
  }));
  for(const [i,step] of list.entries()){
   if(step.t==='graftMove'){
    const donor=onField(s,source.id),recipient=onField(s,step.recipient);
    if(!donor||donor.entrySerial!==step.donorEntry||!donor.counters?.['+1/+1']||
     !recipient||recipient.entrySerial!==step.recipientEntry||step.choose&&s.mode==='bot'&&p===1&&!s.players[p].field.includes(recipient))continue;
   }
   s.damageEvent=(s.damageEvent||0)+1;
   const subject=step.subjectId&&onField(s,step.subjectId);
   if(step.eventSubject&&(!subject||subject.entrySerial!==step.subjectEntry))continue;
   const target=subject?subject.id:step.groupSlots&&Array.isArray(allTargets)?step.groupSlots.map(i=>allTargets[i]):step.slot!==undefined&&Array.isArray(allTargets)?allTargets[step.slot]:allTargets;
   const e=step.countSpec?scaleEffect(step,target):step.perAge?{...step,n:step.perAge*(onField(s,source.id)?.counters?.age||0)}:step;
   if(e.slot!==undefined&&!target)continue;
   const tp=typeof target==='string'&&target.startsWith('player')?Number(target.slice(6)):null;
   const {
    card:t,controller:tctl=-1,power:tpow=0
   }=subject?{card:subject,controller:s.players.findIndex(x=>x.field.includes(subject)),power:isCreature(subject)?pw(subject):0}:originalTargets.get(target)||{};
   if((e.choose||e.may&&['regrow','reanimate','search'].includes(e.t))&&!(s.mode==='bot'&&p===1)){
    if(e.choose||e.t==='search'||inGy(s,target)){
     const labels=[{id:'accept',label:e.label||(e.t==='search'?'Search your library':'Return the chosen card')},{id:'decline',label:'Decline'}];
     const rest=list.slice(i+1),instruction={...e,may:false,choose:false};
     if(e.slot!==undefined){
      delete instruction.slot;
      s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:['accept','decline'],choices:labels,
       choice:{t:'optionalInstruction',effect:instruction,instructionTarget:target},source:{id:source.id,name:source.name},rest,target:allTargets};return;
     }
     s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:['accept','decline'],choices:labels,
      choice:{t:'optionalInstruction',effect:instruction},source:{id:source.id,name:source.name},rest,target:allTargets};return;
    }
   }
   if(e.t==='sideRule'){
    const x=s.players[p];
    if(e.rule==='uncounterable')x.uncounterableTurn=s.turn;
    else if(e.rule==='noLifeGain')for(const [seat,player] of s.players.entries())
     {if(e.who==='all'||e.who==='opp'&&seat!==p||e.who==='target'&&tp===seat)player.noLifeGainTurn=s.turn;}
    else{
     x.protection={turn:s.turn,kw:[...(x.protection?.turn===s.turn?x.protection.kw:[]),...e.kw]};
     if(e.field)for(const card of x.field)if(permIs(card,[e.field]))(card.tempKw||=[]).push(...e.kw);
    }
    continue;
   }
   if(e.t==='becomeMonarch'){becomeMonarch(s,e.seat??p);continue;}
   if(e.t==='commanderSpellCopies'){
    const cards=s.players.flatMap(x=>[...x.field,...x.hand,...x.exile,...x.graveyard,...x.library,...(x.phased||[]),...(x.commandZone||[])]);
    cards.push(...s.stack.filter(item=>!item.ability&&!item.copy).map(item=>item.card));
    const count=cards.filter(c=>c.isCommander&&c.owner===p).reduce((n,c)=>n+(c.commandCasts||0),0);
    if(count){apply(s,p,source,[{t:'copySpell',spell:e.spell,count},...list.slice(i+1)],allTargets);return;}
    continue;
   }
   if(e.t==='redirectMany'){
    const item=s.stack.find(it=>it.card.id===target),kind=item&&targetKind(item.card,item.mode,item.kicked);
    if(!kind||![].concat(item.target||[]).some(Boolean))continue;
    const T={kind:'target',mode:'redirectMany',controller:p,card:item.card.id,kindList:[].concat(kind),
     original:[].concat(item.target),picks:[],source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};
    if(advanceRedirectChoice(s,p,T,item))return;
    return;
   }
   if(e.t==='redirectSingle'){
    const item=s.stack.find(it=>it.card.id===target);
    if(!item)continue;
    const choices=redirectChoices(s,item),loss=e.loseLife?stackManaValue(item):0;
    if(!choices.length){if(loss)loseLife(s,s.players[p],loss);continue;}
    if(s.mode==='bot'&&p===1){
     const best=pickTarget(s,p,item.card,choices);
     redirectSpell(s,item,best);if(loss)loseLife(s,s.players[p],loss);continue;
    }
    s.pending={kind:'target',mode:'redirectSpell',controller:p,ids:choices,name:item.card.name+' · choose a new target',
     card:item.card.id,source:{id:source.id,name:source.name},loss,rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='copyTargetSpell'){
    const spell=s.stack.find(item=>(e.ability||!item.ability)&&item.card.id===target);
    if(!spell)continue;
    const copy={t:'copySpell',spell,count:e.count,color:e.color,keepTargets:e.keepTargets};
    const rest=e.bounce?[{t:'returnStackSpell',id:target},...list.slice(i+1)]:list.slice(i+1);
    apply(s,p,source,[copy,...rest],allTargets);return;
   }
   if(e.t==='returnStackSpell'){
    const i=s.stack.findIndex(item=>item.card.id===(e.id||target)&&!item.ability);
    if(i<0)continue;
    const [item]=s.stack.splice(i,1),card=item.card;
    if(!item.copy){
     const owner=s.players[card.owner??item.controller];
     delete card.abilityProfile;card.face=0;resetPrototype(card);revealDeparture(s,card);
     owner[item.flashback?'exile':e.zone||'hand'].push(card);
    }
    log(s,card.name+' leaves the stack.');continue;
   }
   if(e.t==='copySpell'){
    if(support(e.spell.card).noSpellCopy){log(s,e.spell.card.name+' can’t be copied.');continue;}
    const deferred=e.deferred||[];
    for(let left=e.count||1;left>0;left--){
     const remaining=[left>1?{...e,count:left-1,deferred}:{t:'finishSpellCopies',deferred},...list.slice(i+1)];
     if(beginSpellCopy(s,p,e.spell,remaining,source,allTargets,deferred,e))return;
    }
    for(const copy of deferred)onTargets(s,p,copy.target,copy.card.id);
    continue;
   }
   if(e.t==='finishSpellCopies'){
    for(const copy of e.deferred)onTargets(s,p,copy.target,copy.card.id);
    continue;
   }
   if(e.t==='myriad'){
    if(chooseMyriad(s,p,source,e,list.slice(i+1),allTargets))return;
    continue;
   }
   if(e.t==='expireMyriad'){
    for(const id of e.ids){const token=onField(s,id);if(token)leaveField(s,token,'exile');}
    continue;
   }
   if(e.t==='faceDownTop'){
    if(!e.n)continue;
    const sequence=e.dread&&e.counters?e:null,rest=[...(!sequence&&e.n>1?[{...e,n:e.n-1}]:[]),...list.slice(i+1)];
    if(startTopSelection(s,p,{n:e.dread?2:1,max:1,to:e.mode,types:[],all:!e.dread,bottom:e.dread?'gy':null,
     counters:e.counters,markers:e.markers,attach:e.attach,sequence},source,rest,allTargets))return;
    continue;
   }
   if(e.t==='offerGraveCast'){
    const card=inGy(s,target);
    if(card){
     revealCast(s,p,source,{kind:'graveyard spell',card:card.c.id,zone:'graveyard',owner:s.players.indexOf(card.x),exileInstead:e.exileInstead},
      list.slice(i+1),allTargets);
     return;
    }
    continue;
   }
   if(e.t==='resolutionOrdinal'){
    const state=s.resolvedOrdinals?.turn===s.turn?s.resolvedOrdinals:(s.resolvedOrdinals={turn:s.turn,count:{}});
    const id=source.id+'@'+e.entry+':'+e.rule,n=state.count[id]=(state.count[id]||0)+1;
    apply(s,p,source,[...(e.steps[n-1]||[]),...list.slice(i+1)],allTargets);
    return;
   }
   if(e.t==='teamTokens'){
    for(const [seat,player] of s.players.entries())if(!player.eliminated&&(!e.opponents||seat!==p))
     apply(s,seat,source,[e.token],null);
    continue;
   }
   if(e.t==='groupCounters'){
    const rows=s.players.flatMap((player,seat)=>player.eliminated||(e.spec.owner==='own'&&seat!==p)||(e.spec.owner==='opp'&&seat===p)?[]:player.field)
     .filter(c=>(!e.spec.other||c.id!==source.id)&&matchesPermanent(s,c,e.spec));
    for(const card of rows)addCounters(s,card,e.counters);
    continue;
   }
   if(e.t==='countThreshold'){
    const n=countOf(s,s.players[p],e.count,source);
    const reward=(e.max?n<=e.n:n>=e.n)?e.bonus:[];
    apply(s,p,source,[...e.effects.map(effect=>({...effect,countSpec:{measure:'event',value:n}})),...reward,...list.slice(i+1)],allTargets);
    return;
   }
   if(e.t==='encodeCipher'){
    const field=s.players[p].field.filter(isCreature);
    if(!field.length||s.mode==='bot'&&p===1){
     const host=field.slice().sort((a,b)=>Number(has(b,'unblockable'))-Number(has(a,'unblockable'))||
      Number(has(b,'flying'))-Number(has(a,'flying'))||pw(b)-pw(a))[0];
     finishCipher(s,p,e.card,host);continue;
    }
    s.pending={kind:'look',mode:'encodeCipher',controller:p,card:e.card,name:s.resolvingCipher[e.card].card.name,ids:field.map(c=>c.id)};
    return;
   }
   if(e.t==='cipherCopy'){
    const card=allExile(s).find(c=>c.id===e.cardId&&c.cipherHost?.id===e.host.id&&c.cipherHost?.entry===e.host.entry);
    if(!card)continue;
    const copy={...copyValues(card),id:'cipher-'+(s.cipherSerial=(s.cipherSerial||0)+1),owner:p,isCipherCopy:true};
    s.players[p].exile.push(copy);
    revealCast(s,p,source,{kind:'cipher',card:copy.id},list.slice(i+1),allTargets);return;
   }
   if(e.t==='paradigmCopy'){
    const x=s.players[p],copy={...clone(e.card),id:'paradigm-'+(s.paradigmSerial=(s.paradigmSerial||0)+1),owner:p,isParadigmCopy:true};
    x.exile.push(copy);
    revealCast(s,p,source,{kind:'paradigm',card:copy.id},list.slice(i+1),allTargets);return;
   }
   if(e.t==='revealCast'){revealCast(s,p,source,e,list.slice(i+1),allTargets);return;}
   if(e.t==='backup'){
    if(t&&isOn(s,t)){
     addCounters(s,t,{'+1/+1':e.n});
     if(t.id!==source.id){
      (t.tempKw||=[]).push(...e.grants.kw);
      (t.backupGrants||=[]).push(e.grants);
     }
    }
    continue;
   }
   if(e.t==='fabricate'){
    const c=onField(s,source.id),getsCounters=!!c&&c.entrySerial===e.entry;
    const choices=[...(getsCounters?[{id:'counters',label:'Put '+e.n+' +1/+1 counters on '+source.name}]:[]),
     {id:'tokens',label:'Create '+e.n+' Servo artifact token'+(e.n===1?'':'s')}];
    const L={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:choices.map(x=>x.id),choices,
     source:{id:source.id,name:source.name},choice:e,rest:list.slice(i+1),target:allTargets};
    if(!getsCounters||s.mode==='bot'&&p===1){resolveEffectChoice(s,p,L,getsCounters?'counters':'tokens');return;}
    s.pending=L;return;
   }
   if(e.t==='suspendTick'){
    const c=s.players[p].exile.find(c=>c.id===source.id&&c.suspended);
    if(!c||!c.counters?.time)continue;
    if(--c.counters.time===0){
     delete c.suspended;
     queueRulesTrigger(s,p,c,{text:'Suspend — you may cast this card.',effects:[{t:'revealCast',kind:'suspend',card:c.id}]});
    }
    continue;
   }
   if(e.t==='blink'){
    if(t&&isOn(s,t)&&(!e.combat||t.attackedTurn===s.turn||t.blockedTurn===s.turn)){
     const q=t.owner??tctl,y=s.players[q];
     leaveField(s,t,'exile');
     const i=y.exile.indexOf(t);
     if(i>=0){
      const mark=s.blinkSerial=(s.blinkSerial||0)+1;
      t.blinkExile=mark;
      const returnEffect={t:'blinkReturn',id:t.id,mark,owner:q,tapped:e.tapped,counters:e.counters};
      if(e.delayed){
       (s.blinks||=[]).push({p,turn:s.turn+(['end','cleanup-priority'].includes(s.phase)?1:0),source:{id:source.id,name:source.name},effect:returnEffect});
       log(s,t.name+' is exiled until the next end step.');
      }else if(blinkReturn(s,p,source,returnEffect,list.slice(i+1),allTargets))return;
     }
    }
    continue;
   }
   if(e.t==='blinkReturn'){if(blinkReturn(s,p,source,e,list.slice(i+1),allTargets))return;continue;}
   if(e.t==='grantProgram'){
    if(t&&isOn(s,t))(t.backupGrants||=[]).push(e.grant);
    continue;
   }
   if(e.t==='departInstance'){
    const card=onField(s,e.id);
    if(card?.entrySerial===e.entry&&(!e.controllerOnly||s.players[p].field.includes(card))){if(e.zone==='graveyard')sacrificePermanent(s,card);else leaveField(s,card,e.zone);}
    continue;
   }
   if(e.t==='graveCastTurn'){
    const x=s.players[p];
    for(const c of x.graveyard)if(e.spells?!isLand(c):isCreature(c))c.graveCastTurn=s.turn;
    if(e.exile)x.graveExileTurn=s.turn;
    continue;
   }
   if(e.t==='sorceryFlash'){s.players[p].sorceryFlashTurn=s.turn;continue;}
   if(e.t==='copyNextSpell'){
    if(e.n>0)(s.players[p].nextSpellCopies||=[]).push({...e,turn:s.turn,source:{id:source.id,name:source.name}});
    continue;
   }
   if(e.t==='castUntil'){
    const x=s.players[p];
    (x.tempCastTriggers||=[]).push({through:(x.turnsTaken||0)+1,source:{id:source.id,name:source.name},r:e.r});
    continue;
   }
   if(e.t==='counterOffer'){
    const c=onField(s,source.id);if(!c)continue;
    if(s.mode==='bot'&&p===1){addCounters(s,c,{'+1/+1':e.n});continue;}
    s.pending={kind:'look',mode:'effectChoice',controller:p,ids:['put','decline'],name:source.name,
     choices:[{id:'put',text:'Put '+e.n+' +1/+1 counter'+(e.n===1?'':'s')},{id:'decline',text:'Decline'}],
     choice:{...e,entry:c.entrySerial},source:{id:c.id,name:c.name},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='boardChoice'||e.t==='typeChoice'){
    const yours=s.players[p].field;
    const choices=e.t==='typeChoice'?['artifact','enchantment'].map(id=>({id,label:cap(id)})):
     yours.filter(c=>permIs(c,e.types)).map(c=>({id:c.id,label:c.name}));
    if(!choices.length)continue;
    const L={kind:'look',mode:'effectChoice',controller:p,ids:choices.map(c=>c.id),choices,
     choice:e,source:{id:source.id,name:source.name},name:source.name,rest:list.slice(i+1),target:allTargets};
    if(s.mode==='bot'&&p===1){
     const score=id=>e.t==='typeChoice'?s.players.reduce((n,x,j)=>n+(j===p?-1:1)*x.field.filter(c=>permIs(c,[id])).length,0):
      (Number(onField(s,id)?.cmc)||0)+(isCreature(onField(s,id))?pw(onField(s,id)):0);
     resolveEffectChoice(s,p,L,choices.map(c=>c.id).sort((a,b)=>score(b)-score(a))[0]);return;
    }
    s.pending=L;return;
   }
   if(e.t==='drainGraveCreatures'){const n=s.players[p].graveyard.filter(isCreature).length;each(x=>loseLife(s,x,n));continue;}
   if(e.t==='targetDoes'){if(tp!==null)apply(s,tp,source,[e.effect],null);continue;}
   if(e.t==='tapAndSelfDamage'){
    if(t&&tctl>=0&&isOn(s,t)){
     tapPermanent(s,tctl,t,p);
     const dealt=damagePlayer(s,tctl,Math.max(0,pw(t)),t,tctl);
     if(dealt&&has(t,'lifelink'))gainLife(s,tctl,dealt);
    }
    continue;
   }
   if(e.t==='libraryPosition'){
    if(t&&isOn(s,t))moveToLibrary(s,t.owner??tctl,t.id,e.to);
    continue;
   }
   if(e.t==='libraryTop'&&t&&isOn(s,t)){moveToLibrary(s,t.owner??tctl,t.id,'top');continue;}
   if(e.t==='damageController'){if(tctl>=0)damagePlayer(s,tctl,e.n,source,p);continue;}
   if(e.t==='discardHand'){
    for(let i=0;i<s.players.length;i++)if(!s.players[i].eliminated&&(e.opponents?i!==p:i===p))doDiscard(s,i,s.players[i].hand.map(c=>c.id));
    continue;
   }
   if(e.t==='randomDiscard'){if(tp!==null)doDiscard(s,tp,shuffled(s.players[tp].hand,()=>shuffleRandom(s)).slice(0,e.n).map(c=>c.id));continue;}
   if(e.t==='preventDamage'){
    const recipient=e.who==='you'?s.players[p]:e.who==='source'?onField(s,source.id):tp===null?t:s.players[tp];
    if(recipient){
     const prior=recipient.preventDamage?.turn===s.turn?recipient.preventDamage.n:0;
     recipient.preventDamage={turn:s.turn,n:prior===null||e.n===null?null:prior+e.n};
    }
    continue;
   }
   if(e.t==='millSeats'){
    for(const [seat,player] of s.players.entries())if(!player.eliminated&&seat!==p)mill(s,seat,e.n);
    continue;
   }
   if(e.t==='emptyGraveyards'){
    for(const [seat,player] of s.players.entries()){
     if(e.who==='own'&&seat!==p||e.who==='opp'&&seat===p)continue;
     player.exile.push(...removeFromGraveyard(s,player));
    }
    continue;
   }
   if(e.t==='groupCounters'){
    for(const [seat,player] of s.players.entries()){
     if(e.spec.owner==='own'&&seat!==p||e.spec.owner==='opp'&&seat===p)continue;
     for(const card of player.field)if((!e.spec.other||card.id!==source.id)&&matchesPermanent(s,card,e.spec))addCounters(s,card,e.counters);
    }
    continue;
   }
   if(e.t==='drawSeats'){
    const seats=e.who==='that'?[s.thatPlayer]:s.players.map((_,i)=>(s.active+i)%s.players.length).filter(q=>q!==p);
    for(const q of seats)for(let k=0;k<e.n&&q!=null&&!s.players[q].eliminated&&!s.result;k++)draw(s,q);
    continue;
   }
   if(e.t==='nthResolve'){const me=onField(s,source.id)||source,key='res'+e.k,prev=me[key]?.turn===s.turn?me[key].n:0;me[key]={turn:s.turn,n:prev+1};if(prev+1===e.n){apply(s,p,source,[...e.effects,...list.slice(i+1)],allTargets);return;}continue;}
   if(e.t==='loseKwSelf'){const me=onField(s,source.id);if(me){me.tempLost=[...(me.tempLost||[]),...e.lose];me.tempKw=[...(me.tempKw||[]),...e.gain];log(s,me.name+' loses '+e.lose.join(', ')+(e.gain.length?' and gains '+e.gain.join(', '):'')+' until end of turn.');}continue;}
   if(e.t==='extraCombat'){s.extraCombat={turn:s.turn,n:(s.extraCombat?.turn===s.turn?s.extraCombat.n:0)+(e.n||1)};log(s,'There is an additional combat phase.');continue;}
   if(e.t==='poisonSelf'){if(!s.players[p].eliminated){s.players[p].poison=(s.players[p].poison||0)+e.n;log(s,s.players[p].name+' gets '+e.n+' poison.');}continue;}
   if(e.t==='poisonSeat'){
    const q=s.thatPlayer;if(q!=null&&!s.players[q].eliminated){s.players[q].poison=(s.players[q].poison||0)+e.n;log(s,s.players[q].name+' gets '+e.n+' poison.');}
    continue;
   }
   if(e.t==='lifeSeat'){
    const q=s.thatPlayer;if(q!=null&&!s.players[q].eliminated){
     if(e.gain)gainLife(s,q,e.n);else loseLife(s,s.players[q],e.n);
    }
    continue;
   }
   if(e.t==='eachDraw'){
    for(let offset=0;offset<s.players.length&&!s.result;offset++){
     const q=(s.active+offset)%s.players.length;
     for(let k=0;k<e.n&&!s.players[q].eliminated&&!s.result;k++)draw(s,q);
    }
    continue;
   }
   if(e.t==='speedUp'){const x=s.players[p];x.speed=Math.min(4,x.speed+1);syncSpeed(x);log(s,who(s,p)+' reaches speed '+x.speed+'.');continue;}
   if(e.t==='firebendingTeam'){for(const c of s.players[p].field.filter(isCreature))c.tempKw=[...(c.tempKw||[]),'firebending:'+e.n];continue;}
   if(e.t==='firebendingMana'){
    const c=onField(s,source.id),x=s.players[p];
    const n=e.amount==='creatures'?x.field.filter(isCreature).length:e.amount==='power'?(c?pw(c):e.lastPower):e.n;
    if(n>0){
     x.pool=[...(x.pool||[]),...Array.from({length:n},()=>({id:'pool-'+(s.poolSerial=(s.poolSerial||0)+1),cols:['R'],combat:true}))];
     log(s,source.name+' adds '+n+' red mana for this combat.');
    }
    continue;
   }
   if(e.t==='increment'){
    const c=onField(s,source.id);
    if(c&&c.entrySerial===e.entry&&(e.n>pw(c)||e.n>tg(c)))addCounters(s,c,{'+1/+1':1});
    continue;
   }
   if(e.t==='levelUp'){
    const c=onField(s,source.id);if(c&&c.entrySerial===e.entry)addCounters(s,c,{level:1});continue;
   }
   if(e.t==='solveCase'){
    const c=onField(s,source.id),r=c&&support(c).caseProfile;
    if(r&&c.entrySerial===e.entry&&!c.caseSolved&&meetsCondition(s,p,c,r.cond)){
     c.caseSolved=true;log(s,c.name+' is solved.');
    }
    continue;
   }
   if(e.t==='classLevel'){
    const c=onField(s,source.id);
    if(c&&c.entrySerial===e.entry&&(c.classLevel||1)===e.level-1){
     const reward=support(c).classLevels[e.level-2].r;
     c.classLevel=e.level;log(s,c.name+' reaches level '+e.level+'.');
     if(reward)queueRulesTrigger(s,p,c,reward);
    }
    continue;
   }
   if(e.t==='encore'){
    const field=s.players[p].field, count=2**field.filter(c=>support(c).tokenDouble).length, copies=[];
    for(const [defender,player] of s.players.entries())if(defender!==p&&!player.eliminated)
     for(let n=0;n<count;n++){
      const token=cloneToken(s,p,e.copy,{});
      token.tempKw=['haste'];
      token.encoreAttack={defender,turn:s.turn};
      copies.push(token);
     }
    field.push(...copies);
    enterGroup(s,p,copies);
    if(copies.length)(s.encoreEnd||=[]).push({p,turn:s.turn+(s.phase==='end'?1:0),source,
     tokens:copies.map(c=>({id:c.id,entry:c.entrySerial}))});
    log(s,(p?who(s,p)+' creates ':'You create ')+copies.length+' encore token'+(copies.length===1?'':'s')+'.');
    continue;
   }
   if(e.t==='unearth'){
    const x=s.players[p],i=x.graveyard.findIndex(c=>c.id===source.id&&c.entrySerial===e.entry);
    if(i>=0){
     const [c]=removeFromGraveyard(s,x,[x.graveyard[i]]);c.unearthed=true;c.sick=true;c.tapped=!!support(c).entersTapped;
     c.endDeparture='exile';x.field.push(c);log(s,c.name+' returns to the battlefield (unearth).');entered(s,p,c);
    }
    continue;
   }
   if(e.t==='role'){
    const host=e.self?onField(s,source.id):t;
    if(!host||!isOn(s,host)||!isCreature(host)||has(host,'pro:all'))continue;
    const x=s.players[p],count=2**x.field.filter(f=>support(f).tokenDouble).length,role=ROLES[e.role];
    for(let n=0;n<count;n++){
     const aura={id:'token-'+p+'-'+(s.tokenSerial=(s.tokenSerial||0)+1),owner:p,token:true,role:e.role,
      name:e.role+' Role token',type_line:'Token Enchantment — Aura Role',oracle_text:'Enchant creature\n'+role.text,attachedTo:host.id};
     x.field.push(aura);entered(s,p,aura);
    }
    log(s,source.name+' creates '+count+' '+e.role+' Role token'+(count===1?'':'s')+'.');continue;
   }
   if(e.t==='clearSuspected'){for(const x of s.players)for(const c of x.field)delete c.suspected;continue;}
   if(e.t==='suspectOrExile'){if(t?.suspected)leaveField(s,t,'exile');else if(t)t.suspected=true;continue;}
   if(e.t==='suspect'){
    const card=e.self?onField(s,source.id):e.attached?onField(s,onField(s,source.id)?.attachedTo):t;
    if(!card||card.suspected)continue;
    if(e.optional&&!(s.mode==='bot'&&p===1)){
     const choices=[{id:'suspect',label:'Suspect '+card.name},{id:'decline',label:'Decline'}];
     s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:choices.map(c=>c.id),choices,
      source:{id:source.id,name:source.name},choice:{t:'suspect',card:card.id},rest:list.slice(i+1),target:allTargets};
     return;
    }
    card.suspected=true;log(s,card.name+' becomes suspected.');continue;
   }
   if(e.t==='phaseOut'){
    const host=e.attached&&onField(s,source.id),lastAttachment=e.last&&onField(s,e.last.id);
    const attached=host&&host.entrySerial===e.entry?onField(s,host.attachedTo):lastAttachment&&lastAttachment.entrySerial===e.last.entry?lastAttachment:null;
    const chosen=e.all?s.players.flatMap((x,j)=>!e.own||j===p?x.field.filter(c=>permIs(c,e.all)):[]):
     [e.self?onField(s,source.id):e.attached?attached:t].filter(Boolean);
    phaseOutCards(s,chosen);continue;
   }
   if(e.t==='mountVehicle'){
    const card=e.self?onField(s,source.id):t;
    if(card&&(!e.self||!source.sourceOccurrence||fieldOccurrence(card.id,card.entrySerial)===source.sourceOccurrence)){
     if(e.mount&&(support(card).saddle||subtype(card,'Mount')))markSaddled(s,card);
     if(e.vehicle&&support(card).vehicle)card.crewed=true;
    }
    continue;
   }
   if(e.t==='saddle'){
    const mount=onField(s,source.id);
    if(mount&&mount.entrySerial===e.entry)markSaddled(s,mount,e.riders);
    continue;
   }
   if(e.t==='depart'){
    const c=onField(s,source.id);if(c&&c.entrySerial===e.entry&&(!e.requireControl||s.players[p].field.includes(c))){if(e.zone==='graveyard')sacrificePermanent(s,c);else leaveField(s,c,e.zone);log(s,c.name+(e.zone==='exile'?' is exiled.':e.zone==='hand'?' returns to its owner’s hand.':' is sacrificed.'));}
    continue;
   }
   if(e.t==='cumulativeUpkeep'){
    const c=onField(s,source.id);
    if(!c||c.entrySerial!==e.entry)continue;
    addCounters(s,c,{age:1});
    const n=c.counters.age,upkeep=e.upkeep,decline=[{t:'depart',entry:e.entry,zone:'graveyard',requireControl:true}];
    if(upkeep.discard&&s.players[p].hand.length<n){apply(s,p,source,decline,null);continue;}
    const cost=lessGeneric((upkeep.mana||'').repeat(n),0,true),life=(upkeep.life||0)*n;
    const reward=upkeep.discard?[{t:'discard',who:'self',n}]:upkeep.add?[{t:'addMana',units:Array.from({length:n},()=>[upkeep.add])}]:[];
    const label=upkeep.discard?'Discard '+n+' card'+(n===1?'':'s'):
     upkeep.add?'Add '+'{'+upkeep.add+'}'+(n===1?'':' × '+n):life?'Pay '+life+' life':null;
    apply(s,p,source,[{t:'payOffer',cost,life,label,reward:{effects:reward},decline},...list.slice(i+1)],allTargets);return;
   }
   if(e.t==='upkeepCounter'){
    const c=onField(s,source.id);
    if(!c||c.entrySerial!==e.entry)continue;
    if(c.counters?.[e.counter]>0)c.counters[e.counter]--;
    else if(e.counter==='fade'){sacrificePermanent(s,c);log(s,c.name+' is sacrificed (fading).');}
    continue;
   }
   if(e.t==='defendLose'){const defender=s.defOf?.[source.id];if(defender!=null)loseLife(s,s.players[defender],e.n);continue;}
   if(e.t==='viewHand'){
    if(tp===null||s.mode==='bot'&&p===1)continue;
    s.pending={kind:'look',mode:'viewHand',controller:p,ids:[],revealed:s.players[tp].hand.slice(),
     name:source.name,source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='revealHand'){
    if(tp===null)continue;
    const hand=s.players[tp].hand;
    log(s,(tp?who(s,tp)+' reveals ':'You reveal ')+(hand.length?hand.map(c=>c.name).join(', '):'an empty hand')+'.');
    const eligible=hand.filter(c=>e.spec?cardMatchesSpec(c,e.spec):cardMatchesSpec(c,cardSpec(e.filter+' card')));
    if(!eligible.length)continue;
    if(s.mode==='bot'&&p===1){
     const best=eligible.slice().sort((a,b)=>evidenceManaValue(b)-evidenceManaValue(a))[0];
     const chosen=revealHandChoice(s,tp,best.id,e.exile);
     if(chosen&&evidenceManaValue(chosen)<=e.linkedMax){apply(s,p,source,[...e.linkedEffects,...list.slice(i+1)],allTargets);return;}
     continue;
    }
    s.pending={kind:'look',mode:'revealHand',controller:p,ids:eligible.map(c=>c.id),revealed:hand.slice(),victim:tp,
     exile:e.exile,optional:e.optional,linkedMax:e.linkedMax,linkedEffects:e.linkedEffects,
     name:source.name,source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};
    return;
   }
   if(e.t==='stationCounters'){
    const site=onField(s,source.id),worker=onField(s,e.worker);
    if(site&&site.entrySerial===e.siteEntry){
     const power=worker&&worker.entrySerial===e.workerEntry?pw(worker):e.lki;
     if(power>0){addCounters(s,site,{charge:power});log(s,site.name+' gets '+power+' charge counter'+(power===1?'':'s')+'.');}
    }
    continue;
   }
   if(e.t==='airbend'){
    const index=s.stack.findIndex(item=>!item.ability&&item.card.id===target);
    const card=t||(index>=0?s.stack[index].card:null);
    if(card){
     const owner=s.players[card.owner??(t?tctl:s.stack[index].controller)];
     if(t)leaveField(s,t,'exile');
     else{
      const [item]=s.stack.splice(index,1);
      if(!item.copy){delete card.abilityProfile;delete card.xPaid;card.face=0;resetPrototype(card);revealDeparture(s,card);owner.exile.push(card);}
     }
     if(owner.exile.includes(card)&&!isLand(card))card.airbent=true;
     log(s,card.name+' is airbent.');
     for(const {f,h} of hooksOf(s.players[p],'airbendEvent'))(s.tapTriggers||=[]).push({p,source:f,r:h.r});
    }
    continue;
   }
   if(e.t==='earthbend'){
    if(t&&isLand(t)){
     const previous=t.animation;
     t.animation={p:0,q:0,kw:[...new Set([...(previous?.persistent?previous.kw:[]),'haste'])],
      ...(previous?.persistent&&previous.type?{type:previous.type}:{}),persistent:true,
      stamp:(s.continuousSerial=(s.continuousSerial||0)+1)};
     (t.earthbends||=[]).push({p,source:{id:source.id,name:source.name}});
     addCounters(s,t,{'+1/+1':e.n});
     for(const {f,h} of hooksOf(s.players[p],'earthbendEvent'))(s.tapTriggers||=[]).push({p,source:f,r:h.r});
     if(e.whenDone)queueRulesTrigger(s,p,source,e.whenDone);
    }
    continue;
   }
   if(e.t==='earthbendReturn'){
    const owner=s.players[e.owner],card=owner[e.zone].find(c=>c.id===e.id&&c.earthbendExit===e.serial);
    if(card){
     if(e.zone==='graveyard')removeFromGraveyard(s,owner,[card]);else owner.exile.splice(owner.exile.indexOf(card),1);
     card.tapped=true;card.sick=true;s.players[p].field.push(card);entered(s,p,card);
     log(s,card.name+' returns tapped (earthbend).');
    }
    continue;
   }
   if(e.t==='awakenLand'){
    if(t&&isLand(t)){
     addCounters(s,t,{'+1/+1':e.n});
     t.animation={p:0,q:0,colors:[],type:'Elemental',kw:['haste'],persistent:true,stamp:(s.continuousSerial=(s.continuousSerial||0)+1)};
     if(t.enteredTurn===s.turn)t.sick=true;
    }
    continue;
   }
   if(e.t==='animateLand'){
    const lands=e.team?s.players[p].field.filter(isLand):[e.targeted?t:onField(s,source.id)].filter(Boolean);
    for(const c of lands){
     const revert=c.animation?.persistent?c.animation:c.animation?.revert;
     c.animation={...e,...(!e.persistent&&revert?{revert}:{}),stamp:(s.continuousSerial=(s.continuousSerial||0)+1),kw:e.onlyOwn&&s.active!==p?[]:e.kw};
     if(c.enteredTurn===s.turn)c.sick=true;
    }
    continue;
   }
   if(e.t==='reviveToken'){
    const count=2**s.players[p].field.filter(f=>support(f).tokenDouble).length;
    const copies=Array.from({length:count},()=>cloneToken(s,p,e.copy,{subtype:'Zombie',...(e.eternal?{p:4,q:4}:{})}));
    for(const token of copies){
     token.mana_cost='';token.cmc=0;token.token_color=e.eternal?'black':'white';
     s.players[p].field.push(token);entered(s,p,token);
    }
    log(s,source.name+' creates '+count+' Zombie token'+(count===1?'':'s')+'.');continue;
   }
   if(e.t==='copyPermanent'){
    const x=s.players[p],current=e.copy&&onField(s,source.id);
    const occurrence=source.sourceOccurrence||fieldOccurrence(source.id,source.entrySerial);
    const grave=e.exileCopy?inGy(s,target):null;
    if(e.exileCopy&&!grave)continue;
    if(grave){
     removeFromGraveyard(s,grave.x,[grave.c]);grave.x.exile.push(grave.c);
     grave.c.copyExileOccurrence=occurrence;
     log(s,grave.c.name+' is exiled from the graveyard.');
    }
    const linked=e.linkedCopy?s.players.flatMap(player=>player.exile)
     .find(card=>card.copyExileOccurrence===occurrence):null;
    const origin=e.linkedCopy?linked:grave?grave.c:e.copy?(current&&current.entrySerial===e.entry?current:e.copy):e.equipped?onField(s,source.attachedTo):e.self?[...x.field,...x.graveyard,...x.exile].find(c=>c.id===source.id):e.reanimated?onField(s,target):t;
    const sources=e.each?x.field.filter(c=>e.each==='tokens'?c.token:!c.token&&isCreature(c)):[origin].filter(c=>c&&(!e.requireNonlegendary||!/\bLegendary\b/.test(sourceTypes(c))));
    const n=e.n*2**x.field.filter(f=>support(f).tokenDouble).length,tokens=sources.flatMap(c=>Array.from({length:n},()=>cloneToken(s,p,c,e)));
    x.field.push(...tokens);enterGroup(s,p,tokens);
    for(const token of tokens){
     if(e.afterCounters)addCounters(s,token,{'+1/+1':e.afterCounters});
     log(s,(p?who(s,p)+' creates ':'You create ')+'a token copy of '+token.name+'.');
    }
    continue;
   }
   if(e.t==='encoreEnd'){
    const ids=e.tokens.filter(({id,entry})=>s.players[p].field.some(c=>c.id===id&&c.entrySerial===entry)).map(c=>c.id);
    sacrificeGroup(s,p,ids);
    continue;
   }
   if(e.t==='expireToken'){const c=onField(s,source.id);if(c){if(e.zone==='graveyard')sacrificePermanent(s,c);else leaveField(s,c,e.zone);}continue;}
   if(e.t==='topSelection'){if(startTopSelection(s,p,e,source,list.slice(i+1),allTargets))return;continue;}
   if(e.t==='revealDraw'){
    const x=s.players[p],card=x.library.shift();if(card){x.hand.push(card);loseLife(s,x,Number(card.cmc||0));log(s,(p?who(s,p)+' reveals ':'You reveal ')+card.name+' and put it into hand.');}
    continue;
   }
   if(e.ifColor){const tc=t||s.stack.find(it=>it.card.id===target)?.card;if(!tc||!colorsOf(tc).includes(e.ifColor)){log(s,(tc?tc.name+' is not '+{W:'white',U:'blue',B:'black',R:'red',G:'green'}[e.ifColor]:'No target')+': nothing happens.');continue;}}
   if(e.t==='prepare'){const me=onField(s,source.source||source.id);if(me&&support(me).prepare&&!me.prepared&&!(e.died&&(s.diedCount?.turn===s.turn?s.diedCount.n:0)<e.died)){me.prepared=true;log(s,me.name+' becomes prepared.');}continue;}
   if(e.t==='exileCreatureAndGrave'){
    if(tp===null)continue;
    const creatures=s.players[tp].field.filter(isCreature);
    if(creatures.length<2||s.mode==='bot'&&tp===1){
     const victim=creatures.sort((a,b)=>Number(!a.token)-Number(!b.token)||pw(a)+tg(a)-pw(b)-tg(b))[0];
     exileCreatureAndGrave(s,tp,victim?.id);continue;
    }
    const choices=creatures.map(c=>({id:c.id,label:c.name}));
    s.pending={kind:'look',mode:'effectChoice',controller:tp,caster:p,name:source.name+' · Exile a creature',
     ids:choices.map(c=>c.id),choices,choice:e,source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='exileTop'){
    const seats=e.seat!=null?[e.seat]:tp!=null?[tp]:s.players.map((_,i)=>i).filter(i=>i!==p);
    for(const seat of seats){
     const x=s.players[seat];if(x.eliminated)continue;
     const cards=x.library.splice(0,e.n);x.exile.push(...cards);
     if(cards.length)log(s,(seat?who(s,seat)+' exiles ':'You exile ')+cards.map(c=>c.name).join(', ')+' from the top of the library.');
    }
    continue;
   }
   if(e.t==='exileAllGy'){for(const [j,x] of s.players.entries()){if(e.opponents&&j===p)continue;x.exile.push(...removeFromGraveyard(s,x));}log(s,e.opponents?'Each opponent’s graveyard is exiled.':'All graveyards are exiled.');continue;}
   if(e.t==='selfBurn'){s.players.forEach((x,j)=>{if(x.eliminated)return;const n=e.n*x.field.filter(isCreature).length;if(n){const dealt=damagePlayer(s,j,n,source,p);if(dealt)log(s,(j?who(s,j)+' takes ':'You take ')+dealt+' damage from '+(j?'their':'your')+' creatures.');}});continue;}
   if(e.t==='addCount'){
    if(e.distinctPower||e.sourcePower){
     const permanent=e.sourcePower&&onField(s,source.source||source.id);
     const n=e.sourcePower?(permanent?Math.max(0,pw(permanent)):0):distinctPowers(s.players[p]);
     if(!n)continue;
     if(s.mode==='bot'&&p===1)addFixedMana(s,p,source,n,manaColorForBot(s,p,n));
     else{
      const choices=Object.entries(COLOR_OF).map(([color,id])=>({id,label:cap(color)}));
      s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:[...ANY_COLOR],choices,
       choice:{t:'countedManaColor',n},source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
     }
     continue;
    }
    const x=s.players[p],counts=new Map(ANY_COLOR.map(k=>[k,x.field.reduce((n,c)=>
     n+((c.roomDoors!=null?roomCosts(c):costOf(c)).match(new RegExp('\\{[^}]*'+k+'[^}]*\\}','g'))||[]).length,0)]));
    const color=e.devotion?[...counts].sort((a,b)=>b[1]-a[1])[0][0]:e.color,n=e.devotion?counts.get(color):x.field.filter(c=>matchesLandSource(c,e.type)).length;
    if(n)apply(s,p,source,[{t:'addMana',units:Array.from({length:n},()=>[color])}],null);continue;
   }
   if(e.t==='addMana'){
    const x=s.players[p],units=Array.from({length:e.n??1},()=>e.units).flat();
    if(units.length){
     x.pool=[...(x.pool||[]),...units.map(cols=>({id:'pool-'+(s.poolSerial=(s.poolSerial||0)+1),cols:[...cols]}))];
     log(s,(p?who(s,p)+' adds ':'You add ')+units.map(u=>u.length>1?'one mana of any color':'{'+u[0]+'}').join('')+'. It empties when the step ends.');
    }
    continue;
   }
   if(e.t==='extort'){
    let lost=0;
    for(const [j,y] of s.players.entries())if(j!==p&&!y.eliminated){const before=y.life;loseLife(s,y,1);lost+=before-y.life;}
    gainLife(s,p,lost);continue;
   }
   if(e.t==='chooseProtection'||e.t==='optionalGain'){
    const protection=e.t==='chooseProtection',c=protection&&(e.self?onField(s,source.id):onField(s,t?.id));
    if(protection&&!c)continue;
    const choices=protection?Object.entries(COLOR_OF).map(([color,id])=>({id,label:cap(color)})):
     [{id:'gain',label:'Gain '+e.n+' life'},{id:'decline',label:'Decline'}];
    if(s.mode==='bot'&&p===1){
     if(protection){
      const threats=s.stack.slice().reverse().filter(it=>it.controller!==p&&[].concat(it.target).includes(c.id));
      const foes=s.players.flatMap((x,j)=>j===p?[]:x.field.filter(isCreature));
      const color=threats.flatMap(it=>colorsOf(it.card))[0]||foes.flatMap(colorsOf)[0]||'W';
      (c.tempKw||=[]).push('pro:'+color);
     }else gainLife(s,p,e.n);
     continue;
    }
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:choices.map(x=>x.id),choices,
     source:{id:source.id,name:source.name},choice:protection?{...e,card:c.id,entry:c.entrySerial}:e,
     rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='radStep'){
    const x=s.players[p],cards=x.library.splice(0,x.rad||0),nonlands=cards.filter(c=>!isLand(c)).length;
    placeInGraveyard(s,x,cards);
    x.rad=(x.rad||0)-nonlands;loseLife(s,x,nonlands);
    if(cards.length)log(s,who(s,p)+' mills '+cards.length+' for rad counters.');
    continue;
   }
   if(e.t==='playerCounter'){
    const players=e.who==='each opponent'?s.players.map((_,i)=>i).filter(i=>i!==p):
     e.who==='each player'?s.players.map((_,i)=>i):e.who?.startsWith('target ')?[tp]:[p];
    for(const seat of players){
     const x=s.players[seat];
     if(!x||x.eliminated||e.n<=0)continue;
     x[e.key]=(x[e.key]||0)+e.n;
     log(s,who(s,seat)+' gets '+e.n+' '+e.key+' counter'+(e.n===1?'.':'s.'));
     if(e.key==='energy')for(const {f,h} of hooksOf(x,'gainEnergy'))(s.tapTriggers||=[]).push({p:seat,source:f,r:h.r});
    }
    continue;
   }
   if(e.t==='mentor'){if(t)addCounters(s,t,{'+1/+1':1});continue;}
   if(e.t==='payOffer'){
    const x=s.players[p];if(x.life<e.life||(x.energy||0)<(e.energy||0)||!payment(x,e.cost)){
     if(e.decline)apply(s,p,source,e.decline,target);
     continue;
    }
    const L={kind:'look',mode:'payOffer',controller:p,ids:['pay'],name:source.name,offer:e,cost:e.cost,life:e.life,payLabel:e.label,
     source:{id:source.id,name:source.name,oracle_text:source.oracle_text,image_uris:source.image_uris},rest:list.slice(i+1),target:allTargets};
    if(s.mode==='bot'&&p===1){finishPayOffer(s,p,L,x.life>e.life);return;}
    s.pending=L;return;
   }
   if(e.t==='markSpellArrival'){
    const spell=s.stack.find(item=>!item.ability&&item.card.id===e.spell);
    if(spell){if(e.counter)spell.bonusEntryCounters=(spell.bonusEntryCounters||0)+1;if(e.haste)spell.bonusEntryHaste=true;}
    continue;
   }
   if(e.t==='temporaryEvent'){
    const subject=e.selected?t:e.self?onField(s,source.id):null;
    if((e.selected||e.self)&&!subject)continue;
    (s.players[p].temporaryEvents||=[]).push({...e,turn:s.turn,
     source:{id:source.id,name:source.name,sourceType:sourceTypes(source),colors:colorsOf(source),entrySerial:source.entrySerial},
     subject:subject&&fieldOccurrence(subject.id,subject.entrySerial)});
    continue;
   }
   if(e.t==='trackDeath'){
    if(t&&isOn(s,t)&&isCreature(t))(t.trackDeath||=[]).push({p,turn:s.turn,source:{id:source.id,name:source.name,
     sourceType:sourceTypes(source),colors:colorsOf(source)},reward:e.reward});
    continue;
   }
   if(e.t==='graftMove'){
    const donor=onField(s,source.id),recipient=onField(s,e.recipient);
    donor.counters['+1/+1']--;addCounters(s,recipient,{'+1/+1':1});
    log(s,donor.name+' moves a +1/+1 counter to '+recipient.name+'.');continue;
   }
   if(e.t==='drawLowOpponents'){
    const n=s.players.filter((x,seat)=>seat!==p&&!x.eliminated&&x.hand.length<=e.n).length;
    for(let k=0;k<n&&!s.result;k++)draw(s,p);
    continue;
   }
   if(e.t==='moveSourceCounters'){
    const donor=onField(s,source.id);
    if(donor&&t&&t!==donor&&(e.entry===undefined||e.entry===donor.entrySerial)){
     const moved={};
     for(const [name,count] of Object.entries(e.counters)){
      moved[name]=Math.min(count,donor.counters?.[name]||0);
      if(moved[name])donor.counters[name]-=moved[name];
     }
     addCounters(s,t,moved);
    }
    continue;
   }
   if(e.t==='sacrificeOrDiscard'){
    const x=s.players[p],board=x.field.filter(c=>(!e.spec.other||c.id!==source.id)&&matchesPermanent(s,c,e.spec));
    const choices=[...board.map(c=>({id:c.id,label:'Sacrifice '+c.name})),
     ...x.hand.map(c=>({id:c.id,label:'Discard '+c.name}))];
    if(!choices.length)continue;
    const L={kind:'look',mode:'effectChoice',controller:p,name:source.name,choices,ids:choices.map(c=>c.id),
     choice:e,source,rest:list.slice(i+1),target:allTargets,thatPlayer:s.thatPlayer};
    if(s.mode==='bot'&&p===1){resolveEffectChoice(s,p,L,board.find(c=>c.token)?.id||botDiscard(x,1)[0]||board[0]?.id);return;}
    L.choices.push({id:'decline',label:'Decline'});L.ids.push('decline');s.pending=L;return;
   }
   if(e.t==='selfSacReward'){
    const card=onField(s,source.id);
    const live=card&&s.players[p].field.includes(card)&&
     (source.sourceOccurrence?fieldOccurrence(card.id,card.entrySerial)===source.sourceOccurrence:source.entrySerial==null||card.entrySerial===source.entrySerial);
    if(!live&&!e.evenIfGone)continue;
    if(live)sacrificeGroup(s,p,[card.id]);
    if(e.reflexive){if(live)queueRulesTrigger(s,p,card,e.reward);continue;}
    apply(s,p,source,[...e.reward.effects,...list.slice(i+1)],allTargets);return;
   }
   if(e.t==='offer'){
    const payer=e.payer==='that'?s.thatPlayer:p,x=s.players[payer],zone=e.zone||(e.discard?'hand':'field');
    if(!x||x.eliminated)continue;
    const candidates=x[zone].filter(c=>(!e.attachment||c.id===e.attachmentId&&c.entrySerial===e.attachmentEntry)&&(!e.self||c.id===source.id&&
     (source.entrySerial==null||source.entrySerial===c.entrySerial)&&
     (!source.sourceOccurrence||source.sourceOccurrence===fieldOccurrence(c.id,c.entrySerial)))&&
     (!e.other||c.id!==source.id)&&(e.spec?
     zone==='field'?matchesPermanent(s,c,e.spec):cardMatchesSpec(c,e.spec):e.self||e.attachment||e.discard||permIs(c,e.types)));
    if(!candidates.length){
     if(e.decline?.length){apply(s,p,source,[...e.decline,...list.slice(i+1)],allTargets);return;}
     continue;
    }
    const L={kind:'look',mode:'offer',controller:payer,caster:p,thatPlayer:s.thatPlayer,ids:candidates.map(c=>c.id),name:source.name,offer:e,zone,payLabel:e.verb?cap(e.verb):null,discardOffer:e.discard,source:{id:source.id,name:source.name,entrySerial:source.entrySerial,sourceOccurrence:source.sourceOccurrence,
     sourceType:sourceTypes(source),colors:colorsOf(source),oracle_text:source.oracle_text,image_uris:source.image_uris},rest:list.slice(i+1),target:allTargets};
    if(s.mode==='bot'&&payer===1){
     const r=e.reward,view={source:source.id,abilityProfile:{kind:'spell',...r}},legal=r.target?targets(s,p,view):[];
     const harm=r.effects.some(f=>['damage','destroy','exile','bounce'].includes(f.t));
     const canBenefit=!r.target||legal.some(id=>!harm||id!=='player'+p&&!x.field.some(f=>f.id===id));
     const selected=zone==='hand'?botDiscard({...x,hand:candidates},1)[0]:candidates.slice().sort((a,b)=>Number(!a.token)-Number(!b.token)||Number(a.cmc||0)-Number(b.cmc||0))[0].id;
     finishOffer(s,payer,L,canBenefit&&(!e.exploit||r.effects.length)?selected:null);return;
    }
    s.pending=L;return;
   }
   if(e.t==='explore'){const x=s.players[p],top=x.library[0],me=e.subject?onField(s,e.subject):e.targeted?t:onField(s,source.id),name=me?.name||source.name;if(!top){if(me)addCounters(s,me,{'+1/+1':1});continue;}if(isLand(top)){x.hand.push(x.library.shift());log(s,name+' explores: '+top.name+' goes to '+(p?'its':'your')+' hand.');continue;}
    if(me)addCounters(s,me,{'+1/+1':1});log(s,name+' explores: a +1/+1 counter.');look(s,p,{t:'explore',n:1},me||source,list.slice(i+1),allTargets);return;}
   if(e.t==='scry'||e.t==='surveil'){look(s,p,e.selfPower?{...e,n:Math.max(0,pw(onField(s,source.id)||source))}:e,source,list.slice(i+1),allTargets);return;}
   if(e.t==='putBack'){if(putBackStep(s,p,e,source,list.slice(i+1),allTargets))return;continue;}
   if(e.t==='arrange'){if(arrangeStep(s,p,e,source,list.slice(i+1),allTargets))return;continue;}
   if(e.t==='if'&&e.test){const effects=meetsCondition(s,p,source,e.test)?e.effects:e.otherwise;apply(s,p,source,[...effects,...list.slice(i+1)],allTargets);return;}
   if(e.t==='if'){if(e.cond==='raid'&&s.raid===s.turn&&s.active===p||e.cond==='morbid'&&s.diedThisTurn){apply(s,p,source,[...e.effects,...list.slice(i+1)],allTargets);return;}continue;}
   if(e.t==='pumpOne'){const c=onField(s,e.id);if(c&&(e.entry==null||c.entrySerial===e.entry)){c.boost=(c.boost||0)+e.p;c.tboost=(c.tboost||0)+e.q-e.p;c.tempKw=[...(c.tempKw||[]),...e.kw];}continue;}
   if(e.t==='removeCounterEffect'){
    const attached=e.attached&&(onField(s,source.id)?.entrySerial===e.entry?attachment(s,onField(s,source.id)):e.last);
    const card=e.attached?(attached&&onField(s,attached.id)):e.self?onField(s,source.id):t;
    if(!card||!isOn(s,card)||e.attached&&card.entrySerial!==attached.entry||e.self&&source.sourceOccurrence&&source.sourceOccurrence!==fieldOccurrence(card.id,card.entrySerial))continue;
    if(e.all){
     for(const kind of Object.keys(card.counters||{}))if(!e.kind||kind===e.kind)card.counters[kind]=0;
     continue;
    }
    const options=counterChoices([card],e.kind,e.n??Infinity), n=Math.min(e.n??options.length,options.length),rest=list.slice(i+1);
    if(!n)continue;
    if(!e.may&&options.length===n||s.mode==='bot'&&p===1){
     const ranked=options.slice().sort((a,b)=>counterPreference(s,p,a)-counterPreference(s,p,b));
     const chosen=ranked.slice(0,n).filter(option=>!e.may||e.reward||!counterPreference(s,p,option));
     finishRemoveCounters(s,p,source,e,chosen,rest,allTargets);return;
    }
    const choices=options.map(({id,label})=>({id,label}));
    s.pending={kind:'look',mode:'removeCounterEffect',controller:p,name:card.name,n,min:e.may?0:n,
     ids:choices.map(choice=>choice.id),choices,card:card.id,entry:card.entrySerial,counterRule:e,source,rest,target:allTargets};return;
   }
   if(e.t==='attachedEffect'){
    const aura=onField(s,source.id),which=aura&&(e.entry==null||aura.entrySerial===e.entry)?attachment(s,aura):e.last;
    const c=which&&onField(s,which.id);
    if(c&&c.entrySerial===which.entry){
     if(e.tap){tapPermanent(s,s.players.findIndex(x=>x.field.includes(c)),c,p);if(e.stuns)addCounters(s,c,{stun:e.stuns});log(s,c.name+' is tapped.');}
     else if(e.regen)c.regen=s.turn;
     else if(e.exile)leaveField(s,c,'exile');
     else if(e.counters){addCounters(s,c,{'+1/+1':e.counters});log(s,c.name+' gets '+e.counters+' +1/+1 counter'+(e.counters>1?'s':'')+'.');}
     else{c.boost=(c.boost||0)+e.p;c.tboost=(c.tboost||0)+e.q-e.p;c.tempKw=[...(c.tempKw||[]),...e.kw];}
    }
    continue;
   }
   if(e.t==='rampage'){
    const c=onField(s,source.id);
    if(c&&c.entrySerial===e.entry){const n=e.n*Math.max(0,(s.blocks[c.id]||[]).filter(id=>onField(s,id)).length-1);c.boost=(c.boost||0)+n;}
    continue;
   }
   if(e.t==='pump'&&e.self){const me=onField(s,source.id);if(me)boostCard(s,p,me,e);continue;}
   if(e.t==='combatPairDamage'){
    const victim=onField(s,e.victim),live=onField(s,source.id);
    if(victim&&victim.entrySerial===e.victimEntry){
     const actor=live&&live.entrySerial===e.actor.entrySerial?live:e.actor;
     const owner=s.players.findIndex(x=>x.field.includes(actor));
     hit(s,actor,victim,e.n,owner>=0?owner:p);
    }
    continue;
   }
   if(e.t==='colorChange'){
    if(!t&&!s.stack.some(item=>!item.ability&&item.card.id===target))continue;
    if(e.color)changeColors(s,target,e,[e.color]);
    else if(s.mode==='bot'&&p===1)changeColors(s,target,e,[bestColor(s,p)]);
    else{
     const choices=Object.entries(COLOR_OF).map(([color,id])=>({id,label:cap(color)}));
     s.pending={kind:'look',mode:'chooseColors',controller:p,ids:[...ANY_COLOR],choices,n:e.many?5:1,name:source.name,card:target,
      choice:e,source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
    }
    continue;
   }
   if(e.t==='setBase'){
    const card=e.self?onField(s,source.id):t;
    if(card){card.turnBase={p:e.p,q:e.q,stamp:(s.continuousSerial=(s.continuousSerial||0)+1)};if(e.kw?.length)(card.tempKw||=[]).push(...e.kw);}
    continue;
   }
   if(e.t==='switchStats'){const c=e.self?onField(s,source.id):t;if(c)c.switched=!c.switched;continue;}
   if(e.t==='transferCounters'){if(t&&e.counters)addCounters(s,t,e.counters);continue;}
   if(e.t==='outlastCounter'){
    const c=onField(s,source.id);
    if(c&&c.entrySerial===e.entry)addCounters(s,c,{'+1/+1':1});
    continue;
   }
   if(e.t==='counterThresholdExile'){
    const permanent=onField(s,source.id),owner=permanent&&s.players[permanent.owner];
    if(permanent&&permanent.entrySerial===e.entry){
     leaveField(s,permanent,'exile');
     if(permanent.token||owner?.exile.includes(permanent))gainLife(s,p,e.life);
    }
    continue;
   }
   if(e.t==='compareArrival'){
    const card=witnessPermanent(s,e.entrant),watcher=witnessPermanent(s,e.watcher);
    const entrant=witnessStats(s,e.entrant),self=witnessStats(s,e.watcher);
    if(e.test==='greater'){
     if(higherArrivalStats(entrant,self,e.toughness)){
      if(watcher)addCounters(s,watcher,{'+1/+1':1});
      if(e.clue)apply(s,p,source,[{t:'artifactTokens',n:1,kind:'Clue'}],null);
     }
    }else if(e.test==='draw'){
     if(entrant.power>=e.threshold)draw(s,p);
     else if(card)addCounters(s,card,{'+1/+1':e.n});
    }else if(e.test==='less'){
     const recipient=entrant.power<self.power?card:watcher;
     if(recipient)addCounters(s,recipient,{'+1/+1':1});
    }else if(watcher){
     addCounters(s,watcher,{'+1/+1':1});
     statics(s);
     if(entrant.power>pw(watcher))addCounters(s,watcher,{'+1/+1':1});
    }
    continue;
   }
   if(e.t==='nextSpellDiscount'){
    const player=s.players[p],n=typeof e.measured==='string'?player.field.filter(card=>subtype(card,e.measured)).length:
     e.measured?countOf(s,player,e.measured,source):e.n;
    if(e.affinity||n>0)(player.nextSpellDiscounts||=[]).push({scope:e.scope,subtype:e.subtype,affinity:e.affinity,n});
    continue;
   }
   if(e.t==='protectNextSpell'){s.players[p].protectNextSpell=s.turn;continue;}
   if(e.t==='dethroneCounter'){
    const attacker=onField(s,e.id);
    if(attacker&&attacker.entrySerial===e.entry)addCounters(s,attacker,{'+1/+1':1});
    continue;
   }
   if(e.t==='namedCounters'){
    const cards=e.all?s.players[p].field.filter(isCreature):[e.self?onField(s,source.id):t];
    const recipients=cards.filter(c=>c&&(!e.other||c.id!==source.id));
    for(const c of recipients)addCounters(s,c,e.counters);
    if(recipients.length&&e.whenDone&&(!e.whenDone.cond||meetsCondition(s,p,source,e.whenDone.cond)))
     queueRulesTrigger(s,p,source,e.whenDone);
    continue;
   }
   if(e.t==='doubleCreatureCounters'){
    if(e.mine){for(const c of s.players[p].field.filter(isCreature))if(c.counters?.['+1/+1']>0)addCounters(s,c,{'+1/+1':c.counters['+1/+1']});continue;}
    const c=e.self?onField(s,source.source||source.id):t;
    if(c?.counters?.['+1/+1']>0)addCounters(s,c,{'+1/+1':c.counters['+1/+1']});
    continue;
   }
   if(e.t==='exileWithAuras'||e.t==='exileAndReplace'){
    if(t&&isOn(s,t)){
     if(e.t==='exileWithAuras')for(const x of s.players)for(const a of x.field.slice())
      if(a.attachedTo===t.id&&support(a).kind==='aura')leaveField(s,a,'exile');
     leaveField(s,t,'exile');
     if(e.token&&!s.players[tctl].eliminated)apply(s,tctl,source,[e.token],null);
    }
    continue;
   }
   if(e.t==='coppercoats'){
    const n=[].concat(target||[]).filter(Boolean).reduce((total,id)=>total+s.players[Number(id.slice(6))].field.filter(isCreature).length,0);
    if(n)apply(s,p,source,[{t:'tokens',n,p:1,q:1,name:'Human Soldier',color:'white',kw:[]}],null);
    continue;
   }
   if(e.t==='detain'){
    const cards=e.all?s.players.flatMap((x,j)=>j===p?[]:x.field.filter(c=>!isLand(c)&&detainManaValue(c)<=e.max)):
     e.swarm?[].concat(allTargets||[]).map(id=>onField(s,id)).filter(Boolean):t?[t]:[];
    for(const c of cards)c.detained={...c.detained,[p]:(s.players[p].turnsTaken||0)+1};
    statics(s);continue;
   }
   if(e.t==='addTemporarySubtype'){
    if(t){(t.tempSubtypes||=[]).push(e.type);(t.tempKw||=[]).push(...e.kw);statics(s);}
    continue;
   }
   if(e.t==='maskArtifact'){
    if(t&&isOn(s,t)){
     const previous=t.animation;
     if(!isCreature(t))t.sick=t.enteredTurn===s.turn;
     t.animation={...previous,p:e.p,q:e.q,kw:[...(previous?.kw||[]),...(e.kw||[])],colors:previous?.colors||[],artifact:true,
      stamp:(s.continuousSerial=(s.continuousSerial||0)+1),untilEnd:true,
      revert:previous?.revert||(previous?.persistent&&!previous.untilEnd?previous:null)};
     if(e.type)(t.tempSubtypes||=[]).push(e.type);
     statics(s);
    }
    continue;
   }
   if(e.t==='animateArtifacts'||e.t==='scaleUp'){
    const art=e.t==='animateArtifacts';
    const cards=e.all?s.players[p].field.filter(c=>art?!isCreature(c)&&permIs(c,['artifact']):isCreature(c)):t?[t]:[];
    for(const c of cards){
     if(art){
      c.animation={p:0,q:0,kw:e.kw||[],colors:[],type:e.subtype,persistent:true,stamp:(s.continuousSerial=(s.continuousSerial||0)+1)};addCounters(s,c,{'+1/+1':4});c.sick=c.enteredTurn===s.turn;
     }else{
      const previous=c.animation;
      c.animation={...previous,p:6,q:4,stamp:(s.continuousSerial=(s.continuousSerial||0)+1),type:'Wurm',replaceType:true,colors:['G'],kw:previous?.kw||[],
       untilEnd:true,revert:previous?.revert||(previous?.persistent&&!previous.untilEnd?previous:null)};
     }
    }
    continue;
   }
   if(e.t==='counterThenDouble'){
    for(const c of e.all?s.players[p].field.filter(isCreature):t?[t]:[]){addCounters(s,c,{'+1/+1':1});addCounters(s,c,{'+1/+1':c.counters['+1/+1']});}
    continue;
   }
   if(e.t==='counters'){const to=e.subject?onField(s,e.subject):e.self?onField(s,source.id):t;if(to&&(e.entry==null||to.entrySerial===e.entry)){addCounters(s,to,{'+1/+1':e.n});}continue;}
   if(e.t==='impulseChoice'){
    const x=s.players[p],cards=x.library.splice(0,e.n);
    if(!cards.length)continue;
    x.exile.push(...cards);log(s,'Exiled '+cards.map(c=>c.name).join(', ')+'.');
    if(cards.length===1||s.mode==='bot'&&p===1){
     const best=cards.find(c=>isLand(c)&&landPlaysRemaining(x)>0)||cards.find(c=>!isLand(c)&&payment(x,costOf(c)))||cards[0];
     grantExilePlay(s,p,best,e,source);continue;
    }
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Choose a card to '+(e.spellOnly?'cast':'play'),
     ids:cards.map(c=>c.id),choices:cards.map(c=>({id:c.id,label:c.name,card:c})),choice:e,
     source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='borrowHiddenTop'){
    const seat=s.thatPlayer,theirs=s.players[seat];
    const shown=theirs&&!theirs.eliminated?theirs.library.slice(0,e.n):[];
    if(!shown.length)continue;
    if(shown.length===1||s.mode==='bot'&&p===1){
     const choice=shown.slice().sort((a,b)=>Number(isLand(a))-Number(isLand(b))||Number(b.cmc||0)-Number(a.cmc||0))[0];
     finishHiddenBorrow(s,p,seat,e,choice.id);continue;
    }
    const choices=shown.map(c=>({id:c.id,label:c.name,card:c}));
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Exile a card face down',
     ids:choices.map(c=>c.id),choices,choice:{...e,seat},source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};
    return;
   }
   if(e.t==='exileUntilNonland'){
    const x=s.players[p],index=x.library.findIndex(c=>!isLand(c));
    const exiled=x.library.splice(0,index<0?x.library.length:index+1);
    x.exile.push(...exiled);
    if(index>=0)exiled.at(-1).exilePermission={seat:p,duration:'turn',turn:s.turn,spellOnly:true};
    for(const c of exiled)log(s,c.name+' is exiled.');
    continue;
   }
   if(e.t==='winRooms'){
    if(!s.result&&new Set(s.players[p].field.flatMap(unlockedRoomNames)).size>=e.n)
     s.result={winner:p,reason:'Alternative win condition'};
    continue;
   }
   if(e.t==='gravePlay'){
    const hit=inGy(s,target);
    if(hit){
     const [card]=removeFromGraveyard(s,hit.x,[hit.c]);hit.x.exile.push(card);
     grantExilePlay(s,p,card,e,source);log(s,card.name+' is exiled from the graveyard.');
    }
    continue;
   }
   if(e.t==='exileHandDraw'){
    const x=s.players[p],exiled=x.hand.splice(0);
    for(const card of exiled){x.exile.push(card);grantExilePlay(s,p,card,e,source);}
    for(const card of exiled)draw(s,p);
    continue;
   }
   if(e.t==='landElsePlay'){
    const x=s.players[p],card=x.library.shift();
    if(!card)continue;
    x.exile.push(card);log(s,card.name+' is exiled.');
    if(isLand(card)){apply(s,p,source,[...e.reward,...list.slice(i+1)],allTargets);return;}
    grantExilePlay(s,p,card,e,source);continue;
   }
   if(e.t==='borrowTop'){
    const n=e.n;
    const permission=e.one?{...e,group:s.exileGroupSerial=(s.exileGroupSerial||0)+1}:e;
    const seats=e.scope==='your'?[p]:e.scope.startsWith('target ')?[tp]:e.scope==='that player'?[s.thatPlayer]:
     e.scope==='defending player'?[s.thatPlayer??nextPlayer(s,p)]:s.players.map((_,seat)=>seat).filter(seat=>e.scope==='each player'||seat!==p);
    for(const seat of seats){
     const player=s.players[seat];if(!player||player.eliminated)continue;
     for(const c of player.library.splice(0,n)){
      grantExilePlay(s,p,c,permission,source);
      player.exile.push(c);
      log(s,c.name+' is exiled from '+(seat===p?'your':who(s,seat)+"'s")+' library.');
     }
    }
    continue;
   }
   if(e.t==='impulse'){
    const x=s.players[p];
    for(const c of x.library.splice(0,e.n)){
     if(e.now)c.mayPlay=s.turn;
     else c.mayPlayThrough={seat:p,ownTurn:(x.turnsTaken||0)+1};
     x.exile.push(c);
     log(s,(p?who(s,p)+' exiles ':'You exile ')+c.name+'; '+(p?'they':'you')+' may play it until the end of '+(e.now?'this turn.':(p?'their':'your')+' next turn.'));
    }
    continue;
   }
   if(e.t==='mill'){const who=e.who==='opponents'?s.players.map((x,i)=>i).filter(i=>i!==p):[tp??p];for(const i of who)mill(s,i,e.n);continue;}
   if(e.t==='drawTarget'){if(tp!==null)for(let n=0;n<e.n&&!s.result&&!s.players[tp].eliminated;n++)draw(s,tp);continue;}
   if(e.t==='recruit'){
    draw(s,p);
    if(!s.result&&discardStep(s,p,[p],1,source,list.slice(i+1),allTargets,{recruit:true}))return;
    continue;
   }
   if(e.t==='recruitDone'){
    for(const {f,h} of hooksOf(s.players[p],'recruitEvent'))(s.tapTriggers||=[]).push({p,source:f,r:h.r});
    continue;
   }
   if(e.t==='drawThenDiscard'){
    const ids=s.players[p].library.slice(0,e.n).map(c=>c.id);
    for(let j=0;j<e.n;j++)draw(s,p);
    if(!s.result&&discardStep(s,p,[p],e.discard,source,list.slice(i+1),allTargets,{ids}))return;
    continue;
   }
   if(e.t==='discard'){const who=['all','opponents'].includes(e.who)?s.players.map((_,i)=>(s.active+i)%s.players.length).filter(j=>!s.players[j].eliminated&&(e.who==='all'||j!==p)):e.who==='self'?[p]:e.who==='that'?(s.thatPlayer!=null?[s.thatPlayer]:[]):[e.victim??tp??p];if(discardStep(s,p,who,e.n,source,list.slice(i+1),allTargets,e))return;continue;}
   if(e.t==='eerieRecover'){
    const card=s.players[p].graveyard.find(c=>c.id===source.id&&c.graveEntry===e.graveEntry);
    if(!card)continue;
    const choices=[{id:card.id,label:'Return '+card.name+' to hand'},{id:'decline',label:'Decline'}];
    const L={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:choices.map(c=>c.id),choices,
     source:{id:source.id,name:source.name},choice:{t:'recoverCreature'},rest:list.slice(i+1),target:allTargets};
    if(s.mode==='bot'&&p===1){resolveEffectChoice(s,p,L,card.id);return;}
    s.pending=L;return;
   }
   if(e.t==='returnSource'){
    const x=s.players[p],i=x.graveyard.findIndex(c=>c.id===source.id);
    if(i>=0){const [card]=removeFromGraveyard(s,x,[x.graveyard[i]]);if(e.to==='hand')x.hand.push(card);
     else{card.sick=true;card.tapped=e.tapped;addCounters(s,card,e.counters);x.field.push(card);entered(s,p,card);}
     log(s,card.name+' returns '+(e.to==='hand'?'to hand.':'to the battlefield.'));}
    continue;
   }
   if(e.t==='reanimateAll'){
    const x=s.players[p],cards=removeFromGraveyard(s,x,x.graveyard.filter(card=>permIs(card,[e.cardType||'creature'])));
    for(const c of cards){c.tapped=!!e.tapped;c.sick=isCreature(c);x.field.push(c);}
    for(const c of cards)log(s,c.name+' returns to the battlefield'+(e.tapped?' tapped.':'.'));
    enterGroup(s,p,cards);
    continue;
   }
   if(e.t==='search'){if(searchStep(s,p,e,source,list.slice(i+1),allTargets))return;continue;}
   if(e.t==='regrow'||e.t==='exileCard'||e.t==='graveToLibrary'){
    const g=inGy(s,target);
    if(g){
     removeFromGraveyard(s,g.x,[g.c]);
     if(e.t==='regrow'){(s.players[g.c.owner]||g.x).hand.push(g.c);log(s,g.c.name+' returns to '+(p?'the opponent’s':'your')+' hand.');}
     else if(e.t==='graveToLibrary'){
      const library=(s.players[g.c.owner]||g.x).library;
      if(e.to==='top')library.unshift(g.c);else library.push(g.c);
      log(s,g.c.name+' goes to the '+e.to+' of its owner’s library.');
     }
     else{g.x.exile.push(g.c);log(s,g.c.name+' is exiled from the graveyard.');}
    }
    continue;
   }
   if(e.t==='recoverEnchanted'){
    const g=inGy(s,e.card);
    if(g&&g.c.graveEntry===e.graveEntry){
     const instruction=e.to==='hand'?{t:'regrow'}:{t:'reanimate',owner:e.owner,tapped:!!e.tapped};
     apply(s,p,source,[instruction],e.card);
     if(s.pending)return;
    }
    continue;
   }
   if(e.t==='reanimate'){
    const g=inGy(s,target);if(!g)continue;
    const controller=e.owner?(g.c.owner??p):p;
    if(support(g.c).kind==='aura'){
     const hosts=auraHosts(s,controller,g.c);if(!hosts.length)continue;
     if(s.mode==='bot'&&controller===1)reanimateCard(s,controller,g,e,preferredAuraHost(s,controller,g.c,hosts).id);
     else{
      const choices=hosts.map(c=>({id:c.id,label:c.name}));
      s.pending={kind:'look',mode:'effectChoice',controller,caster:p,ids:choices.map(c=>c.id),choices,name:g.c.name+' · Choose what it enchants',
       source:{id:source.id,name:source.name},choice:{t:'reanimateAura',card:g.c.id,effect:e},rest:list.slice(i+1),target:allTargets};
      return;
     }
    }else reanimateCard(s,controller,g,e);
    continue;
   }
   if(e.t==='exileGy'){if(tp!==null){const x=s.players[tp];x.exile.push(...removeFromGraveyard(s,x));log(s,(tp?who(s,tp)+'’s':'Your')+' graveyard is exiled.');}continue;}
   if(e.t==='partnerSearch'){
    if(tp===null)continue;
    const search={n:1,cardName:e.partner,to:'hand'};
    const from={id:source.id,name:source.name};
    if(s.mode==='bot'&&tp===1){searchStep(s,tp,search,from,[],null);continue;}
    s.pending={kind:'look',mode:'effectChoice',controller:tp,name:'Partner with '+e.partner,ids:['search','decline'],
     choices:[{id:'search',label:'Search for '+e.partner},{id:'decline',label:'Decline'}],
     choice:{t:'namedSearch',search},source:from,rest:[],target:null};return;
   }
   if(e.t==='namedSearch'){
    const cardName=source.name.replace(/ · ability$/,''),search={t:'search',cardName,n:e.n,to:'hand'};
    if(s.mode==='bot'&&p===1){searchStep(s,p,search,source,[],null);continue;}
    const choices=[{id:'search',label:'Search for '+cardName},{id:'decline',label:'Decline'}];
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:cardName,ids:choices.map(c=>c.id),choices,
     choice:{t:'namedSearch',search},source:{id:source.source||source.id,name:cardName},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='search'&&!e.may){if(searchStep(s,p,e,source,list.slice(i+1),allTargets))return;continue;}
   if(e.t==='warpExile'){
    const permanent=onField(s,source.id);
    if(permanent?.warpPending===e.serial){
     const owner=s.players[permanent.owner??p];leaveField(s,permanent,'exile');
     if(owner.exile.includes(permanent)){permanent.warpExiledTurn=s.turn;log(s,permanent.name+' is exiled (warp).');}
    }
    continue;
   }
   if(e.t==='gift'){giveGift(s,e.to,e.gift);continue;}
   if(e.t==='collectEvidence'){
    const plan=evidencePlan(s,p,null,e.n);
    if(!plan)continue;
    const L={kind:'look',mode:'evidence',controller:p,name:source.name,n:e.n,optional:e.optional,
     ids:evidenceCards(s,p).map(c=>c.id),choice:e,source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};
    if(s.mode==='bot'&&p===1){finishEvidence(s,p,L,plan);return;}
    s.pending=L;return;
   }
   if(e.t==='blight'){
    const creatures=blightCreatures(s,p,e.n),choices=creatures.map(c=>({id:c.id,label:c.name}));
    if(e.optional)choices.push({id:'decline',label:'Decline'});
    const L={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Blight '+e.n,ids:choices.map(c=>c.id),choices,
     choice:e,source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};
    if(!creatures.length||s.mode==='bot'&&p===1||!e.optional&&creatures.length===1){
     const first=creatures[0],pick=first&&(!e.optional||tg(first)>e.n||first.token||e.decline?.length)?first.id:null;
     finishBlight(s,p,L,pick);return;
    }
    s.pending=L;return;
   }
   if(e.t==='empowerJace'){
    const field=s.players[p].field;
    const n=e.count?field.filter(c=>e.count==='creatures'?isCreature(c):matchesLandSource(c,'Island')).length:e.n;
    let tokens=field.filter(c=>c.token&&isWalker(c)&&/\bJace\b/.test((c.type_line||'').split('—')[1]||''));
    if(!tokens.length){
     const count=2**field.filter(c=>support(c).tokenDouble).length;
     tokens=Array.from({length:count},()=>({id:'token-'+p+'-'+(s.tokenSerial=(s.tokenSerial||0)+1),
      name:'Jace',owner:p,token:true,type_line:'Token Planeswalker — Jace',token_color:'blue',mana_cost:'',loyalty:'0',
      counters:{loyalty:0},oracle_text:'−1: Surveil 1.\n−3: Draw a card.'}));
     field.push(...tokens);
     enterGroup(s,p,tokens);
    }
    if(tokens.length===1||s.mode==='bot'&&p===1){addCounters(s,tokens[0],{loyalty:n});continue;}
    const choices=tokens.map(c=>({id:c.id,label:c.name+' · '+(c.counters?.loyalty||0)+' loyalty'}));
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:'Empower Jace',ids:choices.map(c=>c.id),choices,
     choice:{t:'empowerJace',n},source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='investigateMost'){
    const seats=s.players.map((_,i)=>(s.active+i)%s.players.length).filter(seat=>!s.players[seat].eliminated);
    const counts=seats.map(seat=>s.players[seat].field.filter(isCreature).length),most=Math.max(...counts);
    for(const [i,seat] of seats.entries())if(counts[i]===most)apply(s,seat,source,[{t:'artifactTokens',n:1,kind:'Clue'}],null);
    continue;
   }
   if(e.t==='artifactTokens'){const n=e.n*2**s.players[p].field.filter(f=>support(f).tokenDouble).length;const tokens=Array.from({length:n},()=>({...makeArtifactToken(s,p,e.kind),tapped:!!e.tapped}));s.players[p].field.push(...tokens);enterGroup(s,p,tokens);log(s,(p?who(s,p)+' creates ':'You create ')+n+' '+e.kind+' token'+(n>1?'s':'')+'.');continue;}
   if(e.t==='transform'){const me=onField(s,source.id);if(me&&me.card_faces?.length===2)flip(s,me,me.face?0:1);continue;}
   if(e.t==='tapOppCreatures'){
    for(const [seat,x] of s.players.entries())if(seat!==p)for(const c of x.field.filter(isCreature))tapPermanent(s,seat,c,p);
    continue;
   }
   if(e.t==='counterOppSpells'){
    for(const it of s.stack.slice().reverse())if(!it.ability&&it.controller!==p)apply(s,p,source,[{t:'counter'}],it.card.id);
    continue;
   }
   if(e.t==='tap'&&t&&isOn(s,t)){tapPermanent(s,tctl,t,p);log(s,t.name+' is tapped.');continue;}
   if(e.t==='freeze'&&t&&isOn(s,t)){t.frozen=true;continue;}
   if(e.t==='once'){const me=onField(s,source.source||source.id)||source,k='once'+e.k;if(e.ever?me[k]!=null&&me[k+'e']===me.entrySerial:me[k]===s.turn){log(s,source.name.replace(/ · ability$/,'')+' already triggered'+(e.ever?'.':' this turn.'));return;}me[k]=s.turn;me[k+'e']=me.entrySerial;continue;}
   if(e.t==='pumpSeat'){
    if(tp!==null)for(const card of s.players[tp].field.filter(isCreature))boostCard(s,p,card,{p:e.p,q:e.q,kw:[]});
    continue;
   }
   if(e.t==='exileOnDeath'){if(t)t.exileIfDies=true;continue;}
   if(e.t==='exileOpponentDeaths'){s.players[p].exileOpponentDeathsTurn=s.turn;continue;}
   if(e.t==='chooseKeyword'){
    const host=e.self?onField(s,source.id):t;
    if(!host)continue;
    if(s.mode==='bot'&&p===1){boostCard(s,p,host,{p:0,q:0,kw:[e.choices.find(k=>!has(host,k))||e.choices[0]]});continue;}
    const choices=e.choices.map(k=>({id:k,label:cap(k)}));
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:host.name+' · Choose an ability',
     ids:e.choices,choices,source,rest:list.slice(i+1),target:allTargets,thatPlayer:s.thatPlayer,
     choice:{t:'chooseKeyword',host:host.id,entry:host.entrySerial}};return;
   }
   if(e.t==='connive'){
    const me=e.targeted?t:onField(s,source.source||source.id);
    if(e.targeted&&!me)continue;
    const seat=e.targeted?tctl:p,x=s.players[seat];
    draw(s,seat);if(!x.hand.length)continue;
    const before=x.hand.slice();log(s,(me||source).name.replace(/ · ability$/,'')+' connives.');
    if(discardStep(s,p,[seat],1,source,list.slice(i+1),allTargets)){s.pending.connive=me?.id||null;return;}
    conniveDone(s,me,before.find(c=>!x.hand.includes(c)));continue;
   }
   if(e.t==='adapt'){const me=onField(s,source.source||source.id);if(me&&!(me.counters?.['+1/+1']>0)){addCounters(s,me,{'+1/+1':e.n});log(s,me.name+' adapts.');}continue;}
   if(e.t==='returnByColor'){
    const candidates=s.players[p].field.filter(c=>isCreature(c)&&(!e.colors||colorsOf(c).some(color=>e.colors.includes(color))));
    if(!candidates.length)continue;
    if(candidates.length===1||s.mode==='bot'&&p===1){
     const c=candidates.sort((a,b)=>Number(!a.token)-Number(!b.token)||pw(a)-pw(b))[0];
     leaveField(s,c,'hand');log(s,c.name+' returns to its owner’s hand.');continue;
    }
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Return a creature',
     ids:candidates.map(c=>c.id),choices:candidates.map(c=>({id:c.id,label:c.name,card:c})),choice:e,
     source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='amass'){
    const x=s.players[p],armies=x.field.filter(c=>isCreature(c)&&subtype(c,'Army'));
    if(!armies.length){
     const army=makeToken(s,p,{name:e.type+' Army',p:0,q:0,kw:[],color:'black'});
     army.type_line='Token Creature — '+e.type+' Army';x.field.push(army);entered(s,p,army);
     amassArmy(s,p,army,e);
    }else if(armies.length===1||s.mode==='bot'&&p===1){
     amassArmy(s,p,armies.sort((a,b)=>pw(b)-pw(a))[0],e);
    }else{
     s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Choose an Army',
      ids:armies.map(c=>c.id),choices:armies.map(c=>({id:c.id,label:c.name,card:c})),choice:e,
      source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
    }
    continue;
   }
   if(e.t==='millHalf'){if(tp!==null)mill(s,tp,Math.floor(s.players[tp].library.length/2));continue;}
   if(e.t==='discardUnlessCreature'){
    const x=s.players[p],count=Math.min(2,x.hand.length);
    if(!count)continue;
    if(s.mode==='bot'&&p===1){
     const creatures=x.hand.filter(isCreature);
     doDiscard(s,p,creatures.length?botDiscard({...x,hand:creatures},1):botDiscard(x,count));continue;
    }
    s.pending={kind:'look',mode:'discard',n:count,creatureAlternative:true,controller:p,caster:p,
     name:source.name+' · Discard',ids:x.hand.map(c=>c.id),source:source.id,who:[],count,rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='removeCounterOnEntry'){
    const c=onField(s,source.id);
    if(c&&c.entrySerial===e.entry&&c.counters?.[e.counter]>0)c.counters[e.counter]--;
    continue;
   }
   if(e.t==='beholdOffer'){
    const dragons=dragonsToBehold(s,p);
    if(!dragons.length)continue;
    if(s.mode==='bot'&&p===1){beholdDragon(s,p,dragons[0]);apply(s,p,source,e.reward,target);continue;}
    const choices=[...dragons.map(c=>({id:c.id,label:(s.players[p].hand.includes(c)?'Reveal ':'Choose ')+c.name,card:c})),
     {id:'decline',label:'Decline'}];
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Behold a Dragon',ids:choices.map(c=>c.id),choices,
     source:{id:source.id,name:source.name},choice:e,rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='dragonArrival'){
    const c=onField(s,source.id);
    if(c&&c.entrySerial===e.entry){
     addCounters(s,c,{'+1/+1':1});
     (c.tempSubtypes||=[]).push('Dragon');
     (c.tempKw||=[]).push('flying');
    }
    continue;
   }
   if(e.t==='exileOwnHandCard'){
    if(tp===null)continue;
    const x=s.players[tp];
    if(!x.hand.length)continue;
    if(x.hand.length===1||s.mode==='bot'&&tp===1){exileFromHand(s,tp,botDiscard(x,1)[0]);continue;}
    const choices=x.hand.map(c=>({id:c.id,label:c.name,card:c}));
    s.pending={kind:'look',mode:'effectChoice',controller:tp,caster:p,name:source.name+' · Exile a card from your hand',
     ids:choices.map(c=>c.id),choices,source:{id:source.id,name:source.name},choice:e,rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='millRecover'){
    const x=s.players[p],cards=x.library.splice(0,e.n);
    placeInGraveyard(s,x,cards);log(s,who(s,p)+' mills '+cards.length+' cards.');
    const rewardLife=e.lessonLife&&cards.some(c=>cardMatchesSpec(c,cardSpec('Lesson card')))?[{t:'gain',n:e.lessonLife}]:[];
    const rest=[...rewardLife,...list.slice(i+1)];
    const eligible=cards.filter(c=>x.graveyard.includes(c)&&(e.adventure?c.layout==='adventure':
     e.spec?cardMatchesSpec(c,e.spec):permIs(c,[e.cardType])&&permanentCard(c)));
    const min=e.required?Math.min(e.max,eligible.length):0;
    if(!eligible.length||e.all||min===eligible.length||s.mode==='bot'&&p===1){
     const chosen=eligible.sort((a,b)=>evidenceManaValue(b)-evidenceManaValue(a)).slice(0,e.max).map(c=>c.id),
      reward=finishMillRecovery(s,p,chosen,e.reward);
     if(reward.length||rewardLife.length){apply(s,p,source,[...reward,...rest],allTargets);return;}
     continue;
    }
    s.pending={kind:'look',mode:'recoverMilled',controller:p,ids:eligible.map(c=>c.id),n:e.max,min,reward:e.reward,
     name:source.name+' · Return milled cards',source:{id:source.id,name:source.name},rest,target:allTargets};return;
   }
   if(e.t==='millLandOrCounters'){
    const x=s.players[p],cards=x.library.splice(0,e.n),entry=onField(s,source.id)?.entrySerial;
    placeInGraveyard(s,x,cards);log(s,who(s,p)+' mills '+cards.length+' cards.');
    const lands=cards.filter(c=>isLand(c)&&x.graveyard.includes(c)),choice={...e,entry};
    if(!lands.length||s.mode==='bot'&&p===1){
     finishMillLand(s,p,source,choice,lands[0]?.id||'decline');continue;
    }
    const choices=[...lands.map(c=>({id:c.id,label:c.name,card:c})),{id:'decline',label:'Put counters on '+source.name}];
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:choices.map(c=>c.id),choices,choice,
     source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='recoverCreature'){
    const cards=s.players[p].graveyard.filter(isCreature);if(!cards.length)continue;
    const choices=cards.map(c=>({id:c.id,label:'Return '+c.name+(e.battlefield?' to the battlefield':' to hand')}));
    choices.push({id:'decline',label:'Decline'});
    const L={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:choices.map(c=>c.id),choices,
     source:{id:source.id,name:source.name},choice:e,rest:list.slice(i+1),target:allTargets};
    if(s.mode==='bot'&&p===1){resolveEffectChoice(s,p,L,cards.sort((a,b)=>(b.cmc||0)-(a.cmc||0))[0].id);return;}
    s.pending=L;return;
   }
   if(e.t==='forage'){
    const foods=forageFoods(s,p),grave=s.players[p].graveyard;
    if(!foods.length&&grave.length<3)continue;
    const L={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Forage',source,choice:e,
     rest:list.slice(i+1),target:allTargets,thatPlayer:s.thatPlayer};
    if(s.mode==='bot'&&p===1){
     finishForage(s,p,L,botForage(s,p));
     return;
    }
    const choices=forageOptions(s,p);
    s.pending={...L,choices,ids:choices.map(c=>c.id)};return;
   }
   if(e.t==='millThenTrigger'){
    const enough=s.players[p].library.length>=e.n;
    mill(s,p,e.n);
    if(enough)queueRulesTrigger(s,p,source,e.reward);
    continue;
   }
   if(e.t==='millSelf'){const x=s.players[p];const k=Math.min(e.n,x.library.length);placeInGraveyard(s,x,x.library.splice(0,k));log(s,(p?who(s,p)+' mills ':'You mill ')+k+'.');continue;}
   if(e.t==='monstrosity'){const me=onField(s,source.source||source.id);if(me&&!me.monstrous){me.monstrous=true;addCounters(s,me,{'+1/+1':e.n});log(s,me.name+' becomes monstrous.');
    for(const h of support(me).hooks||[])if(h.on==='monstrous')queueRulesTrigger(s,p,me,h.r);
   }continue;}
   if(e.t==='eachLose'){s.players.forEach(x=>{if(!x.eliminated)loseLife(s,x,e.n);});continue;}
   if(e.t==='bottomTop'){const library=s.players[p].library;if(library.length)library.push(library.shift());continue;}
   if(e.t==='wardDiscard'){
    if(!s.stack.some(it=>it.card.id===e.spell))continue;
    const payer=s.players[e.payer],choices=payer.hand.map(c=>({id:c.id,label:'Discard '+c.name}));
    if(!choices.length){apply(s,p,source,[{t:'counter'}],e.spell);continue;}
    if(s.mode==='bot'&&e.payer===1){doDiscard(s,1,botDiscard(payer,1));continue;}
    choices.push({id:'decline',label:'Decline and let Ward counter it'});
    s.pending={kind:'look',mode:'effectChoice',controller:e.payer,owner:p,name:source.name+' · Ward',
     ids:choices.map(c=>c.id),choices,choice:e,source:{id:source.id,name:source.name}};
    return;
   }
   if(e.t==='learn'){
    const x=s.players[p],lessons=(x.sideboard||[]).filter(c=>/\bLesson\b/.test(String(c.type_line||'').split(' // ')[0]));
    const choices=[...lessons.map(c=>({id:c.id,label:'Reveal '+c.name+' and put it into hand'})),
     ...x.hand.map(c=>({id:c.id,label:'Discard '+c.name+' and draw a card'}))];
    if(!choices.length)continue;
    choices.push({id:'decline',label:'Decline'});
    const L={kind:'look',mode:'effectChoice',controller:p,name:source.name+' · Learn',ids:choices.map(c=>c.id),choices,
     source:{id:source.id,name:source.name},choice:{t:'learn'},rest:list.slice(i+1),target:allTargets};
    if(s.mode==='bot'&&p===1){learnDone(s,p,L,lessons[0]?.id||botDiscard(x,1)[0]||'decline');return;}
    s.pending=L;return;
   }
   if(e.t==='grantFlashback'){
    const g=inGy(s,target),cards=e.all?s.players[p].graveyard.filter(spellCard):g?[g.c]:[];
    for(const card of cards){card.flashbackTurn=s.turn;log(s,card.name+' gains flashback until end of turn.');}
    continue;
   }
   if(e.t==='libraryChoice'){
    const item=s.stack.find(i=>!i.ability&&i.card.id===target),g=inGy(s,target),card=t||item?.card||g?.c;
    if(!card)continue;
    const owner=item?.copy?item.controller:card.owner??(item?.controller??s.players.findIndex(x=>x===g?.x||x.field.includes(card)));
    if(s.players[owner].eliminated)continue;
    if(card.token||item?.copy||s.mode==='bot'&&owner===1){moveToLibrary(s,owner,card.id,'top');continue;}
    const choices=[{id:'top',label:'Put on top'},{id:'bottom',label:'Put on bottom'}];
    s.pending={kind:'look',mode:'effectChoice',controller:owner,caster:p,name:card.name,ids:['top','bottom'],choices,
     source:{id:source.id,name:source.name},choice:{t:'libraryChoice',card:card.id},rest:list.slice(i+1),target:allTargets};
    return;
   }
   if(e.t==='topLib'&&t&&isOn(s,t)){const own=s.players[t.owner??s.players.findIndex(x=>x.field.includes(t))];leaveField(s,t,'library');const lib=own.library;const i=lib.indexOf(t);if(i>0){lib.splice(i,1);lib.unshift(t);}log(s,t.name+' goes on top of its owner’s library.');continue;}
   if(e.t==='grantDeathReturn'){if(t&&isOn(s,t))t.deathReturnGrant={turn:s.turn,entry:t.entrySerial,tapped:e.tapped,counter:e.counter};continue;}
   if(e.t==='grantedReturn'){const o=s.players[e.owner],c=o?.graveyard.find(card=>card.id===e.id);if(c){c.deathReturnGrant=null;reanimateCard(s,e.owner,{x:o,c},{tapped:e.tapped,counters:e.counter?{'+1/+1':1}:null});}continue;}
   if(e.t==='walkerCounters'){for(const w of s.players[p].field)if(isWalker(w))w.counters={...(w.counters||{}),loyalty:(w.counters?.loyalty||0)+e.n};continue;}
   if(e.t==='loyaltyUp'){const me=onField(s,source.source||source.id);if(me)me.counters={...(me.counters||{}),loyalty:(me.counters?.loyalty||0)+e.n};continue;}
   if(e.t==='untapCreatures'){for(const c of s.players[p].field.filter(isCreature))untapPermanent(s,c);continue;}
   if(e.t==='extraLand'){const n=e.n||1;s.players[p].extraLand=(s.players[p].extraLand||0)+n;log(s,(p?who(s,p):'You')+' may play '+(n===1?'an additional land':n+' additional lands')+' this turn.');continue;}
   if(e.t==='delayDraw'){s.delayedDraws=[...(s.delayedDraws||[]),{p,turn:s.turn,n:e.n||1}];continue;}
   if(e.t==='ifPow'){if(s.players[p].field.some(c=>isCreature(c)&&pw(c)>=e.n))apply(s,p,source,e.effects,null);else log(s,source.name+': no creature with power '+e.n+' or greater.');continue;}
   if(e.t==='untapFetched'){const l=s.lastFetched&&s.players[p].field.find(c=>c.id===s.lastFetched);if(l&&s.players[p].field.filter(isLand).length>=e.n&&untapPermanent(s,l))log(s,l.name+' untaps.');continue;}
   if(e.t==='devDrain'){const dev=s.players[p].field.reduce((n,c)=>n+(costOf(c).match(new RegExp('\\{[^}]*'+e.color+'[^}]*\\}','g'))||[]).length,0);let lost=0;each(x=>{loseLife(s,x,dev);lost+=dev;});s.lostThisWay=lost;log(s,source.name+': devotion '+dev+'; each opponent loses '+dev+' life.');continue;}
   if(e.t==='gainLost'){const n=s.lostThisWay||0;gainLife(s,p,n);s.lostThisWay=0;log(s,(p?who(s,p)+' gains ':'You gain ')+n+' life.');continue;}
   if(e.t==='shuffleGrave'){
    const players=tp==null?s.players:[s.players[tp]];
    for(const x of players)if(!x.eliminated)x.library=shuffled([...x.library,...removeFromGraveyard(s,x)],()=>shuffleRandom(s));
    continue;
   }
   if(e.t==='shuffleHandAndGrave'){
    for(const x of s.players)if(!x.eliminated){
     x.library=shuffled([...x.library,...x.hand,...removeFromGraveyard(s,x)],()=>shuffleRandom(s));
     x.hand=[];
    }
    log(s,'Each player shuffles their hand and graveyard into their library.');continue;
   }
   if(e.t==='drawEach'){
    let seat=s.active;
    for(let i=0;i<s.players.length;i++,seat=(seat+1)%s.players.length)
     for(let k=0;k<e.n&&!s.result&&!s.players[seat].eliminated;k++)draw(s,seat);
    continue;
   }
   if(e.t==='wheel'){
    let seats=e.seats||s.players.map((_,i)=>(s.active+i)%s.players.length).filter(seat=>!s.players[seat].eliminated&&(e.all||seat===p));
    const n=e.n??s.players[p].hand.length;
    if(e.optional){
     const accepted=[...(e.accepted||[])];
     for(const [index,seat] of seats.entries()){
      const x=s.players[seat];
      if(s.mode==='bot'&&seat===1){if(x.library.length>=n&&x.hand.length<n)accepted.push(seat);continue;}
      const choices=[{id:'redraw',label:'Discard hand and draw '+n+' cards'},{id:'decline',label:'Keep hand'}];
      s.pending={kind:'look',mode:'effectChoice',controller:seat,caster:p,name:source.name,ids:choices.map(c=>c.id),choices,
       source:{id:source.id,name:source.name},choice:e,rest:[{...e,accepted,seats:seats.slice(index+1)},...list.slice(i+1)],target:allTargets};return;
     }
     seats=accepted;
    }
    for(const seat of seats)doDiscard(s,seat,s.players[seat].hand.map(c=>c.id));
    for(const seat of seats)for(let k=0;k<n&&!s.result&&!s.players[seat].eliminated;k++)draw(s,seat);
    continue;
   }
   if(e.t==='windfall'){let most=0;s.players.forEach((x,j)=>{if(x.eliminated)return;most=Math.max(most,x.hand.length);doDiscard(s,j,x.hand.map(c=>c.id));});s.players.forEach((x,j)=>{if(x.eliminated)return;for(let k=0;k<most&&!s.result;k++)draw(s,j);});log(s,'Each player draws '+most+'.');continue;}
   if(e.t==='beacon'){const x=s.players[p],cmd=(x.commandZone||[])[0];if(cmd){x.commandZone.splice(0,1);x.hand.push(cmd);log(s,cmd.name+' goes to '+(p?who(s,p)+'’s':'your')+' hand.');}continue;}
   if(e.t==='topSelf'){const me=onField(s,source.id);if(me){const o=s.players[me.owner??p];leaveField(s,me,'library');const i=o.library.indexOf(me);if(i>=0){o.library.splice(i,1);o.library.unshift(me);}log(s,me.name+' goes on top of '+(p?'its owner’s':'your')+' library.');}continue;}
   if(e.t==='putHand'){
    const cards=s.players[p].hand.filter(c=>e.spec?cardMatchesSpec(c,e.spec)&&support(c).kind!=='aura':permIs(c,[e.kind]));
    if(!cards.length)continue;
    if(s.mode==='bot'&&p===1){
     putHandOntoField(s,p,cards.sort((a,b)=>(b.cmc||0)-(a.cmc||0)).slice(0,e.n).map(c=>c.id),e.tapped);continue;
    }
    s.pending={kind:'look',mode:'handland',n:e.n,tapped:e.tapped,name:source.name+' · Put '+(e.kind?e.kind+' ':'')+'cards onto the battlefield',
     controller:p,ids:cards.map(c=>c.id),source:source.id,rest:list.slice(i+1),target:allTargets};return;
   }
   if(e.t==='chooseSacrifice'){
    const seats=e.seats||s.players.map((_,i)=>(s.active+i)%s.players.length).filter(i=>i!==p&&!s.players[i].eliminated);
    const picked=[...(e.picked||[])];
    for(const [i,seat] of seats.entries()){
     const all=s.players[seat].field.filter(isCreature),greatest=Math.max(...all.map(pw));
     const candidates=e.greatest?all.filter(c=>pw(c)===greatest):all;
     if(!candidates.length)continue;
     if(candidates.length===1||s.mode==='bot'&&seat===1){
      const c=candidates.sort((a,b)=>Number(!a.token)-Number(!b.token)||tg(a)-tg(b)||pw(a)-pw(b))[0];
      picked.push({seat,id:c.id});continue;
     }
     const rest=[{...e,picked,seats:seats.slice(i+1)},...list.slice(i+1)];
     const choices=candidates.map(c=>({id:c.id,label:c.name}));
     s.pending={kind:'look',mode:'effectChoice',controller:seat,caster:p,name:source.name+' · Sacrifice a creature',
      ids:choices.map(c=>c.id),choices,choice:e,source:{id:source.id,name:source.name},rest,target:allTargets};return;
    }
    for(const {seat,id} of picked){
     const victim=s.players[seat].field.find(c=>c.id===id);
     if(victim)sacrificePermanent(s,victim);
    }
    if(s.pending){(s.castContinuations||=[]).push({p,source,rest:list.slice(i+1),target:allTargets});return;}
    continue;
   }
   if(e.t==='edict'){const vic=e.who==='target'?(tp!==null?[tp]:[]):e.who==='that'?(s.thatPlayer!=null?[s.thatPlayer]:[]):e.who==='self'?[p]:s.players.map((y,j)=>j).filter(j=>!s.players[j].eliminated&&(e.who==='all'||j!==p));
    if(e.spec){
     const order=vic.sort((a,b)=>(a-s.active+s.players.length)%s.players.length-(b-s.active+s.players.length)%s.players.length);
     if(chooseSacrifices(s,p,e,source,list.slice(i+1),allTargets,order))return;
     continue;
    }
    for(const j of vic){const y=s.players[j];for(let k=0;k<e.n;k++){const pick=y.field.filter(c=>permIs(c,e.ts)&&(!e.nontoken||!c.token)).sort((a,b)=>(a.token?0:1)-(b.token?0:1)||(isCreature(a)?pw(a)+tg(a):0)-(isCreature(b)?pw(b)+tg(b):0)||Number(a.cmc||0)-Number(b.cmc||0))[0];if(!pick)break;sacrificePermanent(s,pick);log(s,(j?who(s,j)+' sacrifices ':'You sacrifice ')+pick.name+'.');}}continue;}
   if(e.t==='mass'){let n=0;for(const x of s.players)for(const c of x.field.slice()){if(!permIs(c,e.ts)||!isOn(s,c)||(e.spec&&(e.spec.owner==='own'&&x!==s.players[p]||e.spec.owner==='opp'&&x===s.players[p]||e.spec.other&&c.id===source.id||!matchesPermanent(s,c,e.spec)))||e.nonlegendary&&/\bLegendary\b/.test(sourceTypes(c))||e.nonland&&isLand(c)||e.nontoken&&c.token||e.entered&&c.enteredTurn!==s.turn||e.powMin!==undefined&&pw(c)<e.powMin||e.exactMV!==undefined&&detainManaValue(c)!==e.exactMV||e.mvMax!==undefined&&Number(c.cmc||0)>e.mvMax||e.mvMin!==undefined&&Number(c.cmc||0)<e.mvMin||e.notTribe&&s.tribe&&subtype(c,s.tribe)||e.except?.some(type=>subtype(c,type))||e.opp&&x===s.players[p])continue;if(e.how==='tap'||e.how==='untap'){if(e.how==='tap')tapPermanent(s,s.players.indexOf(x),c,p);else untapPermanent(s,c);n++;continue;}if(e.how==='bounce'){leaveField(s,c,'hand');n++;continue;}if(e.how==='exile'){leaveField(s,c,'exile');n++;continue;}if(has(c,'indestructible')||spendShield(c)||!e.noRegen&&regenerates(s,c))continue;leaveField(s,c,'graveyard');n++;}log(s,n+' permanent'+(n===1?' is':'s are')+(e.how==='exile'?' exiled.':e.how==='bounce'?' returned to hand.':e.how==='tap'?' tapped.':e.how==='untap'?' untapped.':' destroyed.'));
    if(n&&e.perRemoved){apply(s,p,source,[{...e.perRemoved,n:e.perRemoved.n*n},...list.slice(i+1)],allTargets);return;}
    continue;
   }
   if(e.t==='alliesDealDamage'){
    if(t&&isOn(s,t))for(const c of s.players[p].field.filter(isCreature))hit(s,c,t,e.n,p);
    continue;
   }
   if(e.t==='gainPerCreature'){gainLife(s,p,e.n*s.players[p].field.filter(isCreature).length);continue;}
   if(e.t==='gainSelfPow'){gainLife(s,p,Math.max(0,pw(onField(s,source.id)||source)));continue;}
   if(e.t==='ctlGainPow'){if(tctl>=0&&tpow>0)gainLife(s,tctl,tpow);continue;}
   if(e.t==='ctlLand'){if(tctl<0)continue;const y=s.players[tctl],i=y.library.findIndex(c=>/^Basic\b/.test(c.type_line||'')&&isLand(c));if(i>=0){const [l]=y.library.splice(i,1);l.tapped=e.tapped;l.sick=false;y.field.push(l);log(s,(tctl?who(s,tctl):'You')+' put'+(tctl?'s ':' ')+l.name+' onto the battlefield.');entered(s,tctl,l);}y.library=shuffled(y.library,()=>shuffleRandom(s));continue;}
   if(e.t==='ctlDo'){if(tctl>=0)apply(s,tctl,source,[e.e],null);continue;}
   if(e.t==='bounceLand'){const x=s.players[p],me=source&&x.field.find(c=>c.id===source.id),ls=x.field.filter(c=>isLand(c)&&c!==me).sort((a,b)=>(b.tapped?1:0)-(a.tapped?1:0)||manaColors(a).length-manaColors(b).length),l=ls[0]||me;if(l){leaveField(s,l,'hand');log(s,l.name+' returns to '+(p?'its owner’s':'your')+' hand.');}continue;}
   if(e.t==='extraTurn'){
    const seat=tp??p;
    if(s.players[seat].eliminated)continue;
    const next=s.extraTurns||=[];
    for(let k=0;k<e.n;k++)next.unshift({seat,skipUntap:!!e.skipUntap});
    log(s,who(s,seat)+' gains '+(e.n===1?'an extra turn':e.n+' extra turns')+'.');continue;
   }
   if(e.t==='gainDraw'){
    if(!e.drawFirst)gainLife(s,p,e.life);
    for(let k=0;k<e.n&&!s.result;k++)draw(s,p);
    if(e.drawFirst&&!s.result)gainLife(s,p,e.life);
    continue;
   }
   if(e.t==='spreadCounters'){
    for(const [slot,id] of (allTargets||[]).entries()){
     const card=onField(s,id),amount=e.amounts?.[slot];
     if(card&&amount)addCounters(s,card,{[e.counter]:amount});
    }
    continue;
   }
   if(e.t==='distributeTwo'){
    for(const id of allTargets||[]){
     const c=onField(s,id);
     if(c)addCounters(s,c,{'+1/+1':e.single?2:1});
    }
    continue;
   }
   if(e.t==='discardCounters'){
    const c=onField(s,source.id);
    if(c&&c.entrySerial===e.entry)addCounters(s,c,{'+1/+1':e.n});
    continue;
   }
   if(e.t==='sourceUntapLock'&&t&&isOn(s,t)){
    tapPermanent(s,tctl,t,p);
    const live=onField(s,source.id);
    if(live&&s.players[p].field.includes(live)&&(!source.sourceOccurrence||source.sourceOccurrence===fieldOccurrence(live.id,live.entrySerial)))
     (t.untapLocks||=[]).push({id:live.id,entry:live.entrySerial,seat:p,stepOnly:e.stepOnly});
    continue;
   }
   if(e.t==='stun'&&t&&isOn(s,t)){tapPermanent(s,tctl,t,p);addCounters(s,t,{stun:e.n||1});log(s,t.name+' is tapped and stunned.');continue;}
   if(e.t==='regen'){const me=e.target?t:onField(s,source.source||source.id);if(me){me.regen=s.turn;log(s,me.name+' will regenerate this turn.');}continue;}
   if(e.t==='bottomCard'){const g=inGy(s,target);if(g){removeFromGraveyard(s,g.x,[g.c]);if(e.top)g.x.library.unshift(g.c);else g.x.library.push(g.c);log(s,g.c.name+' goes to the '+(e.top?'top':'bottom')+' of its owner’s library.');}continue;}
   if(e.t==='goad'||e.t==='goadAll'){
    if(e.may&&t&&isCreature(t)&&!(s.mode==='bot'&&p===1)){
     s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,
      ids:['goad','decline'],choices:[{id:'goad',label:'Goad '+t.name},{id:'decline',label:'Decline'}],
      source,choice:{t:'goad',id:t.id},rest:list.slice(i+1),target:allTargets};
     return;
    }
    const creatures=e.t==='goad'?[t]:s.players.flatMap((x,seat)=>
     x.eliminated||(e.who==='target'?seat!==tp:e.who==='own'?seat!==p:seat===p)?[]:x.field);
    for(const c of creatures)if(c&&isCreature(c)&&(!e.other||c.id!==source.id)){
     markGoad(s,p,c);
     if(e.noBlock)(c.cantBlockUntil||={})[p]=(s.players[p].turnsTaken||0)+1;
    }
    continue;
   }
   if(e.t==='tapOrUntap'){
    if(!t||!isOn(s,t))continue;
    if(s.mode==='bot'&&p===1){
     if(tctl===p)untapPermanent(s,t);
     else tapPermanent(s,tctl,t,p);
     continue;
    }
    const choices=[{id:'tap',label:'Tap'},{id:'untap',label:'Untap'}];
    if(e.may)choices.push({id:'decline',label:'Decline'});
    s.pending={kind:'look',mode:'effectChoice',controller:p,name:t.name,ids:choices.map(c=>c.id),choices,
     source:{id:source.id,name:source.name},choice:e,rest:list.slice(i+1),target,allTargets};return;
   }
   if(e.t==='untapTarget'){const untapping=e.self?onField(s,source.id):t;if(untapping&&isOn(s,untapping)&&untapPermanent(s,untapping))log(s,untapping.name+' untaps.');continue;}
   if(e.t==='lose'){loseLife(s,s.players[p],e.n);continue;}
   if(e.t==='craftReturn'){
    const owner=s.players[e.owner],i=owner.exile.findIndex(c=>c.id===source.id&&c.craftMark===e.mark);
    if(i<0)continue;
    const [card]=owner.exile.splice(i,1);delete card.craftMark;
    card.face=1;card.sick=isCreature(card);owner.field.push(card);
    log(s,card.card_faces[1].name+' enters transformed.');entered(s,e.owner,card,false,null,undefined,{craftMaterialMV:e.materialMV});
    continue;
   }
   if(e.t==='returnTransformed'){
    const c=onField(s,source.id);
    if(!c||e.entry!=null&&c.entrySerial!==e.entry)continue;
    const owner=s.players[c.owner??p];leaveField(s,c,'exile',true);
    const i=owner.exile.indexOf(c);
    if(i>=0&&c.layout==='transform'&&c.card_faces?.[1]){
     owner.exile.splice(i,1);c.face=1;c.sick=isCreature(c);
     const controller=e.owner?(c.owner??p):p;
     s.players[controller].field.push(c);log(s,c.card_faces[1].name+' enters transformed.');entered(s,controller,c);
    }
    continue;
   }
   if(e.t==='bounceSelf'){const me=onField(s,source.id);if(me){leaveField(s,me,'hand');log(s,me.name+' returns to its owner’s hand.');}continue;}
   if(e.t==='proliferate'){const good=['+1/+1','loyalty','lore','charge','oil','shield'];s.players.forEach((x,i)=>{for(const c of x.field){const ks=Object.keys(c.counters||{}).filter(k=>c.counters[k]>0&&(i===p?good.includes(k):k==='-1/-1'));if(ks.length)addCounters(s,c,Object.fromEntries(ks.map(k=>[k,1])));}});log(s,(p?who(s,p)+' proliferates.':'You proliferate.'));continue;}
   if(e.t==='bolster'){const cs=s.players[p].field.filter(isCreature);if(cs.length){const lo=Math.min(...cs.map(tg)),c=cs.find(c=>tg(c)===lo);addCounters(s,c,{'+1/+1':e.n});log(s,c.name+' gets '+e.n+' +1/+1 counter'+(e.n>1?'s':'')+' (bolster).');}continue;}
   if(e.t==='tapSelf'){const me=onField(s,source.id);if(me&&!me.tapped){me.tapped=true;attachedTapOrDamage(s,me,false);log(s,me.name+' becomes tapped.');}continue;}
   if(e.t==='untapSelf'){const me=onField(s,source.id);if(me&&untapPermanent(s,me))log(s,me.name+' untaps.');continue;}
   if(e.t==='countersAll'){for(const c of s.players[p].field)if(isCreature(c)&&!(e.other&&c.id===source.id))addCounters(s,c,{'+1/+1':e.n});continue;}
   if(e.t==='drawLose'){const q=e.who==='target'&&tp!==null?tp:p;for(let k=0;k<e.n;k++)draw(s,q);loseLife(s,s.players[q],e.life);continue;}
   if(e.t==='fog'){s.fog=s.turn;log(s,'Combat damage is prevented this turn.');continue;}
   if(e.t==='shuffleGraveyard'){
    const x=s.players[p],cards=removeFromGraveyard(s,x);
    x.library=shuffled([...x.library,...cards],()=>shuffleRandom(s));continue;
   }
   if(e.t==='noHandLimit'){s.players[p].noHandLimit=true;continue;}
   if(e.t==='gainOnCreatureDeath'){
    const x=s.players[p],old=x.deathLife?.turn===s.turn?x.deathLife.sources:[];
    x.deathLife={turn:s.turn,sources:[...old,{id:source.id,name:source.name}]};continue;
   }
   if(e.t==='sacThenScry'){
    const permanent=onField(s,source.id);
    if(permanent&&permanent.entrySerial===e.entry){
     sacrificePermanent(s,permanent);
     apply(s,p,source,[{t:'scry',n:e.n},...list.slice(i+1)],allTargets);return;
    }
    continue;
   }
   if(e.t==='sacSelf'){const me=onField(s,source.id);if(me){sacrificePermanent(s,me);log(s,me.name+' is sacrificed.');}continue;}
   if(e.t==='revealDrain'){
    const x=s.players[p],card=x.library.shift();if(!card)continue;
    log(s,(p?who(s,p)+' reveals ':'You reveal ')+card.name+' and put it into hand.');x.hand.push(card);
    each(y=>loseLife(s,y,Number(card.cmc??manaValueOfCost(costOf(card)))));continue;
   }
   if(e.t==='ninjutsu'){
    const x=s.players[p],cards=x[e.zone],i=cards.findIndex(c=>c.id===source.id&&c.ninjutsuMark===e.mark);
    if(i<0)continue;
    const [c]=cards.splice(i,1);delete c.ninjutsuMark;
    c.tapped=c.sick=true;x.field.push(c);
    if(!s.players[e.defender].eliminated&&(!e.walker||onField(s,e.walker))){
     s.attackers.push(c.id);s.defOf={...s.defOf,[c.id]:e.defender};
     if(e.walker)s.attackAt={...s.attackAt,[c.id]:e.walker};
    }
    log(s,c.name+' enters tapped with ninjutsu.');entered(s,p,c);continue;
   }
   if(e.t==='deathReturn'){
    const owner=s.players[e.owner],i=owner.graveyard.findIndex(c=>c.id===source.id&&c.entrySerial===e.entry);
    if(i>=0)owner.hand.push(...removeFromGraveyard(s,owner,[owner.graveyard[i]]));
    continue;
   }
   if(e.t==='attach'){const me=onField(s,source.id);if(me&&t&&!isCreature(me)&&isCreature(t)){me.attachedTo=t.id;log(s,me.name+' is attached to '+t.name+'.');}continue;}
   if(e.t==='chooseUntap'){
    const ids=s.players.flatMap((x,q)=>e.spec.owner==='own'&&q!==p||e.spec.owner==='opp'&&q===p?[]:
     x.field.filter(c=>(!e.spec.other||source.id!==c.id)&&matchesPermanent(s,c,e.spec)).map(c=>c.id));
    if(!ids.length)continue;
    if(s.mode==='bot'&&p===1){ids.filter(id=>s.players[p].field.some(c=>c.id===id&&c.tapped)).slice(0,e.n)
     .forEach(id=>untapPermanent(s,onField(s,id)));continue;}
    s.pending={kind:'look',mode:'untapGroup',controller:p,name:source.name,ids,n:e.n,
     choices:ids.map(id=>({id,label:onField(s,id).name})),source,rest:list.slice(i+1),target:allTargets};
    return;
   }
   if(e.t==='pumpGroup'){
    for(const [seat,player] of s.players.entries()){
     if(e.spec.owner==='own'&&seat!==p||e.spec.owner==='opp'&&seat===p)continue;
     for(const card of player.field)if((!e.spec.other||card.id!==source.id)&&matchesPermanent(s,card,e.spec)){
      boostCard(s,p,card,e);
     }
    }
    continue;
   }
   if(e.t==='pumpAll'){s.players.forEach((x,i)=>{if(e.who!=='all'&&(e.who==='mine')!==(i===p))return;for(const c of x.field)if(isCreature(c)&&(!e.attacking||s.attackers.includes(c.id))&&(!e.other||c.id!==source.id)&&!(e.pow&&pw(c)<e.pow)&&!(e.notType&&subtype(c,e.notType))){boostCard(s,p,c,e);}});continue;}
   if(e.t==='forceBlocked'){
    for(const c of e.all?s.attackers.map(id=>onField(s,id)).filter(Boolean):t?[t]:[])if(!s.blocks[c.id]){
     s.blocks[c.id]=[];
     const bushido=kwN(c,'bushido'),afflict=support(c).afflict;
     if(bushido)c.boost=(c.boost||0)+bushido;
     if(afflict)loseLife(s,s.players[s.defOf?.[c.id]??nextPlayer(s,s.active)],afflict);
     for(const h of support(c).hooks||[])if(h.on==='blockEvent'&&h.blocked)queueRulesTrigger(s,s.active,c,h.r);
     log(s,c.name+' becomes blocked.');
    }
    continue;
   }
   if(e.t==='attackingLifelink'){s.attackingLifelink={turn:s.turn,count:s.attackingLifelink?.turn===s.turn?s.attackingLifelink.count+1:1};continue;}
   if(e.t==='preventControllerCombat'){if(tp!==null)s.players[tp].combatDamagePreventedTurn=s.turn;continue;}
   if(e.t==='preventAttackDamage'){s.players[p].preventAttackDamage=s.turn;continue;}
   if(e.t==='damageGroup'){
    for(const [seat,player] of s.players.entries()){
     if(player.eliminated)continue;
     if(e.people==='player'||e.people==='opponent'&&seat!==p)hit(s,source,seat,e.n,p);
     if(e.spec.owner==='own'&&seat!==p||e.spec.owner==='opp'&&seat===p)continue;
     for(const c of player.field.slice())if((!e.spec.other||c.id!==source.id)&&matchesPermanent(s,c,e.spec)&&
      (e.flying===null||e.flying===has(c,'flying')))hit(s,source,c,e.n,p);
    }
    continue;
   }
   if(e.t==='damage'&&/creatures/.test(e.who||'')){
    for(const [i,x] of s.players.entries()){
     if(x.eliminated||e.who==='their-creatures'&&i===p||e.who==='defending-creatures'&&i!==s.defOf?.[source.id])continue;
     if(e.who==='creatures-and-players')damagePlayer(s,i,e.n,source,p);
     for(const c of x.field)if(isCreature(c)&&(e.who!=='attacking-creatures'||s.attackers.includes(c.id))&&(!e.grounded||!has(c,'flying'))&&(!e.flying||has(c,'flying')))c.damage+=remainingDamage(s,c,e.n,source,p);
    }
    continue;
   }
   if(e.t==='damage'&&e.who==='players'){s.players.forEach((x,j)=>{if(!x.eliminated)damagePlayer(s,j,e.n,source,p);});continue;}
   if(e.t==='selfPowerDamage'){if(t)hit(s,t,t,pw(t),tctl);continue;}
   if(e.t==='powerStrike'){
    const [first,second,end]=e.fromSlots&&Array.isArray(target)?target:[];
    const dealers=e.sweep?[t]:e.fromSlots?[onField(s,first),onField(s,second)]:
     s.players[p].field.filter(c=>(!e.other||c.id!==source.id)&&matchesPermanent(s,c,e.dealers));
    const creatures=dealers.filter(c=>c&&isCreature(c)&&isOn(s,c));
    if(e.tap)for(const c of creatures)tapPermanent(s,p,c);
    if(e.p||e.q)for(const c of creatures)boostCard(s,p,c,{p:e.p,q:e.q,kw:[]});
    const victim=e.fromSlots?onField(s,end):t;
    if(!victim)continue;
    const hits=creatures.map(c=>({c,n:pw(c),owner:s.players.findIndex(player=>player.field.includes(c))}));
    const recipients=e.sweep?s.players.flatMap(player=>player.field.filter(c=>c!==victim&&isCreature(c))):[victim];
    for(const {c,n,owner} of hits)for(const recipient of recipients)hit(s,c,recipient,n,owner);
    continue;
   }
   if(e.t==='fight'){
    const [left,right]=e.sourceFight?[onField(s,source.id),t]:Array.isArray(target)?target.map(id=>onField(s,id)):[];
    if(!left||!right||!isCreature(left)||e.both&&!isCreature(right))continue;
    const own=s.players.findIndex(x=>x.field.includes(left)),foe=s.players.findIndex(x=>x.field.includes(right));
    hit(s,left,right,pw(left)*(e.times||1),own);if(e.both)hit(s,right,left,pw(right),foe);
    continue;
   }
   if(e.t==='damage'&&e.targetHand){
    if(tp!==null)damagePlayer(s,tp,s.players[tp].hand.length,source,p);
    continue;
   }
   if(e.t==='damage'&&e.landCount){if(t)t.damage+=remainingDamage(s,t,s.players[p].field.filter(isLand).length,source,p);continue;}
   if(e.t==='damage'&&e.handSize){if(t)t.damage+=remainingDamage(s,t,s.players[p].hand.length,source,p);continue;}
   if(e.t==='damage'){
    if(e.who==='you')damagePlayer(s,p,e.n,source,p);
    else if(e.who==='that'){if(s.thatPlayer!=null)damagePlayer(s,s.thatPlayer,e.n,source,p);}
    else if(e.who==='opponents')each(x=>damagePlayer(s,s.players.indexOf(x),e.n,source,p));
    else if(tp!==null)damagePlayer(s,tp,e.n,source,p);
    else if(t){
     const n=remainingDamage(s,t,e.n,source,p);
     if(n&&isWalker(t))addCounters(s,t,{loyalty:-n});
     else if(n)t.damage+=n;
     if(e.exileIfDies&&(!e.requiresDamage||n>0)&&(!e.exileCreatureOnly||isCreature(t)))t.exileIfDies=true;
    }
   }
   else if(e.t==='controlUntilEnd'&&t&&isOn(s,t)){
    t[e.permanent?'controlPermanent':'controlUntil']={player:p,turn:s.turn,stamp:(s.controlSerial=(s.controlSerial||0)+1)};
    reconcileControl(s);
   }
   else if(e.t==='pump'&&t&&(!e.ifTargetSubtype||subtype(t,e.ifTargetSubtype)))boostCard(s,p,t,e);
   else if(e.t==='destroy'&&t&&isOn(s,t)){if(has(t,'indestructible'))log(s,t.name+' is indestructible.');else if(spendShield(t)||!e.noRegen&&regenerates(s,t));else{leaveField(s,t,'graveyard');log(s,t.name+' is destroyed.');}}
   else if(e.t==='convergeExile'&&t&&isOn(s,t)){if((t.roomDoors!=null?manaValueOfCost(roomCosts(t)):Number(t.cmc??manaValueOfCost(costOf(t))))<=e.maxMV)leaveField(s,t,'exile');}
   else if(e.t==='exile'&&t&&isOn(s,t)){leaveField(s,t,'exile');log(s,t.name+' is exiled.');}
   else if(e.t==='linkedExile'&&t&&isOn(s,t)){
    if(e.may&&!(s.mode==='bot'&&p===1)){
     const choices=[{id:t.id,label:'Exile '+t.name},{id:'decline',label:'Decline'}];
     s.pending={kind:'look',mode:'effectChoice',controller:p,name:source.name,ids:choices.map(c=>c.id),choices,
      source:{id:source.id,name:source.name},choice:e,rest:list.slice(i+1),target:allTargets};return;
    }
    if(!e.may||tctl!==p)exileLinked(s,t,source,e.entry);
   }
   else if(e.t==='linkedReturn'){
    const owner=s.players.findIndex(x=>x.exile.some(c=>c.linkedExile?.source===source.id&&c.linkedExile?.entry===e.entry));
    if(owner<0)continue;
    const card=s.players[owner].exile.find(c=>c.linkedExile?.source===source.id&&c.linkedExile?.entry===e.entry);
    if(support(card).kind==='aura'){
     const hosts=auraHosts(s,owner,card);
     if(!hosts.length)continue;
     if(s.mode==='bot'&&owner===1)returnLinked(s,owner,card,preferredAuraHost(s,owner,card,hosts).id);
     else{
      const choices=hosts.map(c=>({id:c.id,label:c.name}));
      s.pending={kind:'look',mode:'effectChoice',controller:owner,name:card.name+' · Choose what it enchants',
       ids:choices.map(c=>c.id),choices,choice:{t:'linkedReturn',card:card.id},source:{id:source.id,name:source.name},
       rest:list.slice(i+1),target:allTargets,caster:p};return;
     }
    }else returnLinked(s,owner,card);
   }
   else if(e.t==='exileUntil'&&t&&isOn(s,t)){const me=onField(s,source.id);if(!me||e.entry!==undefined&&me.entrySerial!==e.entry){log(s,source.name+' already left: nothing is exiled.');continue;}leaveField(s,t,'exile');if(s.players.some(player=>player.exile.includes(t)))t.heldBy=me.id;log(s,t.name+' is exiled until '+me.name+' leaves the battlefield.');}
   else if(e.t==='ownerDo'){const owner=t?.owner??tctl;if(owner>=0)apply(s,owner,source,[e.e],null);}
   else if(e.t==='bounce'&&t&&isOn(s,t)){leaveField(s,t,'hand');log(s,t.name+' returns to its owner’s hand.');}
   else if(e.t==='draw')for(let i=0;i<e.n&&!s.result;i++)draw(s,p);
   else if(e.t==='chooseTribe'){s.tribe=bestTribe(s,p,true);log(s,(p?who(s,p)+' chooses ':'You choose ')+s.tribe+'.');}
  else if(e.t==='hornLook'){const x=s.players[p],top=x.library[0];if(top&&source?.chosenType&&/\bCreature\b/.test(top.type_line||'')&&subtype(top,source.chosenType)){x.hand.push(x.library.shift());log(s,source.name+': '+(p?who(s,p)+' reveals ':'you reveal ')+top.name+' and put'+(p?'s':'')+' it into hand.');}else log(s,source.name+': '+(p?who(s,p)+' looks':'you look')+' at the top card.');}
  else if(e.t==='drawCount'){const mine=s.players[p].field.filter(isCreature),n=e.what==='died'?(s.players[p].creaturesDied?.turn===s.turn?s.players[p].creaturesDied.n:0):e.what==='tribe'?s.players[p].field.filter(c=>s.tribe&&subtype(c,s.tribe)).length:e.what==='power'?Math.max(0,...mine.map(pw)):e.what==='power-nonhuman'?Math.max(0,...mine.filter(c=>!subtype(c,'Human')).map(pw)):mine.length;for(let i=0;i<n&&!s.result;i++)draw(s,p);log(s,(p?who(s,p)+' draws ':'You draw ')+n+' card'+(n===1?'':'s')+'.');}
   else if(e.t==='untapLands'){const ls=s.players[p].field.filter(f=>isLand(f)&&f.tapped).slice(0,e.n).filter(c=>untapPermanent(s,c));if(ls.length)log(s,(p?who(s,p)+' untaps ':'You untap ')+ls.length+' land'+(ls.length===1?'':'s')+'.');}
   else if(e.t==='loseMV'){const c2=(target&&(onField(s,target)||inGy(s,target)?.c))||null;const n=Number(c2?.cmc||0);if(n){loseLife(s,s.players[p],n);log(s,(p?who(s,p)+' loses ':'You lose ')+n+' life.');}}
   else if(e.t==='gain')gainLife(s,p,e.n);
   else if(e.t==='drain'&&e.who==='target'){if(tp!==null)loseLife(s,s.players[tp],e.n);}
   else if(e.t==='drain')each(x=>loseLife(s,x,e.n));
   else if(e.t==='tokens'){const n=e.n*2**s.players[p].field.filter(f=>support(f).tokenDouble).length,size=s.players[p].hand.length,token=e.handSize?{...e,p:size,q:size}:e,event=s.arrivalEvent=(s.arrivalEvent||0)+1;for(let i=0;i<n;i++){const tk=makeToken(s,p,token);tk.tapped=!!e.tapped;if(e.suspected)tk.suspected=true;if(e.expires)tk.copyExpires={zone:e.expires,turn:s.turn+(s.phase==='end'?1:0)};s.players[p].field.push(tk);
    const equipment=(e.attachEntry!=null||e.attachSelf)&&onField(s,source.id);
    if(!e.attachAfter&&!e.attachSelf&&i===0&&equipment&&equipment.entrySerial===e.attachEntry&&!isCreature(equipment))equipment.attachedTo=tk.id;
    if(e.attacking&&Array.isArray(s.attackers)&&/attack|block|strike|damage/.test(s.phase)){
     const defender=s.defOf?.[source.id]??Object.values(s.defOf||{})[0]??s.players.findIndex((y,j)=>j!==p&&!y.eliminated);
     s.attackers.push(tk.id);s.defOf={...(s.defOf||{}),[tk.id]:defender};
    }
    entered(s,p,tk,false,null,event);
    if((e.attachAfter||e.attachSelf)&&i===0&&equipment&&isOn(s,equipment)&&isOn(s,tk)&&(e.attachSelf||equipment.entrySerial===e.attachEntry)&&!isCreature(equipment))
     equipment.attachedTo=tk.id;
    if(e.departure)(s.departures||=[]).push({p,turn:s.turn+(['end','cleanup-priority'].includes(s.phase)?1:0),id:tk.id,entry:tk.entrySerial,...e.departure});
   }log(s,(p?who(s,p)+' creates ':'You create ')+n+(e.tapped?' tapped ':' ')+(e.named?'token'+(n===1?'':'s')+' named '+e.named:e.name+' token'+(n===1?'':'s'))+'.');
    if(n>0&&e.whenDone)queueRulesTrigger(s,p,source,e.whenDone);
   }
   else if(e.t==='graveCounterTax'||e.t==='wardRedirect'){
    const affected=e.spell||target,spell=s.stack.find(x=>x.card.id===affected);
    if(!spell)continue;
    const controller=spell.controller,life=e.life||0,cost=e.cost??'{'+(s.players[p].graveyard.length*e.n)+'}';
    const L={kind:'look',mode:'payOffer',controller,caster:p,ids:['pay'],name:e.spell?'Ward':source.name,cost,life,
     offer:{cost,life,reward:{effects:[]},decline:[{t:'counter',spell:affected}]},
     source:{id:source.id,name:source.name},rest:list.slice(i+1),target:allTargets};
    const payer=s.players[controller],bot=s.mode==='bot'&&controller===1;
    if(!payment(payer,cost)||payer.life<life||bot){
     finishPayOffer(s,controller,L,bot&&payer.life>life&&!uncounterable(s,spell));return;
    }
    s.pending=L;return;
   }
   else if(e.t==='counter'&&e.unless){const it=s.stack.find(x=>x.card.id===target);if(!it)continue;if(uncounterable(s,it)){log(s,it.card.name+' can’t be countered.');continue;}const y=s.players[it.controller],cost='{'+e.unless*(e.perCreature?s.players[p].field.filter(isCreature).length:1)+'}',pay=payment(y,cost);if(pay){spend(s,y,pay,cost);log(s,(it.controller?who(s,it.controller)+' pays ':'You pay ')+cost+'.');}else{s.stack.splice(s.stack.indexOf(it),1);delete it.card.abilityProfile;it.card.face=0;resetPrototype(it.card);revealDeparture(s,it.card);if(!it.copy&&!it.ability){const owner=s.players[it.card.owner??it.controller];if(it.flashback||it.graveyardExile||e.exile)owner.exile.push(it.card);else placeInGraveyard(s,owner,[it.card]);}log(s,it.card.name+' is countered.');}}
   else if(e.t==='counter'){const iStack=s.stack.findIndex(x=>x.card.id===(e.spell||target));const targetSpell=s.stack[iStack];
    const cap=e.discover&&targetSpell?stackManaValue(targetSpell):null;
    if(targetSpell&&uncounterable(s,targetSpell))log(s,targetSpell.card.name+' can’t be countered.');else if(targetSpell){const [it]=s.stack.splice(iStack,1);delete it.card.abilityProfile;it.card.face=0;resetPrototype(it.card);revealDeparture(s,it.card);if(!it.copy&&!it.ability){const owner=s.players[it.card.owner??it.controller];if(it.flashback||it.graveyardExile||e.exile)owner.exile.push(it.card);else placeInGraveyard(s,owner,[it.card]);}log(s,it.card.name+' is countered.');}
    if(cap!=null){revealCast(s,p,source,{kind:'discover',cap},list.slice(i+1),allTargets);return;}
   }
  }
 }
 function landPlaysRemaining(player){
  if(player.landPlays==null)return Number(!player.landPlayed)+(player.extraLand||0);
  const bonus=player.field.reduce((n,c)=>n+(support(c).kw||[]).filter(k=>k==='extra-land').length,0);
  return 1+bonus+(player.extraLand||0)+(player.conditionalLandBonus||0)-(player.landPlayed?Math.max(1,player.landPlays):0);
 }
 function land(s,p,id,opts={}){const x=s.players[p],top=x.library[0],fromTop=top?.id===id&&isLand(top)?topPermission(s,p,top):null,c=x.hand.find(c=>c.id===id)||exileLands(s,p,opts.face).find(c=>c.id===id)||(fromTop?top:null)||x.graveyard.find(c=>c.id===id&&isLand(c)&&c.layout!=='modal_dfc'&&
   (x.field.some(f=>has(f,'gy-lands'))||graveCasting(s,p,c,'mayhem')));if(c&&c.layout==='modal_dfc'){c.face=opts?.face&&support({...c,face:0}).modal?.kind==='land'?1:0;if(!isLand(c))c.face=0;}if(s.result||s.priority!==p||s.active!==p||!['main1','main2'].includes(s.phase)||s.stack.length||landPlaysRemaining(x)<=0||!c||!isLand(c))throw Error('Land play is not legal now.');busy(s);if(x.landPlays!=null)x.landPlays=x.landPlayed?Math.max(1,x.landPlays)+1:1;
  else if(x.landPlayed)x.extraLand--;
  c.fresh=true;const exile=s.players.find(player=>player.exile.includes(c))?.exile;
  const from=x.hand.includes(c)?x.hand:exile|| (fromTop?x.library:x.graveyard);if(fromTop?.once)fromTop.source.topUses={...(fromTop.source.topUses||{}),[fromTop.i]:s.turn};if(from===exile)consumeSharedExilePlay(s,p,c);if(from===x.graveyard)removeFromGraveyard(s,x,[c]);else from.splice(from.indexOf(c),1);delete c.discardTurn;c.mayPlay=0;delete c.mayPlayThrough;delete c.exilePermission;c.sick=isCreature(c);x.field.push(c);const prof=support(c);x.landPlayed=true;if(from!==x.hand)log(s,(p?who(s,p)+' plays a land':'You play a land')+' from '+(from===exile?'exile':from===x.library?'the top of the library':'the graveyard')+'.');
  // "Pay 2 life or it enters tapped": pay while life is comfortable.
  if(mustEnterTapped(s,p,c,(s.arrivalEvent||0)+1))c.tapped=true;
  if(prof.shock&&!c.tapped){const n=prof.shock===true?2:prof.shock;if(x.life>4+n)loseLife(s,x,n);else c.tapped=true;}if(prof.tapped===true||prof.tapped?.when&&!meetsCondition(s,p,c,prof.tapped.when))c.tapped=true;else if(prof.tapped?.unless){const u=prof.tapped.unless,others=x.field.filter(f=>f!==c&&isLand(f)).length;
   const ok=u.startsWith('opponentlands>=')?s.players.reduce((n,y,j)=>n+(p!==j&&!y.eliminated?y.field.filter(isLand).length:0),0)>=Number(u.slice('opponentlands>='.length)):u==='opponents>=2'?s.players.filter((y,j)=>j!==p&&!y.eliminated).length>=2:u==='basics>=2'?x.field.filter(f=>f!==c&&isLand(f)&&/\bBasic\b/.test(f.type_line||'')).length>=2:u==='lands>=2'?others>=2:u==='lands<=2'?others<=2:u.startsWith('life<=')?s.players.some(y=>y.life<=Number(u.slice(6))):u.startsWith('reveal:')?x.hand.some(h=>u.slice(7).split('|').some(t=>new RegExp('\\b'+t+'\\b').test(h.type_line||''))):u.startsWith('type:')?x.field.some(f=>f!==c&&isLand(f)&&u.slice(5).split('|').some(t=>new RegExp('\\b'+t+'\\b').test(f.type_line||''))):s.players.some(y=>y.field.some(f=>/\bPlaneswalker\b/.test(f.type_line||'')));if(!ok)c.tapped=true;}
  log(s,(p?who(s,p)+' plays ':'You play ')+c.name+(c.tapped?' (tapped).':'.'));
  entered(s,p,c);ascend(s,p);check(s);
  if(from===x.graveyard&&prof.graveEntry)queueRulesTrigger(s,p,c,prof.graveEntry);
  if(from===exile)for(const {f,h} of hooksOf(x,'playedFromExile'))queueRulesTrigger(s,p,f,h.r);
  if(prof.kind==='manual'&&prof.pause)pause(s,c,p,'field');}
 // A permanent enters: its own "enters" effects, a targeted "enters" trigger, and other permanents' "whenever another
 // creature you control enters" triggers.
 // Add a lore counter and trigger that chapter.
 function lore(s,p,c){const sg=support(c).saga;if(!sg)return;c.counters={...(c.counters||{}),lore:(c.counters?.lore||0)+1};const n=c.counters.lore,r=sg.chapters[n];if(!r)return;
  const R=['','I','II','III','IV','V','VI','VII'];log(s,c.name+' — chapter '+(R[n]||n)+'.');
  if(r.effects.some(e=>e.t==='returnTransformed'))queueRulesTrigger(s,p,c,{...r,text:r.text||'Chapter '+(R[n]||n),effects:r.effects.map(e=>e.t==='returnTransformed'?{...e,entry:c.entrySerial}:e)});
  else if(r.target)trigger(s,p,c,r);
  else if(support(c).kind==='creature'||r.effects.some(e=>e.linkedCopy||e.whenDone||e.t==='millThenTrigger'))queueRulesTrigger(s,p,c,{...r,text:'Chapter '+n});
  else apply(s,p,c,r.effects,null);
 }
 function exileLinked(s,c,source,entry){
  leaveField(s,c,'exile');
  if(s.players.some(x=>x.exile.includes(c)))c.linkedExile={source:source.id,entry};
  log(s,c.name+' is exiled.');
 }
 function returnLinked(s,p,c,host=null){
  const x=s.players[p];x.exile.splice(x.exile.indexOf(c),1);
  delete c.linkedExile;c.attachedTo=host;c.sick=isCreature(c);x.field.push(c);
  log(s,c.name+' returns to the battlefield.');entered(s,p,c);
 }
 function releaseHeld(s,source){
  const returning=s.players.flatMap((x,p)=>x.exile.filter(card=>card.heldBy===source.id).map(card=>({p,card})));
  if(!returning.length)return;
  const event=s.arrivalEvent=(s.arrivalEvent||0)+1;
  const permanents=[];
  for(const {p,card} of returning){
   delete card.heldBy;
   if(support(card).kind==='aura'){
    const ids=auraHosts(s,p,card).filter(host=>host!==source).map(host=>host.id);
    if(ids.length)(s.heldAuraReturns||=[]).push({p,card:card.id,ids,event});
   }else permanents.push({p,card});
  }
  for(const {p,card} of permanents){
   const x=s.players[p];x.exile.splice(x.exile.indexOf(card),1);card.sick=true;card.tapped=false;card.incomingEvent=event;x.field.push(card);
  }
  for(const {p,card} of permanents){
   log(s,card.name+' returns to the battlefield.');entered(s,p,card,false,null,event);
  }
 }
 function returnHeldAura(s,p,record,host){
  const x=s.players[p],card=x.exile.find(c=>c.id===record.card),recipient=attachmentHost(s,host);
  if(!card||!recipient||!canAttachAura(s,p,card,recipient))return;
  x.exile.splice(x.exile.indexOf(card),1);card.sick=false;card.tapped=false;card.attachedTo=host;x.field.push(card);
  log(s,card.name+' returns attached to '+recipient.name+'.');entered(s,p,card,false,null,record.event);
 }
 function processHeldAuras(s){
  while(!s.pending&&s.heldAuraReturns?.length){
   const record=s.heldAuraReturns.shift(),p=record.p,card=s.players[p].exile.find(c=>c.id===record.card);
   if(!card||s.players[p].eliminated)continue;
   const hosts=auraHosts(s,p,card).filter(host=>record.ids.includes(host.id));
   if(!hosts.length)continue;
   if(hosts.length===1||s.mode==='bot'&&p===1){returnHeldAura(s,p,record,preferredAuraHost(s,p,card,hosts).id);continue;}
   const choices=hosts.map(host=>({id:host.id,label:host.name}));
   s.pending={kind:'look',mode:'effectChoice',controller:p,ids:choices.map(c=>c.id),choices,name:card.name+' · Choose what it enchants',
    source:{id:card.id,name:card.name},choice:{t:'heldAuraReturn',record},rest:[]};
  }
 }
 function castMatches(k,c,kicked){const t=String(c.type_line||'').split(' // ')[0],sp=support(c);
  if(k==='any')return true;if(k==='noncreature')return !isCreature(c)&&!/\bCreature\b/.test(t);if(k==='instant-sorcery')return !!sp.isAdventure||sp.kind==='spell'||/\b(Instant|Sorcery)\b/.test(t);
  if(k==='creature')return /\bCreature\b/.test(t)&&!sp.isAdventure;if(k==='artifact')return /\bArtifact\b/.test(t);if(k==='enchantment')return /\bEnchantment\b/.test(t);if(k==='aura')return /\bAura\b/.test(t);if(k==='aura-equip-vehicle')return /\b(Aura|Equipment|Vehicle)\b/.test(t);if(k==='aura-equip')return /\b(Aura|Equipment)\b/.test(t);
  if(k==='with-adventure')return !!sp.adventure&&!sp.isAdventure;
  if(k==='historic')return /\b(Artifact|Legendary|Saga)\b/.test(t);if(k==='multicolored')return cardColors(c).length>1;if(k==='kicked')return !!kicked;return false;}
 // The deck's most common color by mana symbols (ties: W, U, B, R, G order).
 function bestColor(s,p){const x=s.players[p],n={W:0,U:0,B:0,R:0,G:0};for(const c of [...x.field,...x.hand,...x.library,...x.graveyard,...(x.commandZone||[])])for(const m of costOf(c).matchAll(/\{([WUBRG])(?:\/([WUBRG]))?\}/g)){n[m[1]]++;if(m[2])n[m[2]]++;}return ANY_COLOR.reduce((a,b)=>n[b]>n[a]?b:a,'W');}
 // Can this source's restricted mana pay for that card?
 function spendOk(src,card,casting=true){const k=String(support(src).spendOnly||'').replace('-cavern',''),t=String(card?.type_line||'').split(' // ')[0];if(k==='powerstone')return !casting||/\bArtifact\b/.test(t);if(!card)return false;if(k.startsWith('cardtype:'))return casting&&new RegExp('\\b(?:'+k.slice(9)+')\\b').test(t);if(k.startsWith('typesrc:')&&!casting)return String(sourceTypes(card).split('—')[1]||'').trim().split(/\s+/).includes(k.slice(8));if(k.startsWith('type:')||k.startsWith('typesrc:'))return casting&&!support(card).isAdventure&&(has(card,'changeling')||String(sourceTypes(card).split('—')[1]||'').trim().split(/\s+/).includes(k.slice(k.indexOf(':')+1)));if(k==='creature')return isCreature(card);if(k==='chosen')return !!src.chosenType&&/\bCreature\b/.test(t)&&subtype(card,src.chosenType);if(k==='artifact')return /\bArtifact\b/.test(t);if(k==='legendary')return /\bLegendary\b/.test(t);return false;}
 function bestTribe(s,p,board){const x=s.players[p],n={},add=(c,w)=>{if(!/\bCreature\b/.test(c.type_line||'')||(c.keywords||[]).includes('Changeling'))return;for(const t of (String(c.type_line).split(' // ')[0].split('—')[1]||'').trim().split(/\s+/).filter(Boolean))n[t]=(n[t]||0)+w;};
 for(const c of [...x.field,...x.hand,...x.library,...x.graveyard,...(x.commandZone||[])])add(c,board&&x.field.includes(c)?10:1);if(board)s.players.forEach((y,i)=>{if(i!==p)y.field.forEach(c=>add(c,-10));});
 return Object.entries(n).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1))[0]?.[0]||'Human';}
 function meetsCondition(s,p,source,cond,cast,that=s.thatPlayer){
  const x=s.players[p];
  switch(cond.kind){
   case 'logical': return cond.op==='and'?meetsCondition(s,p,source,cond.left,cast)&&meetsCondition(s,p,source,cond.right,cast):
    meetsCondition(s,p,source,cond.left,cast)||meetsCondition(s,p,source,cond.right,cast);
   case 'greatestCreaturePower': {
    const strongest=Math.max(-Infinity,...s.players.flatMap(player=>player.field).filter(isCreature).map(pw));
    return x.field.some(c=>isCreature(c)&&pw(c)===strongest);
   }
   case 'distinctPower': return new Set(x.field.filter(isCreature).map(pw)).size>=cond.n;
   case 'opponentCastColor':return s.players.some(y=>y!==x&&!y.eliminated&&y.castColors?.turn===s.turn&&
    y.castColors.colors.some(color=>cond.colors.includes(color)));
   case 'permanentColor': return x.field.some(c=>{
    const colors=colorsOf(c);
    return colors.length?colors.some(color=>cond.colors.includes(color)):cond.colors.includes('C');
   });
   case 'globalColor': return s.players.some(y=>!y.eliminated&&y.field.some(c=>cond.color?colorsOf(c).includes(cond.color):!colorsOf(c).length));
   case 'cityBlessing': return !!x.cityBlessing;
   case 'paidX': return cond.max?(source.xPaid||0)<=cond.n:(source.xPaid||0)>=cond.n;
   case 'dilemma': return x.dilemmas?.turn===s.turn;
   case 'enduringStory': return !!x.enduringStory!==!!cond.invert;
   case 'monarch': return !!x.monarch!==!!cond.invert;
   case 'opponentBelowHalf': return countOf(s,x,{measure:'opponents-below-half'},source)>0;
   case 'noSpellCast': return x.spellTurn!==s.turn;
   case 'castBothTypes': return x.creatureCastTurn===s.turn&&x.noncreatureCastTurn===s.turn;
   case 'gainedAndLostLife': return x.lifeLostTurn===s.turn&&x.lifeGained?.turn===s.turn;
   case 'sourceAnyCounter': return Object.values(source.counters||{}).some(n=>n>0);
   case 'graveSpec': return x.graveyard.filter(c=>cardMatchesSpec(c,cond.spec)).length>=cond.n;
   case 'controlFilter': return x.field.filter(c=>(!cond.other||c.id!==source.id)&&matchesPermanent(s,c,cond.spec)).length>=cond.n;
   case 'castNoncreature': return x.noncreatureCastTurn===s.turn;
   case 'castInstantSorcery': return x.isCastTurn===s.turn&&x.isCasts>0;
   case 'sacrificedThisTurn': return x.sacrificedTurn===s.turn&&(cond.type==='permanent'||x.sacrificedTypes.some(t=>new RegExp('\\b'+cond.type+'\\b','i').test(t)));
   case 'opponentMore': return s.players.some(y=>y!==x&&!y.eliminated&&(cond.key==='hand'?y.hand.length>x.hand.length:y.life>x.life));
   case 'controlWithCounter': return x.field.some(c=>(!cond.other||c.id!==source.id)&&c.counters?.[cond.key]>0&&matchesPermanent(s,c,cond.spec));
   case 'globalGraveEntries': return s.players.reduce((n,y)=>n+(y.graveArrivals?.turn===s.turn?
    y.graveArrivals.cards.filter(c=>cardMatchesSpec(c,cond.spec)).length:0),0)>=cond.n;
   case 'enteredGraveyard': return x.graveArrivals?.turn===s.turn&&x.graveArrivals.cards.some(c=>cardMatchesSpec(c,cond.spec));
   case 'opponentDiscard': return s.players.some(y=>y!==x&&!y.eliminated&&y.discardedTurn===s.turn);
   case 'opponentMonarch': return s.players.some(y=>y!==x&&y.monarch&&!y.eliminated);
   case 'lifeLimit': return cond.minimum?x.life>=cond.n:x.life<=cond.n;
   case 'thatHandMax': return !!s.players[that]&&!s.players[that].eliminated&&s.players[that].hand.length<=cond.n;
   case 'handLimit': return cond.minimum?x.hand.length>=cond.n:x.hand.length<=cond.n;
   case 'opponentLimit': return s.players.some(y=>{
    if(y===x||y.eliminated)return false;
    const value=cond.poison?y.poison||0:y.life;
    return cond.minimum?value>=cond.n:value<=cond.n;
   });
   case 'countCondition': {
    if(cond.defender&&(that==null||!s.players[that]))return false;
    const count=countOf(s,cond.defender?s.players[that]:x,cond.spec,source);
    return (cond.exact?count===cond.n:count>=cond.n)!==!!cond.invert;
   }
   case 'distinctMana': return new Set(x.graveyard.map(c=>Number(c.cmc??manaValueOfCost(costOf(c))))).size>=cond.n;
   case 'moreOppType': {
    const count=player=>player.field.filter(c=>permIs(c,[cond.type])).length;
    return s.players.some(o=>o!==x&&!o.eliminated&&count(o)>count(x));
   }
   case 'playerCounterCondition': return (x[cond.key]||0)>=cond.n;
   case 'lostLifeLastTurn': return x.lifeLostTurn===s.turn-1;
   case 'gainedLifeLastTurn': return x.lifeGained?.turn===s.turn-1;
   case 'sourceStatus': {
    const card=onField(s,source.id);
    if(!card)return false;
    if(cond.status==='tapped'||cond.status==='untapped')return !!card.tapped===(cond.status==='tapped');
    const attachments=s.players.flatMap((y,i)=>y.field.filter(a=>a.attachedTo===card.id&&
     (cond.status==='equipped'?/Equipment/.test(sourceTypes(a)):cond.status==='enchanted'?support(a).kind==='aura':
      /Equipment/.test(sourceTypes(a))||i===p&&support(a).kind==='aura')));
    return !!attachments.length||cond.status==='modified'&&Object.values(card.counters||{}).some(n=>n>0);
   }
   case 'damageSources': return x.sourcesDealtDamage?.turn===s.turn&&x.sourcesDealtDamage.ids.length>=cond.n;
   case 'namedPermanent': return x.field.some(c=>!c.faceDown&&permIs(c,[cond.type])&&
    (c.card_faces?.[c.face||0]?.name||c.name)===(cond.name==='CARDNAME'?source.name:cond.name))!==cond.invert;
   case 'emptyHand': return !x.hand.length;
   case 'controlCounteredCreature': return x.field.some(c=>isCreature(c)&&Object.values(c.counters||{}).some(n=>n>0));
   case 'permEnteredThisTurn': return x.permArrivals?.turn===s.turn&&x.permArrivals.types.some(t=>cond.kinds.some(k=>new RegExp('\\b'+k+'\\b','i').test(t)));
   case 'otherCreatureEntered': return x.creatureArrivals?.turn===s.turn&&x.creatureArrivals.ids.some(id=>id!==source?.id);
   case 'allColors': return new Set(x.field.flatMap(colorsOf)).size===5;
   case 'sourceTapped': return !!onField(s,source.id)?.tapped;
   case 'sourceAttacking': return s.attackers.includes(source.id)&&['attack-priority','block','block-priority','first-strike-priority','end-combat'].includes(s.phase);
   case 'yourTurn': return s.active===p;
   case 'otherColorCreature': return x.field.some(c=>c!==source&&isCreature(c)&&(cond.colorless?!colorsOf(c).length:colorsOf(c).includes(cond.color)));
   case 'creatureDied': return s.diedCount?.turn===s.turn;
   case 'ownCreatureDied': return x.creaturesDied?.turn===s.turn;
   case 'bigCast': return x.bigCast?.turn===s.turn&&x.bigCast.mv>=cond.n;
   case 'counterPut': return cond.self?source?.counterPutTurn===s.turn:x.counterCreatureTurn===s.turn;
   case 'yourMain': return s.active===p&&/^main/.test(s.phase);
   case 'permEnteredCount': return x.permArrivals?.turn===s.turn&&x.permArrivals.types.filter(t=>new RegExp('\\b'+cond.type+'\\b','i').test(t)).length>=cond.n;
   case 'selfAttacked': return source?.attackedTurn===s.turn;
   case 'graveLeft': return x.graveLeftTurn===s.turn;
   case 'notEnteredThisTurn': return source?.enteredTurn!==s.turn;
   case 'diedCount': return s.diedCount?.turn===s.turn&&s.diedCount.n>=cond.n;
   case 'opponentLostLife': return s.players.some(y=>y!==x&&y.lifeLostTurn===s.turn);
   case 'lifeChanged': return x.lifeLostTurn===s.turn||x.lifeGained?.turn===s.turn;
   case 'lostLife': return x.lifeLostTurn===s.turn;
   case 'gainedLife': return x.lifeGained?.turn===s.turn&&x.lifeGained.n>=cond.n;
   case 'instantSorceryCount': return x.isCastTurn===s.turn&&x.isCasts>=cond.n;
   case 'enteredCast': return !!cast;
   case 'attackedByCreature': return s.attackers.some(id=>s.defOf?.[id]===p&&!s.attackAt?.[id]&&onField(s,id));
   case 'attacked': return s.raid===s.turn&&s.active===p;
   case 'noHandSpell': return x.handSpellTurn!==s.turn;
   case 'castCount': return x.spellTurn===s.turn&&x.spellsCast>=cond.n;
   case 'left': return x.leftTurn===s.turn;
   case 'void': return s.nonlandLeftTurn===s.turn||s.warpCastTurn===s.turn;
   case 'artifactEntered': return x.artifactEntryTurn===s.turn;
   case 'equipmentOrSpacecraftEntered': return x.equipmentOrSpacecraftEntryTurn===s.turn;
   case 'sourceCounter': {
    const n=source?.counters?.[cond.counter]||0;
    return cond.maximum?n<=cond.n:cond.exact?n===cond.n:n>=cond.n;
   }
   case 'sourcePower': return !!source&&pw(source)>=cond.n;
   case 'power': return x.field.some(c=>isCreature(c)&&(!cond.other||source.id!==c.id)&&pw(c)>=cond.n);
   case 'descended': return x.descendedTurn===s.turn;
   case 'toughnessMax': return tg(source)<=cond.n;
   case 'notSuspected': return !source.suspected;
   case 'noSuspect': return !x.field.some(c=>c.suspected&&subtype(c,cond.type));
   case 'topCard': {const card=x.library[0];return !!card&&(cond.type?permIs(card,[cond.type]):colorsOf(card).includes(cond.color));}
   case 'untapped': return !source.tapped;
   case 'firstTurns': return (x.turnsTaken??Math.floor((s.turn+1)/s.players.length))<=cond.n;
   case 'firstCombat': return !(s.combatNo?.turn===s.turn&&s.combatNo.n>1);
   case 'attackCount': return x.attackTurn===s.turn&&x.attackCount>=cond.n;
   case 'typedControl': return x.field.filter(c=>(!cond.other||c!==source)&&cond.types.some(t=>t==='legendary creature'?isCreature(c)&&/\bLegendary\b/.test(c.type_line||''):t==='basic land'?isLand(c)&&/\bBasic\b/.test(c.type_line||''):permIs(c,[t]))).length>=cond.n;
   case 'crime': return x.crimeTurn===s.turn;
   case 'scried': return x.scryTurn===s.turn;
   case 'delirium': return new Set(x.graveyard.flatMap(c=>String(c.type_line||'').split('—')[0].match(/\b(?:Artifact|Battle|Creature|Enchantment|Instant|Kindred|Land|Planeswalker|Sorcery)\b/g)||[])).size>=4;
   case 'graveCount': return (cond.permanent?x.graveyard.filter(permanentCard).length:x.graveyard.length)>=cond.n;
   case 'nonlandEntered': return x.nonlandEntryTurn===s.turn&&x.nonlandEntries>=cond.n;
   case 'teamStat': return x.field.filter(isCreature).reduce((n,c)=>n+(cond.stat==='power'?pw(c):tg(c)),0)>=cond.n;
   case 'drawn': return x.drawT===s.turn&&x.drawN>=cond.n;
   case 'moreOppLand': return s.players.some((o,i)=>i!==p&&!o.eliminated&&o.field.filter(isLand).length>x.field.filter(isLand).length);
   case 'control': return x.field.filter(c=>(!cond.other||c.id!==source.id)&&(!cond.tapped||!!c.tapped===(cond.tapped==='tapped'))&&
    (cond.type.toLowerCase()==='outlaw'?['Assassin','Mercenary','Pirate','Rogue','Warlock'].some(t=>subtype(c,t)):permIs(c,[cond.type]))).length>=cond.n;
   default: return false;
  }
 }
 function arrivalChoices(s,p,c){
  const choices=[...(support(c).arrivalChoices||[])];
  if(!c.token&&isCreature(c))for(const f of s.players[p].field)if(f!==c&&support(f).grantsRiot)choices.push({kind:'riot'});
  return choices;
 }
 function defaultArrivalDecision(s,p,c,option){
  const bot=s.mode==='bot'&&p===1,x=s.players[p];
  if(option.kind==='devour')return bot?x.field.filter(f=>f!==c&&f.token&&isCreature(f)&&pw(f)<=1).slice(0,2).map(f=>f.id):[];
  if(option.kind==='riot')return bot&&s.active===p&&s.phase==='main1'&&!has(c,'haste')&&
   !s.players.some((y,i)=>i!==p&&y.field.some(f=>canBlock(f,c)))?'haste':'counter';
  return bot&&(x.life>=8||x.field.some(f=>f!==c&&canBlock(f)))?'counter':'none';
 }
 function chooseArrival(s,item,options){
  const {card:c,controller:p}=item,x=s.players[p];
  item.entryDecisions||=[];
  while(item.entryDecisions.length<options.length){
   const option=options[item.entryDecisions.length],devour=option.kind==='devour';
   if(s.mode==='bot'&&p===1){item.entryDecisions.push(defaultArrivalDecision(s,p,c,option));continue;}
   const choices=devour?x.field.filter(isCreature).map(f=>({id:f.id,label:f.name})):
    [{id:'counter',label:'Enter with a +1/+1 counter'},option.kind==='riot'?{id:'haste',label:'Enter with haste'}:{id:'none',label:'Enter without a counter'}];
   if(!choices.length){item.entryDecisions.push([]);continue;}
   s.pending={kind:'look',mode:devour?'devour':'entryChoice',controller:p,card:c.id,name:c.name+' · '+cap(option.kind),
    ids:choices.map(c=>c.id),choices};return false;
  }
  return true;
 }
 function applyArrivalDecisions(s,p,c,decisions){
  const x=s.players[p];
  for(const [i,option] of arrivalChoices(s,p,c).entries()){
   const choice=decisions?.[i]??defaultArrivalDecision(s,p,c,option);
   if(choice==='counter')addCounters(s,c,{'+1/+1':1});
   else if(choice==='haste')c.riotHaste=true;
   else if(option.kind==='devour'&&choice.length){
    const sacrifice=x.field.filter(f=>f!==c&&choice.includes(f.id)&&isCreature(f)),position=x.field.indexOf(c);
    if(position>=0)x.field.splice(position,1);
    sacrificeGroup(s,p,sacrifice.map(f=>f.id));
    if(position>=0)x.field.splice(position,0,c);
    c.devoured=(c.devoured||0)+sacrifice.length;addCounters(s,c,{'+1/+1':sacrifice.length*option.multiplier});
    log(s,c.name+' devours '+sacrifice.length+' creature'+(sacrifice.length===1?'':'s')+'.');
   }
  }
 }
 function applyEntryCounters(s,c,cast){
  const entry=support(c).enterNamed;
  if(entry){if(entry.tapped)c.tapped=true;addCounters(s,c,Object.fromEntries(Object.entries(entry.counters).map(([key,n])=>[key,n===XMARK?(cast?c.xPaid||0:0):n])));}
 }
 function mustEnterTapped(s,p,c,event){
  if(support(c).entryTappedOffTurn&&s.active!==p)return true;
  return s.players.some((x,seat)=>hooksOf(x,'entryTapped').some(({f,h})=>f!==c&&f.incomingEvent!==event&&
   (!h.opp||p!==seat)&&matchesPermanent(s,c,h.spec))||
   seat!==p&&isLand(c)&&!/\bBasic\b/.test(sourceTypes(c))&&hooksOf(x,'opposingNonbasicTapped').length);
 }
 function recordArtifactArrival(s,p,c){
  const [types,subtypes='']=sourceTypes(c).split('—'),player=s.players[p];
  if(/\bArtifact\b/.test(types))player.artifactEntryTurn=s.turn;
  if(/\b(?:Equipment|Spacecraft)\b/.test(subtypes))player.equipmentOrSpacecraftEntryTurn=s.turn;
 }
 function statWitness(card){return {id:card.id,entry:card.entrySerial,power:pw(card),toughness:tg(card)};}
 function witnessPermanent(s,ref){
  const card=onField(s,ref.id);
  return card&&card.entrySerial===ref.entry?card:null;
 }
 function witnessStats(s,ref){
  const live=witnessPermanent(s,ref);
  return live?statWitness(live):s.lastFieldStats?.[fieldOccurrence(ref.id,ref.entry)]||ref;
 }
 function higherArrivalStats(entering,watcher,toughness){
  return entering.power>watcher.power||toughness&&entering.toughness>watcher.toughness;
 }
 function queueEntryComparisons(s,p,c){
  if(!isCreature(c))return;
  const comparisons=hooksOf(s.players[p],'compareArrival');
  if(!comparisons.length)return;
  statics(s);
  const entrant=statWitness(c);
  for(const {f,h} of comparisons){
   if(h.other&&c===f||h.color&&!colorsOf(c).includes(h.color))continue;
   const watcher=statWitness(f);
   if(h.test==='greater'&&!higherArrivalStats(entrant,watcher,h.toughness))continue;
   queueRulesTrigger(s,p,f,{text:h.text,effects:[{...h,t:'compareArrival',entrant,watcher}]});
  }
 }
 function enterGroup(s,p,cards){
  const event=s.arrivalEvent=(s.arrivalEvent||0)+1;
  for(const card of cards)card.incomingEvent=event;
  for(const card of cards)entered(s,p,card,false,null,event,null,true);
  for(const card of cards)if(isOn(s,card))queueEntryComparisons(s,p,card);
 }
 function entered(s,p,c,cast=false,decisions=null,event=s.arrivalEvent=(s.arrivalEvent||0)+1,origin=null,deferComparisons=false){
 c.addingEntryCounters=true;c.incomingEvent=event;
 if(c.searchEntryCounters){addCounters(s,c,{'+1/+1':c.searchEntryCounters});delete c.searchEntryCounters;}
 if(isCreature(c)){const x=s.players[p];if(x.creatureArrivals?.turn!==s.turn)x.creatureArrivals={turn:s.turn,ids:[]};x.creatureArrivals.ids.push(c.id);}
 {const x=s.players[p];if(x.permArrivals?.turn!==s.turn)x.permArrivals={turn:s.turn,types:[]};x.permArrivals.types.push(sourceTypes(c));}
 const counted=support(c).countedArrival;
 if(counted){
  const controller=s.players[p],before={...controller,field:controller.field.filter(f=>f!==c)};
  const snapshot={...s,players:s.players.map((player,seat)=>seat===p?before:player)};
  const n=counted.mult*countOf(snapshot,before,counted.count,c);
  if(n>0)addCounters(s,c,{[counted.key]:n});
 }
 updateDevotion(s.players[p].field);
 gainEnduringStory(s,p);
 delete c.copyExileOccurrence;delete c.blinkExile;delete c.earthbendExit;delete c.airbent;delete c.exilePermission;
 applyArrivalDecisions(s,p,c,decisions);
 recordArtifactArrival(s,p,c);
 if(mustEnterTapped(s,p,c,event))c.tapped=true;if(c.role)c.roleStamp=(s.continuousSerial=(s.continuousSerial||0)+1);c.fresh=true;c.enteredTurn=s.turn;c.entrySerial=(s.entrySerial=(s.entrySerial||0)+1);
 startEngines(s,p,c);
 const lifecycle=support(c),wasCast=cast&&!origin?.spellCopy,entryRule=lifecycle.entryCounterRule;
 if(entryRule&&(entryRule.hand?wasCast&&origin?.fromHand:entryRule.castOnly?wasCast:meetsCondition(s,p,c,entryRule.cond,cast)))
  addCounters(s,c,entryRule.counters);
 if(lifecycle.entryPaidCounters&&wasCast&&origin?.manaSpent>0)addCounters(s,c,{'+1/+1':origin.manaSpent});
 const controller=s.players[p],before={...controller,field:controller.field.filter(f=>f.incomingEvent!==event)};
 for(const {f,h} of hooksOf(controller,'entryCounters'))if(f.incomingEvent!==event&&(!h.other||f!==c)&&matchesPermanent(s,c,h.spec)){
  const n=h.count?countOf(s,before,h.count,f):1;
  if(n>0)addCounters(s,c,{'+1/+1':n});
 }
 if((lifecycle.selfBase||lifecycle.teamBase)&&c.baseEffectStamp==null)c.baseEffectStamp=(s.continuousSerial=(s.continuousSerial||0)+1);
 const manaPaid=origin?.manaPaid||{};
 if(lifecycle.unpaidEntryCounters&&!Object.values(manaPaid).some(n=>n>0))addCounters(s,c,{'+1/+1':lifecycle.unpaidEntryCounters});
 for(const r of lifecycle.paidManaArrival||[])if(Object.entries(r.required).every(([color,n])=>(manaPaid[color]||0)>=n))queueRulesTrigger(s,p,c,r);
 for(const r of lifecycle.forageEvents||[])if(r.phase==='entry')queueRulesTrigger(s,p,c,r);
 if(lifecycle.saddleArrival)queueRulesTrigger(s,p,c,lifecycle.saddleArrival);
 if(lifecycle.countedTeamArrival)queueRulesTrigger(s,p,c,lifecycle.countedTeamArrival);
 if(lifecycle.vividEntry)queueRulesTrigger(s,p,c,lifecycle.vividEntry);
 if(lifecycle.millArrival&&(!lifecycle.millArrival.castOnly||cast&&!origin?.spellCopy))queueRulesTrigger(s,p,c,lifecycle.millArrival);
 if(lifecycle.craftGainLife)queueRulesTrigger(s,p,c,{text:lifecycle.craftGainLife,effects:[{t:'gain',n:origin?.craftMaterialMV||0}]});
 if(lifecycle.counterDistribution)queueRulesTrigger(s,p,c,lifecycle.counterDistribution);
 if(isLand(c)){
  if(lifecycle.tapped===true)c.tapped=true;
  for(const f of s.players[p].field.slice()){
   const rules=support(f),bonus=rules.landfall;
   for(const {on,r} of rules.modalHooks||[])if(on==='landfall')trigger(s,p,f,r);
   if(rules.landfallFx)queueRulesTrigger(s,p,f,{text:'Landfall',effects:rules.landfallFx});
   for(const {on,r} of rules.hooks||[])if(on==='landEntry')queueRulesTrigger(s,p,f,r);
   if(bonus)queueRulesTrigger(s,p,f,{text:'Landfall',effects:[{t:'pumpOne',id:f.id,entry:f.entrySerial,p:bonus.p,q:bonus.q,kw:[]}]});
  }
 }
 if(c.faceDown)for(const {f,h} of hooksOf(s.players[p],'faceDownEntry'))if(!h.creature||isCreature(c))queueRulesTrigger(s,p,f,h.r);
 if(lifecycle.mustEscape&&!c.escaped)queueRulesTrigger(s,p,c,{text:'Sacrifice this permanent unless it escaped.',
  effects:[{t:'depart',zone:'graveyard',entry:c.entrySerial}]});
 if(lifecycle.modular>0)addCounters(s,c,{'+1/+1':lifecycle.modular});
 if(lifecycle.graft?.length)addCounters(s,c,{'+1/+1':lifecycle.graft.reduce((n,v)=>n+v,0)});
 if(c.ravenousDraw){
  delete c.ravenousDraw;queueRulesTrigger(s,p,c,{text:'Ravenous — draw a card.',effects:[{t:'draw',n:1}]});
 }
 if(isCreature(c))for(const [seat,x] of s.players.entries())if(!x.eliminated)
  for(const donor of x.field)if(donor!==c&&donor.counters?.['+1/+1']>0)
   for(const n of support(donor).graft||[])queueRulesTrigger(s,seat,donor,{text:'Graft '+n,effects:[{t:'graftMove',
    donorEntry:donor.entrySerial,recipient:c.id,recipientEntry:c.entrySerial,choose:true,label:'Move a +1/+1 counter'}]});
 if(lifecycle.armToken){
  const germ=lifecycle.armToken==='germ',hero=lifecycle.armToken==='hero';
  queueRulesTrigger(s,p,c,{text:germ?'Living weapon':hero?'Job select':'For Mirrodin!',effects:[{t:'tokens',n:1,p:germ?0:hero?1:2,q:germ?0:hero?1:2,
   name:germ?'Phyrexian Germ':hero?'Hero':'Rebel',color:germ?'black':hero?'colorless':'red',kw:[],attachEntry:c.entrySerial,attachAfter:hero}]});
 }
 if(lifecycle.fading>0)addCounters(s,c,{fade:lifecycle.fading});
 if(lifecycle.vanishing>0){addCounters(s,c,{time:lifecycle.vanishing});c.timeSeen=true;}
 if(lifecycle.fabricate>0)queueRulesTrigger(s,p,c,{text:'Fabricate '+lifecycle.fabricate,
  effects:[{t:'fabricate',n:lifecycle.fabricate,entry:c.entrySerial}]});
 if(lifecycle.backup)for(const n of lifecycle.backup.amounts)
  queueRulesTrigger(s,p,c,{text:'Backup '+n,target:'creature',effects:[{t:'backup',n,grants:lifecycle.backup.grants}]});
 if(lifecycle.kickCopyArrival)queueRulesTrigger(s,p,c,{text:lifecycle.kickCopyArrival.text,
  effects:[{t:'copyNextSpell',spellKind:'instant-sorcery',max:lifecycle.kickCopyArrival.max,n:c.wasKicked?2:1}]});
 if(lifecycle.kickArrival)queueRulesTrigger(s,p,c,{text:'Enters the battlefield.',
  effects:[...lifecycle.kickArrival.base,...(c.wasKicked?[]:lifecycle.kickArrival.unless)]});
 if(support(c).station&&support(c).station.creatureAt!=null)c.sick=true;
 if(!isLand(c)){
  const x=s.players[p];x.nonlandEntries=x.nonlandEntryTurn===s.turn?(x.nonlandEntries||0)+1:1;x.nonlandEntryTurn=s.turn;
 }
 applyEntryCounters(s,c,cast);
 const entryBonus=lifecycle.conditionalEntryCounters;
 if(entryBonus&&meetsCondition(s,p,c,entryBonus.cond,cast))addCounters(s,c,{'+1/+1':entryBonus.n});
 const bonus=support(c).opponentLostLifeCounters;
 if(bonus&&s.players.some((x,i)=>i!==p&&x.lifeLostTurn===s.turn))addCounters(s,c,{'+1/+1':bonus});
 delete c.addingEntryCounters;
 addedCounters(s,c,c.counters);
 if(support(c).room&&c.roomDoors===undefined)c.roomDoors=0;
 if(/\bEnchantment\b/.test(sourceTypes(c)))queueEerie(s,p);
 for(const h of support(c).hooks||[])if(h.on==='namedArrival'||h.on==='empowerArrival'||h.on==='blightArrival'||h.on==='evidenceActionArrival')queueRulesTrigger(s,p,c,h.r);
 const ev=support(c).evidenceArrival;
 if(ev)queueRulesTrigger(s,p,c,{...ev,effects:c.wasKicked?ev.kicked:ev.effects});
 for(const partner of support(c).partnerSearches||[])
  queueRulesTrigger(s,p,c,{text:'Partner with '+partner,target:'player',effects:[{t:'partnerSearch',partner}]});
 const entryProfile=support(c);
 if(entryProfile.arriveAndDie)queueRulesTrigger(s,p,c,entryProfile.arriveAndDie);
 if(entryProfile.arriveAndLeave)queueRulesTrigger(s,p,c,entryProfile.arriveAndLeave);
 if(entryProfile.exploit)queueRulesTrigger(s,p,c,{text:'Exploit',effects:[{t:'offer',types:['creature'],exploit:true,
  entry:c.entrySerial,reward:entryProfile.exploitReaction||{text:'Exploit',effects:[]},reflexive:true}]});
 for(const {on,r} of entryProfile.modalHooks||[])if(on==='arrival')trigger(s,p,c,r);
 const linked=support(c).linkedArrival;
 if(linked)queueRulesTrigger(s,p,c,{...linked,effects:linked.effects.map(e=>({...e,entry:c.entrySerial}))});
 if(support(c).beheldArrival)queueRulesTrigger(s,p,c,support(c).beheldArrival);
 if(support(c).bounceArrival)queueRulesTrigger(s,p,c,support(c).bounceArrival);
 const stuns=support(c).tapGiftAura;
 const tapAura=support(c).tapEnchanted;
 if(tapAura||stuns)queueRulesTrigger(s,p,c,{text:tapAura?.text||'When CARDNAME enters, tap enchanted creature.',
  effects:[{t:'attachedEffect',tap:true,stuns:c.wasKicked?0:stuns,entry:c.entrySerial,last:attachment(s,c)},...(tapAura?.rest||[]).map(e=>e.attached?{...e,entry:c.entrySerial,last:attachment(s,c)}:e)]});
 if(isCreature(c))for(const f of s.players[p].field){
  const r=f!==c&&support(f).allyRemovesCounter;
  if(r&&f.counters?.[r.counter]>0)queueRulesTrigger(s,p,f,{text:r.text,effects:[{t:'removeCounterOnEntry',counter:r.counter,entry:f.entrySerial}]});
 }
 if(isCreature(c))temporaryEvent(s,p,'entry',c);
 for(const [seat,x] of s.players.entries())if(!x.eliminated)for(const {f,h} of hooksOf(x,'filteredArrival')){
  if(h.spec.owner==='own'&&seat!==p||h.spec.owner==='opp'&&seat===p||h.spec.other&&f===c||!(h.self&&f===c)&&!matchesPermanent(s,c,h.spec))continue;
  if(h.group){
   const seen=f.arrivalGroup?.event===event?f.arrivalGroup:(f.arrivalGroup={event,lines:[]});
   if(seen.lines.includes(h.r.text))continue;
   seen.lines.push(h.r.text);
  }
  const r=h.r,fx=r.effects.map(e=>e.entered?{...e,subject:c.id,entry:c.entrySerial}:e);
  const trigger=bindEvent({...r,effects:fx},c,1,null);
  if(h.once)queueOnceTrigger(s,seat,f,trigger);
  else queueRulesTrigger(s,seat,f,trigger);
 }
 if(!deferComparisons)queueEntryComparisons(s,p,c);
 for(const {f,h} of hooksOf(s.players[p],'enterWatch')){
  const self=h.self&&f===c;
  if(!self&&(h.other&&f===c||h.nontoken&&c.token||!h.types.some(t=>permIs(c,[t.toLowerCase()])||/^[A-Z]/.test(t)&&subtype(c,t))))continue;
  const r=h.r,fx=r.effects.map(e=>e.t==='dragonArrival'?{...e,entry:f.entrySerial}:e.entered?{...e,subject:c.id}:e);
  queueRulesTrigger(s,p,f,{...r,effects:fx});
 }
 for(const r of support(c).conditional||[])if(r.phase==='arrival'&&meetsCondition(s,p,c,r.cond,cast))queueRulesTrigger(s,p,c,{...r,cast});if(support(c).enterPrepared&&support(c).prepare&&!c.prepared){c.prepared=true;log(s,c.name+' enters prepared.');}if(support(c).chooseType&&!c.chosenType){c.chosenType=bestTribe(s,p);if(support(c).chosenSelf)c.isChosen=true;log(s,c.name+': '+(p?who(s,p)+' chooses ':'you choose ')+c.chosenType+'.');}
 if(support(c).chooseColor&&!c.chosenColor){c.chosenColor=bestColor(s,p);log(s,c.name+': '+(p?who(s,p)+' chooses ':'you choose ')+{W:'white',U:'blue',B:'black',R:'red',G:'green'}[c.chosenColor]+'.');}
 if(support(c).fellowship&&c.chosenType&&!(c.counters?.fellowship>0)){const n=s.players[p].field.filter(f=>f!==c&&isCreature(f)&&subtype(f,c.chosenType)).length;if(n){c.counters={...(c.counters||{}),fellowship:n};log(s,c.name+' enters with '+n+' fellowship counter'+(n>1?'s':'')+'.');}}
 if(isCreature(c))for(const f of s.players[p].field.slice())if(f!==c&&support(f).kindredDraw&&f.chosenType&&subtype(c,f.chosenType)){log(s,f.name+' triggers ('+c.name+').');apply(s,p,f,support(f).kindredDraw,null);}
 if(isCreature(c)){const k=s.players[p].field.filter(f=>f!==c&&support(f).mimic&&f.chosenType&&subtype(c,f.chosenType)).length;if(k){addCounters(s,c,{'+1/+1':k});log(s,c.name+' enters with '+k+' extra +1/+1 counter'+(k>1?'s':'')+'.');}}if(s.offspringOf===c.id){s.offspringOf=null;const t={...clone(c),id:'token-'+p+'-'+(s.tokenSerial=(s.tokenSerial||0)+1),owner:p,token:true,power:'1',toughness:'1',counters:{},tapped:false,sick:true,damage:0,boost:0};s.players[p].field.push(t);log(s,c.name+': offspring makes a 1/1 copy.');entered(s,p,t);}if(s.kickedArrival===c.id){s.kickedArrival=null;const r=support(c).kickEtb;if(r){log(s,c.name+' was kicked: its ability triggers.');if(r.target)trigger(s,p,c,r);else apply(s,p,c,r.effects,null);}}if(support(c).saga)lore(s,p,c);if(has(c,'daybound')||has(c,'nightbound')){if(!s.day)s.day='day';if(s.day==='night')flip(s,c,1,false);}const prof=support(c);if(prof.specialArrival)queueRulesTrigger(s,p,c,prof.specialArrival);if(prof.etb?.length)apply(s,p,c,prof.etb,null);if(prof.etbT)trigger(s,p,c,prof.etbT);
  if(isCreature(c))for(const f of s.players[p].field)if(f!==c&&has(f,'evolve')&&isCreature(f)&&(pw(c)>pw(f)||tg(c)>tg(f))){addCounters(s,f,{'+1/+1':1});log(s,f.name+' evolves.');}
  if(isCreature(c))for(const {f,h} of hooksOf(s.players[p],'alliancePump'))if(f!==c)
  queueRulesTrigger(s,p,f,{text:h.text,effects:[{t:'pumpOne',id:f.id,entry:f.entrySerial,p:h.p,q:h.q,kw:[]}]});
 if(isCreature(c))for(const f of s.players[p].field.slice()){const ak=support(f).allyKind,a=(f!==c||support(f).allyEntersSelf)&&!(ak&&f!==c&&!(/^(white|blue|black|red|green)$/.test(ak)?cardColors(c).includes({white:'W',blue:'U',black:'B',red:'R',green:'G'}[ak]):subtype(c,ak)))&&!(support(f).allyEntersPow&&pw(c)<support(f).allyEntersPow)&&!(support(f).allyEntersMax!==undefined&&(f===c||pw(c)>support(f).allyEntersMax))&&!(support(f).allyNontoken&&c.token)&&support(f).allyEnters;if(a){log(s,f.name+' triggers.');apply(s,p,f,a,null);}}}
 // TRIGGERS WITH A TARGET ("When this enters, destroy target creature an opponent controls"): the controller chooses
 // a target as it triggers, then it uses the stack. No legal target: it does nothing. The practice opponent picks.
 function recordCrime(s,p,target){
  if(![].concat(target||[]).some(id=>{
   if(!id)return false;
   if(/^player\d+$/.test(id))return Number(id.slice(6))!==p;
   return s.players.some((x,i)=>i!==p&&(x.field.some(f=>f.id===id)||x.graveyard.some(f=>f.id===id)))||
    s.stack.some(t=>t.controller!==p&&t.card.id===id);
  }))return;
  const x=s.players[p];x.crimeTurn=s.turn;
  for(const [cards,grave] of [[x.field.slice(),false],[x.graveyard.slice(),true]])for(const f of cards){
   const r=support(f).onCrime;if(!r||r.own&&s.active!==p||!!r.grave!==grave)continue;
   const once=r.effects[0]?.t==='once';
   if(once&&f.crimeTriggerTurn===s.turn)continue;
   if(once)f.crimeTriggerTurn=s.turn;
   queueRulesTrigger(s,p,f,once?{...r,effects:r.effects.slice(1)}:r);
  }
 }
 function counterPartitions(n,slots){
  if(slots===1)return [[n]];
  return Array.from({length:n-slots+1},(_,i)=>n-slots+1-i)
   .flatMap(first=>counterPartitions(n-first,slots-1).map(rest=>[first,...rest]));
 }
 function assignCounterDistribution(card,target,counts){
  const amounts=counts.slice(),profile=card.abilityProfile;
  const byTarget=target.map(id=>id?amounts.shift():0);
  card.abilityProfile={...profile,effects:profile.effects.map(e=>e.t==='spreadCounters'?{...e,amounts:byTarget}:e)};
 }
 function pushTargetedAbility(s,p,card,target,activated=false){
  const spread=card.abilityProfile?.effects?.find(e=>e.t==='spreadCounters');
  if(spread&&!spread.amounts){
   const ids=target.filter(Boolean),partitions=counterPartitions(spread.n,ids.length);
   if(partitions.length>1&&!(s.mode==='bot'&&p===1)){
    const choices=partitions.map((counts,i)=>({id:String(i),label:counts.map((n,j)=>n+' on '+onField(s,ids[j]).name).join(', ')}));
    s.pending={kind:'look',mode:'effectChoice',controller:p,ids:choices.map(c=>c.id),choices,
     name:card.name+' · Distribute '+spread.n+' counters',choice:{t:'counterDistribution',card,target,activated,partitions}};
    return;
   }
   assignCounterDistribution(card,target,partitions[0]);
  }
  s.stack.push({card,controller:p,target,ability:true,...(activated?{activated:true}:{})});s.passes=0;
  onTargets(s,p,target,card.id);
  if(card.dilemma)faceDilemma(s,p);
 }
 function onTargets(s,p,target,itemId,cast=false){
  recordCrime(s,p,target);
  for(const id of new Set([].concat(target||[]))){
   const c=onField(s,id),item=c?null:s.stack.find(it=>!it.ability&&it.card.id===id&&castMatches('creature',it.card,false));
   const controller=c?s.players.findIndex(x=>x.field.includes(c)):item?.controller;
   if(controller!=null&&controller>=0&&controller!==p&&(item||isCreature(c))){
    for(const f of s.players[controller].field){
     const r=support(f).allyOpponentTargets;
     if(r)queueRulesTrigger(s,controller,f,r);
    }
   }
   if(!c)continue;
   const prof=support(c),opponentTargets=prof.opponentTargets;
   const spell=!s.stack.find(it=>it.card.id===itemId)?.ability;
   for(const h of prof.hooks||[])if(h.on==='targeted'&&(!h.opp||controller!==p)&&(!h.own||controller===p)&&(spell?h.spells:h.abilities)){
    if(h.firstEachTurn){if(c.valiantTurn===s.turn)continue;c.valiantTurn=s.turn;}
    queueRulesTrigger(s,controller,c,{...h.r,thatPlayer:p});
   }
   if(cast&&controller===p&&prof.selfSpellTarget)queueRulesTrigger(s,p,c,prof.selfSpellTarget);
   if(controller!==p&&opponentTargets)queueRulesTrigger(s,controller,c,opponentTargets);
   if(controller!==p&&has(c,'ward-discard')){
    const keywords=[...(support(c).kw||[]),...(c.tempKw||[]),...(c.skw||[]),...(c.grantedKw||[])];
    for(const k of keywords)if(k==='ward-discard')queueRulesTrigger(s,controller,c,
     {text:'Ward — Discard a card',effects:[{t:'wardDiscard',spell:itemId,payer:p}]});
   }
   if(support(c).fragileTarget)queueRulesTrigger(s,controller,c,{text:'Sacrifice this permanent when it is targeted.',
    effects:[{t:'depart',zone:'graveyard',entry:c.entrySerial}]});
  }
 }
 function abilityCard(s,p,src,r,text){return {id:'ab-'+(s.abilitySerial=(s.abilitySerial||0)+1),name:src.name+' · ability',type_line:'Ability',oracle_text:text||'',image_uris:src.image_uris,source:src.id,sourceOccurrence:fieldOccurrence(src.id,src.entrySerial),sourceType:sourceTypes(src),colors:colorsOf(src),owner:p,condition:r.cond,castSource:r.cast,thatPlayer:r.thatPlayer,dilemma:r.dilemma,abilityProfile:{kind:'spell',instant:true,target:r.target,effects:r.effects}};}
 function trigger(s,p,src,r){
  if(r.effects.some(e=>e.t==='exileUntil'&&e.entry===undefined))
   r={...r,effects:r.effects.map(e=>e.t==='exileUntil'?{...e,entry:src.entrySerial}:e)};
  if(s.pending&&!(s.mode==='bot'&&p===1)){s.trigQueue=[...(s.trigQueue||[]),{p,src:{id:src.id,entrySerial:src.entrySerial,name:src.name,oracle_text:src.oracle_text,image_uris:src.image_uris,sourceType:sourceTypes(src),colors:colorsOf(src)},r}];return;}
  if(r.modes){
   const legal=r.modes.map((mode,i)=>({mode,i})).filter(({mode})=>!mode.target||
    Array.isArray(mode.target)&&mode.target.every(k=>k.startsWith('?'))||
    targets(s,p,{source:src.id,abilityProfile:{kind:'spell',...mode}}).length);
   if(!legal.length)return;
   if(legal.length===1||s.mode==='bot'&&p===1){
    queueRulesTrigger(s,p,src,{...legal[0].mode,dilemma:true,thatPlayer:r.thatPlayer});return;
   }
   const choices=legal.map(({mode,i})=>({id:String(i),label:mode.text.replace(/CARDNAME/g,src.name)}));
   s.pending={kind:'look',mode:'effectChoice',controller:p,name:src.name+' · Choose a mode',ids:choices.map(c=>c.id),choices,
    choice:{t:'triggerMode',modes:r.modes,thatPlayer:r.thatPlayer},source:{id:src.id,name:src.name,sourceType:sourceTypes(src),colors:colorsOf(src),entrySerial:src.entrySerial}};
   return;
  }
  if(r.defendingTarget){
   if(!Number.isInteger(r.thatPlayer))return;
   r={...r,target:'seat-permanent:'+r.thatPlayer+':'+r.target};
  }
  if(r.eachSeat){
   const {scope,filter,perSeat}=r.eachSeat,seats=s.players.map((_,i)=>(s.active+i)%s.players.length)
    .filter(seat=>!s.players[seat].eliminated&&(scope==='player'||seat!==p));
   r={...r,target:seats.map(seat=>'?seat-permanent:'+seat+':'+filter),
    effects:[...seats.flatMap((_,slot)=>perSeat.map(effect=>({...effect,slot,...(effect.t==='exileUntil'?{entry:src.entrySerial}:{})}))),...r.effects]};
  }
  const ab=abilityCard(s,p,src,r,r.text?String(r.text).replace(/CARDNAME/g,src.name):(String(src.oracle_text||'').split('\n').find(l=>/ enters/.test(l))||''));
  const picks=[];let ts=targets(s,p,ab);
  while(Array.isArray(r.target)&&picks.length<r.target.length&&r.target[picks.length].startsWith('?')&&!ts.length){
   picks.push(null);ts=picks.length<r.target.length?pairOptions(s,p,ab,r.target,picks):[];
  }
  if(!ts.length){
   if(Array.isArray(r.target)&&r.target.every(k=>k.startsWith('?'))){s.stack.push({card:ab,controller:p,target:r.target.map(()=>null),ability:true});s.passes=0;if(r.dilemma)faceDilemma(s,p);return;}
   log(s,src.name+'’s ability has no legal target.');return;
  }
  if(Array.isArray(r.target)){
   if(s.mode==='bot'&&p===1){
    const pair=pickPair(s,p,ab,r.target,true);
    if(pair)pushTargetedAbility(s,p,ab,pair);
    return;
   }
   const slot=r.target[picks.length],seat=/^\?seat-permanent:(\d+):/.exec(slot);
   s.pending={kind:'target',name:src.name+(seat?' · choose a target for '+(Number(seat[1])===p?'you':who(s,Number(seat[1]))):' · choose target '+(picks.length+1)),
    controller:p,ids:ts,ability:ab,text:ab.oracle_text,picks,optional:slot.startsWith('?')};
   return;
  }
  if(r.optional&&s.mode==='bot'&&p===1){
   const harmful=r.effects.some(e=>['tap','freeze','stun','damage','destroy','exile','bounce'].includes(e.t));
   const pool=harmful?ts.filter(id=>!s.players[p].field.some(f=>f.id===id)&&id!=='player'+p):ts;
   if(!pool.length)return;
   pushTargetedAbility(s,p,ab,pickTarget(s,p,ab,pool));return;
  }
  if(s.mode==='bot'&&p===1||ts.length===1&&String(ts[0]).startsWith('player')){pushTargetedAbility(s,p,ab,p===1&&s.mode==='bot'?pickTarget(s,p,ab,ts):ts[0]);log(s,(p?who(s,p)+'’s ':'Your ')+src.name+' triggers.');return;}
  s.pending={kind:'target',name:src.name+' · choose a target',controller:p,ids:ts,ability:ab,text:ab.oracle_text,optional:r.optional};}
 function queueEerie(s,p){
  const x=s.players[p];
  for(const {f,h} of hooksOf(x,'eerie'))queueRulesTrigger(s,p,f,h.r);
  for(const card of x.graveyard)for(const hook of support(card).hooks||[])if(hook.on==='eerieGrave')
   queueRulesTrigger(s,p,card,{...hook.r,effects:[{t:'eerieRecover',graveEntry:card.graveEntry}]});
 }
 function faceDilemma(s,p){
  const x=s.players[p],n=x.dilemmas?.turn===s.turn?x.dilemmas.n+1:1;
  x.dilemmas={turn:s.turn,n};
  for(const [seat,y] of s.players.entries())if(!y.eliminated)
   for(const {f,h} of hooksOf(y,'dilemma'))if(h.own===(seat===p))queueRulesTrigger(s,seat,f,{...h.r,thatPlayer:p});
  for(const c of x.graveyard){
   const r=support(c).dilemmaGrave;
   if(r)queueRulesTrigger(s,p,c,r);
  }
 }
 function queueOnceTrigger(s,p,source,r){
  const [first,...rest]=r.effects;
  if(first?.t!=='once'){queueRulesTrigger(s,p,source,r);return;}
  const seen=source.triggeredOnce||={};
  if(seen[first.k]===s.turn)return;
  seen[first.k]=s.turn;
  queueRulesTrigger(s,p,source,{...r,effects:rest});
 }
 function queueRulesTrigger(s,p,source,r){
  if(r.target||r.modes){trigger(s,p,source,r);return;}
  if(r.effects.some(e=>e.t==='resolutionOrdinal'))r={...r,effects:r.effects.map(e=>e.t==='resolutionOrdinal'?
   {...e,entry:source.entrySerial,rule:r.text}:e)};
  const card=abilityCard(s,p,source,r,r.text.replace(/CARDNAME/g,source.name));
  s.stack.push({card,controller:p,target:null,ability:true});s.passes=0;
  log(s,source.name+' triggers.');
  if(r.dilemma)faceDilemma(s,p);
 }
 function giftTrigger(s,p,source,gift,to){
  const card=abilityCard(s,p,source,{target:null,effects:[{t:'gift',gift,to}]},'Give the promised gift.');
  s.stack.push({card,controller:p,target:null,ability:true});
 }
 function putSpellCopy(s,p,copy,target,deferred){
  copy.target=target;s.stack.push(copy);s.passes=0;
  deferred.push(copy);log(s,'A copy of '+copy.card.name+' is put on the stack.');
 }
 function advanceCopyChoice(s,p,T){
  const {copy,kindList:kind,original,picks}=T;
  while(picks.length<kind.length&&!original[picks.length])picks.push(null);
  if(picks.length===kind.length){
   s.pending=null;putSpellCopy(s,p,copy,T.single?picks[0]:picks,T.deferred);
   if(T.rest.length)apply(s,p,T.source,T.rest,T.target);
   return false;
  }
  const index=picks.length;
  T.ids=slotOptions(s,p,copy.card,kind[index],picks).filter(id=>repeatTargetOk(kind,picks,id));
  T.canKeep=repeatTargetOk(kind,picks,original[index]);
  T.name=copy.card.name+' copy · choose target '+(index+1);
  s.pending=T;return true;
 }
 function beginSpellCopy(s,p,spell,rest,source,target,deferred,e){
  const copy=clone(spell);copy.copy=true;copy.spellCopy=true;copy.controller=p;delete copy.card.colorChanges;
  if(e.color)copy.card.copiedColor=e.color;
  copy.card.id='spell-copy-'+(s.spellCopySerial=(s.spellCopySerial||0)+1);copy.card.owner=p;if(spell.x!==undefined)copy.card.targetX=spell.x;delete copy.card.isCommander;
  for(const flag of ['flashback','buyback','rebound','fromGrave','fromHand','colorsSpent','manaPaid','manaSpent','bonusEntryCounters','bonusEntryHaste','protectedSpell','adamant','squad'])delete copy[flag];
  const kind=targetKind(copy.card,copy.mode,copy.kicked);
  if(e.keepTargets||!kind||!copy.target||![].concat(copy.target).some(Boolean)){putSpellCopy(s,p,copy,copy.target,deferred);return false;}
  const single=!Array.isArray(kind),original=[].concat(copy.target),T={kind:'target',mode:'spellCopy',controller:p,
   copy,kindList:[].concat(kind),original,picks:[],single,rest,deferred,source:{id:source.id,name:source.name},target};
  if(s.mode==='bot'&&p===1){
   const picks=[];
   for(const [i,slot] of T.kindList.entries()){
    if(!original[i]){picks.push(null);continue;}
    const ids=slotOptions(s,p,copy.card,slot,picks).filter(id=>repeatTargetOk(T.kindList,picks,id));
    picks.push(ids.includes(original[i])?original[i]:ids.length?pickTarget(s,p,copy.card,ids):original[i]);
   }
   putSpellCopy(s,p,copy,single?picks[0]:picks,deferred);return false;
  }
  return advanceCopyChoice(s,p,T);
 }
 function redirectChoices(s,item){
  const kind=targetKind(item.card,item.mode,item.kicked),original=[].concat(item.target||[]);
  const slot=original.findIndex(Boolean);
  if(slot<0||!kind)return [];
  const allowed=Array.isArray(kind)?slotOptions(s,item.controller,item.card,kind[slot],original.slice(0,slot)):targetsOfKind(s,item.controller,item.card,kind);
  return allowed.filter(id=>id!==original[slot]);
 }
 function redirectSpell(s,item,id){
  changeStackTargets(s,item,Array.isArray(item.target)?item.target.map(t=>t?id:t):id);
 }
 function changeStackTargets(s,item,next){
  const before=[].concat(item.target),after=[].concat(next);
  if(before.every((id,i)=>id===after[i]))return;
  item.target=next;
  const changed=[...new Set(after.filter(id=>id&&!before.includes(id)))];
  onTargets(s,item.controller,changed,item.card.id,!item.ability);
  for(const id of changed)wardForNewTarget(s,item,id);
  log(s,item.card.name+' has new targets.');
 }
 function wardForNewTarget(s,item,id){
  const defender=s.players.findIndex(x=>x.field.some(c=>c.id===id));
  if(defender>=0&&defender!==item.controller){
   const card=onField(s,id),keywords=[...(support(card).kw||[]),...(card.tempKw||[]),...(card.skw||[]),...(card.grantedKw||[])];
   for(const keyword of keywords){
    const ward=/^(ward|wardlife):(\d+)$/.exec(keyword);
    if(!ward||!has(card,keyword))continue;
    const life=ward[1]==='wardlife'?Number(ward[2]):0,cost=life?'':'{'+ward[2]+'}';
    queueRulesTrigger(s,defender,card,{text:'Ward',effects:[{t:'wardRedirect',spell:item.card.id,cost,life}]});
   }
  }
 }
 function redirectSlots(s,item,T,picks){
  const i=picks.length,current=T.original[i];
  if(!current)return [null];
  const candidates=[current,...slotOptions(s,item.controller,item.card,T.kindList[i],picks).filter(id=>id!==current)];
  return candidates.filter(id=>repeatTargetOk(T.kindList,picks,id));
 }
 function canFinishRedirect(s,item,T,picks){
  if(picks.length===T.kindList.length)return true;
  const remaining=T.kindList.slice(picks.length).map(kind=>kind.replace(/^\?/,''));
  const kind=remaining[0];
  if(!/^(?:=|@|same-graveyard$)/.test(kind)&&remaining.every(slot=>slot===kind)){
   const originals=T.original.slice(picks.length).filter(Boolean);
   const open=new Set([...originals,...targetsOfKind(s,item.controller,item.card,kind)].filter(id=>!picks.includes(id)));
   return open.size>=originals.length;
  }
  return redirectSlots(s,item,T,picks).some(id=>canFinishRedirect(s,item,T,[...picks,id]));
 }
 function advanceRedirectChoice(s,p,T,item){
  while(T.picks.length<T.kindList.length){
   const current=T.original[T.picks.length];
   if(!current){T.picks.push(null);continue;}
   const choices=redirectSlots(s,item,T,T.picks).filter(id=>canFinishRedirect(s,item,T,[...T.picks,id]));
   if(s.mode==='bot'&&p===1){T.picks.push(pickTarget(s,p,item.card,choices));continue;}
   T.ids=choices.filter(id=>id!==current);T.canKeep=choices.includes(current);
   if(!T.ids.length&&T.canKeep){T.picks.push(current);continue;}
   T.name=item.card.name+' · choose target '+(T.picks.length+1);s.pending=T;return true;
  }
  s.pending=null;changeStackTargets(s,item,Array.isArray(item.target)?T.picks:T.picks[0]);
  continueAfterRedirect(s,p,T);return false;
 }
 function continueAfterRedirect(s,p,T){
  if(!T.rest.length)return;
  if(s.pending)(s.castContinuations||=[]).push({p,source:T.source,rest:T.rest,target:T.target});
  else apply(s,p,T.source,T.rest,T.target);
 }
 function targetDone(s,p,target){const T=s.pending;if(!T||T.kind!=='target'||T.controller!==p)throw Error('Nothing to target.');
  if(T.mode==='redirectMany'){
   const item=s.stack.find(it=>it.card.id===T.card);
   if(!item)throw Error('That spell or ability is no longer on the stack.');
   if(target==='keep-original'){s.pending=null;apply(s,p,T.source,T.rest,T.target);}
   else{
    if(target==='keep-this-target'&&T.canKeep)T.picks.push(T.original[T.picks.length]);
    else if(T.ids.includes(target))T.picks.push(target);
    else throw Error('Choose a legal new target or keep the original target.');
    if(advanceRedirectChoice(s,p,T,item))return;
   }
   check(s);return;
  }
  if(T.mode==='redirectSpell'){
   const item=s.stack.find(it=>it.card.id===T.card);
   if(!item||!redirectChoices(s,item).includes(target))throw Error('Choose a legal new target.');
   s.pending=null;redirectSpell(s,item,target);
   if(T.loss)loseLife(s,s.players[p],T.loss);
   continueAfterRedirect(s,p,T);check(s);return;
  }
  if(T.mode==='spellCopy'){
   if(target==='keep-original'){
    s.pending=null;putSpellCopy(s,p,T.copy,T.copy.target,T.deferred);
    if(T.rest.length)apply(s,p,T.source,T.rest,T.target);
   }else{
    if(target==='keep-this-target'&&T.canKeep)T.picks.push(T.original[T.picks.length]);
    else if(T.ids.includes(target))T.picks.push(target);
    else throw Error('Choose a highlighted target or keep the original target.');
    if(advanceCopyChoice(s,p,T))return;
   }
   s.priority=s.active;check(s);return;
  }if(target===null&&T.optional&&!Array.isArray(T.picks)){s.pending=null;flushTriggers(s);return;}if(!(target===null&&T.optional)&&!T.ids.includes(target))throw Error('Choose a highlighted target.');
  if(Array.isArray(T.picks)){
   const kind=support(T.ability).target;
   const picks=[...T.picks,target];
   while(picks.length<kind.length){
    T.picks=picks;T.ids=pairOptions(s,p,T.ability,kind,picks);T.optional=kind[picks.length].startsWith('?');
    if(T.ids.length||!T.optional){
     const seat=/^\?seat-permanent:(\d+):/.exec(kind[picks.length]);
     T.name=T.ability.name.replace(/ · ability$/,'')+(seat?' · choose a target for '+(Number(seat[1])===p?'you':who(s,Number(seat[1]))):' · choose target '+(picks.length+1));return;
    }
    picks.push(null);
   }
   target=picks;
  }
  s.pending=null;
  if(T.activation){const {id,i,selected,sacId,paidX}=T.activation;activate(s,p,id,i,target,selected,sacId,paidX);return;}
  pushTargetedAbility(s,p,T.ability,target);s.priority=s.active;log(s,(p?who(s,p)+'’s ':'Your ')+T.ability.name.replace(/ · ability$/,'')+' triggers.');flushTriggers(s);}
 function flushTriggers(s){while(!s.pending&&s.trigQueue?.length){const q=s.trigQueue.shift();trigger(s,q.p,q.src,q.r);}}
 // Harmful effects aim at the other side (a creature it can kill, else the biggest; else the player); helpful ones at your own biggest creature.
 function pickPair(s,p,c,kind,mandatory){
  const strike=support(c).effects.find(e=>e.t==='fight');
  if(!strike||strike.sourceFight||strike.groupSlots){
   const picks=[];
   for(let i=0;i<kind.length;i++){
    const effects=support(c).effects.filter(e=>e.slot===i),view={...c,abilityProfile:{kind:'spell',effects}};
    const options=pairOptions(s,p,c,kind,picks);
    const target=options.length?pickTarget(s,p,view,options):null;
    if(!target&&!kind[i].startsWith('?'))return null;
    picks.push(target);
   }
   return mandatory||picks.some(Boolean)?picks:null;
  }
  let best=null,bestScore=-Infinity;
  for(const id of pairOptions(s,p,c,kind,[])){
   const from=onField(s,id),buff=support(c).effects.filter(e=>e.slot===0);
   const power=pw(from)+buff.reduce((n,e)=>n+(e.p||0)+(e.t==='counters'?e.n:0),0);
   const toughness=tg(from)+buff.reduce((n,e)=>n+(e.q||0)+(e.t==='counters'?e.n:0),0);
   if(kind[1].startsWith('?')&&(mandatory||buff.length)&&bestScore<0){best=[id,null];bestScore=0;}
   for(const next of pairOptions(s,p,c,kind,[id])){
    const to=onField(s,next),health=isWalker(to)?to.counters?.loyalty||0:tg(to)-to.damage;
    const kills=!has(to,'indestructible')&&(power>=health||power>0&&has(from,'deathtouch'));
    const loses=!!strike?.both&&!has(from,'indestructible')&&(pw(to)>=toughness-from.damage||pw(to)>0&&has(to,'deathtouch'));
    const score=(kills?50:0)-(loses?50:0)+Math.min(power,health);
    if((mandatory||kills&&!loses)&&score>bestScore){best=[id,next];bestScore=score;}
   }
  }
  return best;
 }
 function pickTarget(s,p,c,ts){const fx=support(c).effects||[];if(fx.some(e=>e.t==='partnerSearch')&&ts.includes('player'+p))return 'player'+p;const mine=id=>s.players[p].field.some(x=>x.id===id),foe=s.players.length>2?nextPlayer(s,p):p?0:1,size=id=>{const x=onField(s,id);return x?pw(x)+tg(x):0;};
  if(fx.some(e=>['regrow','reanimate'].includes(e.t))){const g=ts.map(id=>inGy(s,id)?.c).filter(Boolean).sort((a,b)=>Number(b.cmc||0)-Number(a.cmc||0))[0];if(g)return g.id;}
  const harm=fx.some(e=>['damage','destroy','exile','bounce','mill','tap','freeze','exileUntil','linkedExile','edict','libraryChoice','controlUntilEnd'].includes(e.t)||e.t==='drain'&&e.who==='target'||e.t==='pump'&&e.q<0);
  const pool=ts.filter(id=>harm?!mine(id)&&id!=='player'+p:mine(id)||id==='player'+p),list=(pool.length?pool:ts).slice().sort((a,b)=>size(b)-size(a));
  const dmg=fx.find(e=>e.t==='damage');if(harm&&dmg){const kill=list.find(id=>{const x=onField(s,id);return x&&!has(x,'indestructible')&&tg(x)-x.damage<=dmg.n;});if(kill)return kill;if(list.includes('player'+foe))return 'player'+foe;}
  return list.find(id=>!String(id).startsWith('player'))||list[0];}
 function pause(s,c,p,zone){s.pending={id:c.id,name:c.name,controller:p,zone,text:String(c.oracle_text??(c.card_faces||[]).map(f=>f.oracle_text).join('\n')??'')};log(s,(p?who(s,p)+'’s ':'Your ')+c.name+': apply its text by hand, then tap Done.');}
 function distributeCounters(effects,targets){
  if(!effects.some(e=>e.t==='distributeTwo'))return effects;
  const single=Array.isArray(targets)&&targets.filter(Boolean).length===1;
  return effects.map(e=>e.t==='distributeTwo'?{...e,single}:e);
 }
 function resolve(s){
  const item=s.stack.at(-1),{card:c,controller:p,target}=item,prof=support(c);
  if(!item.ability&&prof.kind==='creature'){
   const options=arrivalChoices(s,p,c);
   if(options.length&&!chooseArrival(s,item,options))return;
  }
  s.stack.pop();
  if(item.ability){const live=onField(s,c.source),same=live&&(!c.sourceOccurrence||fieldOccurrence(live.id,live.entrySerial)===c.sourceOccurrence);
  const src=same?live:{id:c.source,name:c.name.replace(/ · ability$/,''),sourceType:c.sourceType,colors:c.colors,sourceOccurrence:c.sourceOccurrence};if(c.condition&&!meetsCondition(s,p,src,c.condition,c.castSource,c.thatPlayer))log(s,c.name+' no longer meets its condition.');else if(prof.target&&!legalTarget(s,p,c,prof.target,target))log(s,'Target is no longer legal; the ability does nothing.');else{apply(s,p,src,distributeCounters(prof.effects,target),legalTarget(s,p,c,prof.target,target),c.thatPlayer);log(s,c.name+' resolves.');}check(s);s.priority=s.active;s.passes=0;return;}
  if(item.copy&&(['aura','permanent','creature','planeswalker'].includes(prof.kind)||prof.kind==='manual'&&!['instant','sorcery','land'].includes(prof.as)))c.token=true;
  const gift=item.giftTo!==undefined?prof.optCost.slice(5):null;
  if(item.warp)c.warpPending=(s.warpSerial=(s.warpSerial||0)+1);
  if(item.alt==='dash'){c.dashHaste=true;c.endDeparture='hand';}
  if(item.alt==='blitz'){c.blitzed=true;c.dashHaste=true;}
  if(item.webMV&&prof.webArrival)addCounters(s,c,{'+1/+1':item.webMV});
  if(item.alt==='impending'){c.impendingCast=true;addCounters(s,c,{time:prof.impendingCount});}
  if(prof.ravenous&&prof.kind==='creature'){
   const amount=item.x||0;
   if(amount)addCounters(s,c,{'+1/+1':amount});
   if(amount>=5)c.ravenousDraw=true;
  }
  if(item.suspendedCast&&isCreature(c))c.suspendHaste=true;
  if(item.bonusEntryCounters)addCounters(s,c,{'+1/+1':item.bonusEntryCounters});
  if(item.bonusEntryHaste)c.tempKw=[...(c.tempKw||[]),'haste'];
  const colors=item.colorsSpent||0;
  if(item.adamant&&prof.adamantCounters)addCounters(s,c,{'+1/+1':prof.adamantCounters});
  if(colors&&prof.sunburst)addCounters(s,c,{[isCreature(c)?'+1/+1':'charge']:colors});
  if(colors&&prof.convergeCounters)addCounters(s,c,{[prof.convergeCounters.kind]:colors*prof.convergeCounters.n});
  if(prof.enterCounters&&!['instant','sorcery'].includes(prof.as)){const n=prof.enterCounters===XMARK?item.x||0:prof.enterCounters;if(n)c.counters={...(c.counters||{}),'+1/+1':n};}
  if(kwN(c,'bloodthirst')&&Object.entries(s.hurt||{}).some(([j,t])=>Number(j)!==p&&t===s.turn))addCounters(s,c,{'+1/+1':kwN(c,'bloodthirst')});
  if(prof.raidCounters&&s.raid===s.turn)addCounters(s,c,{'+1/+1':prof.raidCounters});
  if(item.escaped){c.escaped=true;if(prof.escapeCounters)addCounters(s,c,{'+1/+1':prof.escapeCounters});}
  if(item.kicked){c.wasKicked=true;c.kickGranted=prof.kickKw||[];}
  if(item.kicked&&prof.kickCounters)addCounters(s,c,{'+1/+1':prof.kickCounters});
  if(item.kicked&&prof.kickEtb)s.kickedArrival=c.id;
  if(item.kicked&&prof.offspring)s.offspringOf=c.id;
  if(prof.kind==='manual'){if(['instant','sorcery'].includes(prof.as)){const owner=s.players[c.owner??p];if(!item.copy){if(item.flashback)owner.exile.push(c);else placeInGraveyard(s,owner,[c]);}log(s,c.name+' resolves.');}else{c.sick=true;s.players[p].field.push(c);log(s,c.name+' enters the battlefield.');entered(s,p,c);}if(prof.pause)pause(s,c,p,['instant','sorcery'].includes(prof.as)?'graveyard':'field');}
  else if(prof.kind==='aura'){if(!targets(s,p,c).includes(target)){if(!item.copy)placeInGraveyard(s,s.players[c.owner??p],[c]);log(s,'Target is no longer legal; '+c.name+' goes to the graveyard.');}else{c.attachedTo=target;s.players[p].field.push(c);log(s,c.name+' enchants '+attachmentHost(s,target).name+'.');if(gift)giftTrigger(s,p,c,gift,item.giftTo);entered(s,p,c,true);}}
  else if(prof.kind==='planeswalker'){s.players[p].field.push(c);c.counters={...(c.counters||{}),loyalty:Math.max(0,prof.loyalty-(prof.compleated?item.phyrexianPaid||0:0))};log(s,c.name+' enters the battlefield with '+c.counters.loyalty+' loyalty.');entered(s,p,c,true);}
  else if(prof.kind==='creature'||prof.kind==='permanent'){c.sick=true;if(prof.entersTapped||item.sneakCombat)c.tapped=true;s.players[p].field.push(c);
   if(item.sneakCombat&&isCreature(c)){
    s.attackers.push(c.id);s.defOf={...(s.defOf||{}),[c.id]:item.sneakCombat.defender};
    if(item.sneakCombat.attackAt)s.attackAt={...(s.attackAt||{}),[c.id]:item.sneakCombat.attackAt};
   }
   if(prof.room){const door=c.face||0;c.face=0;doorOpened(s,p,c,door);}
   log(s,c.name+' enters the battlefield.');if(gift)giftTrigger(s,p,c,gift,item.giftTo);
   entered(s,p,c,true,item.entryDecisions,undefined,{spellCopy:!!item.copy,manaPaid:item.manaPaid,manaSpent:item.manaSpent,fromHand:item.fromHand});
   if(item.squad)queueRulesTrigger(s,p,c,{text:'Squad',effects:[{t:'copyPermanent',n:item.squad,entry:c.entrySerial,copy:copyValues(c)}]});
   if(item.adamant&&prof.adamantArrival)queueRulesTrigger(s,p,c,prof.adamantArrival);
   if(item.alt==='surge'&&prof.surgeArrival)queueRulesTrigger(s,p,c,prof.surgeArrival);
   if(item.alt==='prowl'&&prof.prowlEntry)queueRulesTrigger(s,p,c,prof.prowlEntry);
   if(item.alt==='blitz')(s.departures||=[]).push({p,turn:s.turn+(['end','cleanup-priority'].includes(s.phase)?1:0),
    id:c.id,entry:c.entrySerial,zone:'graveyard',controllerOnly:true});
   if(item.alt==='evoke')queueRulesTrigger(s,p,c,{text:'Evoke — sacrifice this permanent.',effects:[{t:'depart',zone:'graveyard',entry:c.entrySerial}]});
  }
  else{
   const tk=targetKind(c,item.mode,item.kicked),legal=legalTarget(s,p,prof.x?{...c,targetX:item.x??0}:c,tk,target),resolved=!tk||!!legal;
   const fx=resolved?distributeCounters(fxOf(item),target):[],zone=fx.find(e=>e.spellZone)?.spellZone,owner=s.players[c.owner??p];
   const cipher=resolved&&prof.cipher&&!item.copy;
   if(cipher){
    const otherwise=item.buyback&&!item.flashback?'hand':item.flashback||item.graveyardExile?'exile':'graveyard';
    (s.resolvingCipher||={})[c.id]={card:c,otherwise};
   }
   if(resolved){
    if(prof.paradigm&&!(s.players[p].paradigms||[]).some(card=>card.name===c.name))
     (s.players[p].paradigms||=[]).push(copyValues(c));
    if(has(c,'ascend'))ascend(s,p,true);
    if(gift)giveGift(s,item.giftTo,gift);
    apply(s,p,c,cipher?[...fx,{t:'encodeCipher',card:c.id}]:fx,legal);log(s,c.name+' resolves.');
   }else log(s,'Target is no longer legal; '+c.name+' does not resolve.');
   c.xPaid=0;delete c.colorChanges;
   if(prof.isOverload||prof.isAwaken||prof.fused||prof.strivePaid!=null)delete c.abilityProfile;
   const adv=!!prof.isAdventure;
   if(adv){delete c.abilityProfile;c.onAdventure=!item.countered;log(s,c.name+' goes on an adventure (cast the creature from exile later).');}
   c.face=0;
   if(!cipher&&resolved&&item.buyback&&!item.flashback&&!adv){
    owner.hand.push(c);log(s,c.name+' returns to '+(p?'its owner’s':'your')+' hand (buyback).');
   }else if(!cipher&&!item.copy){
    const rebound=item.rebound&&resolved;
    if(rebound)c.reboundAt=(s.players[p].turnsTaken||0)+1;
    if(item.flashback||adv||rebound||item.graveyardExile||zone==='exile'||resolved&&prof.paradigm)owner.exile.push(c);
    else if(zone==='library'){owner.library=shuffled([...owner.library,c],()=>shuffleRandom(s));log(s,c.name+' is shuffled into its owner’s library.');}
    else placeInGraveyard(s,owner,[c]);
   }
  }
  if(item.fromGrave&&prof.graveCastArrival&&s.players[p].field.includes(c))queueRulesTrigger(s,p,c,prof.graveCastArrival);
  check(s);s.priority=s.active;s.passes=0;
 }
 // COMBAT DAMAGE: a first-strike step when any creature in combat has first or double strike, then the regular step.
 const strikes=(s,c,first)=>first?s.firstStrikers.includes(c.id):!s.firstStrikers?.includes(c.id)||has(c,'double strike');
 function hit(s,src,dst,n,owner,combat=false){if(combat&&s.players[owner]?.combatDamagePreventedTurn===s.turn)return;
  n=remainingDamage(s,typeof dst==='number'?s.players[dst]:dst,n,src,owner,combat);if(!n)return;
  if(combat&&isCreature(src)&&(typeof dst==='number'||isWalker(dst)))temporaryEvent(s,owner,'combatHit',src,
   {damage:n,defender:typeof dst==='number'?dst:s.players.findIndex(player=>player.field.includes(dst)),walker:typeof dst!=='number'});
  if(combat&&typeof dst==='number'){
  s.hurt={...(s.hurt||{}),[dst]:s.turn};
  const x=s.players[owner],previous=x.combatCast?.turn===s.turn?x.combatCast:null;
  const types=[...creatureSubtypes(src),...(src.isChosen&&src.chosenType?[src.chosenType]:[])],all=!!(src.attachedAllTypes||src.animation?.all||has(src,'changeling'));
  x.combatCast={turn:s.turn,types:[...new Set([...(previous?.types||[]),...types])],
   all:!!(previous?.all||all),freerunning:!!(previous?.freerunning||src.isCommander||subtype(src,'Assassin'))};
  const enchanted=s.players.some(y=>y.field.some(a=>a.attachedTo===src.id&&support(a).kind==='aura'));
  const ingest=has(src,'ingest')?[...(support(src).kw||[]),...(src.tempKw||[]),...(src.skw||[]),...(src.grantedKw||[])].filter(k=>k==='ingest').length:0;
  const cipher=allExile(s).filter(c=>c.cipherHost?.id===src.id&&c.cipherHost?.entry===src.entrySerial).map(c=>c.id);
  const aboveBase=pw(src)>baseStat(src,'p','power');
  const hasCounters=(src.counters?.['+1/+1']||0)>0;
  s.combatHits.push([owner,src.id,dst,{types,all,enchanted,damage:n,ingest,cipher,entry:src.entrySerial,sourceName:src.name,aboveBase,hasCounters}]);
  if(src.isCommander){const taken=s.players[dst].commanderDamage||={};taken[src.id]=(taken[src.id]||0)+n;}
 }if(typeof dst!=='number'&&!isWalker(dst)&&has(src,'wither')&&!has(src,'infect')){dst.counters={...(dst.counters||{}),'-1/-1':(dst.counters?.['-1/-1']||0)+n};if(has(src,'lifelink'))gainLife(s,owner,n);return;}if(has(src,'infect')){if(typeof dst==='number'){s.players[dst].poison=(s.players[dst].poison||0)+n;}else if(isWalker(dst))dst.counters={...(dst.counters||{}),loyalty:(dst.counters?.loyalty||0)-n};else dst.counters={...(dst.counters||{}),'-1/-1':(dst.counters?.['-1/-1']||0)+n};if(has(src,'lifelink'))gainLife(s,owner,n);return;}if(typeof dst==='number'&&kwN(src,'renown')&&!src.renowned){src.renowned=true;src.counters={...(src.counters||{}),'+1/+1':(src.counters?.['+1/+1']||0)+kwN(src,'renown')};log(s,src.name+' becomes renowned.');}if(typeof dst==='number'){loseLife(s,s.players[dst],n);if(kwN(src,'toxic'))s.players[dst].poison=(s.players[dst].poison||0)+kwN(src,'toxic');}else if(isWalker(dst)){dst.counters={...(dst.counters||{}),loyalty:(dst.counters?.loyalty||0)-n};}else{dst.damage+=n;if(has(src,'deathtouch'))dst.deathtouched=true;}if(has(src,'lifelink'))gainLife(s,owner,n);}
 function combatDamage(s,first){if(s.fog===s.turn)return;s.damageEvent=(s.damageEvent||0)+1;s.combatHits=[];combatDamageInner(s,first);const hits=s.combatHits;s.combatHits=[];
  const monarch=s.players.findIndex(x=>x.monarch);
  if(monarch>=0)for(const [o,,dp] of hits)if(dp===monarch&&o!==monarch)queueRulesTrigger(s,monarch,{id:'monarch',name:'The monarch'},
   {text:who(s,o)+' becomes the monarch.',effects:[{t:'becomeMonarch',seat:o}]});
  const groups=new Map();
  for(const [owner,_id,defender,hit] of hits){
   const key=owner+':'+defender,group=groups.get(key)||{};
   group.aboveBase||=hit.aboveBase;group.hasCounters||=hit.hasCounters;(group.ids||=[]).push(_id);
   groups.set(key,group);
  }
  for(const [o,id,dp,kind] of hits){
   const key=o+':'+dp,group=groups.get(key);
   if(group&&!s.result){
    groups.delete(key);
    for(const {f,h} of hooksOf(s.players[o],'groupHit'))if((!h.filter||group[h.filter])&&(!h.spec||group.ids.some(i=>{const c=onField(s,i);return c&&matchesPermanent(s,c,h.spec);})))queueRulesTrigger(s,o,f,{...h.r,thatPlayer:dp});
   }
s.thatPlayer=dp;if(s.result)break;
 for(const cardId of kind.cipher)queueRulesTrigger(s,o,{id,name:kind.sourceName},
  {text:'Cipher',effects:[{t:'cipherCopy',cardId,host:{id,entry:kind.entry}}]});
 for(let i=0;i<kind.ingest;i++)queueRulesTrigger(s,o,{id,name:kind.sourceName},{text:'Ingest',effects:[{t:'exileTop',n:1,seat:dp}]});
 if(kind.enchanted)for(const {f,h} of hooksOf(s.players[o],'enchantedHit'))queueRulesTrigger(s,o,f,h.r);
 for(const {f,h} of hooksOf(s.players[o],'blinkHit'))
  queueRulesTrigger(s,o,f,bindEvent(h.r,{id,entrySerial:kind.entry},kind.damage,dp));
 {const hitter=onField(s,id);if(hitter)for(const {f,h} of hooksOf(s.players[o],'filteredHit'))if(matchesPermanent(s,hitter,h.spec))queueRulesTrigger(s,o,f,{...h.r,thatPlayer:dp});}
 for(const {f,h} of hooksOf(s.players[o],'typedHit'))if(kind.all||kind.types.includes(h.type))queueRulesTrigger(s,o,f,h.r);
 for(const {f,h} of hooksOf(s.players[o],'allyHit')){log(s,f.name+' triggers.');apply(s,o,f,h.effects,null);}s.players.forEach((y,j)=>{for(const a of y.field.slice()){if(a.attachedTo!==id||s.result)continue;
  const rules=support(a),r=rules.eqHit;
  for(const trigger of rules.attachmentHits||[])queueRulesTrigger(s,j,a,{...trigger,thatPlayer:dp});
  if(!r)continue;log(s,a.name+' triggers.');if(r.target)trigger(s,j,a,r);else apply(s,j,a,r.effects,null);}});const c=onField(s,id),r=c&&support(c).combatHit;
 for(const hook of c?support(c).modalHooks||[]:[])if(hook.on==='combatHit')queueRulesTrigger(s,o,c,{...hook.r,thatPlayer:dp});
 for(const trigger of backupTriggers(c,'deals combat damage'))queueRulesTrigger(s,o,c,trigger);if(!r||s.result)continue;
 if(r.effects.some(e=>e.t==='discardDealt')){
  queueRulesTrigger(s,o,c,{...r,effects:r.effects.map(e=>e.t==='discardDealt'?{t:'discard',n:kind.damage,victim:dp}:e)});continue;
 }
 log(s,c.name+' dealt combat damage: its ability triggers.');if(r.target)trigger(s,o,c,r);else apply(s,o,c,r.effects,null);}}
 const combatPower=c=>Math.max(0,has(c,'assign-toughness')?tg(c):pw(c));
 function combatDamageInner(s,first){
  const A=s.active,att=s.players[A],assignments=new Map();
  for(const id of s.attackers){
   const a=att.field.find(c=>c.id===id),defender=s.defOf?.[id]??nextPlayer(s,A);
   if(!a||s.players[defender].eliminated)continue;
   for(const blocker of s.blocks[id]||[]){
    if(s.removedBlockers?.includes(blocker))continue;
    if(!assignments.has(blocker))assignments.set(blocker,[]);
    assignments.get(blocker).push(a);
   }
  }
  const divided=[];
  for(const [id,attackers] of assignments){
   const b=onField(s,id);if(!b||attackers.length<2||!strikes(s,b,first))continue;
   let remaining=combatPower(b);
   for(const [i,a] of attackers.entries()){
    const lethal=Math.max(0,tg(a)-a.damage),needed=has(b,'deathtouch')?Math.min(1,lethal):lethal;
    const damage=i===attackers.length-1?remaining:Math.min(remaining,needed);
    divided.push([b,a,damage]);remaining-=damage;
   }
  }
  for(const id of s.attackers){const D=s.defOf?.[id]??nextPlayer(s,A),def=s.players[D];if(def.eliminated)continue;const a=att.field.find(c=>c.id===id);if(!a)continue;const ids=s.blocks[id]||[],blockers=ids.filter(b=>!s.removedBlockers?.includes(b)).map(b=>def.field.find(c=>c.id===b)).filter(Boolean);
   if(strikes(s,a,first)){let n=combatPower(a);
    if(!s.blocks[id]){const w=s.attackAt?.[id]&&def.field.find(c=>c.id===s.attackAt[id]);hit(s,a,w||D,n,A,true);}
    else if(blockers.length){for(const b of blockers){const need=Math.max(0,tg(b)-b.damage),lethal=has(a,'deathtouch')?Math.min(1,need):need,dealt=Math.min(n,lethal);hit(s,a,b,dealt,A,true);n-=dealt;}if(n>0){if(has(a,'trample'))hit(s,a,D,n,A,true);else hit(s,a,blockers.at(-1),n,A,true);}}
    else if(has(a,'trample'))hit(s,a,D,n,A,true);
   }
   for(const b of blockers)if(assignments.get(b.id).length===1&&strikes(s,b,first))hit(s,b,a,combatPower(b),D,true);
  }
  for(const [b,a,damage] of divided)hit(s,b,a,damage,s.defOf?.[a.id]??nextPlayer(s,A),true);
  check(s);
 }
 function phaseTriggers(s){
  if(s.phase==='upkeep')for(const [seat,x] of s.players.entries())if(seat!==s.active&&!x.eliminated)
   for(const {f,h} of hooksOf(x,'opponentUpkeepHand'))if(s.players[s.active].hand.length<=h.n)
    queueRulesTrigger(s,seat,f,{...h.r,thatPlayer:s.active});
  if(s.phase==='draw')for(const {f,h} of hooksOf(s.players[s.active],'extraDrawLowHand'))queueRulesTrigger(s,s.active,f,h.r);
  if(s.phase==='draw')for(const [p,x] of s.players.entries())if(!x.eliminated)for(const {f,h} of hooksOf(x,'anyPhase'))
   if(h.phase==='draw'&&(!h.opponent||p!==s.active)&&(!h.own||p===s.active)&&(!h.r.cond||meetsCondition(s,p,f,h.r.cond)))queueRulesTrigger(s,p,f,{...h.r,thatPlayer:s.active});
  if(s.phase==='begin-combat')for(const c of s.players[s.active].field)for(const r of support(c).forageEvents||[])
   if(r.phase==='begin-combat')queueRulesTrigger(s,s.active,c,r);
  if(s.phase==='begin-combat')for(const {f,h} of hooksOf(s.players[s.active],'evidenceActionCombat'))queueRulesTrigger(s,s.active,f,h.r);
  for(const {f,h} of hooksOf(s.players[s.active],'blightPhase'))if(h.phase===s.phase)queueRulesTrigger(s,s.active,f,h.r);
  if(!s.result&&s.phase==='end-combat'&&s.departures?.some(d=>d.endCombat)){
   const due=s.departures.filter(d=>d.endCombat);s.departures=s.departures.filter(d=>!d.endCombat);
   for(const d of due){const card=onField(s,d.id);if(card?.entrySerial===d.entry&&!s.players[d.p].eliminated)queueRulesTrigger(s,d.p,card,{text:'The token leaves at end of combat.',
    effects:[{t:'departInstance',id:d.id,entry:d.entry,zone:d.zone,controllerOnly:d.controllerOnly}]});}
  }
  if(!s.result&&s.phase==='end-combat'&&s.myriadGroups?.length){
   for(const group of s.myriadGroups)if(!s.players[group.p].eliminated)
    queueRulesTrigger(s,group.p,group.source,{text:'Exile the Myriad tokens.',effects:[{t:'expireMyriad',ids:group.ids}]});
   s.myriadGroups=[];
  }
  if(s.result||!['upkeep','main1','main2','begin-combat','end'].includes(s.phase))return;
  if(s.phase==='end'){
   const blinks=s.blinks||[];
   s.blinks=blinks.filter(d=>d.turn>s.turn);
   for(const d of blinks)if(d.turn<=s.turn&&!s.players[d.p].eliminated)
    queueRulesTrigger(s,d.p,d.source,{text:'Return the exiled card to the battlefield.',effects:[d.effect]});
   const departures=s.departures||[],ready=d=>d.turn<=s.turn&&(!d.selfEnd||d.p===s.active)||s.players[d.p].eliminated;
   s.departures=departures.filter(d=>!ready(d));
   for(const d of departures)if(ready(d)&&!s.players[d.p].eliminated){
    const card=onField(s,d.id);
    if(card?.entrySerial===d.entry)queueRulesTrigger(s,d.p,card,{text:'The returned permanent leaves the battlefield.',
     effects:[{t:'departInstance',id:d.id,entry:d.entry,zone:d.zone,controllerOnly:d.controllerOnly}]});
   }
  }
  if(['end','upkeep'].includes(s.phase))for(const {p,c,rule} of playerAuraRules(s,s.active,s.phase))
   queueRulesTrigger(s,p,c,{...rule.r,thatPlayer:s.active});
  if(s.phase==='end'&&s.players[s.active].monarch)queueRulesTrigger(s,s.active,{id:'monarch',name:'The monarch'},
   {text:'At the beginning of your end step, draw a card.',effects:[{t:'draw',n:1}]});
  if(s.phase==='main1')for(const card of s.players[s.active].paradigms||[])
   queueRulesTrigger(s,s.active,{id:'paradigm-'+card.name,name:card.name},
    {text:'Paradigm',effects:[{t:'paradigmCopy',card}]});
  if(s.phase==='main1'&&s.players[s.active].rad)queueRulesTrigger(s,s.active,{id:'rad-'+s.active,name:'Rad counters'},
   {text:'Mill cards for rad counters.',effects:[{t:'radStep'}]});
  for(const [p,x] of s.players.entries())if(!x.eliminated)for(const {f,h} of hooksOf(x,'anyPhase'))
   if(h.phase===s.phase&&(!h.opponent||p!==s.active)&&(!h.own||p===s.active)&&(!h.r.cond||meetsCondition(s,p,f,h.r.cond)))queueRulesTrigger(s,p,f,{...h.r,thatPlayer:s.active});
  if(s.phase==='end')for(const c of s.players[s.active].field){
   if(c.impendingCast&&c.counters?.time>0)
    queueRulesTrigger(s,s.active,c,{text:'Impending — remove a time counter.',effects:[{t:'removeCounterOnEntry',entry:c.entrySerial,counter:'time'}]});
   const r=support(c).caseProfile;
   if(r&&!c.caseSolved&&meetsCondition(s,s.active,c,r.cond))
    queueRulesTrigger(s,s.active,c,{text:'To solve — '+r.condition,effects:[{t:'solveCase',entry:c.entrySerial}]});
  }
  if(s.phase==='upkeep')for(const c of s.players[s.active].exile){
   if(c.suspended&&c.counters?.time>0)
    queueRulesTrigger(s,s.active,c,{text:'Suspend — remove a time counter.',effects:[{t:'suspendTick'}]});
   if(!c.reboundAt||c.reboundAt>(s.players[s.active].turnsTaken||0))continue;
   delete c.reboundAt;
   queueRulesTrigger(s,s.active,c,{text:'Rebound',effects:[{t:'revealCast',kind:'rebound',card:c.id}]});
  }
  if(s.phase==='upkeep')for(const c of s.players[s.active].field){
   const prof=support(c),entry=c.entrySerial;
   if(prof.upkeepCost)queueRulesTrigger(s,s.active,c,{text:'Pay the upkeep cost or sacrifice '+c.name+'.',effects:[{t:'payOffer',cost:prof.upkeepCost,life:0,
    reward:{effects:[]},decline:[{t:'depart',entry,zone:'graveyard'}]}]});
   if(prof.cumulativeUpkeep)queueRulesTrigger(s,s.active,c,{text:'Cumulative upkeep',effects:[{t:'cumulativeUpkeep',entry,upkeep:prof.cumulativeUpkeep}]});
   if(prof.echo&&c.echoSettledBy!==s.active&&c.enteredTurn!==s.turn){
    c.echoSettledBy=s.active;
    queueRulesTrigger(s,s.active,c,{text:'Echo '+prof.echo,effects:[{t:'payOffer',cost:prof.echo,life:0,
     reward:{effects:[]},decline:[{t:'depart',entry,zone:'graveyard'}]}]});
   }
   if(prof.fading!=null||prof.vanishing!=null&&c.counters?.time>0){
    const counter=prof.fading!=null?'fade':'time';
    queueRulesTrigger(s,s.active,c,{text:counter==='fade'?'Fading':'Vanishing',effects:[{t:'upkeepCounter',entry,counter}]});
   }
  }
  if(s.phase==='upkeep'&&s.delayedDraws?.length){const due=s.delayedDraws.filter(d=>d.turn<s.turn);s.delayedDraws=s.delayedDraws.filter(d=>d.turn>=s.turn);for(const d of due){for(let k=0;k<(d.n||1);k++)draw(s,d.p);log(s,(d.p?who(s,d.p)+' draws ':'You draw ')+((d.n||1)>1?d.n+' cards':'a card')+' (delayed).');}}
  for(const c of s.players[s.active].field.slice())for(const r of support(c).conditional||[])if(r.phase===s.phase&&meetsCondition(s,s.active,c,r.cond))queueRulesTrigger(s,s.active,c,r);
  if(s.phase==='end'&&s.encoreEnd?.length){
   const due=s.encoreEnd.filter(e=>e.turn===s.turn);
   s.encoreEnd=s.encoreEnd.filter(e=>e.turn>s.turn);
   for(const {p,source,tokens} of due)if(!s.players[p].eliminated)
    queueRulesTrigger(s,p,source,{target:null,effects:[{t:'encoreEnd',tokens}],text:'Encore — sacrifice the tokens.'});
  }
  if(s.phase==='end')s.players.forEach((x,p)=>{for(const c of x.field)if(c.copyExpires?.turn===s.turn){
   const zone=c.copyExpires.zone;delete c.copyExpires;
   queueRulesTrigger(s,p,c,{target:null,effects:[{t:'expireToken',zone}],text:'Remove the token at the beginning of the end step.'});
  }});
  if(s.phase==='end')for(const [p,x] of s.players.entries())for(const c of x.field){
   if(support(c).kickEnd&&!c.wasKicked)
    queueRulesTrigger(s,p,c,{text:'Sacrifice this permanent if it was not kicked.',effects:[{t:'depart',zone:'graveyard',entry:c.entrySerial}]});
   if(!c.endDeparture)continue;
   const zone=c.endDeparture;delete c.endDeparture;
   queueRulesTrigger(s,p,c,{text:zone==='exile'?'Unearth — exile this permanent.':zone==='graveyard'?'Sacrifice this permanent.':'Dash — return this permanent to hand.',
    effects:[{t:'depart',zone,entry:c.entrySerial}]});
  }
  if(s.phase==='end')s.players.forEach((x,p)=>{for(const c of x.field)if(c.warpPending){
   const card=abilityCard(s,p,c,{target:null,effects:[{t:'warpExile',serial:c.warpPending}]},'Exile this permanent (warp).');
   s.stack.push({card,controller:p,target:null,ability:true});log(s,c.name+'’s warp ability triggers.');
  }});
  if(s.phase==='end')for(const x of s.players)for(const c of x.field.slice())if(c.sacAtEnd===s.turn){sacrificePermanent(s,c);log(s,c.name+' is sacrificed at the end step.');}
  s.players.forEach((x,i)=>{if(x.eliminated)return;for(const c of x.field.slice()){if(s.phase==='upkeep'&&i!==s.active&&support(c).oppUpkeep&&!s.pending){log(s,c.name+' triggers.');apply(s,i,c,support(c).oppUpkeep,null,s.active);}const aT=i===s.active&&support(c).atT?.[s.phase];if(aT&&isOn(s,c))trigger(s,i,c,aT);}});
  s.players.forEach((x,i)=>{for(const c of x.field.slice()){const at=support(c).at;if(!at)continue;const fx=i===s.active?[...(at[s.phase]||[]),...(s.phase==='end'?at['end-any']||[]:[])]:s.phase==='end'?at['end-any']||[]:[];
   if(fx.length&&!s.pending&&isOn(s,c)){log(s,c.name+' triggers.');apply(s,i,c,fx,null);}}});check(s);}
 function advance(s){
  const keepsCombatMana=['begin-combat','attack-priority','block-priority','first-strike-priority'].includes(s.phase);
  for(const x of s.players)if(x.pool?.length)x.pool=keepsCombatMana?x.pool.filter(u=>u.combat):[];
  const p=s.players[s.active];
  if(s.phase==='main1')s.phase='begin-combat';
  else if(s.phase==='begin-combat'){s.phase='attack';s.attackers=[];s.blocks={};s.combatNo={turn:s.turn,n:(s.combatNo?.turn===s.turn?s.combatNo.n:0)+1};}
  else if(s.phase==='attack-priority'){s.phase='block';const ds=new Set(s.attackers.map(id=>s.defOf?.[id]??nextPlayer(s,s.active)));s.blockQueue=[];for(let i=1;i<s.players.length;i++){const j=(s.active+i)%s.players.length;if(ds.has(j)&&!s.players[j].eliminated)s.blockQueue.push(j);}if(!s.blockQueue.length){s.phase='block-priority';}}
  else if(s.phase==='block-priority'){
   const fighters=[...s.attackers,...Object.values(s.blocks).flat()].map(id=>onField(s,id)).filter(Boolean);
   s.firstStrikers=fighters.filter(c=>has(c,'first strike')||has(c,'double strike')).map(c=>c.id);
   if(s.firstStrikers.length){s.phase='first-strike-priority';combatDamage(s,true);log(s,'First-strike damage.');}
   else{combatDamage(s,false);s.phase='end-combat';log(s,'Combat damage dealt.');}
  }else if(s.phase==='first-strike-priority'){
   combatDamage(s,false);s.phase='end-combat';log(s,'Combat damage dealt.');
  }else if(s.phase==='end-combat'){delete s.firstStrikers;if(s.extraCombat?.turn===s.turn&&s.extraCombat.n>0){s.extraCombat.n--;s.phase='begin-combat';log(s,'Additional combat phase.');}else s.phase='main2';statics(s);}
  else if(s.phase==='main2')s.phase='end';
  else if(s.phase==='end'||s.phase==='cleanup-priority'){
   if(p.hand.length>7&&!p.noHandLimit&&!p.field.some(c=>has(c,'no-max-hand'))){s.phase='discard';return;}
   nextTurn(s);return;
  }else if(s.phase==='upkeep'){
   const skip=p.field.some(c=>has(c,'skip-draw'))||s.players.some((x,seat)=>!x.eliminated&&
    hooksOf(x,'skipDraw').some(({h})=>!h.opponents||seat!==s.active));
   if(skip){log(s,who(s,s.active)+' skips the draw step.');beginFirstMain(s);}
   else{draw(s,s.active);s.phase='draw';}
  }
  else if(s.phase==='draw')beginFirstMain(s);
  s.priority=s.active;s.passes=0;phaseTriggers(s);flushTapTriggers(s);
 }
 function beginFirstMain(s){
  s.phase='main1';
  for(const c of s.players[s.active].field.slice())if(support(c).saga&&!s.pending)lore(s,s.active,c);
  check(s);
 }
 function closeTurnEffects(s){delete s.lastFieldStats;for(const p of s.players)delete p.temporaryEvents;for(const p of s.players)for(const c of [...p.field,...(p.phased||[])]){c.crewed=false;if(c.animation?.revert)c.animation=c.animation.revert;else if(c.animation?.untilEnd||!c.animation?.persistent)delete c.animation;c.fresh=false;c.damage=0;c.boost=0;c.tboost=0;c.tempKw=[];delete c.tempLost;if(c.colorChanges)c.colorChanges=c.colorChanges.filter(change=>!change.temporary);delete c.switched;delete c.turnBase;delete c.tempSubtypes;delete c.backupGrants;delete c.trackDeath;delete c.controlUntil;c.deathtouched=false;c.exileIfDies=false;}reconcileControl(s);}
 function untapDuringOpponentTurn(s){
  for(const [seat,x] of s.players.entries()){
   if(seat===s.active||x.eliminated)continue;
   const buffs=x.field.map(c=>[c,support(c).untapOthers]).filter(([,type])=>type);
   for(const c of x.field)if(buffs.some(([source,type])=>type==='self'?source===c:
    type==='green and/or blue creature'?isCreature(c)&&colorsOf(c).some(color=>color==='G'||color==='U'):permIs(c,[type])))untapPermanent(s,c);
  }
 }
 function untapLimits(s,seat){
  const limits={any:Infinity,lands:Infinity};
  for(const [p,x] of s.players.entries())if(!x.eliminated)for(const {f,h} of hooksOf(x,'untapLimit'))
   if(appliesToSeat(h.scope,p,seat)&&(!h.untapped||!f.tapped)){
    const key=h.lands?'lands':'any';limits[key]=Math.min(limits[key],h.n);
   }
  return limits;
 }
 const canUntapAtStep=(s,c)=>c.tapped&&!c.frozen&&!has(c,'no-untap')&&!untapLocked(s,c,true);
 function validUntapSelection(s,player,limits,keep){
  const eligible=player.field.filter(c=>canUntapAtStep(s,c)),untapping=eligible.filter(c=>!keep.has(c.id)),
   landCount=untapping.filter(isLand).length;
  if((limits.any!=null&&untapping.length>limits.any)||(limits.lands!=null&&landCount>limits.lands))return false;
  const more=limits.any==null||untapping.length<limits.any;
  return !more||!eligible.some(c=>keep.has(c.id)&&!has(c,'optional-untap')&&(!isLand(c)||limits.lands==null||landCount<limits.lands));
 }
 function nextTurn(s){const previous=s.players[s.active];if(previous.tempCastTriggers)previous.tempCastTriggers=previous.tempCastTriggers.filter(t=>t.through>(previous.turnsTaken||0));closeTurnEffects(s);
  for(const x of s.players){delete x.nextSpellCopies;delete x.nextSpellDiscounts;}
  const queue=s.extraTurns||[];
  while(queue.length&&s.players[queue[0].seat].eliminated)queue.shift();
  const extra=queue.shift(),regular=s.turnResumeFrom??s.active;
  if(extra){s.turnResumeFrom=regular;s.active=extra.seat;}
  else{delete s.turnResumeFrom;s.active=nextPlayer(s,regular);}
  s.diedThisTurn=false;s.turn++;s.lastTurnSpells=s.spellsThisTurn||0;s.lastActiveSpells=s.activeSpellsThisTurn||0;
  s.spellsThisTurn=0;s.activeSpellsThisTurn=0;s.priority=s.active;s.passes=0;
  const phased=extra?.skipUntap?{arrivals:[],departures:[]}:phaseAtUntap(s),seat=s.active,x=s.players[seat];
  x.turnsTaken=(x.turnsTaken||0)+1;
  const expired=[seat];
  if(!extra)for(let gone=(regular+1)%s.players.length;gone!==seat;gone=(gone+1)%s.players.length)expired.push(gone);
  for(const player of s.players)for(const card of [...player.field,...(player.phased||[])])for(const ending of expired){
   if(ending!==seat||card.cantBlockUntil?.[ending]<=x.turnsTaken){if(card.cantBlockUntil)delete card.cantBlockUntil[ending];}
   if(ending!==seat||card.goaded?.[ending]<=x.turnsTaken){if(card.goaded)delete card.goaded[ending];}
  }
  x.landPlayed=false;x.landPlays=0;x.extraLand=0;
  const phasing={departures:phased.departures,arrivals:phased.arrivals.map(({c})=>c.id)};
  const eligible=extra?.skipUntap?[]:x.field.filter(c=>canUntapAtStep(s,c)),limits=untapLimits(s,seat);
  const restrictAll=eligible.length>limits.any,restrictLands=eligible.filter(isLand).length>limits.lands;
  const candidates=eligible.filter(c=>restrictAll||restrictLands&&isLand(c)||has(c,'optional-untap'));
  const restricted=restrictAll||restrictLands;
  s.phase='upkeep';s.attackers=[];s.blocks={};
  if(candidates.length&&!(s.mode==='bot'&&seat===1)){
   s.pending={kind:'look',mode:'untapOptional',controller:seat,name:'Choose permanents to leave tapped',
    n:candidates.length,ids:candidates.map(c=>c.id),choices:candidates.map(c=>({id:c.id,label:c.name})),phasing,
    ...(restricted?{limits:{any:Number.isFinite(limits.any)?limits.any:null,lands:Number.isFinite(limits.lands)?limits.lands:null},
     text:[restrictAll?'Untap up to '+limits.any+' permanents.':null,restrictLands?'Untap up to '+limits.lands+' lands.':null].filter(Boolean).join(' ')}:{})};
   return;
  }
  let slots=limits.any,lands=limits.lands;
  const keep=new Set();
  for(const c of eligible.slice().sort((a,b)=>Number(isLand(b))-Number(isLand(a)))){
   if(slots<=0||isLand(c)&&lands<=0){keep.add(c.id);continue;}
   slots--;if(isLand(c))lands--;
  }
  finishUntap(s,seat,phasing,!!extra?.skipUntap,keep);
 }
 function finishUntap(s,seat,phasing,skip,keepTapped){
  for(const c of s.players[seat].field){
   if(!skip){
    if(c.frozen)c.frozen=false;
    else if(!keepTapped.has(c.id)&&!has(c,'no-untap'))untapPermanent(s,c,true);
   }
   c.sick=false;
  }
  if(!skip)untapDuringOpponentTurn(s);
  log(s,'Turn '+s.turn+': '+(seat?(s.players.length>2?'Seat '+(seat+1):'opponent'):'you')+
   (skip?' skips their untap step.':' untaps.')+' Upkeep priority.');
  dayNight(s);
  for(const {c,p,r} of phasing.departures)queueRulesTrigger(s,p,c,r);
  for(const id of phasing.arrivals){
   const c=onField(s,id),p=c?s.players.findIndex(x=>x.field.includes(c)):-1,r=c&&support(c).onPhaseIn;
   if(p>=0&&r)queueRulesTrigger(s,p,c,r);
  }
  phaseTriggers(s);
 }
 // DAY AND NIGHT: night falls after a turn whose player cast no spells; day returns after one with two or more.
 // Daybound cards show their night face at night. Older werewolves count every player's spells last turn.
 function flip(s,c,to,triggered=true){
  if(c.layout!=='transform'||!c.card_faces||(c.face||0)===to)return;
  const from=c.card_faces[c.face||0].name;c.face=to;
  log(s,from+' transforms into '+c.card_faces[to].name+'.');
  if(triggered){
   const seat=s.players.findIndex(x=>x.field.includes(c)),r=support(c).onTransform;
   if(seat>=0&&r)queueRulesTrigger(s,seat,c,r);
  }
 }
 function setDay(s,v){if(s.day===v)return;s.day=v;log(s,'It becomes '+v+'.');for(const x of s.players)for(const c of x.field){if(v==='night'&&has(c,'daybound'))flip(s,c,1);else if(v==='day'&&has(c,'nightbound'))flip(s,c,0);}}
 function dayNight(s){if(s.day==='day'&&!s.lastActiveSpells)setDay(s,'night');else if(s.day==='night'&&s.lastActiveSpells>=2)setDay(s,'day');
  for(const x of s.players)for(const c of x.field.slice()){const w=support(c).wolf;if(w==='night'&&!s.lastTurnSpells||w==='day'&&s.lastTurnSpells>=2)flip(s,c,w==='night'?1:0);}}
 // CYCLING: pay, discard it, draw a card (any time you have priority).
 function cycle(s,p,id,selected=null){busy(s);const x=s.players[p],c=x.hand.find(c=>c.id===id),cost=c&&support(c).cycling;if(!c||!cost)throw Error('That card can’t be cycled.');if(s.result||s.priority!==p||['opening','attack','block','discard'].includes(s.phase))throw Error('You do not have priority.');
  const pay=payment(x,cost,selected);
  if(!pay)throw Error('Not enough untapped lands to cycle ('+cost+').');
  const profile=support(c),lc=profile.landcycling,trigger=profile.cycleReaction;
  spend(s,x,pay);log(s,(p?who(s,p)+' cycles ':'You cycle ')+c.name+'.');s.passes=0;
  const search={t:'search',n:1,to:'hand',type:lc==='basic'?null:lc};
  const watching=s.players.flatMap((player,seat)=>player.eliminated?[]:hooksOf(player,'cycleEvent')
   .filter(({h})=>!(h.scope==='own'&&seat!==p||h.scope==='opp'&&seat===p)).map(({f,h})=>({seat,f,r:h.r})));
  if(trigger||watching.length){
   queueRulesTrigger(s,p,c,{text:'Cycling',effects:[lc?search:{t:'draw',n:1}]});
   doDiscard(s,p,[c.id]);flushTapTriggers(s);
   if(trigger)queueRulesTrigger(s,p,c,trigger);
   for(const {seat,f,r} of watching)queueRulesTrigger(s,seat,f,{...r,thatPlayer:p});
   return;
  }
  doDiscard(s,p,[c.id]);flushTapTriggers(s);
  if(lc){searchStep(s,p,search,c,[],null);return;}draw(s,p);
 }
 // ACTIVATED ABILITIES ("{1}{G}: …", "{T}: …"): pay, then the ability goes on the stack like a spell.
 function stationChoices(s,p,site){
  const x=s.players[p];
  if(!site||!support(site).station||!activationAllowed(site)||!x.field.includes(site)||s.result||s.pending||s.priority!==p||!sorceryTime(s,p))return [];
  return x.field.filter(c=>c!==site&&isCreature(c)&&!c.tapped);
 }
 function station(s,p,id,workerId){
  const x=s.players[p],site=x.field.find(c=>c.id===id),worker=stationChoices(s,p,site).find(c=>c.id===workerId);
  if(!worker)throw Error('Choose another untapped creature to station this permanent.');
  const effect={t:'stationCounters',worker:worker.id,workerEntry:worker.entrySerial,siteEntry:site.entrySerial,lki:pw(worker)};
  tapPermanent(s,p,worker);queueRulesTrigger(s,p,site,{target:null,text:'Station',effects:[effect]});flushTapTriggers(s);
 }
 function contributorPower(c,saddling){
  const rule=support(c),stat=rule.toughnessContributor?tg(c):pw(c);
  return Math.max(0,stat+(rule[saddling?'saddlePower':'crewPower']||0));
 }
 function contributorPick(s,p,host,need,saddling){
  if(need===undefined)return null;
  const power=c=>contributorPower(c,saddling),pool=s.players[p].field.filter(c=>c!==host&&isCreature(c)&&!c.tapped&&(saddling||!has(c,'cant-crew')));
  const greedy=list=>{
   let total=0;const ids=[];
   for(const c of list.slice().sort((a,b)=>power(b)-power(a))){if(total>=need)break;ids.push(c.id);total+=power(c);}
   return total>=need?ids:null;
  };
  const spare=greedy(pool.filter(c=>c.sick&&!has(c,'haste')));
  if(spare)return spare;
  const one=pool.filter(c=>power(c)>=need).sort((a,b)=>power(a)-power(b))[0];
  return one?[one.id]:greedy(pool);
 }
 function crewPick(s,p,v){return v.crewed?null:contributorPick(s,p,v,support(v).vehicle?.crew,false);}
 function saddlePick(s,p,c){return contributorPick(s,p,c,support(c).saddle,true);}
 function canCrew(s,p,v){return activationAllowed(v)&&!s.result&&!s.pending&&s.priority===p&&!['opening','attack','block','discard'].includes(s.phase)&&s.players[p].field.includes(v)&&!!crewPick(s,p,v);}
 function canSaddle(s,p,c){
  if(!activationAllowed(c))return false;
  return !s.result&&!s.pending&&s.priority===p&&sorceryTime(s,p)&&s.players[p].field.includes(c)&&!!saddlePick(s,p,c);
 }
 function contributors(s,p,host,ids,need,saddling){
  if(!Array.isArray(ids)||ids.length!==new Set(ids).size)throw Error('Choose each contributing creature only once.');
  const cards=ids.map(id=>s.players[p].field.find(c=>c.id===id&&c!==host&&isCreature(c)&&!c.tapped&&(saddling||!has(c,'cant-crew'))));
  if(cards.some(c=>!c)||cards.reduce((n,c)=>n+contributorPower(c,saddling),0)<need)
   throw Error('Tap untapped creatures with total power '+need+' or more.');
  return cards;
 }
 function crew(s,p,id,ids=null){
  busy(s);const v=s.players[p].field.find(c=>c.id===id);
  if(!v||!canCrew(s,p,v))throw Error('That Vehicle can’t be crewed now.');
  const cards=contributors(s,p,v,ids||crewPick(s,p,v),support(v).vehicle.crew,false);
  cards.forEach(c=>tapPermanent(s,p,c));v.crewed=true;
  if(v.attachedTo)v.attachedTo=null;
  flushTapTriggers(s);check(s);
  log(s,(p?who(s,p)+' crews ':'You crew ')+v.name+' with '+cards.map(c=>c.name).join(', ')+'.');
 }
 function saddle(s,p,id,ids=null){
  busy(s);const mount=s.players[p].field.find(c=>c.id===id);
  if(!mount||!canSaddle(s,p,mount))throw Error('That Mount can’t be saddled now.');
  const cards=contributors(s,p,mount,ids||saddlePick(s,p,mount),support(mount).saddle,true);
  cards.forEach(c=>tapPermanent(s,p,c));
  const ab=abilityCard(s,p,mount,{effects:[{t:'saddle',entry:mount.entrySerial,riders:cards.map(c=>({id:c.id,entry:c.entrySerial}))}]},'Saddle '+support(mount).saddle);
  pushTargetedAbility(s,p,ab,null);flushTapTriggers(s);
  log(s,(p?who(s,p)+' saddles ':'You saddle ')+mount.name+' with '+cards.map(c=>c.name).join(', ')+'.');
 }
 function activationCost(s,p,c,a,paidX=0){
  const printed=String(a.cost||'').replaceAll('{X}','{'+paidX+'}');
  if(a.discount)return lessGeneric(printed,a.discount.n*countOf(s,s.players[p],a.discount.count,c));
  if(a.legendaryDiscount)return lessGeneric(printed,a.legendaryDiscount*s.players[p].field.filter(f=>isCreature(f)&&/\bLegendary\b/.test(sourceTypes(f))).length);
  if(!a.powerUp)return printed;
  let discount=isCreature(c)?s.players[p].field.reduce((n,f)=>n+(f===c?0:support(f).powerUpLess||0),0):0;
  let mana=[...printed.matchAll(/\{([^}]+)\}/g)].map(m=>m[1]);
  if(c.enteredTurn===s.turn)for(const [,symbol] of costOf(c).matchAll(/\{([^}]+)\}/g)){
   if(/^\d+$/.test(symbol)){discount+=Number(symbol);continue;}
   const i=mana.indexOf(symbol);if(i>=0)mana.splice(i,1);else discount++;
  }
  return lessGeneric(mana.map(m=>'{'+m+'}').join(''),discount);
 }
 function distinctPowers(x){return new Set(x.field.filter(isCreature).map(pw)).size;}
 function manaPreview(n,color){return Array.from({length:n},(_,i)=>({id:'preview-mana-'+i,cols:[color]}));}
 function addFixedMana(s,p,source,n,color){apply(s,p,source,[{t:'addMana',units:Array.from({length:n},()=>[color])}],null);}
 function manaColorForBot(s,p,n){
  const x=s.players[p],fallback=bestColor(s,p);
  const colors=[fallback,...ANY_COLOR.filter(color=>color!==fallback)];
  return colors.find(color=>x.hand.some(c=>!isLand(c)&&support(c).kind!=='manual'&&canCastNow(s,p,c)&&modesNow(s,p,c).length&&
   payment({...x,pool:[...(x.pool||[]),...manaPreview(n,color)]},costFor(s,p,c,null))))||fallback;
 }
 function tapHelpers(x,source){return x.field.filter(c=>c!==source&&isCreature(c)&&!c.tapped);}
 function isManaAbility(a){
  const adds=e=>e.t==='addMana'||e.t==='addCount';
  return !!(a&&!('loyalty' in a)&&!a.target&&a.effects.some(adds)&&a.effects.every(e=>adds(e)||a.evidenceN&&e.t==='namedCounters'&&e.self));
 }
 function craftMaterials(x,c,craft){
  const matches=card=>craft.kind==='creature'?isCreature(card):craft.kind==='artifact'?/\bArtifact\b/.test(sourceTypes(card).split('—')[0]):
   new RegExp('\\b'+cap(craft.kind)+'\\b').test(sourceTypes(card).split('—')[1]||'');
  return [...x.graveyard.filter(matches),...x.field.filter(f=>f!==c&&matches(f))];
 }
 const activationAllowed=(c,mana=false)=>!has(c,'cant-activate')&&(mana||!has(c,'cant-activate-nonmana'));
 function canActivate(s,p,c,i){const a=support(c).abilities?.[i],x=s.players[p];if(!activationAllowed(c,isManaAbility(a)))return false;if(!isManaAbility(a)&&splitSecondOnStack(s))return false;if(!a||s.result||s.pending||s.priority!==p||['opening','attack','block','discard'].includes(s.phase)||!x[a.zone||'field'].includes(c)||a.cond&&!meetsCondition(s,p,c,a.cond))return false;if(a.timing){const phase=s.phase;
   if(a.timing.startsWith('during your turn')&&s.active!==p||a.timing.includes('before attackers')&&!['upkeep','draw','main1','begin-combat'].includes(phase)||
    a.timing.startsWith('during an opponent')&&s.active===p||a.timing==='during combat'&&!['begin-combat','attack-priority','block-priority','first-strike-priority','end-combat'].includes(phase))return false;
  }if('loyalty' in a&&(c.loyaltyTurn===s.turn||a.loyalty!==null&&(c.counters?.loyalty||0)+a.loyalty<0))return false;if(a.tap&&(c.tapped||isCreature(c)&&c.sick&&!has(c,'haste')))return false;if(a.sorcery&&!(s.active===p&&['main1','main2'].includes(s.phase)&&!s.stack.length))return false;if(a.boast&&c.attackedTurn!==s.turn||a.once&&c.onceAb?.[i]===s.turn||a.exhaust&&c.exhaustUsed?.[a.text])return false;if(a.powerUp&&(c.powerUps?.[i]||0)>=1+x.field.filter(f=>support(f).powerUpExtra).length)return false;if((a.energy||0)>(x.energy||0)||a.life&&x.life<a.life||a.discardCost&&!x.hand.length||a.removeCounters&&(c.counters?.[a.removeCounters.kind]||0)<a.removeCounters.n)return false;if(a.counterCost&&counterPaymentChoices(x,c,a.counterCost).length<a.counterCost.n)return false;
  if(a.target&&!hasTargets(s,p,{...c,source:c.id,abilityProfile:{target:a.target}}))return false;if(a.forage&&!forageFoods(s,p).length&&x.graveyard.length<3||a.selectionCost&&selectionCostCards(s,p,c,a).length<a.selectionCost.n||a.sacKind&&!sacCandidates(x,c,a).length||a.tapHelper&&!tapHelpers(x,c).length||a.evidenceN&&!evidencePlan(s,p,c,a.evidenceN)||a.craft&&craftMaterials(x,c,a.craft).length<a.craft.n)return false;return !!payment({field:x.field.filter(f=>!a.tap||f.id!==c.id),pool:x.pool},activationCost(s,p,c,a));}
 // "Sacrifice a creature:" costs (Ashnod's Altar, Viscera Seer, Goblin Bombardment...). The player picks which one;
 // left to the engine it's the least valuable: tokens first, then the cheapest.
 const SAC_KIND={creature:isCreature,artifact:c=>permIs(c,['artifact']),enchantment:c=>permIs(c,['enchantment']),permanent:()=>true,land:c=>isLand(c),token:c=>!!c.token,food:c=>/\bFood\b/.test(String(c.type_line||c.name||''))};
 function counterPaymentChoices(x,source,cost){
  const cards=cost.team?x.field.filter(card=>permIs(card,[cost.team])):[source];
  if(!cost.same)return counterChoices(cards,cost.kind,cost.n);
  return cards.flatMap(card=>{
   const options=counterChoices([card],cost.kind,cost.n);
   return options.length>=cost.n?options:[];
  });
 }
 function counterChoices(cards,key,limit){
  return cards.flatMap(card=>Object.entries(card.counters||{}).flatMap(([kind,n])=>{
   if(n<=0||key&&kind!==key)return [];
   return Array.from({length:Math.min(n,limit)},(_,i)=>({id:JSON.stringify([card.id,kind,i]),card,kind,
    label:card.name+' · '+kind+' counter'+(n>1?' '+(i+1):'')}));
  }));
 }
 function counterPreference(s,p,{card,kind}){
  const own=s.players[p].field.includes(card),good=!['-1/-1','stun','finality'].includes(kind);
  return Number(own===good);
 }
 function finishRemoveCounters(s,p,source,e,chosen,rest,target){
  for(const {card,kind} of chosen)card.counters[kind]--;
  const r=chosen.length>=Math.max(1,e.n??1)?e.reward:null;
  if(r&&e.trigger)queueRulesTrigger(s,p,source,r);
  apply(s,p,source,[...(r&&!e.trigger?r.effects:[]),...rest],target);
 }
 function selectionCostCards(s,p,c,a){
  const {zone,spec,action}=a.selectionCost;
  return s.players[p][zone].filter(card=>{
   if(zone==='field')return (!spec.other||card.id!==c.id)&&
    !(action==='tap'&&a.tap&&card.id===c.id)&&matchesPermanent(s,card,spec);
   return card.id!==c.id&&cardMatchesSpec(card,spec);
  });
 }
 function sacCandidates(x,c,a){const ok=SAC_KIND[a.sacKind.kind]||(()=>false);return x.field.filter(f=>ok(f)&&!(a.sacKind.other&&f.id===c.id)).sort((p,q)=>(q.token?1:0)-(p.token?1:0)||Number(p.cmc||0)-Number(q.cmc||0)||(isCreature(p)?pw(p):0)-(isCreature(q)?pw(q):0));}
 function attachment(s,c){const host=c.attachedTo&&onField(s,c.attachedTo);return host?{id:host.id,entry:host.entrySerial}:null;}
 function maximumActivationX(s,p,c,a){
  if(a.removeCounters?.variable)return c.counters?.[a.removeCounters.kind]||0;
  const x=s.players[p],limit=a.loyaltyX?Math.min(30,c.counters?.loyalty||0):30;
  const available={...x,field:x.field.filter(f=>!a.tap||f!==c)};
  let n=0;while(n<limit&&payment(available,activationCost(s,p,c,a,n+1)))n++;return n;
 }
 function activate(s,p,id,i,target=null,selected=null,sacId=null,paidX=null){
  busy(s);const x=s.players[p],c=x.field.find(f=>f.id===id)||x.graveyard.find(f=>f.id===id)||x.hand.find(f=>f.id===id);
  let a=c&&Number.isInteger(i)&&i>=0&&support(c).abilities?.[i];
  if(!a||!canActivate(s,p,c,i))throw Error('That ability can’t be activated now.');
  if(a.x){
   const max=maximumActivationX(s,p,c,a);
   if(paidX===null&&!(s.mode==='bot'&&p===1)){
    s.pending={kind:'look',mode:'activationX',controller:p,n:max,ids:Array.from({length:max+1},(_,n)=>String(n)),
     name:c.name+' · Choose X',activation:{id,i,target,selected,sacId}};
    return;
   }
   paidX=paidX??max;
   if(!Number.isInteger(paidX)||paidX<0||paidX>max)throw Error('Choose an affordable value for X.');
   a={...a,effects:xify(a.effects,paidX),...(a.loyaltyX?{loyalty:-paidX}:{}),
    ...(a.removeCounters?.variable?{removeCounters:{...a.removeCounters,n:paidX}}:{})};
  }
  const helper=a.tapHelper?tapHelpers(x,c).find(f=>f.id===sacId):null;
  if(a.tapHelper&&!helper)throw Error('Choose an untapped creature to help pay for that ability.');
  const ab={id:'ab-'+(s.abilitySerial=(s.abilitySerial||0)+1),name:c.name+' · ability',type_line:'Ability',oracle_text:a.text.replace(/CARDNAME/g,c.name),image_uris:c.image_uris,source:c.id,sourceOccurrence:fieldOccurrence(c.id,c.entrySerial),sourceType:sourceTypes(c),colors:colorsOf(c),owner:p,abilityProfile:{kind:'spell',instant:true,target:a.target,effects:a.effects.map(e=>e.t==='chargeDamage'?{t:'damage',n:c.counters?.charge||0}:e.t==='scavengeCounters'?{t:'counters',n:Math.max(0,support(c).cda?countOf(s,x,support(c).cda,c):base(c.power))}:['reviveToken','encore'].includes(e.t)?{...e,copy:copyValues(c)}:e.sameMV?{...e,exactMV:Number(c.cmc??manaValueOfCost(costOf(c)))}:(e.t==='attachedEffect'||e.t==='phaseOut'&&e.attached)?{...e,entry:c.entrySerial,last:attachment(s,c)}:['classLevel','levelUp','unearth','returnTransformed','outlastCounter','sacThenScry','moveSourceCounters'].includes(e.t)?{...e,entry:c.entrySerial}:e)}};
  if(Array.isArray(a.target)){
   const choices=targets(s,p,ab);
   if(target==null||s.mode==='bot'&&p===1&&!Array.isArray(target)){
    if(s.mode==='bot'&&p===1)target=pickPair(s,p,ab,a.target,true);
    else if(choices.length){
     s.pending={kind:'target',mode:'activate',controller:p,name:c.name+' · Choose a target',
      ids:choices,ability:ab,text:ab.oracle_text,picks:[],optional:a.target[0].startsWith('?'),activation:{id,i,selected,sacId,paidX}};return;
    }else target=a.target.map(()=>null);
   }
   const legal=legalTarget(s,p,ab,a.target,target);
   if(!legal||legal.some((id,i)=>!id&&(target[i]!==null||!a.target[i].startsWith('?'))))throw Error('Choose legal targets for the ability.');
  }else if(a.target&&!targets(s,p,ab).includes(target))throw Error('Choose a legal target.');
  if(a.evidenceN&&sacId==null&&!(s.mode==='bot'&&p===1)){
   s.pending={kind:'look',mode:'evidence',kindName:'activation',controller:p,name:c.name,n:a.evidenceN,optional:true,
    ids:evidenceCards(s,p,c).map(card=>card.id),activation:{id,i,target,selected,paidX}};return;
  }
  if(a.forage&&sacId==null&&!(s.mode==='bot'&&p===1)){
   const choices=forageOptions(s,p);
   s.pending={kind:'look',mode:'effectChoice',controller:p,name:c.name+' · Forage',choices,ids:choices.map(c=>c.id),
    choice:{t:'forage'},activation:{id,i,target,selected,paidX}};return;
  }
  const foragePay=a.forage?(sacId??botForage(s,p)):null;
  if(a.forage&&(Array.isArray(foragePay)?foragePay.length!==3||new Set(foragePay).size!==3||
   foragePay.some(id=>!x.graveyard.some(c=>c.id===id)):!forageFoods(s,p).some(c=>c.id===foragePay)))
   throw Error('Choose a valid Forage payment.');
  const evidence=a.evidenceN?(sacId??evidencePlan(s,p,c,a.evidenceN)):null;
  if(a.evidenceN&&!validEvidence(s,p,c,evidence,a.evidenceN))throw Error('Choose valid graveyard cards for Collect Evidence.');
  if('loyalty' in a){c.loyaltyTurn=s.turn;if(a.loyalty!==null)c.counters={...(c.counters||{}),loyalty:(c.counters?.loyalty||0)+a.loyalty};
   for(const {f,h} of hooksOf(x,'loyaltyActivated'))queueRulesTrigger(s,p,f,h.r);
   if(a.byHand){s.pending={id:c.id,name:c.name,controller:p,zone:'field',text:a.text.replace(/CARDNAME/g,c.name)};log(s,(p?who(s,p)+' activates ':'You activate ')+c.name+': apply it by hand (adjust loyalty for X), then tap Done.');return;}}
  const materials=a.craft?craftMaterials(x,c,a.craft):[];
  if(a.craft&&sacId==null&&!(s.mode==='bot'&&p===1)){
   const choices=materials.map(card=>({id:card.id,label:card.name+' · '+(x.graveyard.includes(card)?'graveyard':'battlefield')}));
   s.pending={kind:'look',mode:'craft',controller:p,name:c.name,n:a.craft.n,ids:choices.map(card=>card.id),choices,activation:{id,i,selected}};return;
  }
  const craftIds=a.craft?(sacId??materials.slice(0,a.craft.n).map(card=>card.id)):null;
  if(a.craft&&(!Array.isArray(craftIds)||new Set(craftIds).size!==a.craft.n||craftIds.length!==a.craft.n||
   craftIds.some(id=>!materials.some(card=>card.id===id))))throw Error('Choose valid materials to craft.');
  if(a.discardCost&&a.target&&sacId==null&&!(s.mode==='bot'&&p===1)){
   s.pending={kind:'look',mode:'activationDiscard',controller:p,name:c.name,n:1,optional:true,
    ids:x.hand.map(card=>card.id),activation:{id,i,target,selected,paidX}};return;
  }
  const discarded=a.discardCost?(sacId?x.hand.find(h=>h.id===sacId):s.mode==='bot'&&p===1?x.hand.find(h=>h.id===botDiscard(x,1)[0]):null):null;
  if(a.discardCost&&!discarded)throw Error('Choose a card to discard for that ability.');
  const choose=a.selectionCost,costCards=choose?selectionCostCards(s,p,c,a):[];
  if(choose&&sacId==null&&!(s.mode==='bot'&&p===1)){
   const choices=costCards.map(card=>({id:card.id,label:card.name}));
   s.pending={kind:'look',mode:'activationSelection',controller:p,name:c.name,payLabel:cap(choose.action),n:choose.n,
    ids:choices.map(card=>card.id),choices,activation:{id,i,target,selected,paidX}};
   return;
  }
  const required=choose?(sacId??costCards.slice().sort((a,b)=>
   Number(!a.token)-Number(!b.token)+Number(a.cmc||0)-Number(b.cmc||0)).slice(0,choose.n).map(card=>card.id)):[];
  if(choose&&(!Array.isArray(required)||required.length!==choose.n||new Set(required).size!==choose.n||
   required.some(id=>!costCards.some(card=>card.id===id))))throw Error('Choose eligible cards for the activation cost.');
  let counters=[];
  if(a.counterCost){
   const choices=counterPaymentChoices(x,c,a.counterCost), n=a.counterCost.n;
   if(sacId==null&&!(s.mode==='bot'&&p===1)&&choices.length>n){
    const options=choices.map(({id,label})=>({id,label}));
    s.pending={kind:'look',mode:'activationSelection',controller:p,name:c.name,payLabel:'Remove',payUnit:n===1?'counter':'counters',onePermanent:!!a.counterCost.same,n,
     ids:options.map(option=>option.id),choices:options,activation:{id,i,target,selected,paidX}};return;
   }
   const ranked=choices.slice().sort((a,b)=>counterPreference(s,p,a)-counterPreference(s,p,b));
   const available=a.counterCost.same?ranked.filter(option=>option.card===ranked[0]?.card):ranked;
   const ids=sacId??available.slice(0,n).map(option=>option.id);
   if(!Array.isArray(ids)||ids.length!==n||new Set(ids).size!==n)throw Error('Choose '+n+' distinct counters to remove.');
   counters=ids.map(id=>choices.find(option=>option.id===id));
   if(counters.some(option=>!option)||a.counterCost.same&&counters.some(option=>option.card!==counters[0].card))
    throw Error(a.counterCost.same?'Choose counters from one eligible permanent.':'Choose eligible counters for the activation cost.');
  }
  const cands=a.sacKind?sacCandidates(x,c,a):[],victim=a.sacKind?(sacId?cands.find(f=>f.id===sacId):cands.find(f=>f.id!==c.id)||cands[0]):null;if(a.sacKind&&!victim)throw Error('Nothing to sacrifice for that ability.');
  if(victim&&a.sacrificeBonus){
   const bonus=a.sacrificeBonus,kind=bonus.kind.toLowerCase();
   const earns=kind==='suspected'?victim.suspected:kind==='outlaw'?['Assassin','Mercenary','Pirate','Rogue','Warlock'].some(type=>subtype(victim,type)):
    subtype(victim,bonus.kind);
   if(earns)ab.abilityProfile.effects=[...(bonus.replace?[]:ab.abilityProfile.effects),...bonus.effects];
  }
  const pay=payment({field:x.field.filter(f=>(!a.tap||f.id!==c.id)&&(f!==victim||!sacForMana(f))&&(f.id!==foragePay||!sacForMana(f))&&!(required.includes(f.id)&&(choose.action==='tap'||sacForMana(f)))),pool:x.pool},activationCost(s,p,c,a,paidX??0),selected);if(!pay)throw Error('Not enough untapped lands for that ability.');if(a.once)c.onceAb={...(c.onceAb||{}),[i]:s.turn};if(a.exhaust)c.exhaustUsed={...(c.exhaustUsed||{}),[a.text]:true};if(a.powerUp)c.powerUps={...(c.powerUps||{}),[i]:(c.powerUps?.[i]||0)+1};spend(s,x,pay);if(a.energy)x.energy-=a.energy;if(evidence)exileEvidence(s,p,evidence);if(a.removeCounters?.n)c.counters[a.removeCounters.kind]-=a.removeCounters.n;if(a.putCounters)addCounters(s,c,a.putCounters);if(a.exileSelf){x.exile.push(...removeFromGraveyard(s,x,[c]));}if(victim){if(isCreature(victim))s.sacPow=pw(victim);sacrificePermanent(s,victim);log(s,(p?who(s,p)+' sacrifices ':'You sacrifice ')+victim.name+'.');}if(a.life){loseLife(s,x,a.life);log(s,(p?who(s,p)+' pays ':'You pay ')+a.life+' life.');}if(a.tap)tapPermanent(s,p,c);if(helper)tapPermanent(s,p,helper);if(a.sac){sacrificePermanent(s,c);log(s,c.name+' is sacrificed.');}
  for(const {card,kind} of counters)card.counters[kind]--;
  if(choose){
   if(choose.action==='discard')doDiscard(s,p,required);
   else if(choose.action==='sacrifice')sacrificeGroup(s,p,required);
   else if(choose.action==='tap')for(const id of required)tapPermanent(s,p,onField(s,id));
   else{
    const selected=new Set(required);
    x.exile.push(...removeFromGraveyard(s,x,x.graveyard.filter(card=>selected.has(card.id))));
   }
  }
  if(a.craft){
   const owner=c.owner??p;
   leaveField(s,c,'exile',true);c.craftMark=ab.id;
   for(const id of craftIds){
    const card=materials.find(f=>f.id===id),i=x.graveyard.indexOf(card);
    if(i>=0)s.players[card.owner??p].exile.push(...removeFromGraveyard(s,x,[card]));
    else leaveField(s,card,'exile',true);
   }
   const material=craftIds.length===1?materials.find(card=>card.id===craftIds[0]):null;
   const materialMV=material&&!material.token?evidenceManaValue(material):0;
   ab.abilityProfile.effects=[{t:'craftReturn',owner,mark:ab.id,materialMV}];
  }
  if(a.forage)payForage(s,p,foragePay);
  if(isManaAbility(a)){log(s,(p?who(s,p)+' activates ':'You activate ')+c.name+'.');apply(s,p,c,a.effects,null);if(evidence)evidenceTriggers(s,p);flushTapTriggers(s);if(a.removeCounters||evidence)check(s);return;}// mana abilities don't use the stack
  pushTargetedAbility(s,p,ab,a.target?target:null,true);if(evidence)evidenceTriggers(s,p);if(a.discardSelf||discarded)doDiscard(s,p,[discarded?.id||c.id]);log(s,(p?who(s,p)+' activates ':'You activate ')+c.name+'.');flushTapTriggers(s);if(a.removeCounters||a.putCounters||a.craft||'loyalty' in a)check(s);}
 const busy=s=>{if(s.pending)throw Error('Finish '+s.pending.name+' by hand first, then tap Done.');};
 // Open the by-hand tools (a card's text the engine can't apply: a trigger, an activated ability…) or finish them.
 function byHandOpen(s,p){busy(s);if(s.result||s.mode!=='bot'||s.priority!==p||s.phase==='opening')throw Error('You can apply effects by hand when you have priority.');s.pending={id:null,name:'Effect by hand',controller:p,zone:null,text:''};}
 function byHandDone(s,p){if(!s.pending)throw Error('Nothing is being resolved by hand.');if(s.pending.kind)throw Error(s.pending.kind==='look'?'Choose the cards first.':'Choose a target first.');if(p!==0&&s.mode==='bot')throw Error('Only you finish by-hand steps.');if(s.librarySearch){s.players[0].library=shuffled(s.players[0].library,()=>shuffleRandom(s));s.librarySearch=false;log(s,'You shuffle your library.');}s.pending=null;check(s);}
 function pass(s,p){busy(s);if(s.result||s.priority!==p||['opening','attack','block','discard'].includes(s.phase))throw Error('Complete the current choice first.');if(++s.passes>=s.players.filter(x=>!x.eliminated).length){if(s.stack.length)resolve(s);else advance(s);}else s.priority=nextPlayer(s,p);}
 function attackDefense(s,p,assignment){
  let defender=null,walker=null;
  if(typeof assignment==='string'&&/^player\d+$/.test(assignment))defender=Number(assignment.slice(6));
  else if(assignment){
   defender=s.players.findIndex(y=>y.field.some(c=>c.id===assignment&&isWalker(c)));
   walker=assignment;
  }
  if(defender===p||!s.players[defender]||s.players[defender].eliminated)return {defender:nextPlayer(s,p),walker:null};
  return {defender,walker};
 }
 function defenderAttackTax(s,defender,walker){
  return s.players[defender].field.reduce((n,f)=>{
   const prof=support(f),extra=prof.conditionalTax;
   return n+(prof.attackTax||0)+(!walker&&extra&&meetsCondition(s,defender,f,extra.cond)?extra.n:0);
  },0);
 }
 function attackTax(s,p,ids,at){
  return ids.reduce((total,id)=>{const {defender,walker}=attackDefense(s,p,at?.[id]);return total+defenderAttackTax(s,defender,walker);},0);
 }
 function freeAttack(s,p,card,defender){
  return defender!==p&&!s.players[defender].eliminated&&
   !defenderAttackTax(s,defender,null)&&canAttack(card,s.players[defender],s);
 }
 function goadingSeats(s,card){
  const seats=new Set();
  for(const [p,x] of s.players.entries())if((card.goaded?.[p]||0)>(x.turnsTaken||0)||
   !x.eliminated&&x.field.some(a=>a.attachedTo===card.id&&support(a).bonus?.goad))seats.add(p);
  return seats;
 }
 function attackRequirements(s,p,card){
  const encore=card.encoreAttack?.turn===s.turn?card.encoreAttack.defender:null,goad=goadingSeats(s,card);
  const base=Number(!!goad.size)+Number(has(card,'must-attack'));
  const score=(defender,walker)=>base+(walker?0:Number(defender===encore)+goad.size-Number(goad.has(defender)));
  if(!base&&encore===null)return null;
  const defenders=s.players.flatMap((_,seat)=>freeAttack(s,p,card,seat)?[seat]:[]);
  if(!defenders.length)return null;
  const best=defenders.reduce((chosen,seat)=>score(seat,false)>score(chosen,false)?seat:chosen);
  const required=score(best,false);
  return {score,required,preferred:base===required&&!goad.size?null:defenders.filter(seat=>score(seat,false)===required)};
 }
 const cannotAttackAlone=c=>has(c,'cant-alone')||!!support(c).noAttackAlone;
 function attack(s,p,ids,at={}){
  busy(s);if(s.result||s.active!==p||s.phase!=='attack')throw Error('Not your attack step.');
  const field=s.players[p].field,assignments=Object.fromEntries(ids.map(id=>[id,attackDefense(s,p,at?.[id])]));
  if(new Set(ids).size!==ids.length||ids.some(id=>!field.some(c=>c.id===id&&canAttack(c,s.players[assignments[id].defender],s))))throw Error('Invalid attacker.');
  const lone=ids.length===1&&field.find(c=>c.id===ids[0]&&cannotAttackAlone(c));
  if(lone)throw Error(lone.name+' cannot attack alone.');
  for(const c of field){
   const need=attackRequirements(s,p,c);
   if(!need?.required)continue;
   if(cannotAttackAlone(c)&&!field.some(other=>other!==c&&s.players.some((_,seat)=>freeAttack(s,p,other,seat))))continue;
   const picked=assignments[c.id], fulfilled=picked?need.score(picked.defender,picked.walker):0;
   if(fulfilled<need.required){
    const required=need.preferred?.map(seat=>who(s,seat)).join(' or ');
    throw Error(c.name+(required?' must attack '+required+' if able.':' attacks each combat if able.'));
   }
  }
  const tax=attackTax(s,p,ids,at);
  if(tax){
   const pay=payment({field:field.filter(c=>!ids.includes(c.id))},'{'+tax+'}');
   if(!pay)throw Error('Attacking costs {'+tax+'} (Propaganda-style effects).');
   spend(s,s.players[p],pay);log(s,(p?who(s,p)+' pays ':'You pay ')+'{'+tax+'} to attack.');
  }
  s.attackers=ids;s.combatDeclared=ids.length>0;s.attackAt={};s.defOf={};s.removedBlockers=[];
  const prior=s.declaredAttackers?.turn===s.turn?s.declaredAttackers.ids:[];
  s.declaredAttackers={turn:s.turn,ids:[...new Set([...prior,...ids.map(id=>id+'@'+(onField(s,id).entrySerial||0))])]};
  s.attackedPlayers=[...new Set(Object.values(assignments).filter(a=>!a.walker).map(a=>a.defender))];
  if(ids.length)temporaryEvent(s,p,'attack');
  for(const id of ids)temporaryEvent(s,p,'attacker',onField(s,id),{alone:ids.length===1,defender:assignments[id].defender});
  for(const [id,{defender,walker}] of Object.entries(assignments)){
   s.defOf[id]=defender;if(walker)s.attackAt[id]=walker;
  }
  ids.forEach(id=>{const c=s.players[p].field.find(c=>c.id===id);c.attackedTurn=s.turn;if(!has(c,'vigilance'))tapPermanent(s,p,c);
   for(const [kw,ty] of [['swampwalk','Swamp'],['islandwalk','Island'],['forestwalk','Forest'],['mountainwalk','Mountain'],['plainswalk','Plains']])if(has(c,kw)&&s.players[s.defOf[id]].field.some(f=>isLand(f)&&matchesLandSource(f,ty))){c.tempKw=[...(c.tempKw||[]),'unblockable'];log(s,c.name+' can’t be blocked ('+kw+').');}});
  if(ids.length===1){const ex=s.players[p].field.reduce((n,f)=>n+((support(f).kw||[]).filter(k=>k==='exalted').length),0);const c=s.players[p].field.find(c=>c.id===ids[0]);if(ex&&c){c.boost=(c.boost||0)+ex;log(s,c.name+' gets +'+ex+'/+'+ex+' (exalted).');}}s.phase=ids.length?'attack-priority':'end-combat';s.priority=p;s.passes=0;log(s,ids.length+' attacker(s).');if(ids.length){s.raid=s.turn;const x=s.players[p];x.attackTurn=s.turn;x.attackCount=ids.length;}
  for(const defender of s.attackedPlayers)for(const {p:seat,c,rule} of playerAuraRules(s,defender,'attack'))
   queueRulesTrigger(s,seat,c,{...rule.r,thatPlayer:defender});
  if(ids.length)for(const f of s.players[p].field)for(const {on,r} of support(f).modalHooks||[])if(on==='declare')trigger(s,p,f,r);
  if(ids.length)for(const {f,h} of hooksOf(s.players[p],'attack'))
   if(!h.cond||meetsCondition(s,p,f,h.cond))queueRulesTrigger(s,p,f,h.r);
  for(const [seat,x] of s.players.entries())if(!x.eliminated&&s.attackedPlayers.some(target=>target!==seat))
   for(const {f,h} of hooksOf(x,'opponentsAttacked'))queueRulesTrigger(s,seat,f,h.r);
  if(ids.some(id=>onField(s,id)?.suspected))for(const {f,h} of hooksOf(s.players[p],'suspectAttack'))queueRulesTrigger(s,p,f,h.r);
  const attackers=ids.map(id=>onField(s,id)).filter(Boolean);
  for(const [seat,x] of s.players.entries())if(!x.eliminated)for(const {f,h} of hooksOf(x,'attackWatch')){
   if(h.spec.owner==='own'&&seat!==p||h.spec.owner==='opp'&&seat===p)continue;
   if(h.alone&&attackers.length!==1||h.minDeclared&&attackers.length<h.minDeclared)continue;
   const found=attackers.filter(c=>(!h.self||f===c)&&(!h.spec.other||f!==c)&&matchesPermanent(s,c,h.spec)&&
    (!h.attackPlayer||!s.attackAt[c.id])&&(!h.opposes||(s.defOf[c.id]===seat&&!s.attackAt[c.id])));
   if(found.length<(h.minimum||1))continue;
   if(h.attackPlayer){
    const defenders=new Map();
    for(const c of found){const d=s.defOf[c.id];defenders.set(d,(defenders.get(d)||0)+1);}
    for(const [defender,n] of defenders)queueRulesTrigger(s,seat,f,bindEvent(h.r,null,n,defender));
   }else for(const c of h.group?found.slice(0,1):found)
    queueRulesTrigger(s,seat,f,bindEvent(h.r,h.group?null:c,h.group?found.length:1,s.defOf[c.id]));
  }
  const menaceAttack=hooksOf(s.players[p],'menaceAttack');
  const mostLife=Math.max(...s.players.filter(x=>!x.eliminated).map(x=>x.life));
  for(const id of ids){
   const c=onField(s,id);if(!c)continue;
   const keywords=[...(support(c).kw||[]),...(c.tempKw||[]),...(c.skw||[]),...(c.grantedKw||[])];
   for(const [seat,x] of s.players.entries())for(const attachment of x.field){
    if(attachment.attachedTo!==id)continue;
    const profile=support(attachment),eqAttack=profile.eqAttack;
    for(const r of profile.attachmentAttacks||[])queueRulesTrigger(s,seat,attachment,{...r,thatPlayer:s.defOf[id]});
    if(eqAttack)queueRulesTrigger(s,seat,attachment,{...eqAttack,target:'seat-creature:'+s.defOf[id]});
    const r=support(attachment).roleAttack;
    if(r&&(!r.cond||meetsCondition(s,p,c,r.cond)))queueRulesTrigger(s,p,c,r);
   }
   for(const h of support(c).hooks||[])if(h.on==='blockEvent'&&h.attacks&&(!h.r.cond||meetsCondition(s,p,c,h.r.cond))||h.on==='empowerAttack'||h.on==='blightAttack'||h.on==='evidenceActionAttack')queueRulesTrigger(s,p,c,h.r);
   for(const h of support(c).hooks||[])if(h.on==='mostLifeAttack'&&
    (h.defender?!s.attackAt[id]&&s.players[s.defOf[id]].life===mostLife:s.players[p].life===mostLife))queueRulesTrigger(s,p,c,h.r);
   for(const {on,r} of support(c).modalHooks||[])if(on==='attack')trigger(s,p,c,r);
   if(has(c,'menace'))for(const {f,h} of menaceAttack)queueRulesTrigger(s,p,f,h.r);
   if(s.attackingLifelink?.turn===s.turn)for(let i=0;i<s.attackingLifelink.count;i++)
    queueRulesTrigger(s,p,c,{text:'Attacking creature gains lifelink.',effects:[{t:'pumpOne',id,entry:c.entrySerial,p:0,q:0,kw:['lifelink']}]});
   if(has(c,'training')&&ids.some(other=>other!==id&&pw(onField(s,other))>pw(c)))
    for(const k of keywords)if(k==='training')queueRulesTrigger(s,p,c,{text:'Training',
     effects:[{t:'counters',self:true,entry:c.entrySerial,n:1}]});
   for(const keyword of ['melee','dethrone'])if(has(c,keyword)){
    if(keyword==='dethrone'&&(s.attackAt[id]||s.players[s.defOf[id]].life!==mostLife))continue;
    const n=s.attackedPlayers.length;
    const effect=keyword==='melee'?{t:'pumpOne',id,entry:c.entrySerial,p:n,q:n,kw:[]}:
     {t:'dethroneCounter',id,entry:c.entrySerial};
    for(const k of keywords)if(k===keyword)queueRulesTrigger(s,p,c,{text:keyword==='melee'?'Melee':'Dethrone',effects:[effect]});
   }
   if(c.saddledTurn===s.turn)for(const r of support(c).saddledAttack||[])queueRulesTrigger(s,p,c,r);
   for(let i=0;i<(support(c).battleCry||0);i++)queueRulesTrigger(s,p,c,{text:'Battle cry',
    effects:[{t:'pumpAll',who:'mine',attacking:true,other:true,p:1,q:0,kw:[]}]});
   for(let i=0;i<(support(c).mentor||0);i++)queueRulesTrigger(s,p,c,{text:'Mentor',target:'mentor',
    effects:[{t:'mentor',entry:c.entrySerial,lki:pw(c)}]});
   const opponents=s.players.flatMap((x,i)=>i!==p&&i!==s.defOf[id]&&!x.eliminated?[i]:[]);
   if(opponents.length&&has(c,'myriad'))for(const k of keywords.filter(k=>k==='myriad'))
    queueRulesTrigger(s,p,c,{text:'Myriad',effects:[{t:'myriad',opponents,copy:copyValues(c),entry:c.entrySerial}]});
   for(const k of keywords)
    if(/^firebending:\d+$/.test(k)&&has(c,k))queueRulesTrigger(s,p,c,{text:'Firebending',effects:[{t:'firebendingMana',n:Number(k.split(':')[1])}]});
   for(const h of support(c).hooks||[])if(h.on==='firebending')
    queueRulesTrigger(s,p,c,{text:'Firebending',effects:[{t:'firebendingMana',amount:h.amount,lastPower:pw(c)}]});
  }
  if(ids.length===1)for(const {f,h} of hooksOf(s.players[p],'subtypeAttacksAlone')){
   const attacker=onField(s,ids[0]);
   if(attacker&&h.types.some(type=>subtype(attacker,type)))queueRulesTrigger(s,p,f,h.r);
  }
  if(ids.length===1)for(const {f,h} of hooksOf(s.players[p],'attackAlone')){
   queueRulesTrigger(s,p,f,{target:null,text:h.text,effects:[{t:'pumpOne',id:ids[0],p:h.p,q:h.q,kw:h.kw}]});
  }
  for(const id of ids){const c=onField(s,id),an=c&&kwN(c,'annihilator');if(an){const d=s.defOf?.[id]??nextPlayer(s,p);log(s,c.name+': annihilator '+an+'.');apply(s,p,c,[{t:'edict',who:'that',n:an,ts:['permanent']}],null,d);}}
  for(const id of ids){const c=onField(s,id);if(c)for(const f of s.players[p].field.slice())if(support(f).kindredDraw&&f.chosenType&&subtype(c,f.chosenType)){log(s,f.name+' triggers ('+c.name+' attacks).');apply(s,p,f,support(f).kindredDraw,null);}}
  for(const id of ids){const c=onField(s,id);if(c)for(const r of support(c).conditional||[])if(r.phase==='attack'&&meetsCondition(s,p,c,r.cond,undefined,s.defOf?.[id]??s.thatPlayer))queueRulesTrigger(s,p,c,{...r,thatPlayer:s.defOf?.[id]??r.thatPlayer});}
  for(const id of ids){const c=onField(s,id),a=c&&support(c).attacks;if(a){log(s,c.name+' attack trigger.');apply(s,p,c,a,null,s.defOf[id]);}const aT=c&&support(c).attacksT;if(aT)trigger(s,p,c,{...aT,thatPlayer:s.defOf[id]});for(const r of backupTriggers(c,'attacks'))queueRulesTrigger(s,p,c,r);const mob=c&&kwN(c,'mobilize');if(mob){for(let k=0;k<mob;k++){const tk=makeToken(s,p,{name:'Warrior',p:1,q:1,kw:[],color:'red'});tk.tapped=true;tk.sacAtEnd=s.turn;s.players[p].field.push(tk);s.attackers.push(tk.id);}log(s,c.name+' mobilizes '+mob+' attacking Warrior'+(mob>1?'s':'')+'.');}}check(s);}
 // Why a block is illegal, or '' when it is fine.
 function minimumBlockers(c){return Math.max(has(c,'menace')?2:1,support(c).minBlockers||1);}
 function blockCapacity(c){return 1+(support(c).extraBlocks||0);}
 function blockProblem(b,a){if(!b||!isCreature(b))return 'Choose one of your creatures.';if(b.tapped)return b.name+' is tapped.';if(!a)return 'That creature is not attacking.';if(!canBlock(b,a))return has(b,'blocks-fliers')?b.name+' can block only creatures with flying.':has(a,'flying')&&!has(b,'flying')&&!has(b,'reach')?a.name+' has flying and requires a blocker with flying or reach.':b.name+' cannot block '+a.name+'.';return '';}
 function combatPairDamage(s,seat,source,victim,blocking){
  for(const h of support(source).hooks||[])if(h.on==='combatPairDamage'&&(blocking?h.blocks:h.blocked)){
   const actor={...copyValues(source),id:source.id,entrySerial:source.entrySerial,
    sourceType:sourceTypes(source),colors:colorsOf(source),tempKw:[...(source.tempKw||[]),...(source.skw||[]),...(source.grantedKw||[])],lostKw:source.lostKw,counters:source.counters};
   queueRulesTrigger(s,seat,source,{text:h.text,effects:[{t:'combatPairDamage',n:h.n,actor,victim:victim.id,victimEntry:victim.entrySerial}]});
  }
 }
 function block(s,p,assignments){busy(s);if(s.result||p===s.active||s.phase!=='block'||s.blockQueue?.length&&s.blockQueue[0]!==p)throw Error('Not your block step.');
  const normalized=Object.fromEntries(Object.entries(assignments).map(([a,b])=>[a,Array.isArray(b)?b:[b]]).filter(([,b])=>b.length)),ids=Object.values(normalized).flat(),attacker=id=>s.attackers.includes(id)&&(!s.defOf||(s.defOf[id]??p)===p)?s.players[s.active].field.find(c=>c.id===id):null;
  const counts=new Map();
  for(const b of ids)counts.set(b,(counts.get(b)||0)+1);
  const lone=counts.size===1&&s.players[p].field.find(c=>counts.has(c.id)&&has(c,'cant-alone'));
  if(lone)throw Error(lone.name+' cannot block alone.');
  for(const c of s.players[p].field)if(counts.get(c.id)>blockCapacity(c))throw Error(c.name+' is assigned to too many attackers.');
  for(const [a,bs] of Object.entries(normalized)){if(new Set(bs).size!==bs.length)throw Error('A blocker can only be assigned once to the same attacker.');for(const b of bs){const why=blockProblem(s.players[p].field.find(c=>c.id===b),attacker(a));if(why)throw Error('Invalid blocker. '+why);}if(bs.length>1&&has(attacker(a),'one-blocker'))throw Error(attacker(a).name+' can’t be blocked by more than one creature.');const min=minimumBlockers(attacker(a));if(bs.length<min)throw Error(attacker(a).name+(min===2&&has(attacker(a),'menace')?' has menace: block it with two or more creatures, or not at all.':' requires at least '+min+' blockers.'));}
  // "must be blocked if able": a free creature that can block it is put in front of it (2026-12-15).
  for(const id of s.attackers){const at=attacker(id);if(!at||!has(at,'must-be-blocked')||normalized[id]?.length)continue;
   const free=s.players[p].field.filter(b=>!counts.has(b.id)&&canBlock(b,at)&&!has(b,'cant-alone')).sort((x,y)=>tg(y)-tg(x))[0];
   if(free){normalized[id]=[free.id];counts.set(free.id,1);log(s,free.name+' must block '+at.name+'.');}}
  s.blocks={...(s.blockQueue?s.blocks:{}),...normalized};for(const [a,bs] of Object.entries(normalized)){const at=attacker(a);if(at&&has(at,'flanking'))for(const b of bs){const bl=s.players[p].field.find(c=>c.id===b);if(bl&&!has(bl,'flanking')){bl.boost=(bl.boost||0)-1;log(s,bl.name+' gets -1/-1 (flanking).');}}}for(const a of Object.keys(normalized)){const at=attacker(a);if(at&&kwN(at,'bushido'))at.boost=(at.boost||0)+kwN(at,'bushido'),at.tboost=at.tboost||0;}for(const bl of s.players[p].field)if(counts.has(bl.id)&&kwN(bl,'bushido'))bl.boost=(bl.boost||0)+kwN(bl,'bushido');for(const a of Object.keys(normalized)){const at=attacker(a),n=at&&support(at).afflict;if(n){loseLife(s,s.players[p],n);log(s,at.name+' afflicts: '+(p?'opponent loses ':'you lose ')+n+' life.');}}log(s,ids.length+' block(s) declared'+(s.players.length>2?' by '+(p?'Seat '+(p+1):'you'):'')+'.');if(s.blockQueue?.length)s.blockQueue.shift();if(s.blockQueue?.length)return;s.phase='block-priority';s.priority=s.active;s.passes=0;
  for(const id of s.attackers)if(!s.blocks[id]?.length){
   const c=onField(s,id);if(c)for(const h of support(c).hooks||[])if(h.on==='unblocked')
    queueRulesTrigger(s,s.active,c,{...h.r,thatPlayer:s.defOf?.[id]??p});
  }
  const declaredBlockers=new Set();
  for(const [a,bs] of Object.entries(s.blocks)){
   const at=onField(s,a),defender=s.defOf?.[a]??p;
   if(at){
    for(const {on,r} of support(at).modalHooks||[])if(on==='blocked')queueRulesTrigger(s,s.active,at,{...r,thatPlayer:defender});
    for(const n of support(at).rampage||[])queueRulesTrigger(s,s.active,at,{text:'Rampage '+n,effects:[{t:'rampage',n,entry:at.entrySerial}]});
    for(const h of support(at).hooks||[])if(h.on==='blockEvent'&&h.blocked)queueRulesTrigger(s,s.active,at,h.r);
   }
   for(const id of bs){
    const bl=onField(s,id);if(!bl)continue;
    if(at){combatPairDamage(s,defender,bl,at,true);combatPairDamage(s,s.active,at,bl,false);}
    for(const h of support(bl).hooks||[]){
     if(h.on==='blocksFlying'&&at&&has(at,'flying'))
      queueRulesTrigger(s,defender,bl,{text:h.text,effects:[{t:'pumpOne',id,entry:bl.entrySerial,p:h.p,q:h.q,kw:[]}]});
     if(h.on==='blockEvent'&&h.blocks&&!declaredBlockers.has(id)&&(!h.r.cond||meetsCondition(s,defender,bl,h.r.cond)))queueRulesTrigger(s,defender,bl,h.r);
    }
    bl.blockedTurn=s.turn;declaredBlockers.add(id);
   }
  }
 }
 function discard(s,p,id){busy(s);if(s.result||s.active!==p||s.phase!=='discard')throw Error('Not a cleanup discard.');const x=s.players[p],i=x.hand.findIndex(c=>c.id===id);if(i<0)throw Error('Card not in hand.');doDiscard(s,p,[id]);if(x.hand.length>7)return;flushTapTriggers(s);if(s.stack.length){closeTurnEffects(s);s.phase='cleanup-priority';s.priority=p;s.passes=0;}else nextTurn(s);}
 // PRACTICE OPPONENT. It sees only public information: the battlefield, the stack and its own hand.
 function threatens(item,v){if(!item||!v)return false;return fxOf(item).some(e=>e.t==='damage'&&!e.who&&!has(v,'indestructible')&&v.damage+e.n>=tg(v)||e.t==='destroy'&&!has(v,'indestructible')||e.t==='exile'||e.t==='bounce'||e.t==='phaseOut'||e.t==='pump'&&tg(v)+e.q-e.p<=0);}
 function saves(item,v,c){const fx=support(c).effects||[],kw=fx.flatMap(e=>e.kw||[]);if(kw.includes('hexproof'))return true;return fxOf(item).every(e=>e.t==='damage'?kw.includes('indestructible')||v.damage+e.n<tg(v)+fx.reduce((n,f)=>n+(f.q||0),0):e.t==='destroy'?kw.includes('indestructible'):e.t==='pump'?tg(v)+e.q-e.p+fx.reduce((n,f)=>n+(f.q||0),0)>0:!['exile','bounce','phaseOut'].includes(e.t));}
 // A target for the opponent's spell on its own turn, null for "no target needed", or false to hold the card.
 function botPlan(s,c,late){
  const prof=support(c),fx=(prof.effects||[]).map(e=>e.landCount?{...e,n:s.players[1].field.filter(isLand).length}:e),skill=s.skill,opp=s.players[0];if(prof.kind==='aura'){const b=prof.bonus,bad=b.p+b.q<0||b.kw.some(k=>/^cant-/.test(k)),pool=s.players[bad?0:1].field.filter(x=>targets(s,1,c).includes(x.id)).sort((a,b)=>pw(b)+tg(b)-pw(a)-tg(a));return pool[0]?pool[0].id:false;}
  if(['creature','permanent','manual','planeswalker'].includes(prof.kind))return null;
  if(Array.isArray(prof.target))return pickPair(s,1,c,prof.target,false)||false;
  if(fx.some(e=>e.t==='namedCounters'&&e.counters?.['+1/+1']>0)&&prof.target){
   const mine=targets(s,1,c).filter(id=>s.players[1].field.some(f=>f.id===id&&isCreature(f)));
   if(mine.length)return pickTarget(s,1,c,mine);
  }
  if(fx.some(e=>e.t==='copyPermanent')&&prof.target){const legal=targets(s,1,c);return legal.length?pickTarget(s,1,c,legal):false;}
  if(fx.some(e=>['regrow','reanimate'].includes(e.t))){const best=targets(s,1,c).map(id=>inGy(s,id)?.c).filter(Boolean).sort((a,b)=>Number(b.cmc||0)-Number(a.cmc||0))[0];return best?best.id:false;}
  if(fx.some(e=>e.t==='counter'||e.t==='graveCounterTax'||e.t==='pump'||e.t==='pumpAll'&&e.who==='mine'))return false;
  if(fx.some(e=>e.t==='damage'&&e.who==='creatures')){const n=fx.find(e=>e.who==='creatures').n,dead=x=>x.field.filter(c=>isCreature(c)&&!has(c,'indestructible')&&tg(c)-c.damage<=n).length;return dead(opp)>dead(s.players[1])?(prof.target?pickTarget(s,1,c,targets(s,1,c))||false:null):false;}
  if(!prof.target)return null;
  const ts=targets(s,1,c),foes=ts.map(id=>onField(s,id)).filter(x=>x&&opp.field.includes(x)).sort((a,b)=>pw(b)+tg(b)-pw(a)-tg(a)),dmg=fx.find(e=>e.t==='damage');
  if(dmg){const kill=foes.find(x=>!has(x,'indestructible')&&tg(x)-x.damage<=dmg.n);if(ts.includes('player0')&&opp.life<=dmg.n)return 'player0';if(kill&&skill!=='learner')return kill.id;return late&&ts.includes('player0')?'player0':skill==='learner'&&kill?kill.id:false;}
  if(fx.some(e=>['destroy','exile','bounce','libraryChoice','controlUntilEnd'].includes(e.t))){const best=foes.find(x=>!(fx.some(e=>e.t==='destroy')&&has(x,'indestructible')));return best&&(skill!=='learner'||late)?best.id:false;}
  if(ts.includes('player0'))return 'player0';
  return false;
 }
 function safeAttack(s,c){const opp=s.players[0],able=opp.field.filter(b=>isCreature(b)&&!b.tapped&&canBlock(b,c)),max=able.reduce((n,b)=>Math.max(n,pw(b)),0);
  return pw(c)>0&&(s.skill==='learner'||!able.length||able.length<minimumBlockers(c)||tg(c)>max&&!able.some(b=>has(b,'deathtouch'))||has(c,'indestructible')||opp.life<=pw(c));}
 function bot(s){
  if(s.mode!=='bot'||s.result||s.phase==='opening'||s.pending)return false;
  const p=s.players[1],opp=s.players[0],skill=s.skill;
  if(s.active===1&&s.phase==='discard'){discard(s,1,p.hand.slice().sort((a,b)=>Number(b.cmc||0)-Number(a.cmc||0))[0].id);return true;}
  if(s.active===1&&s.phase==='begin-combat'&&s.priority===1&&!s.stack.length){
   for(const land of p.field.filter(c=>isLand(c)&&!isCreature(c)&&!c.tapped&&c.enteredTurn!==s.turn)){
    const ability=support(land).abilities?.findIndex(a=>a.effects.some(e=>e.t==='animateLand'));
    if(ability>=0&&canActivate(s,1,land,ability)){activate(s,1,land.id,ability);return true;}
   }
  }
  if(s.active===1&&s.phase==='begin-combat'&&s.priority===1&&!s.stack.length){for(const v of p.field){const ids=canCrew(s,1,v)&&crewPick(s,1,v);if(ids&&!v.sick&&!v.tapped&&pw(v)>ids.reduce((n,i)=>{const c=p.field.find(x=>x.id===i);return n+(c.sick?0:pw(c));},0)){crew(s,1,v.id,ids);return true;}}}
  if(s.active===1&&s.phase==='attack'){const ids=p.field.filter(c=>canAttack(c,opp,s)&&(attackRequirements(s,1,c)?.required||safeAttack(s,c))).map(c=>c.id),at={};while(ids.length&&attackTax(s,1,ids,{})&&!payment({field:p.field.filter(c=>!ids.includes(c.id))},'{'+attackTax(s,1,ids,{})+'}'))ids.pop();
   if(ids.length===1&&cannotAttackAlone(onField(s,ids[0])))ids.pop();
   const total=ids.reduce((n,id)=>n+pw(p.field.find(c=>c.id===id)),0),walkers=opp.field.filter(isWalker).sort((a,b)=>(b.counters?.loyalty||0)-(a.counters?.loyalty||0));
   if(total<opp.life&&walkers.length){let need=walkers[0].counters?.loyalty||0;for(const id of ids){if(need<=0)break;const attackRule=attackRequirements(s,1,onField(s,id));if(attackRule&&attackRule.score(0,walkers[0].id)<attackRule.required)continue;at[id]=walkers[0].id;need-=pw(p.field.find(c=>c.id===id));}}
   attack(s,1,ids,at);return true;}
  if(s.active===0&&s.phase==='block'){
   const blocks={},free=p.field.filter(c=>isCreature(c)&&!c.tapped),used=new Map();
   for(const id of s.attackers){const a=opp.field.find(c=>c.id===id);if(!a||minimumBlockers(a)>1)continue;const i=free.findIndex(b=>canBlock(b,a)&&(skill==='learner'||tg(b)>pw(a)&&!has(a,'deathtouch')||pw(b)>=tg(a)&&!has(a,'indestructible')||has(b,'deathtouch')||p.life<=pw(a)));if(i>=0){const b=free[i],n=(used.get(b.id)||0)+1;blocks[id]=b.id;used.set(b.id,n);if(n>=blockCapacity(b))free.splice(i,1);}}
   const lone=used.size===1&&has(onField(s,used.keys().next().value),'cant-alone');
   block(s,1,lone?{}:blocks);return true;
  }
  if(s.priority!==1||['attack','block','discard'].includes(s.phase))return false;
  if(s.active===1)for(const c of p.field){if(turnUpCost(s,1,c)){turnFaceUp(s,1,c.id);return true;}}
  // Fetch lands: crack them on its own turn.
  if(s.active===1&&!s.stack.length)for(const l of p.field.filter(isLand)){const i=(support(l).abilities||[]).findIndex((a,k)=>a.effects?.[0]?.t==='search'&&!a.target&&canActivate(s,1,l,k));if(i>=0){activate(s,1,l.id,i);return true;}}
  const advs=p.hand.filter(c=>support(c).adventure).map(c=>({...c,abilityProfile:support(c).adventure,__adv:true})).filter(v=>canCastNow(s,1,v)&&payment(p,costFor(s,1,v,null)));
  const backs=p.hand.filter(c=>support(c).modal&&support(c).modal.kind!=='land').map(c=>({...c,face:1,__face:1})).filter(v=>canCastNow(s,1,v)&&payment(p,costFor(s,1,v,null)));advs.push(...backs);
  const ovs=p.hand.filter(c=>support(c).overload).map(c=>({...c,abilityProfile:{...support(c),target:null,effects:support(c).overload.effects,advCost:support(c).overload.cost,isOverload:true,overload:null},__ov:1})).filter(v=>canCastNow(s,1,v)&&payment(p,costFor(s,1,v,null))&&opp.field.filter(c=>!isLand(c)).length>=2);advs.push(...ovs);
  const dists=p.graveyard.filter(c=>c.layout==='transform'&&support(c).disturb).map(c=>({...c,face:1,__dist:1})).filter(v=>canCastNow(s,1,v)&&payment(p,support({...v,face:0}).disturb));advs.push(...dists);
  for(const c of p.graveyard)for(const grave of ['escape','retrace','jumpstart','aftermath','mayhem','harmonize','beam','flashback','granted-flashback','native']){
   const view=graveCasting(s,1,c,grave),opts={grave};
   if(!view||isLand(view)||!canCastNow(s,1,view,opts))continue;
   const extra=extraChoices(s,1,view,opts),minimum=grave==='escape'?support(view).escape.n:1;
   if(!extra||extra.length>=minimum)advs.push({...view,__grave:grave});
  }
  const playableTop=topPermission(s,1,p.library[0])?[p.library[0]]:[];
  const castable=[...p.hand,...playableTop,...allExile(s).filter(c=>exileCastable(s,c,1)||c.airbent&&ownsExiled(s,1,c)),...(p.commandZone||[])].filter(c=>{const k=support(c);return k.kind!=='land'&&!(k.effects?.length&&k.effects.every(e=>e.t==='addMana'))&&!(k.kind==='manual'&&(['land','instant','sorcery'].includes(k.as)||!simpleCost(c)))&&canCastNow(s,1,c,{behold:beholdChoices(s,1,c)[0]?.id})&&
   (payment(p,costFor(s,1,c,null,{behold:beholdChoices(s,1,c)[0]?.id}))||k.warp&&p.hand.includes(c)&&payment(p,costFor(s,1,c,null,{warp:true}))||
    ALT_MANA.some(alt=>canAlt(s,1,c,alt)&&payment(p,costFor(s,1,c,null,{alt})))||
    (k.bargainDiscount&&(k.evidenceN?evidencePlan(s,1,c,k.evidenceN):bargainChoices(s,1).length)||k.blightFee&&kickerChoices(s,1,c).length)&&payment(p,costFor(s,1,c,null,{kicked:true})));});
  // Responses: counter a removal spell or a big spell; Practiced also saves its creature with a pump.
  const top=s.stack.at(-1);
  if(top&&!top.ability&&top.controller===1&&!support(top.card).noSpellCopy){
   const original=fxOf(top);
   if(original.some(e=>['draw','damage','tokens','artifactTokens','regrow','reanimate','destroy','exile'].includes(e.t))){
    for(const c of castable){
     const prof=support(c);
     if(prof.modes||!prof.effects?.some(e=>e.t==='copyTargetSpell'&&!e.bounce)||!targets(s,1,c).includes(top.card.id))continue;
     if(payment(p,costFor(s,1,c,top.card.id))){cast(s,1,c.id,top.card.id);return true;}
    }
    for(const source of [...p.field,...p.graveyard])for(const [i,a] of (support(source).abilities||[]).entries()){
     if(!a.effects.some(e=>e.t==='copyTargetSpell'&&!e.bounce)||!canActivate(s,1,source,i))continue;
     const view={...source,source:source.id,abilityProfile:{target:a.target}};
     if(targets(s,1,view).includes(top.card.id)){activate(s,1,source.id,i,top.card.id);return true;}
    }
   }
  }
  if(top&&top.controller===0&&skill!=='learner'){
   const victim=top.target&&p.field.find(c=>c.id===top.target),danger=threatens(top,victim);
   const incoming=fxOf(top).filter(e=>e.t==='damage'&&!e.who).reduce((n,e)=>n+(e.n||0),0);
   if(danger||top.target==='player1'&&incoming>=p.life){
    const alternatives=redirectChoices(s,top);
    if(alternatives.some(id=>id==='player0'||opp.field.some(c=>c.id===id))){
     for(const c of castable)for(const mode of modesNow(s,1,c)){
      const fx=fxOf({card:c,mode});
      if(!fx.some(e=>e.t==='redirectSingle'||e.t==='redirectMany')||!targets(s,1,c,mode).includes(top.card.id))continue;
      if(payment(p,costFor(s,1,c,top.card.id,{mode}))){cast(s,1,c.id,top.card.id,null,{mode});return true;}
     }
    }
   }
   if(incoming&&(danger||top.target==='player1'&&p.life<=incoming)){
    const prevents=e=>e.t==='preventDamage'&&(e.n===null||e.n>=incoming);
    const protects=(effect,source)=>effect.who==='target'||effect.who==='source'&&source===victim||effect.who==='you'&&top.target==='player1';
    for(const c of castable){
     const prof=support(c);
     if(prof.modes||!prof.effects?.some(e=>prevents(e)&&protects(e,c)))continue;
     const target=prof.target?top.target:null;
     if((!target||targets(s,1,c).includes(target))&&payment(p,costFor(s,1,c,target))){cast(s,1,c.id,target);return true;}
    }
    for(const c of p.field)for(const [i,a] of (support(c).abilities||[]).entries()){
     if(!a.effects.some(e=>prevents(e)&&protects(e,c))||!canActivate(s,1,c,i))continue;
     const target=a.target?top.target:null;
     if(!target||targets(s,1,{source:c.id,abilityProfile:a}).includes(target)){activate(s,1,c.id,i,target);return true;}
    }
   }
   if(!top.ability&&(danger||Number(top.card.cmc||0)>=(skill==='practiced'?3:4))){
    for(const c of castable){const prof=support(c),behold=beholdChoices(s,1,c)[0]?.id;
     for(const kicked of prof.kicker?[false,true]:[false]){
      if(kicked&&(['bargain','sacrifice'].includes(prof.optCost)&&!kickerChoices(s,1,c).some(f=>!sacForMana(f))||prof.optCost==='teamwork'&&!teamworkPlan(s,1,c)))continue;
      if(!fxOf({card:c,kicked,beheld:!!behold}).some(e=>e.t==='libraryChoice'||!uncounterable(s,top)&&(e.t==='counter'||e.t==='graveCounterTax'&&!payment(opp,'{'+(p.graveyard.length*e.n)+'}')))||!targets(s,1,c,null,kicked).includes(top.card.id))continue;
      for(const alt of [undefined,'pitch','flexPay']){
       if(alt&&!canAlt(s,1,c,alt))continue;
       const options=alt?extraChoices(s,1,c,{alt}):null,n=alt==='flexPay'?prof.flexPay?.n:0;
       const opts={kicked,alt,behold,extra:n>1?options?.slice(0,n):options?.[0]};
       if(payment(p,costFor(s,1,c,top.card.id,opts))){cast(s,1,c.id,top.card.id,null,opts);return true;}
      }
     }
    }
   }
   const save=skill==='practiced'&&danger&&!has(top.card,'uncounterable')&&castable.find(c=>(support(c).effects||[]).some(e=>e.t==='pump')&&targets(s,1,c).includes(victim.id)&&saves(top,victim,c));
   if(save){cast(s,1,save.id,victim.id);return true;}
  }
  if(!top&&s.active===1&&s.phase==='main1'&&s.priority===1){
   const mount=p.field.find(c=>c.saddledTurn!==s.turn&&support(c).saddledAttack&&canAttack(c,opp,s)&&canSaddle(s,1,c));
   if(mount){saddle(s,1,mount.id);return true;}
  }
  if(!top&&s.active===1&&['block-priority','first-strike-priority'].includes(s.phase)){
   for(const c of [...p.commandZone,...p.hand]){
    const attacker=ninjutsuChoices(s,1,c).sort((a,b)=>pw(a)-pw(b))[0];
    if(attacker&&(c.isCommander||pw(c)>=pw(attacker)||support(c).combatHit)){ninjutsu(s,1,c.id,attacker.id);return true;}
   }
  }
  if(!top&&s.active===1&&s.phase==='block-priority'){
   const attackers=sneakAttackers(s,1).sort((a,b)=>pw(a)-pw(b)||Number(a.cmc||0)-Number(b.cmc||0));
   for(const c of p.hand){
    const prof=support(c),attacker=attackers[0];
    if(!attacker||!prof.sneak||prof.kind==='manual')continue;
    if(isCreature(c)&&pw(c)<=pw(attacker)&&!prof.etb?.length&&!prof.etbT)continue;
    if(!isCreature(c)&&pw(attacker)>1)continue;
    const modes=prof.modes?modesNow(s,1,c).map(i=>prof.pick?.[1]>1?[i]:i):[null];
    for(const mode of modes){
     if(prof.modes&&!modesOk(prof,mode))continue;
     const target=targetKind(c,mode),effects=fxOf({card:c,mode});
     const view={...c,abilityProfile:{...prof,modes:null,target,effects}};
     const plan=botPlan(s,view,true),sneak=attacker.id;
     if(plan!==false&&payment(p,costFor(s,1,c,plan,{mode,sneak}))){cast(s,1,c.id,plan,null,{mode,sneak});return true;}
    }
   }
  }
  if(!top&&s.active!==1&&s.phase==='attack-priority')for(const c of castable){
   if(!support(c).defenseTiming)continue;
   const target=botPlan(s,c,true);
   if(target!==false&&payment(p,costFor(s,1,c,target))){cast(s,1,c.id,target);return true;}
  }
  if(!top&&s.active===1&&s.phase==='block-priority')for(const c of p.hand){
   const abilities=support(c).abilities||[],i=abilities.findIndex(a=>a.bloodrush&&a.target==='creature-attacking');
   if(i<0||!canActivate(s,1,c,i))continue;
   const a=abilities[i],pump=a.effects.find(e=>e.t==='pump');if(!pump)continue;
   const legal=targets(s,1,{...c,source:c.id,abilityProfile:{target:a.target}});
   const attacker=p.field.find(f=>legal.includes(f.id)&&(s.blocks[f.id]?.some(id=>{
    const b=onField(s,id);
    return b&&pw(f)<tg(b)-b.damage&&pw(f)+pump.p>=tg(b)-b.damage;
   })||!s.blocks[f.id]&&pw(f)<opp.life&&pw(f)+pump.p>=opp.life));
   if(attacker){activate(s,1,c.id,i,attacker.id);return true;}
  }
  if(!top&&s.active!==1&&s.phase==='block-priority')for(const c of castable){
   const prof=support(c),effect=prof.effects?.find(e=>e.t==='forceBlocked');
   if(!effect)continue;
   const legal=effect.all?null:targets(s,1,c);
   const threatened=s.attackers.map(id=>onField(s,id)).filter(a=>a&&s.defOf?.[a.id]===1&&!s.blocks[a.id]&&!has(a,'trample')&&pw(a)>0&&(!legal||legal.includes(a.id)));
   const attacker=threatened.sort((a,b)=>pw(b)-pw(a))[0];
   const target=effect.all?null:attacker?.id;
   if(attacker&&payment(p,costFor(s,1,c,target))){cast(s,1,c.id,target);return true;}
  }
  if(!top&&['attack-priority','block-priority'].includes(s.phase))for(const c of castable){
   const prof=support(c);if(!prof.instant)continue;
   if(prof.target==='creature-combat'){
    for(const kicked of prof.optCost==='bargain'&&bargainChoices(s,1).some(f=>f.token)?[true,false]:[false]){
     const view={...c,abilityProfile:{...prof,target:targetKind(c,null,kicked),effects:fxOf({card:c,kicked})}};
     const target=botPlan(s,view,true);
     if(target&&payment(p,costFor(s,1,c,target,{kicked}))){cast(s,1,c.id,target,null,{kicked});return true;}
    }
   }
   if(s.active===1&&s.phase==='block-priority'&&!prof.target&&prof.effects?.some(e=>e.t==='pumpAll'&&e.who==='mine'&&e.p>0)&&p.field.some(f=>s.attackers.includes(f.id))){
    const legal=targets(s,1,c,null,true),target=p.field.find(f=>s.attackers.includes(f.id)&&s.blocks[f.id]?.length&&legal.includes(f.id)&&!has(f,'first strike'))?.id;
    const kicked=!!target&&!!prof.kicked?.some(e=>e.kw?.includes('first strike'));
    if(payment(p,costFor(s,1,c,kicked?target:null,{kicked}))){cast(s,1,c.id,kicked?target:null,null,{kicked});return true;}
   }
  }
  if(s.active===1&&['main1','main2'].includes(s.phase)&&!s.stack.length){
   const lands=[...p.hand.filter(isLand),...playableTop.filter(isLand),...exileLands(s,1),...p.graveyard.filter(c=>isLand(c)&&c.layout!=='modal_dfc'&&(p.field.some(f=>has(f,'gy-lands'))||graveCasting(s,1,c,'mayhem')))],l=lands.find(c=>!support(c).tapped)||lands[0];if(l&&landPlaysRemaining(p)>0){land(s,1,l.id);return true;}
   const mland=p.hand.find(c=>support(c).modal?.kind==='land');if(mland&&landPlaysRemaining(p)>0){land(s,1,mland.id,{face:1});return true;}
   const foretold=p.hand.find(c=>canForetell(s,1,c)&&!payment(p,costFor(s,1,c,null)));
   if(foretold){foretell(s,1,foretold.id);return true;}
   const waiting=p.hand.find(c=>canSuspend(s,1,c)&&(!costOf(c)||!payment(p,costFor(s,1,c,null))));
   if(waiting){suspend(s,1,waiting.id);return true;}
   for(const c of castable){
    if(!canAlt(s,1,c,'awaken'))continue;
    const base=botPlan(s,c,true);if(base===false)continue;
    const view=awakenView(c),picks=[].concat(base||[]),opts={alt:'awaken'};
    const land=targets(s,1,view,null,false,picks)[0];
    const target=picks.length?[...picks,land]:land;
    if(land&&payment(p,costFor(s,1,c,target,opts))){cast(s,1,c.id,target,null,opts);return true;}
   }
   const fuses=p.hand.map(fusedView).filter(c=>c&&canCastNow(s,1,c)&&payment(p,costFor(s,1,c,null))).map(c=>({...c,__fuse:true}));
   const order=[...castable,...advs,...fuses].sort((a,b)=>{const ca=support(a).kind==='creature',cb=support(b).kind==='creature';if(ca!==cb)return ca?1:-1;return skill==='learner'?Number(a.cmc)-Number(b.cmc):Number(b.cmc)-Number(a.cmc);});
   for(const w of p.field.filter(isWalker)){const abs=(support(w).abilities||[]).map((a,i)=>({a,i})).filter(({a,i})=>!a.byHand&&canActivate(s,1,w,i)).sort((x,y)=>y.a.loyalty-x.a.loyalty);
    for(const {a,i} of abs){const view={abilityProfile:{kind:'spell',target:a.target,effects:a.effects}};if(!a.target){activate(s,1,w.id,i);return true;}const ts=targets(s,1,view),t=ts.length&&pickTarget(s,1,view,ts);if(t){activate(s,1,w.id,i,t);return true;}}}
   for(const g of p.field){const i=(support(g).abilities||[]).findIndex(a=>a.effects[0]?.t==='attach'),ab=i>=0?support(g).abilities[i]:null,ok=ab?.target?targets(s,1,{id:'view',source:g.id,abilityProfile:{kind:'spell',target:ab.target,effects:ab.effects}}):null,best=p.field.filter(x=>isCreature(x)&&(!ok||ok.includes(x.id))).sort((a,b)=>pw(b)+tg(b)-pw(a)-tg(a))[0];if(i>=0&&!g.attachedTo&&best&&canActivate(s,1,g,i)){activate(s,1,g.id,i,best.id);return true;}}
   for(const g of p.field){const pr=support(g).prepare;if(!g.prepared||!pr)continue;const view={id:g.id+'-pv',name:pr.advName,type_line:g.card_faces?.[1]?.type_line||'',mana_cost:pr.advCost,abilityProfile:pr};if(!canCastNow(s,1,view))continue;const plan=botPlan(s,view,true);if(plan===false||!payment(p,costFor(s,1,view,plan)))continue;cast(s,1,g.id,plan,null,{prepared:true});return true;}
   for(const late of [false,true])for(const c of order){const prof=support(c);
    // Modal: the first mode with a plan. Kicker: kicked when there's mana for it.
    const combos=!prof.modes?[null]:prof.teamworkModes||prof.blightModes?[0,1,[0,1]]:prof.repeat?repeatModes(s,1,c,prof):(prof.pick||[1,1])[0]===2?prof.modes.flatMap((a,i)=>prof.modes.map((b,j)=>j>i?[i,j]:null)).filter(x=>x&&modesOk(prof,x)):prof.modes.map((m,i)=>(prof.pick||[1,1])[0]===1&&(prof.pick||[1,1])[1]===1?i:[i]);
    if(prof.entwine)combos.unshift(prof.modes.map((_,i)=>i));
    const helpers=c.__grave==='harmonize'?[null,...harmonizeChoices(s,1).map(f=>f.id)]:[null];
    const bx=prof.x?Math.max(...helpers.map(harmony=>maxX(s,1,c,null,{grave:c.__grave,harmony}))):0;if(prof.x&&bx<1&&c.plottedTurn==null)continue;
    const canKick=prof.kicker&&(prof.optCost==='bargain'?bargainChoices(s,1).some(f=>f.token||prof.bargainDiscount):prof.optCost==='teamwork'?!!teamworkPlan(s,1,c):prof.evidenceN?!!evidencePlan(s,1,c,prof.evidenceN):prof.blightN?kickerChoices(s,1,c).some(f=>tg(f)>prof.blightN||f.token||prof.blightFee):prof.optCost!=='sacrifice'||kickerChoices(s,1,c).some(f=>f.token));
    const behold=beholdChoices(s,1,c)[0]?.id;
    for(const mode of combos)for(const kicked of canKick?[true,false]:[false]){
     if(prof.modes&&!modesOk(prof,mode,kicked))continue;
     const fx=fxOf({card:c,mode,kicked,beheld:!!behold}),target=targetKind(c,mode,kicked);
     const view={...c,...(prof.x?{targetX:bx}:{}),abilityProfile:{...prof,modes:null,target,effects:prof.x?xify(fx,bx):fx}};
     const plan=botPlan(s,view,late);if(plan===false)continue;
     const opts={x:bx,mode,kicked,behold,grave:c.__grave};
     if(c.__grave==='harmonize')opts.harmony=harmonizePlan(s,1,c,plan,opts);
     let alt,warp=false;
     if(c.airbent&&!exileCastable(s,c,1)||!payment(payingPlayer(s,1,c,opts),costFor(s,1,c,plan,opts))){
      if(c.__grave)continue;
      alt=ALT_MANA.find(k=>k!=='awaken'&&canAlt(s,1,c,k)&&payment(p,costFor(s,1,c,plan,{...opts,alt:k})));
      warp=!alt&&!!prof.warp&&p.hand.includes(c)&&!!payment(p,costFor(s,1,c,plan,{...opts,warp:true}));
      if(!alt&&!warp)continue;
     }
     const ex=extraChoices(s,1,c,{...opts,alt});let extra=null;
     if(ex){
      const exile=exileCost(c,opts),n=extraPickCount(c,{...opts,alt});
      if(ex.length<n||prof.extraCost==='sacrifice'&&skill==='learner')continue;
      if(exile)extra=ex.slice(0,n);
      else if(alt==='flexPay'){
       const n=prof.flexPay.n||1;
       extra=n>1?ex.slice(0,n):ex[0];
      }
      else if(prof.extraCost==='choosePayment'){
       const ordered=[...ex.filter(id=>id!=='pay-mana').sort((a,b)=>{
        const merit=id=>{const f=onField(s,id);if(id==='pay-life')return prof.discardOrLife;return f?(f.token?-10:pw(f)+tg(f)):evidenceManaValue(p.hand.find(c=>c.id===id));};
        return merit(a)-merit(b);
       }),...ex.filter(id=>id==='pay-mana')];
       const affordable=choice=>{const trial={...opts,alt,warp,extra:choice,target:plan};return payment(payingPlayer(s,1,c,trial),costFor(s,1,c,plan,trial));};
       if(prof.additionalPayment.action==='tap'){
        const orderedByMana=ordered.slice().sort((a,b)=>manaColors(onField(s,a)).length-manaColors(onField(s,b)).length);
        const picks=orderedByMana.slice(0,n);if(affordable(picks))extra=picks;
       }else extra=ordered.find(affordable);
       if(!extra)continue;
      }
      else if(alt==='pitch'||['retrace','jumpstart'].includes(c.__grave)||prof.extraCost==='discard'){
       const picks=botDiscard({hand:p.hand.filter(h=>ex.includes(h.id)),field:p.field},n);
       extra=n>1?picks:picks[0]||(ex.includes('pay-life')?'pay-life':null);
      }
      else {const picks=ex.map(id=>onField(s,id)).sort((a,b)=>pw(a)+tg(a)-pw(b)-tg(b)).slice(0,n).map(f=>f.id);extra=n>1?picks:picks[0];}
     }
     if(alt==='flexPay'&&prof.flexPay.web&&extra&&!onField(s,extra)?.tapped&&
      !payment(payingPlayer(s,1,c,{...opts,alt,extra}),costFor(s,1,c,plan,{...opts,alt}))?.includes(extra))continue;
     let targetsForCast=plan;
     if(prof.strive&&plan){
      targetsForCast=[plan];
      const sameSide=id=>s.players[0].field.some(c=>c.id===id)||id==='player0';
      for(const id of striveTargets(s,1,c))if(id!==plan&&sameSide(id)===sameSide(plan)){
       const proposed=[...targetsForCast,id];
       if(payment(payingPlayer(s,1,c,{...opts,extra,target:proposed}),costFor(s,1,c,proposed,opts)))targetsForCast=proposed;
      }
     }
     let replicate=0;
     if(replicateCost(s,1,c)&&!target&&fx.some(e=>e.t==='draw'||e.t==='tokens')){
      while(replicate<3&&payment(payingPlayer(s,1,c,opts),costFor(s,1,c,null,{...opts,replicate:replicate+1})))replicate++;
     }
     let squad=0;
     if(prof.squad)while(squad<3){
      const paymentOptions={...opts,extra,replicate,squad:squad+1};
      if(!payment(payingPlayer(s,1,c,paymentOptions),costFor(s,1,c,targetsForCast,paymentOptions)))break;
      squad++;
     }
     let conspire;
     const team=kicked?teamworkPlan(s,1,c)||[]:[];
     const pairs=conspireChoices(s,1,c).filter(f=>f.id!==opts.harmony&&!team.includes(f))
      .sort((a,b)=>pw(a)-pw(b));
     const count=conspireCount(s,1,c);
     for(let i=Math.min(count,Math.floor(pairs.length/2));i>0;i--){
      const selected=pairs.slice(0,2*i).map(f=>f.id),trial={...opts,extra,alt,warp,replicate,squad,conspire:selected};
      if(payment(payingPlayer(s,1,c,trial),costFor(s,1,c,targetsForCast,trial))){conspire=selected;break;}
     }
     const targetCount=prof.x&&(warp||alt==='airbend'||alt==='freeCast')?0:bx;
     if(target&&targetCount!==bx&&!legalTarget(s,1,{...view,targetX:targetCount},target,targetsForCast))continue;
     cast(s,1,c.id,targetsForCast,null,{mode,kicked,behold,extra,replicate,squad,conspire,casualty:casualtyChoices(s,1,c).find(f=>f.token&&!sacForMana(f))?.id,x:bx,warp,alt,grave:c.__grave,harmony:opts.harmony,adventure:!!c.__adv,fuse:!!c.__fuse,overload:!!c.__ov,face:c.__face||0,disturb:!!c.__dist});return true;}}
   for(const source of [...p.field,...p.graveyard])for(const [i,a] of (support(source).abilities||[]).entries()){
    const t=a.effects[0]?.t,up=t==='levelUp'&&(source.counters?.level||0)<support(source).leveler.bands.at(-1).min;
    const gravePermission=t==='graveCastTurn'&&p.graveyard.some(c=>isCreature(c)&&support(c).kind!=='manual'&&payment(p,costFor(s,1,c,null)));
    const loot=a.discardCost&&t==='draw'&&s.phase==='main2'&&p.hand.filter(isLand).length>=2;
    const bend=a.waterbend&&s.phase==='main2'&&!a.target&&['draw','counters','topSelection'].includes(t);
    if(!(a.powerUp||a.boast||a.outlast||a.craft||bend||a.zone==='graveyard'||t==='classLevel'||up||gravePermission||loot)||!canActivate(s,1,source,i))continue;
    const view={source:source.id,abilityProfile:{kind:'spell',...a}};
    const target=a.target?pickTarget(s,1,view,targets(s,1,view)):null;
    if(a.target&&!target)continue;
    activate(s,1,source.id,i,target,null,loot?p.hand.find(isLand).id:null);return true;
   }
   for(const c of p.field){
    const room=support(c).room;
    if(!room)continue;
    const door=room.doors.findIndex((d,i)=>canUnlock(s,1,c,i)&&(!d.unlock?.target||targets(s,1,{source:c.id,abilityProfile:{kind:'spell',...d.unlock}}).length));
    if(door>=0){unlock(s,1,c.id,door);return true;}
   }
   if(p.hand.length)for(const source of p.field){
    const i=(support(source).abilities||[]).findIndex(a=>a.tapHelper);
    if(i<0||!canActivate(s,1,source,i))continue;
    const spells=p.hand.filter(c=>!isLand(c)&&support(c).kind!=='manual'&&canCastNow(s,1,c)&&modesNow(s,1,c).length)
     .map(c=>costFor(s,1,c,null)).filter(cost=>!payment(p,cost));
    if(!spells.length)continue;
    const order=tapHelpers(p,source).sort((a,b)=>Number(!a.sick)-Number(!b.sick)||pw(a)-pw(b));
    const helper=order.find(c=>{
     const trial={field:p.field.filter(f=>f!==source&&f!==c),pool:[...(p.pool||[]),{id:'helper-mana-preview',cols:ANY_COLOR}]};
     return spells.some(cost=>payment(trial,cost));
    });
    if(helper){activate(s,1,source.id,i,null,null,helper.id);return true;}
   }
   if(p.hand.length)for(const source of p.field){
    const ab=support(source).abilities||[];
    for(const [i,a] of ab.entries()){
     if(!a.sac&&!a.removeCounters||a.cost||a.life||!a.effects.every(e=>e.t==='addMana')||!canActivate(s,1,source,i))continue;
     const choice=a.removeCounters?.variable,maximum=choice?maximumActivationX(s,1,source,a):1;
     const spells=p.hand.filter(c=>!isLand(c)&&support(c).kind!=='manual'&&canCastNow(s,1,c)&&modesNow(s,1,c).length)
      .map(c=>costFor(s,1,c,null)).filter(cost=>!payment(p,cost));
     if(!spells.length)continue;
     const trial={...p,field:p.field.filter(c=>c!==source||!a.sac&&!a.tap)};
     for(let amount=1;amount<=maximum;amount++){
      const effects=choice?xify(a.effects,amount):a.effects;
      trial.pool=[...(p.pool||[]),...effects.flatMap(e=>Array.from({length:e.n??1},()=>e.units).flat())
       .map((cols,j)=>({id:'pool-preview-'+j,cols}))];
      if(spells.some(cost=>payment(trial,cost))){activate(s,1,source.id,i,null,null,null,choice?amount:null);return true;}
     }
    }
   }
   if(p.hand.length)for(const c of p.field){
    const i=support(c).abilities?.findIndex(a=>a.effects.some(e=>e.distinctPower));
    if(i==null||i<0||!canActivate(s,1,c,i))continue;
    const n=distinctPowers(p);
    const trial={...p,field:p.field.filter(f=>f!==c)};
    if(n&&p.hand.some(spell=>!isLand(spell)&&support(spell).kind!=='manual'&&canCastNow(s,1,spell)&&modesNow(s,1,spell).length&&
     !payment(p,costFor(s,1,spell,null))&&ANY_COLOR.some(color=>payment({...trial,pool:[...(p.pool||[]),...manaPreview(n,color)]},costFor(s,1,spell,null))))){
     activate(s,1,c.id,i);return true;
    }
   }
   if(p.hand.length)for(const land of p.field.filter(isLand)){
    const i=support(land).abilities?.findIndex(a=>a.effects.some(e=>e.t==='addCount')&&canActivate(s,1,land,support(land).abilities.indexOf(a)));
    if(i>=0){const e=support(land).abilities[i].effects.find(r=>r.t==='addCount');
     const n=e.devotion?Math.max(...ANY_COLOR.map(k=>p.field.reduce((n,c)=>n+(costOf(c).match(new RegExp('\\{[^}]*'+k+'[^}]*\\}','g'))||[]).length,0))):p.field.filter(c=>matchesLandSource(c,e.type)).length;
     const cost=Number(support(land).abilities[i].cost.match(/\{(\d+)\}/)?.[1]||0);
     if(n>cost){activate(s,1,land.id,i);return true;}
    }
   }
   for(const site of p.field){
    const prof=support(site).station;
    if(!prof||(site.counters?.charge||0)>=prof.levels.at(-1).n)continue;
    const worker=stationChoices(s,1,site).filter(c=>pw(c)>0).sort((a,b)=>Number(!a.sick)-Number(!b.sick)||pw(b)-pw(a))[0];
    if(worker&&(worker.sick||s.phase==='main2')){station(s,1,site.id,worker.id);return true;}
   }
   for(const c of p.hand)for(const [i,a] of (support(c).abilities||[]).entries()){
    if(a.zone!=='hand'||!canActivate(s,1,c,i))continue;
    if(!a.effects.some(e=>['search','draw','damage','libraryChoice','destroy','exile','bounce','counters'].includes(e.t)))continue;
    const view={...c,source:c.id,abilityProfile:{...a,kind:'spell'}};
    const target=a.effects.some(e=>e.t==='counters')?
     targets(s,1,view).find(id=>p.field.some(f=>f.id===id))||false:a.target?botPlan(s,view,true):null;
    if(target===false)continue;
    activate(s,1,c.id,i,target);return true;
   }
   const hidden=p.hand.find(c=>canCastFaceDown(s,1,c));
   if(hidden){cast(s,1,hidden.id,null,null,{faceDown:true});return true;}
   const toPlot=p.hand.find(c=>canPlot(s,1,c));
   if(toPlot){plot(s,1,toPlot.id);return true;}
   for(const token of p.field.filter(c=>c.token&&['Map','Lander'].includes(c.name))){
    if(!canActivate(s,1,token,0))continue;
    const a=support(token).abilities[0];
    const target=a.target?pickTarget(s,1,{abilityProfile:{kind:'spell',...a}},targets(s,1,{abilityProfile:{kind:'spell',...a}})):null;
    activate(s,1,token.id,0,target);return true;
   }
  }
  pass(s,1);return true;
 }
 function manual(s,{player,from,to,id,kind,value,label,power,toughness}){
  if(s.mode!=='manual'&&!(s.mode==='bot'&&s.pending&&!s.pending.kind))throw Error('Freeform actions are only available at the freeform table.');
  if(s.mode==='bot'&&['phase','table-cast','table-resolve','commander-damage','commander-cast','commander-resolve','commander-counter'].includes(kind))throw Error('Not available while applying an effect by hand.');
  if(kind==='search'){if(player!==0)throw Error('You can only search your own library.');s.librarySearch=true;return;}
  if(kind==='damage'){const c=s.players[player]?.field.find(c=>c.id===id);if(!c||!Number.isInteger(value)||Math.abs(value)>99)throw Error('Choose a creature and an amount.');c.damage=Math.max(0,(c.damage||0)+value);return;}
  const p=s.players[player];if(!p||p.eliminated)throw Error('Invalid or eliminated player.');if(s.phase==='opening')throw Error('Keep both opening hands before using table actions.');
  if(kind==='phase'){if(s.active!==player)throw Error('Only the active player advances the phase marker.');if(s.stack.length)throw Error('Resolve the stack before advancing the phase marker.');const steps=['upkeep','draw','main1','begin-combat','attack','block','main2','end'],i=steps.indexOf(s.tableStep||'main1');if(i>=steps.length-1)throw Error('Pass the turn after the end step.');s.tableStep=steps[i+1];return;}
  if(kind==='token'){if(typeof label!=='string'||!label.trim()||label.length>80||!Number.isInteger(power)||!Number.isInteger(toughness)||Math.abs(power)>99||Math.abs(toughness)>99||!Number.isInteger(value)||value<1||value>20)throw Error('Enter a token name, numeric stats and 1–20 copies.');if(p.field.filter(c=>c.token).length+value>60)throw Error('Token limit: 60 per player.');for(let n=0;n<value;n++)p.field.push({id:'token-'+player+'-'+(s.tokenSerial=(s.tokenSerial||0)+1),owner:player,name:label.trim(),type_line:'Token Creature',oracle_text:'Apply token abilities manually.',power:String(power),toughness:String(toughness),token:true,tapped:false,sick:true,damage:0,boost:0});return;}
  if(kind==='table-cast'){if(!['hand','commandZone'].includes(from))throw Error('Cast from your hand or command zone.');if(from==='commandZone')return manual(s,{player,kind:'commander-cast',id});const i=p.hand.findIndex(c=>c.id===id);if(i<0||/\bLand\b/.test(p.hand[i].type_line))throw Error('Choose a spell in your hand.');s.stack.push({card:p.hand.splice(i,1)[0],controller:player,target:null});return;}
  if(kind==='table-resolve'){if(!['field','graveyard','exile'].includes(to))throw Error('Choose a public destination.');const i=s.stack.findIndex(t=>t.card.id===id&&t.controller===player);if(i<0)throw Error('Your spell is not on the stack.');const c=s.stack.splice(i,1)[0].card;c.sick=true;p[to].push(c);return;}
  if(kind==='commander-damage'){if(!isCommanderFormat(s.format)||!s.commanders.some(c=>c.id===id)||!Number.isInteger(value)||Math.abs(value)>21)throw Error('Invalid commander damage entry.');const n=(p.commanderDamage[id]||0)+value;if(n<0)throw Error('Commander damage cannot be negative.');p.commanderDamage[id]=n;return;}
  if(kind==='commander-cast'){if(!isCommanderFormat(s.format))throw Error('This is not a Commander table.');const i=p.commandZone.findIndex(c=>c.id===id);if(i<0)throw Error('Commander is not in your command zone.');const c=p.commandZone.splice(i,1)[0];c.commandCasts++;s.stack.push({card:c,controller:player,target:null});return;}
  if(kind==='commander-resolve'||kind==='commander-counter'){const i=s.stack.findIndex(t=>t.card.id===id&&t.card.isCommander&&t.controller===player);if(i<0)throw Error('Your commander is not on the stack.');const c=s.stack.splice(i,1)[0].card;c.sick=true;p[kind==='commander-resolve'?'field':'graveyard'].push(c);return;}
  if(kind==='life'){if(!Number.isFinite(value)||Math.abs(value)>100)throw Error('Invalid life change.');p.life+=value;return;}
  if(kind==='draw'){draw(s,player);return;}
  if(!['hand','field','graveyard','exile','library','commandZone','sideboard'].includes(from))throw Error('Invalid source zone.');const i=p[from].findIndex(c=>c.id===id);if(i<0)throw Error('Card not found.');
  if(kind==='counter'){if(from!=='field'||!['+1/+1','-1/-1','loyalty','charge','stun'].includes(label)||!Number.isInteger(value)||Math.abs(value)>20)throw Error('Invalid counter change.');const c=p[from][i];c.counters||={};const n=(c.counters[label]||0)+value;if(n<0||n>999)throw Error('Counter count must be 0–999.');c.counters[label]=n;return;}
  if(kind==='tap'){p[from][i].tapped=!p[from][i].tapped;return;}
  if(kind==='flip'){const c=p[from][i];if(!c.card_faces?.length)throw Error('No other face.');c.face=((c.face||0)+1)%c.card_faces.length;return;}
  if(!['hand','field','graveyard','exile','library','commandZone','sideboard'].includes(to))throw Error('Invalid destination zone.');if(to==='commandZone'&&!p[from][i].isCommander)throw Error('Only a designated commander can enter the command zone.');const moved=p[from].splice(i,1)[0];if(from!==to)delete moved.cipherHost;if(!moved.token||to==='field')p[to].push(moved);if(to!=='field'){moved.counters={};moved.damage=0;moved.boost=0;moved.tapped=false;}
 }
 return {draw,FORMATS,isCommanderFormat,KEYWORDS,support,has,kwN,manaColors,hasConvoke,costFor,replicateCost,isLand,simpleCost,costOf,byHandOpen,byHandDone,lookDone,targetDone,modesNow,modesOk,hasTargets,targetKind,fusedView,awakenView,striveView,striveTargets,bargainChoices,casualtyChoices,beholdChoices,conspireCount,conspireChoices,kickerChoices,evidenceCards,evidenceValue,evidencePlan,teamworkChoices,teamworkPlan,harmonizeChoices,harmonizePlan,payingPlayer,additionalLife,revealedTop,visibleTop,topPermission,exileCastable,impulsePlayable,offerFaces,canSuspend,suspend,canForetell,foretell,canPlot,plot,canUnlock,unlock,sneakAttackers,ninjutsu,ninjutsuChoices,maxX,faceCard,waterbendCost,canWaterbend,isWalker,crew,canCrew,crewPick,saddle,canSaddle,saddlePick,station,stationChoices,check,exileCost,extraPickCount,extraChoices,cycle,activationCost,canActivate,activate,sacCandidates,tapHelpers,pw,tg,isCreature,canAttack,canBlock,blockCapacity,blockProblem,targets,canCastNow,canAlt,prototypeView,faceDownView,canCastFaceDown,turnUpOptions,turnUpCost,turnFaceUp,graveCasting,parse,shuffled,validateDeck,create,mulligan,keep,payment,land,landPlaysRemaining,cast,pass,attack,block,discard,bot,manual,eliminate,nextPlayer,clone};
})();`;
