// Commander bracket check (2026-12-21), using the bracket rules as updated on 2026-12-14:
// 1 Exhibition, 2 Battlecruiser, 3 Clash, 4 High-Power, 5 Unlimited. Game Changers: 0/0/3/6/any;
// Permanent Fast Mana Game Changers: 0/0/0/3/any; two-card combos only from Bracket 4; mass land denial
// only in 5; Brackets 1-3 don't chain extra turns. An estimate from the list, not a ruling. Game Changers come from Scryfall's own
// game_changer flag on each loaded card, so the list stays current; GAME_CHANGERS is only the fallback
// for a card without that field. Bracket 5 (cEDH) is about intent and can't be read from a list.
const GAME_CHANGERS=["Ad Nauseam","Ancient Tomb","Aura Shards","Bolas's Citadel","Braids, Cabal Minion","Chrome Mox","Crop Rotation","Cyclonic Rift","Demonic Consultation","Demonic Tutor","Displacer Kitten","Drannith Magistrate","Enlightened Tutor","Entomb","Farewell","Field of the Dead","Fierce Guardianship","Force of Will","Gaea's Cradle","Gamble","Gemstone Caverns","Gifts Ungiven","Glacial Chasm","Grand Arbiter Augustin IV","Grim Monolith","Griselbrand","Humility","Imperial Seal","Intuition","Jeska's Will","Lion's Eye Diamond","Mana Drain","Mana Vault","Mishra's Workshop","Mox Amber","Mox Diamond","Mox Opal","Mystical Tutor","Narset, Parter of Veils","Natural Order","Necropotence","Notion Thief","Opposition Agent","Orcish Bowmasters","Rhystic Study","Seedborn Muse","Serra's Sanctum","Smothering Tithe","Survival of the Fittest","Sylvan Primordial","Tainted Pact","Teferi's Protection","Tergrid, God of Fright","Thassa's Oracle","The One Ring","The Tabernacle at Pendrell Vale","Underworld Breach","Vampiric Tutor","Worldly Tutor"];
const LAND_DENIAL=["Armageddon","Ravages of War","Catastrophe","Decree of Annihilation","Jokulhaups","Obliterate","Ruination","Sunder","Upheaval","Winter Orb","Static Orb","Rising Waters","Hokori, Dust Drinker","Back to Basics","Blood Moon","Magus of the Moon","Contamination","Epicenter","Global Ruin","Impending Disaster","Keldon Firebombers","Boom // Bust","Wildfire","Destructive Force","Burning of Xinye","Apocalypse","Devastation","Death Cloud","Numot, the Devastator","Tectonic Break","Thoughts of Ruin","Mana Vortex","Desolation Angel","Myojin of Infinite Rage","Acid Rain","Flashfires","Tsunami","Boil","Choke","Stasis","Hall of Gemstone","Sire of Stagnation"];
const COMBOS=[["Thassa's Oracle","Demonic Consultation"],["Thassa's Oracle","Tainted Pact"],["Laboratory Maniac","Demonic Consultation"],["Jace, Wielder of Mysteries","Demonic Consultation"],["Dramatic Reversal","Isochron Scepter"],["Kiki-Jiki, Mirror Breaker","Zealous Conscripts"],["Kiki-Jiki, Mirror Breaker","Pestermite"],["Kiki-Jiki, Mirror Breaker","Deceiver Exarch"],["Kiki-Jiki, Mirror Breaker","Felidar Guardian"],["Splinter Twin","Pestermite"],["Splinter Twin","Deceiver Exarch"],["Exquisite Blood","Sanguine Bond"],["Exquisite Blood","Vito, Thorn of the Dusk Rose"],["Heliod, Sun-Crowned","Walking Ballista"],["Mikaeus, the Unhallowed","Triskelion"],["Mikaeus, the Unhallowed","Walking Ballista"],["Niv-Mizzet, Parun","Curiosity"],["Niv-Mizzet, the Firemind","Curiosity"],["Basalt Monolith","Rings of Brighthearth"],["Dualcaster Mage","Twinflame"],["Dualcaster Mage","Heat Shimmer"],["Food Chain","Misthollow Griffin"],["Food Chain","Eternal Scourge"],["Painter's Servant","Grindstone"],["Worldgorger Dragon","Animate Dead"],["Peregrine Drake","Deadeye Navigator"],["Palinchron","Deadeye Navigator"],["Devoted Druid","Vizier of Remedies"],["Saheeli Rai","Felidar Guardian"],["Sanguine Bond","Exquisite Blood"],["Bloodchief Ascension","Mindcrank"],["Nim Deathmantle","Ashnod's Altar"],["Underworld Breach","Lion's Eye Diamond"],["Isochron Scepter","Dramatic Reversal"],["Godo, Bandit Warlord","Helm of the Host"],["Ghostly Flicker","Archaeomancer"],["Displacer Kitten","Teferi, Time Raveler"],["Chatterfang, Squirrel General","Pitiless Plunderer"],["Krenko, Tin Street Kingpin","Skullclamp"],["Sword of the Meek","Thopter Foundry"],["Gravecrawler","Phyrexian Altar"],["Kinnan, Bonder Prodigy","Basalt Monolith"],["Walking Ballista","Heliod, Sun-Crowned"],["Marwyn, the Nurturer","Umbral Mantle"],["Selvala, Heart of the Wilds","Umbral Mantle"]];

