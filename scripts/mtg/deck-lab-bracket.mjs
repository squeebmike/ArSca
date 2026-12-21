// Commander bracket check (2026-12-21). An estimate from the published bracket guide: Game Changers,
// mass land denial, extra turns and well-known two-card combos. Game Changers come from Scryfall's own
// game_changer flag on each loaded card, so the list stays current; GAME_CHANGERS is only the fallback
// for a card without that field. Bracket 5 (cEDH) is about intent and can't be read from a list.
const GAME_CHANGERS=["Ad Nauseam","Ancient Tomb","Aura Shards","Bolas's Citadel","Braids, Cabal Minion","Chrome Mox","Crop Rotation","Cyclonic Rift","Demonic Consultation","Demonic Tutor","Displacer Kitten","Drannith Magistrate","Enlightened Tutor","Entomb","Farewell","Field of the Dead","Fierce Guardianship","Force of Will","Gaea's Cradle","Gamble","Gemstone Caverns","Gifts Ungiven","Glacial Chasm","Grand Arbiter Augustin IV","Grim Monolith","Griselbrand","Humility","Imperial Seal","Intuition","Jeska's Will","Lion's Eye Diamond","Mana Drain","Mana Vault","Mishra's Workshop","Mox Amber","Mox Diamond","Mox Opal","Mystical Tutor","Narset, Parter of Veils","Natural Order","Necropotence","Notion Thief","Opposition Agent","Orcish Bowmasters","Rhystic Study","Seedborn Muse","Serra's Sanctum","Smothering Tithe","Survival of the Fittest","Sylvan Primordial","Tainted Pact","Teferi's Protection","Tergrid, God of Fright","Thassa's Oracle","The One Ring","The Tabernacle at Pendrell Vale","Underworld Breach","Vampiric Tutor","Worldly Tutor"];
const LAND_DENIAL=["Armageddon","Ravages of War","Catastrophe","Decree of Annihilation","Jokulhaups","Obliterate","Ruination","Sunder","Upheaval","Winter Orb","Static Orb","Rising Waters","Hokori, Dust Drinker","Back to Basics","Blood Moon","Magus of the Moon","Contamination","Epicenter","Global Ruin","Impending Disaster","Keldon Firebombers","Boom // Bust","Wildfire","Destructive Force","Burning of Xinye","Apocalypse","Devastation","Death Cloud","Numot, the Devastator","Tectonic Break","Thoughts of Ruin","Mana Vortex","Desolation Angel","Myojin of Infinite Rage","Acid Rain","Flashfires","Tsunami","Boil","Choke","Stasis","Hall of Gemstone","Sire of Stagnation"];
const COMBOS=[["Thassa's Oracle","Demonic Consultation"],["Thassa's Oracle","Tainted Pact"],["Laboratory Maniac","Demonic Consultation"],["Jace, Wielder of Mysteries","Demonic Consultation"],["Dramatic Reversal","Isochron Scepter"],["Kiki-Jiki, Mirror Breaker","Zealous Conscripts"],["Kiki-Jiki, Mirror Breaker","Pestermite"],["Kiki-Jiki, Mirror Breaker","Deceiver Exarch"],["Kiki-Jiki, Mirror Breaker","Felidar Guardian"],["Splinter Twin","Pestermite"],["Splinter Twin","Deceiver Exarch"],["Exquisite Blood","Sanguine Bond"],["Exquisite Blood","Vito, Thorn of the Dusk Rose"],["Heliod, Sun-Crowned","Walking Ballista"],["Mikaeus, the Unhallowed","Triskelion"],["Mikaeus, the Unhallowed","Walking Ballista"],["Niv-Mizzet, Parun","Curiosity"],["Niv-Mizzet, the Firemind","Curiosity"],["Basalt Monolith","Rings of Brighthearth"],["Dualcaster Mage","Twinflame"],["Dualcaster Mage","Heat Shimmer"],["Food Chain","Misthollow Griffin"],["Food Chain","Eternal Scourge"],["Painter's Servant","Grindstone"],["Worldgorger Dragon","Animate Dead"],["Peregrine Drake","Deadeye Navigator"],["Palinchron","Deadeye Navigator"],["Devoted Druid","Vizier of Remedies"],["Saheeli Rai","Felidar Guardian"],["Sanguine Bond","Exquisite Blood"],["Bloodchief Ascension","Mindcrank"],["Nim Deathmantle","Ashnod's Altar"],["Underworld Breach","Lion's Eye Diamond"],["Isochron Scepter","Dramatic Reversal"],["Godo, Bandit Warlord","Helm of the Host"],["Ghostly Flicker","Archaeomancer"],["Displacer Kitten","Teferi, Time Raveler"],["Chatterfang, Squirrel General","Pitiless Plunderer"],["Krenko, Tin Street Kingpin","Skullclamp"],["Sword of the Meek","Thopter Foundry"],["Gravecrawler","Phyrexian Altar"],["Kinnan, Bonder Prodigy","Basalt Monolith"],["Walking Ballista","Heliod, Sun-Crowned"],["Marwyn, the Nurturer","Umbral Mantle"],["Selvala, Heart of the Wilds","Umbral Mantle"]];

