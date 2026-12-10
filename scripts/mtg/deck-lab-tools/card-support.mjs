// An automated card must run every supported face without asking for a manual ability.
export function unsupportedCard(engine,card){
 const front=engine.support(card);
 if(front.kind==='manual')return {reason:front.reason,lines:front.unknown||[front.line||front.reason]};
 const profiles=[front];
 if(card.card_faces?.length===2&&(card.layout==='transform'||front.modal||front.aftermath))
  profiles.push(engine.support({...card,face:1}));
 const lines=profiles.flatMap(p=>(p.abilities||[]).filter(a=>a.byHand).map(a=>a.text));
 if(lines.length)return {reason:'Activated ability is manual',lines};
 return null;
}