const FAST_MANA=["Ancient Tomb","Chrome Mox","Gaea's Cradle","Gemstone Caverns","Grim Monolith","Lion's Eye Diamond","Mana Vault","Mishra's Workshop","Mox Amber","Mox Diamond","Mox Opal","Serra's Sanctum"];

export const deckLabBracketSource=String.raw`
const Bracket=(()=>{
 const GC=new Set(${JSON.stringify(GAME_CHANGERS)}),LD=new Set(${JSON.stringify(LAND_DENIAL)}),FM=new Set(${JSON.stringify(FAST_MANA)}),COMBOS=${JSON.stringify(COMBOS)};
 const front=n=>String(n||'').split(' // ')[0];
 const isGC=c=>c.game_changer===true||(c.game_changer==null&&(GC.has(c.name)||GC.has(front(c.name))));
 const extraTurn=c=>/\btakes? an extra turn\b|\bextra turn after this one\b/i.test(String(c.oracle_text||'')+(c.card_faces||[]).map(f=>f.oracle_text||'').join(' '));
 const tutor=c=>/search your library for (?:a|an|up to one|any) (?:card|instant|sorcery|creature|artifact|enchantment)\b/i.test(String(c.oracle_text||''))&&!/basic land|land card/i.test(String(c.oracle_text||''));
 const NAMES={1:'Exhibition',2:'Battlecruiser',3:'Clash',4:'High-Power',5:'Unlimited'},TURNS={1:9,2:8,3:7,4:5};
 // Limits per bracket, 1..5 (Infinity = any).
 const LIMITS={gameChangers:[0,0,3,6,Infinity],fastMana:[0,0,0,3,Infinity],combos:[0,0,0,Infinity,Infinity],extraTurns:[1,1,1,Infinity,Infinity],landDenial:[0,0,0,0,Infinity]};
 function check(cards){
  const names=new Map();for(const c of cards){if(!names.has(c.name))names.set(c.name,c);names.set(front(c.name),c);}
  const unique=[...new Map(cards.map(c=>[c.name,c])).values()];
  const gameChangers=unique.filter(isGC).map(c=>c.name);
  const fastMana=gameChangers.filter(n=>FM.has(n)||FM.has(front(n)));
  const landDenial=unique.filter(c=>LD.has(c.name)||LD.has(front(c.name))).map(c=>c.name);
  const extraTurns=unique.filter(extraTurn).map(c=>c.name);
  const tutors=unique.filter(tutor).map(c=>c.name);
  const combos=COMBOS.filter(([a,b],i)=>names.has(a)&&names.has(b)&&COMBOS.findIndex(([x,y])=>(x===b&&y===a)||(x===a&&y===b))===i).map(([a,b])=>a+' + '+b);
  const counts={gameChangers:gameChangers.length,fastMana:fastMana.length,combos:combos.length,extraTurns:extraTurns.length,landDenial:landDenial.length};
  const fits=[1,2,3,4,5].map(b=>Object.keys(LIMITS).every(k=>counts[k]<=LIMITS[k][b-1]));
  const bracket=Math.max(2,fits.indexOf(true)+1||5);
  const reasons=[];
  if(gameChangers.length)reasons.push(gameChangers.length+' Game Changer'+(gameChangers.length>1?'s':'')+(gameChangers.length>6?' (High-Power allows 6)':gameChangers.length>3?' (Clash allows 3)':''));
  if(fastMana.length)reasons.push(fastMana.length+' fast-mana Game Changer'+(fastMana.length>1?'s':'')+(fastMana.length>3?' (High-Power allows 3)':' (none allowed in Clash or lower)'));
  if(combos.length)reasons.push('Two-card combo'+(combos.length>1?'s':'')+': '+combos.join('; ')+' (High-Power or up)');
  if(extraTurns.length>1)reasons.push(extraTurns.length+' extra-turn cards (Clash and lower don’t chain them)');
  if(landDenial.length)reasons.push('Mass land denial: '+landDenial.join(', ')+' (Unlimited only)');
  if(!reasons.length)reasons.push('No Game Changers, two-card combos, mass land denial or more than one extra-turn card');
  return {bracket,name:NAMES[bracket],turns:TURNS[bracket]||null,label:'Bracket '+bracket+' · '+NAMES[bracket],reasons,counts,fits,gameChangers,fastMana,landDenial,extraTurns,tutors,combos};
 }
 return {check,isGC,LIMITS,NAMES};
})();
`;

// Deck overview and bracket panels are in deck-lab-insights.mjs.
