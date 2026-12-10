// Live Studio bosses: original villains of the collectibles hobby (store,
// 2026-11-02: "I like the original bosses. The scalpers. The flipper. The
// dinged corner... With original artwork"). Each is a small cartoon drawn
// here, shrunk onto a 48 px canvas and shown big with pixelated scaling, so
// it reads as 8-bit sprite art without hand-placing pixels. All original.
const K = '#0b0612';
const ink = `stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const eye = (x, y, mad = false) => `<circle cx="${x}" cy="${y}" r="4" fill="#fff" ${ink}/><circle cx="${x + (mad ? 1 : 0)}" cy="${y + 1}" r="1.8" fill="${K}"/>` + (mad ? `<path d="M${x - 5} ${y - 6} L${x + 4} ${y - 3}" ${ink}/>` : '');
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;

export const BOSSES = {
  // MR FISTER (store, 2026-11-14: "I need Mr Fister as the 1st dungeon boss ... his fist is like a power glove with
  // comics from our inventory embedded in it like the power stones"): a friend of the shop, drawn here from scratch --
  // backwards cap, full beard, black tee, and THE GAUNTLET OF GRAILS raised: a steel glove glowing green with comic
  // covers set in the knuckles. Original art; no one else's characters or logos.
  fister: { name: 'MR FISTER', taunt: "IT'S FISTIN' TIME!", move: 'comics', svg: svg(
    `<circle cx="32" cy="30" r="29" fill="#39ff14" fill-opacity=".16"/>` +
    `<path d="M12 64 L15 42 Q32 34 49 42 L52 64 Z" fill="#111317" ${ink}/>` +
    `<path d="M22 40 Q32 46 42 40" fill="none" stroke="#2a2d33" stroke-width="2"/>` +
    `<ellipse cx="30" cy="27" rx="11" ry="12" fill="#c98b61" ${ink}/>` +
    `<path d="M19 28 Q19 41 30 42 Q41 41 41 28 Q38 34 30 34 Q22 34 19 28 Z" fill="#2a1a12" ${ink}/>` +
    `<path d="M26 35 Q30 38 34 35" fill="none" stroke="#c98b61" stroke-width="1.5"/>` +
    `<path d="M18 22 Q18 11 30 11 Q42 11 42 22 Q30 19 18 22 Z" fill="#1d3b24" ${ink}/><path d="M18 21 L11 24" stroke="#1d3b24" stroke-width="5" stroke-linecap="round"/>` +
    `<path d="M23 24 L28 25 M33 25 L38 24" stroke="${K}" stroke-width="2.4" stroke-linecap="round"/><circle cx="26" cy="28" r="1.3" fill="${K}"/><circle cx="35" cy="28" r="1.3" fill="${K}"/>` +
    `<path d="M19 46 L12 22" stroke="#111317" stroke-width="8" stroke-linecap="round"/>` + // his right arm up (our left)
    `<rect x="4" y="6" width="15" height="17" rx="4" fill="#7c8590" ${ink}/><rect x="4" y="6" width="15" height="17" rx="4" fill="none" stroke="#39ff14" stroke-width="1.5"/>` +
    `<rect x="6" y="8" width="3" height="4" fill="#ff3fd2"/><rect x="10" y="8" width="3" height="4" fill="#22e6ff"/><rect x="14" y="8" width="3" height="4" fill="#ffe23d"/><rect x="9" y="15" width="5" height="5" fill="#ff2a4f"/>`) },
  scalper: { name: 'THE SCALPER', taunt: 'LIMIT ONE? NOT FOR ME!', svg: svg(
    // Trench coat, hood, shades, grin, an armful of sealed boxes.
    `<path d="M14 62 L18 34 Q32 28 46 34 L50 62 Z" fill="#3b1b5e" ${ink}/>` +
    `<path d="M17 30 Q16 8 32 7 Q48 8 47 30 Q40 36 32 36 Q24 36 17 30 Z" fill="#2a123f" ${ink}/>` +
    `<ellipse cx="32" cy="24" rx="11" ry="10" fill="#f1c27d" ${ink}/>` +
    `<rect x="21" y="18" width="22" height="6" rx="2" fill="${K}"/><rect x="24" y="19" width="4" height="2" fill="#9ff"/>` +
    `<path d="M25 28 Q32 34 39 28 Z" fill="#fff" ${ink}/>` +
    `<rect x="8" y="40" width="20" height="9" fill="#c98a3c" ${ink}/><rect x="10" y="48" width="20" height="9" fill="#b07a3c" ${ink}/><rect x="9" y="31" width="18" height="9" fill="#d9a24c" ${ink}/>` +
    `<rect x="40" y="40" width="16" height="10" rx="2" fill="#ffe23d" ${ink}/><text x="48" y="48" font-size="8" font-weight="900" text-anchor="middle" fill="${K}">$$$</text>`) },
  flipper: { name: 'THE FLIPPER', taunt: 'BOUGHT IT FOR $1, LIST IT FOR $100!', svg: svg(
    // Backwards cap, smug grin, spatula flipping a comic in the air.
    `<path d="M18 62 L20 40 Q32 34 44 40 L46 62 Z" fill="#2fbf71" ${ink}/>` +
    `<circle cx="32" cy="26" r="12" fill="#f1c27d" ${ink}/>` +
    `<path d="M19 22 Q20 10 32 10 Q44 10 45 22 Z" fill="#ff2a4f" ${ink}/><path d="M19 21 L10 23" stroke="#ff2a4f" stroke-width="5" stroke-linecap="round"/>` +
    eye(27, 26) + eye(37, 26) + `<path d="M26 32 Q33 37 39 31" fill="none" ${ink}/>` +
    `<path d="M46 50 L56 30" ${ink}/><rect x="51" y="20" width="10" height="9" rx="1" transform="rotate(25 56 24)" fill="#ccc" ${ink}/>` +
    `<rect x="44" y="2" width="12" height="15" transform="rotate(-20 50 9)" fill="#22e6ff" ${ink}/><path d="M46 6 L54 6" stroke="#ff3fd2" stroke-width="2"/>`) },
  dinged: { name: 'THE DINGED CORNER', taunt: 'NEAR MINT? NOT ANYMORE!', svg: svg(
    // A comic book with a bent corner, angry eyes, fangs, little legs.
    `<path d="M14 8 L44 8 L52 16 L52 56 L14 56 Z" fill="#ff3fd2" ${ink}/>` +
    `<path d="M44 8 L44 16 L52 16 Z" fill="#fff6d8" ${ink}/>` +
    `<rect x="18" y="12" width="22" height="7" fill="#ffe23d" ${ink}/>` +
    eye(25, 30, true) + eye(41, 30, true) +
    `<path d="M24 42 Q33 36 42 42 L42 46 L24 46 Z" fill="${K}"/><path d="M27 42 L29 46 L31 42 M35 42 L37 46 L39 42" fill="#fff"/>` +
    `<path d="M20 56 L18 62 M46 56 L48 62" ${ink}/><path d="M14 36 L6 40 M52 36 L60 32" ${ink}/>`) },
  grader: { name: 'THE HARSH GRADER', taunt: 'THAT SPINE TICK? 4.0.', svg: svg(
    // A plastic slab with a red label that reads 4.0, frowning.
    `<rect x="12" y="4" width="40" height="56" rx="4" fill="#dfe7ee" ${ink}/>` +
    `<rect x="15" y="7" width="34" height="13" fill="#ff2a4f" ${ink}/><text x="32" y="18" font-size="11" font-weight="900" text-anchor="middle" fill="#fff">4.0</text>` +
    `<rect x="18" y="24" width="28" height="32" fill="#7b5cff" ${ink}/>` +
    eye(26, 36, true) + eye(38, 36, true) + `<path d="M25 49 Q32 44 39 49" fill="none" ${ink}/>`) },
  shipping: { name: 'THE SHIPPING DELAY', taunt: 'YOUR PACKAGE? 3-5 WEEKS!', svg: svg(
    // A cardboard box with snapping flaps, tape, a red LATE stamp.
    `<path d="M10 24 L54 24 L54 58 L10 58 Z" fill="#c98a3c" ${ink}/>` +
    `<path d="M10 24 L2 12 L28 16 L32 24 Z" fill="#b07a3c" ${ink}/><path d="M54 24 L62 12 L36 16 L32 24 Z" fill="#b07a3c" ${ink}/>` +
    `<rect x="28" y="24" width="8" height="34" fill="#e8d3a0" ${ink}/>` +
    eye(20, 36, true) + eye(44, 36, true) +
    `<rect x="14" y="46" width="18" height="8" fill="none" stroke="#ff2a4f" stroke-width="2.5" transform="rotate(-8 23 50)"/><text x="23" y="53" font-size="6.5" font-weight="900" text-anchor="middle" fill="#ff2a4f" transform="rotate(-8 23 50)">LATE</text>`) },
  // ── The shed's own bosses (2026-11-12: "the bosses are lame"). Each has a
  // special MOVE it pulls when it gets angry (at 2/3 and 1/3 HP) -- all show,
  // nothing about the sale changes.
  mimic: { name: 'THE LONG BOX MIMIC', taunt: 'NOTHING IN HERE BUT TEETH!', move: 'chomp', svg: svg(
    // A comic long box, its lid snapping open on rows of teeth.
    `<rect x="6" y="32" width="52" height="24" rx="2" fill="#efe9d8" ${ink}/><rect x="12" y="40" width="18" height="8" fill="#fff" ${ink}/><path d="M14 44 H28" stroke="${K}" stroke-width="2"/>` +
    `<path d="M10 34 L32 44 L54 34 Z" fill="#b3122e" ${ink}/><path d="M24 40 Q32 46 40 40 Q32 42 24 40 Z" fill="#ff6b8b"/>` +
    `<path d="M6 32 L10 12 L58 8 L58 32 Z" fill="#ddd5bf" ${ink}/>` +
    `<path d="M10 32 L14 38 L18 32 L22 38 L26 32 L30 38 L34 32 L38 38 L42 32 L46 38 L50 32 L54 38 L58 32" fill="#fff" ${ink}/>` +
    `<path d="M8 32 L12 26 L16 31 L20 25 L24 31 L28 25 L32 31 L36 25 L40 31 L44 25 L48 31 L52 25 L56 31" fill="#fff" ${ink}/>` +
    eye(24, 18, true) + eye(42, 17, true)) },
  golem: { name: 'THE PRICE GUN GOLEM', taunt: "EVERYTHING'S $99.99 NOW!", move: 'barrage', svg: svg(
    // A lumpy stone giant with a price gun for a hand, stickers stuck all over.
    `<rect x="14" y="26" width="34" height="30" rx="5" fill="#8b8f99" ${ink}/><rect x="20" y="8" width="24" height="20" rx="4" fill="#9aa0aa" ${ink}/>` +
    eye(27, 17, true) + eye(38, 17, true) + `<path d="M26 24 H40" ${ink}/>` +
    `<rect x="46" y="30" width="14" height="10" rx="2" fill="#f97316" ${ink}/><rect x="52" y="40" width="5" height="10" fill="#f97316" ${ink}/><rect x="58" y="32" width="5" height="4" fill="#fde047" ${ink}/>` +
    `<rect x="4" y="30" width="10" height="20" rx="3" fill="#8b8f99" ${ink}/><rect x="18" y="56" width="10" height="6" fill="#6b7280" ${ink}/><rect x="34" y="56" width="10" height="6" fill="#6b7280" ${ink}/>` +
    `<rect x="18" y="32" width="10" height="6" fill="#fde047" ${ink}/><rect x="32" y="42" width="10" height="6" fill="#fb923c" ${ink}/><rect x="22" y="47" width="8" height="5" fill="#fde047" ${ink}/>`) },
  kraken: { name: 'THE LEAKY ROOF KRAKEN', taunt: 'YOUR LONG BOXES ARE SOAKED!', move: 'flood', svg: svg(
    // A purple sea beast out of a puddle, tentacles everywhere, drips from above.
    `<path d="M2 58 Q32 50 62 58 L62 64 L2 64 Z" fill="#38bdf8" ${ink}/>` +
    `<path d="M10 56 Q4 40 12 34" fill="none" stroke="#7c3aed" stroke-width="6" stroke-linecap="round"/><path d="M54 56 Q62 42 52 32" fill="none" stroke="#7c3aed" stroke-width="6" stroke-linecap="round"/>` +
    `<path d="M20 58 Q16 48 22 44" fill="none" stroke="#6d28d9" stroke-width="5" stroke-linecap="round"/><path d="M44 58 Q48 48 42 44" fill="none" stroke="#6d28d9" stroke-width="5" stroke-linecap="round"/>` +
    `<ellipse cx="32" cy="32" rx="16" ry="20" fill="#8b5cf6" ${ink}/><circle cx="25" cy="22" r="3" fill="#c4b5fd"/><circle cx="38" cy="40" r="2.5" fill="#c4b5fd"/>` +
    eye(26, 32, true) + eye(38, 32, true) + `<path d="M26 42 Q32 46 38 42" fill="none" ${ink}/>` +
    `<path d="M12 4 Q14 9 12 10 Q10 9 12 4 Z" fill="#7dd3fc" ${ink}/><path d="M50 2 Q52 7 50 8 Q48 7 50 2 Z" fill="#7dd3fc" ${ink}/>`) },
  lich: { name: 'THE BARGAIN BIN LICH', taunt: 'EVERY BOOK... A DOLLAR... FOREVER...', move: 'curse', svg: svg(
    // A skull in a tattered green hood, a glowing $1 bin in its bony hands.
    `<path d="M10 62 L18 26 Q32 18 46 26 L54 62 Z" fill="#14532d" ${ink}/><path d="M18 30 Q16 6 32 5 Q48 6 46 30 Q32 24 18 30 Z" fill="#166534" ${ink}/>` +
    `<ellipse cx="32" cy="22" rx="10" ry="11" fill="#f5f5dc" ${ink}/><circle cx="28" cy="21" r="3.2" fill="#4ade80"/><circle cx="36" cy="21" r="3.2" fill="#4ade80"/><path d="M27 29 H37 M30 27 V31 M34 27 V31" ${ink}/>` +
    `<rect x="16" y="40" width="32" height="16" rx="2" fill="#a16207" ${ink}/><rect x="20" y="36" width="5" height="8" fill="#ef4444" ${ink}/><rect x="27" y="35" width="5" height="9" fill="#3b82f6" ${ink}/><rect x="34" y="36" width="5" height="8" fill="#eab308" ${ink}/>` +
    `<rect x="22" y="46" width="20" height="7" fill="#4ade80" ${ink}/><text x="32" y="52" font-size="6" font-weight="900" text-anchor="middle" fill="${K}">$1</text>`) },
  raccoonking: { name: 'THE RACCOON KING', taunt: 'THIS SHED IS MY KINGDOM NOW!', move: 'trash', svg: svg(
    // A raccoon in a crown on a throne of greasy pizza boxes.
    `<rect x="8" y="48" width="48" height="6" fill="#c98a3c" ${ink}/><rect x="10" y="54" width="44" height="6" fill="#b07a3c" ${ink}/><circle cx="18" cy="51" r="1.5" fill="#b91c1c"/><circle cx="44" cy="57" r="1.5" fill="#b91c1c"/>` +
    `<ellipse cx="32" cy="38" rx="14" ry="12" fill="#6b7280" ${ink}/><path d="M46 42 Q58 40 58 30" fill="none" stroke="#374151" stroke-width="6" stroke-linecap="round"/><path d="M52 39 L55 32" stroke="#d1d5db" stroke-width="3"/>` +
    `<circle cx="32" cy="22" r="12" fill="#9ca3af" ${ink}/><path d="M20 14 L22 6 L27 12 Z M44 14 L42 6 L37 12 Z" fill="#6b7280" ${ink}/>` +
    `<path d="M21 20 Q32 16 43 20 Q43 27 32 26 Q21 27 21 20 Z" fill="#1f2937"/>` + eye(27, 21) + eye(37, 21) + `<circle cx="32" cy="29" r="2" fill="${K}"/>` +
    `<path d="M22 10 L24 2 L28 7 L32 1 L36 7 L40 2 L42 10 Z" fill="#facc15" ${ink}/>`) },
  lowballer: { name: 'THE LOWBALLER', taunt: "I'LL GIVE YOU $2 FOR THE WHOLE BOX.", move: 'snatch', svg: svg(
    // A smug guy in a polo, phone calculator out, holding up a tiny $2 sign.
    `<path d="M14 62 L18 36 Q32 30 46 36 L50 62 Z" fill="#0ea5e9" ${ink}/><path d="M28 34 L32 40 L36 34" fill="#fff" ${ink}/>` +
    `<ellipse cx="32" cy="22" rx="11" ry="12" fill="#f1c27d" ${ink}/><path d="M21 16 Q32 4 43 16 Q38 12 32 13 Q26 12 21 16 Z" fill="#78350f" ${ink}/>` +
    `<path d="M25 20 H30 M34 20 H39" ${ink}/><path d="M27 29 Q33 31 38 27" fill="none" ${ink}/>` +
    `<rect x="44" y="36" width="12" height="18" rx="2" fill="#1f2937" ${ink}/><rect x="46" y="38" width="8" height="5" fill="#a3e635"/>` +
    `<rect x="4" y="30" width="14" height="10" fill="#fff" ${ink}/><text x="11" y="38" font-size="7" font-weight="900" text-anchor="middle" fill="#dc2626">$2</text><path d="M11 40 V50" ${ink}/>`) },
  dragon: { name: 'THE GRAIL DRAGON', taunt: 'THE GRAILS ARE MINE!', move: 'fire', svg: svg(
    // A red dragon curled on a hoard of slabbed books and gold.
    `<path d="M4 60 L12 50 L22 54 L30 46 L40 52 L50 46 L60 58 L60 62 L4 62 Z" fill="#facc15" ${ink}/><rect x="16" y="46" width="8" height="12" fill="#dbeafe" ${ink}/><rect x="40" y="44" width="8" height="12" fill="#dbeafe" ${ink}/>` +
    `<path d="M14 48 Q8 28 24 22 Q40 18 46 30 Q52 42 40 48 Z" fill="#dc2626" ${ink}/><path d="M24 26 L18 10 L30 20 Z M34 22 L40 6 L42 22 Z" fill="#7f1d1d" ${ink}/>` +
    `<path d="M40 30 Q54 24 60 30 Q56 36 44 38 Z" fill="#ef4444" ${ink}/><circle cx="52" cy="29" r="1.6" fill="${K}"/>` + eye(46, 26, true) +
    `<path d="M60 31 L63 28 M60 33 L64 34" stroke="#fb923c" stroke-width="2.5" stroke-linecap="round"/><path d="M22 34 Q28 30 32 36 Q28 40 22 34 Z" fill="#fca5a5"/>`) },
  hydra: { name: 'THE TOPLOADER HYDRA', taunt: 'THREE HEADS, ZERO PENNY SLEEVES!', move: 'barrage', svg: svg(
    // Three snake heads, each a clear top loader with a card glaring out.
    `<ellipse cx="32" cy="54" rx="20" ry="9" fill="#0f766e" ${ink}/>` +
    `<path d="M20 50 Q12 36 14 24" fill="none" stroke="#0f766e" stroke-width="7" stroke-linecap="round"/><path d="M32 48 Q32 30 32 18" fill="none" stroke="#0f766e" stroke-width="7" stroke-linecap="round"/><path d="M44 50 Q52 36 50 24" fill="none" stroke="#0f766e" stroke-width="7" stroke-linecap="round"/>` +
    [[14, 16], [32, 8], [50, 16]].map(([x, y]) => `<rect x="${x - 7}" y="${y - 6}" width="14" height="18" rx="2" fill="#e0f2fe" fill-opacity=".8" ${ink}/><rect x="${x - 5}" y="${y - 4}" width="10" height="12" fill="#f43f5e"/>` + `<circle cx="${x - 2}" cy="${y + 1}" r="1.6" fill="#fff"/><circle cx="${x + 2}" cy="${y + 1}" r="1.6" fill="#fff"/>`).join('')) },
  // ICE BERG (store, 2026-11-24: "I need Ice Berg as a new boss and pop up"): a friend of the shop, drawn from scratch --
  // backwards navy cap with a teal brim, navy #12 jersey in green and grey, blue eyes, a diamond in each ear, a platinum
  // chain with an iced-out 12. No team logos.
  iceberg: { name: 'ICE BERG', taunt: 'TOO ICED OUT TO MELT!', move: 'barrage', svg: svg(
    `<circle cx="32" cy="30" r="29" fill="#9be7ff" fill-opacity=".18"/>` +
    `<path d="M10 64 L13 42 Q32 33 51 42 L54 64 Z" fill="#0b2545" ${ink}/>` +
    `<path d="M13 46 L20 41 M51 46 L44 41" stroke="#a5acaf" stroke-width="3"/><path d="M12 50 L19 45 M52 50 L45 45" stroke="#69be28" stroke-width="2"/>` +
    `<text x="32" y="62" font-size="15" font-weight="900" font-family="Arial Black,Arial" text-anchor="middle" fill="#a5acaf" stroke="#69be28" stroke-width="1">12</text>` +
    `<path d="M22 38 Q32 52 42 38" fill="none" stroke="#e9edf3" stroke-width="2"/><rect x="29" y="44" width="6" height="6" rx="1" fill="#e6f7ff" stroke="#fff"/>` +
    `<ellipse cx="32" cy="27" rx="11" ry="12" fill="#d9a07c" ${ink}/>` +
    `<path d="M22 30 Q22 40 32 40 Q42 40 42 30 Q38 35 32 35 Q26 35 22 30 Z" fill="#3a2414"/>` +
    `<path d="M27 33 Q32 36 37 33" fill="#fff" stroke="${K}" stroke-width="1"/>` +
    `<path d="M20 22 Q20 11 32 11 Q44 11 44 22 Q32 19 20 22 Z" fill="#0c2c56" ${ink}/><path d="M43 21 L52 24" stroke="#00685e" stroke-width="5" stroke-linecap="round"/>` +
    `<circle cx="27" cy="26" r="2.2" fill="#fff"/><circle cx="37" cy="26" r="2.2" fill="#fff"/><circle cx="27" cy="26" r="1.3" fill="#2f8fe0"/><circle cx="37" cy="26" r="1.3" fill="#2f8fe0"/>` +
    `<path d="M24 22 L29 23 M35 23 L40 22" stroke="#3a2414" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M19 29 L20 32 L19 35 L18 32 Z M45 29 L46 32 L45 35 L44 32 Z" fill="#e6f7ff" stroke="#fff" stroke-width=".6"/>`) },
  // NEXT WEEK'S BOSSES (store, 2026-12-06: "Bosses from our cameos"): the cameos, drawn here from scratch as sprites
  // (their 3D models are in live-studio-3d.mjs and cameos-3d.mjs). Original art; no one else's characters or logos.
  // CLAWED FISTER: Mr Fister with the Gauntlet of Grails grown three steel claws.
  fisterclaws: { name: 'CLAWED FISTER', taunt: 'CLAWS OUT, PRICES DOWN!', move: 'snatch', sig: 'CLAW SNATCH', svg: svg(
    `<path d="M12 64 L15 44 Q32 36 49 44 L52 64 Z" fill="#111" ${ink}/>` +
    `<ellipse cx="30" cy="27" rx="11" ry="12" fill="#e0a27c" ${ink}/><path d="M19 29 Q19 42 30 42 Q41 42 41 29 Q36 35 30 35 Q24 35 19 29 Z" fill="#5a3a22"/>` +
    `<path d="M18 22 Q18 12 30 12 Q42 12 42 22 Z" fill="#1d1d1d" ${ink}/><path d="M18 21 L10 23" stroke="#1d1d1d" stroke-width="5" stroke-linecap="round"/>` + eye(26, 26, true) + eye(35, 26, true) +
    `<rect x="44" y="30" width="12" height="13" rx="3" fill="#9aa4b2" ${ink}/><rect x="46" y="33" width="8" height="5" fill="#4ade80"/>` +
    `<path d="M46 30 L44 12 M50 30 L50 9 M54 30 L57 12" stroke="#e5e7eb" stroke-width="3" stroke-linecap="round"/><path d="M46 30 L44 12 M50 30 L50 9 M54 30 L57 12" stroke="${K}" stroke-width="1" fill="none"/>`) },
  // HULK SMASHLEY: a green powerhouse in a ripped black tank, a high ponytail, both fists up.
  smashley: { name: 'HULK SMASHLEY', taunt: 'SMASHLEY SMASH YOUR LOWBALLS!', move: 'smash', sig: 'SHED SMASH', svg: svg(
    `<path d="M14 64 L16 44 Q32 34 48 44 L50 64 Z" fill="#111" ${ink}/><path d="M22 50 L26 56 L30 50 M36 52 L40 58" stroke="#3f3f46" stroke-width="2"/>` +
    `<circle cx="9" cy="34" r="7" fill="#4ade80" ${ink}/><circle cx="55" cy="34" r="7" fill="#4ade80" ${ink}/><path d="M13 40 L18 46 M51 40 L46 46" stroke="#4ade80" stroke-width="6" stroke-linecap="round"/>` +
    `<ellipse cx="32" cy="27" rx="11" ry="12" fill="#4ade80" ${ink}/><path d="M21 22 Q22 11 32 11 Q42 11 43 22 Q38 16 32 17 Q26 16 21 22 Z" fill="#1f2937" ${ink}/>` +
    `<path d="M32 11 Q40 2 46 8 Q40 8 36 13" fill="#1f2937" ${ink}/>` + eye(27, 26, true) + eye(37, 26, true) + `<path d="M26 34 L38 34" ${ink}/>`) },
  // PRETTYHIPPIE: Mr Fister's wife -- long wavy auburn hair, a flower crown, rose-tinted round shades, a peace sign.
  prettyhippie: { name: 'PRETTYHIPPIE', taunt: 'PEACE, LOVE & NO REFUNDS!', move: 'curse', sig: 'GOOD VIBES HEX', svg: svg(
    `<path d="M14 64 L17 44 Q32 36 47 44 L50 64 Z" fill="#c084fc" ${ink}/><path d="M24 46 Q32 54 40 46" fill="none" stroke="#f9a8d4" stroke-width="3"/>` +
    `<path d="M17 30 Q14 48 20 54 L24 34 Z M47 30 Q50 48 44 54 L40 34 Z" fill="#b45309" ${ink}/>` +
    `<ellipse cx="32" cy="28" rx="11" ry="12" fill="#f1c7a8" ${ink}/><path d="M20 26 Q20 12 32 12 Q44 12 44 26 Q38 18 32 19 Q26 18 20 26 Z" fill="#b45309" ${ink}/>` +
    [[21, 17, '#f472b6'], [27, 13, '#facc15'], [32, 12, '#fb7185'], [37, 13, '#a3e635'], [43, 17, '#f472b6']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3" fill="${c}" ${ink}/>`).join('') +
    `<circle cx="27" cy="27" r="4" fill="#fda4af" fill-opacity=".85" ${ink}/><circle cx="37" cy="27" r="4" fill="#fda4af" fill-opacity=".85" ${ink}/><path d="M31 27 L33 27" ${ink}/>` +
    `<path d="M28 35 Q32 38 36 35" fill="none" ${ink}/><circle cx="53" cy="40" r="7" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M53 33 L53 47 M53 40 L48 45 M53 40 L58 45" stroke="#fff" stroke-width="2.5"/>`) },
  // INK FISTER: Mr Fister as a soft-ink watercolor variant, the ink running off him in drips.
  fisterink: { name: 'INK FISTER', taunt: 'YOUR GRAILS WILL RUN!', move: 'flood', sig: 'INK FLOOD', svg: svg(
    `<path d="M12 64 L15 44 Q32 36 49 44 L52 64 Z" fill="#1e3a8a" fill-opacity=".85" ${ink}/>` +
    `<path d="M20 50 Q22 58 20 63 M30 52 Q32 59 30 64 M42 50 Q44 57 42 62" stroke="#60a5fa" stroke-width="3" stroke-linecap="round" fill="none"/>` +
    `<ellipse cx="32" cy="27" rx="11" ry="12" fill="#dbeafe" ${ink}/><path d="M21 29 Q21 42 32 42 Q43 42 43 29 Q38 35 32 35 Q26 35 21 29 Z" fill="#1e3a8a"/>` +
    `<path d="M20 22 Q20 12 32 12 Q44 12 44 22 Z" fill="#111827" ${ink}/><path d="M20 21 L12 23" stroke="#111827" stroke-width="5" stroke-linecap="round"/>` + eye(27, 26) + eye(37, 26) +
    `<path d="M24 38 Q22 46 24 50 M40 38 Q42 44 40 47" stroke="#2563eb" stroke-width="2" fill="none"/><circle cx="50" cy="16" r="5" fill="#f9a8d4" ${ink}/><circle cx="56" cy="22" r="4" fill="#fbcfe8" ${ink}/>`) },
  // JEDI SQUIRREL: a red squirrel in a hooded brown robe, a huge bushy tail and a glowing green blade.
  squirrel: { name: 'JEDI SQUIRREL', taunt: 'THE ACORNS ARE MINE!', move: 'saber', sig: 'ACORN SABER', svg: svg(
    `<path d="M44 60 Q64 50 58 26 Q54 12 44 18 Q52 30 44 44 Z" fill="#c2410c" ${ink}/>` +
    `<path d="M14 64 L18 40 Q30 32 42 40 L46 64 Z" fill="#78350f" ${ink}/><path d="M24 64 L28 44 L32 64 Z" fill="#fde68a"/>` +
    `<path d="M16 34 Q16 12 30 12 Q44 12 44 34 Q30 28 16 34 Z" fill="#78350f" ${ink}/>` +
    `<ellipse cx="30" cy="27" rx="10" ry="9" fill="#ea580c" ${ink}/><ellipse cx="30" cy="31" rx="5" ry="4" fill="#fed7aa"/>` +
    `<path d="M22 18 L20 10 L26 16 M38 18 L40 10 L34 16" fill="#ea580c" ${ink}/>` + eye(26, 25) + eye(34, 25) + `<circle cx="30" cy="29" r="1.6" fill="${K}"/>` +
    `<path d="M8 6 L20 44" stroke="#86efac" stroke-width="5" stroke-linecap="round"/><path d="M8 6 L20 44" stroke="#f0fdf4" stroke-width="2" stroke-linecap="round"/><rect x="18" y="42" width="5" height="9" rx="1" transform="rotate(-18 20 46)" fill="#9ca3af" ${ink}/>`) },
};
// Which boss guards which floor: each shed its own, then all of them in turn.
// (2026-11-25: "put in Ice Berg as floor number 2 boss") -- the week's order: Fister, Ice Berg, the Golem, the Kraken,
// the Raccoon King, then the rest. A floor's boss can still be picked by hand (DUNGEON PLAN) or from a saved setup.
export const BOSS_ORDER = ['fister', 'iceberg', 'golem', 'kraken', 'raccoonking', 'mimic', 'lich', 'lowballer', 'dragon', 'hydra', 'scalper', 'flipper', 'grader', 'dinged', 'shipping',
  // Next week's (2026-12-06): after the first fifteen, so this week's floors keep their bosses.
  'fisterclaws', 'smashley', 'prettyhippie', 'fisterink', 'squirrel'];