export const deckLabBracketSource=String.raw`
const Bracket=(()=>{
 const GC=new Set(${JSON.stringify(GAME_CHANGERS)}),LD=new Set(${JSON.stringify(LAND_DENIAL)}),COMBOS=${JSON.stringify(COMBOS)};
 const front=n=>String(n||'').split(' // ')[0];
 const isGC=c=>c.game_changer===true||(c.game_changer==null&&(GC.has(c.name)||GC.has(front(c.name))));
 const extraTurn=c=>/\btakes? an extra turn\b|\bextra turn after this one\b/i.test(String(c.oracle_text||'')+(c.card_faces||[]).map(f=>f.oracle_text||'').join(' '));
 const tutor=c=>/search your library for (?:a|an|up to one|any) (?:card|instant|sorcery|creature|artifact|enchantment)\b/i.test(String(c.oracle_text||''))&&!/basic land|land card/i.test(String(c.oracle_text||''));
 function check(cards){
  const names=new Map();for(const c of cards){const n=c.name;if(!names.has(n))names.set(n,c);names.set(front(n),c);}
  const unique=[...new Map(cards.map(c=>[c.name,c])).values()];
  const gameChangers=unique.filter(isGC).map(c=>c.name);
  const landDenial=unique.filter(c=>LD.has(c.name)||LD.has(front(c.name))).map(c=>c.name);
  const extraTurns=unique.filter(extraTurn).map(c=>c.name);
  const tutors=unique.filter(tutor).map(c=>c.name);
  const combos=COMBOS.filter(([a,b],i)=>names.has(a)&&names.has(b)&&COMBOS.findIndex(([x,y])=>(x===b&&y===a)||(x===a&&y===b))===i).map(([a,b])=>a+' + '+b);
  const reasons=[];let bracket=2;
  const at=(n,why)=>{bracket=Math.max(bracket,n);reasons.push({bracket:n,why});};
  if(gameChangers.length>3)at(4,gameChangers.length+' Game Changers (Bracket 3 allows up to 3)');
  else if(gameChangers.length)at(3,gameChangers.length+' Game Changer'+(gameChangers.length>1?'s':''));
  if(landDenial.length)at(4,'Mass land denial: '+landDenial.join(', '));
  if(combos.length)at(3,'Two-card combo'+(combos.length>1?'s':'')+': '+combos.join('; ')+' (Bracket 3 only if it can’t win before about turn 6; otherwise 4)');
  if(extraTurns.length>1)at(3,extraTurns.length+' extra-turn cards (chaining them is Bracket 4)');
  if(!reasons.length)reasons.push({bracket:2,why:'No Game Changers, mass land denial, two-card combos or chained extra turns found'});
  const label={2:'Bracket 2 · Core (or 1 · Exhibition for a theme deck)',3:'Bracket 3 · Upgraded',4:'Bracket 4 · Optimized'}[bracket];
  return {bracket,label,reasons,gameChangers,landDenial,extraTurns,tutors,combos};
 }
 return {check,isGC};
})();
`;

export const bracketClient=deckLabBracketSource+String.raw`
(()=>{
 if(typeof preview!=='function')return;
 const base=preview;
 // Shown under each loaded Commander deck. Uses the live game_changer flag on the loaded cards.
 preview=function(p){
  base(p);
  const box=$('dl-summary-'+p);if(!box||!decks[p])return;
  let el=document.getElementById('dl-bracket-'+p);
  if(!Engine.isCommanderFormat(selectedFormat())){if(el)el.remove();return;}
  if(!el){el=document.createElement('div');el.id='dl-bracket-'+p;el.className='dl-bracket';box.after(el);}
  const r=Bracket.check(decks[p].cards);
  el.innerHTML='<p class="dl-bracket-head"><b>'+esc(r.label)+'</b> <span class="dl-note">estimate</span></p><ul>'+r.reasons.map(x=>'<li>'+esc(x.why)+'</li>').join('')+'</ul>'+
   (r.gameChangers.length?'<p class="dl-note">Game Changers: '+esc(r.gameChangers.join(', '))+'</p>':'')+
   (r.tutors.length?'<p class="dl-note">Tutors: '+r.tutors.length+(r.tutors.length>3?' — lots of tutors makes a deck play like a higher bracket':'')+'</p>':'')+
   '<p class="dl-note">From the Commander Brackets guide. Bracket 5 (cEDH) depends on how you build and play, so talk it over with your table.</p>';
 };
})();
`;

export const bracketStyles=String.raw`.dl-bracket{margin:10px 0;padding:10px 12px;border:1px solid #627681;border-radius:10px;background:#101d26}.dl-bracket ul{margin:6px 0 6px 18px;padding:0}.dl-bracket-head{margin:0}.dl-bracket-head b{color:var(--dl-gold)}`;