// What each of the first five does when it gets angry.
for (const [id, move] of [['scalper', 'snatch'], ['flipper', 'barrage'], ['dinged', 'chomp'], ['grader', 'curse'], ['shipping', 'trash']]) BOSSES[id].move = move;
export const BOSS_IDS = Object.keys(BOSSES);
export const DEFAULT_BOSS = 'scalper';
export const bossById = id => BOSSES[id] || BOSSES[DEFAULT_BOSS];

// Draws a boss as 8-bit art: the cartoon onto a tiny canvas, shown big with
// pixelated scaling (CSS image-rendering: pixelated on the canvas).
export function drawBoss(canvas, id, { size = 48, holiday = false } = {}) {
  if (!canvas?.getContext) return Promise.resolve(false);
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => { ctx.clearRect(0, 0, size, size); ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, size, size); resolve(true); };
    img.onerror = () => resolve(false);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(holiday ? holidaySvg(id) : bossById(id).svg);
  });
}

// HOLIDAY HAVOC (2026-12-16 and 12-23, store: "Regulars in holiday outfits"): the same regulars, dressed up for
// the season -- a layer over each boss's own art (Santa hats, elf hats, antlers, a red nose, a scarf). Original art.
const santa = (cx, y, w = 26, flop = 1) => `<path d="M${cx - w / 2} ${y + 6} Q${cx - 2} ${y - 9} ${cx + flop * 15} ${y - 2} Q${cx + 4} ${y - 1} ${cx + w / 2} ${y + 6} Z" fill="#d4202c" ${ink}/><rect x="${cx - w / 2 - 2}" y="${y + 3}" width="${w + 4}" height="7" rx="3.5" fill="#f4f4f4" ${ink}/><circle cx="${cx + flop * 15}" cy="${y - 2}" r="4" fill="#f4f4f4" ${ink}/>`;
const elf = (cx, y, w = 26) => `<path d="M${cx - w / 2} ${y + 6} L${cx + 6} ${y - 12} L${cx + w / 2} ${y + 6} Z" fill="#1f8a3c" ${ink}/><rect x="${cx - w / 2 - 2}" y="${y + 3}" width="${w + 4}" height="6" rx="3" fill="#d4202c" ${ink}/><circle cx="${cx + 6}" cy="${y - 13}" r="3" fill="#ffd23a" ${ink}/>`;
const antlers = (cx, y) => [-1, 1].map(s => `<path d="M${cx + s * 8} ${y + 4} L${cx + s * 14} ${y - 10} M${cx + s * 12} ${y - 5} L${cx + s * 20} ${y - 8} M${cx + s * 13} ${y - 8} L${cx + s * 10} ${y - 15}" fill="none" stroke="#7a4a22" stroke-width="4" stroke-linecap="round"/>`).join('');
const nose = (x, y) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#ff2a2a" ${ink}/><circle cx="${x - 1.2}" cy="${y - 1.2}" r="1" fill="#fff"/>`;
const scarf = (cx, y, w = 26) => `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="6" rx="3" fill="#d4202c" ${ink}/><path d="M${cx + w / 2 - 8} ${y + 4} l2 12 h6 l-2 -12 Z" fill="#d4202c" ${ink}/><path d="M${cx - w / 2 + 4} ${y + 1} v4 M${cx - 4} ${y + 1} v4 M${cx + 4} ${y + 1} v4" stroke="#f4f4f4" stroke-width="2"/>`;
export const HOLIDAY_OUTFITS = Object.freeze({
  fister: santa(30, 10) + scarf(31, 39, 24),
  iceberg: antlers(32, 13) + nose(32, 30),
  fisterclaws: elf(31, 13),
  smashley: santa(32, 10, 28) + scarf(32, 41, 22),
  prettyhippie: antlers(32, 14) + nose(32, 32),
  fisterink: elf(31, 14) + scarf(32, 42, 24),
  squirrel: santa(32, 12, 22, -1),
});
// A boss's art with its holiday outfit on top (any boss without one comes back as it is).
export const holidaySvg = id => { const s = bossById(id).svg, o = HOLIDAY_OUTFITS[id]; return o ? s.replace(/<\/svg>$/, `${o}</svg>`) : s; };
