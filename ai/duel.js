// 新しいAI（このブランチの ai/policy.js）と、いまのAI（main の policy.js）を対戦させて勝率を出す。
// 使い方: BASE=/tmp/base/policy.js N=6 node ai/duel.js  → duel.md / duel.json / logs/ を書き出す
// 先読み(search.js)も比べたいときは SEARCH=1（遅い：1戦数秒）
// LOGS=80 : 新しいAIが負けた試合を最大80試合、詳しいログつきで logs/ に保存（0で保存しない）
const fs=require('fs'), path=require('path');
const {Engine,DATA,rolesOf}=require('./sim');
const NEW=require('./policy'), OLD=require(path.resolve(process.env.BASE||'/tmp/base/policy.js'));
const N=+process.env.N||6, SEARCH=process.env.SEARCH==='1', LOGS=process.env.LOGS==null?80:+process.env.LOGS;
const makeSearch=SEARCH?require('./search').makeSearch:null;
const OLDS=SEARCH&&process.env.BASE_SEARCH?require(path.resolve(process.env.BASE_SEARCH)).makeSearch:makeSearch;
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}

// ---- ログ用：盤面をカード名と数字だけにする ----
const NM=c=>{try{return Engine.NM(c)}catch(e){return "?"}};
const slotV=(G,s)=>{ if(!s) return null; let mx=0; try{mx=Engine.maxHP(G,s)}catch(e){} const d=Engine.sd(s)||{};
  const o={name:Engine.sn(s), hp:mx-s.dmg, maxHp:mx, energy:(s.energy||[]).map(NM)}; if(s.tool) o.tool=NM(s.tool);
  if(d.ex) o.ex=true; if(d.mega) o.mega=true; const st=["poison","burn"].filter(k=>s[k]); if(s.rot) st.push(String(s.rot)); if(st.length) o.status=st; return o; };
const sideV=(G,i,full)=>{ const P=G.p[i]; const o={active:slotV(G,P.active), bench:P.bench.map(s=>slotV(G,s)), prizesLeft:(P.prizes||[]).length, deck:P.deck.length, hand:P.hand.length, discardCount:P.discard.length}; if(full) o.discard=P.discard.map(NM); return o; };
const reasonOf=G=>{ if(!G.over) return "決着なし（手数・ターン上限）"; if(G.winner!==0&&G.winner!==1) return "引き分け"; const W=G.p[G.winner], L=G.p[1-G.winner];
  if((W.prizes||[]).length===0) return "サイドを全部取った"; if(!L.active&&!L.bench.length) return "相手の場のポケモンがいなくなった"; if(L.deck.length===0) return "山札切れ"; return "その他"; };

// newSeat: 新AIが座る席(0/1)。-1 なら両方いまのAI（比較用）。戻り値 {win:新AI(または席newSeatAlt)が勝ったら1/負け0/決着なし-1, log?}
async function game(dA,dB,newSeat,seed,withLog,seatOfInterest){
  const cl=x=>JSON.parse(JSON.stringify(x));
  const decks=[dA,dB], dd=decks.map(d=>({name:DATA.decks[d].name,cards:cl(DATA.decks[d].cards)}));
  const pols=[0,1].map(w=>(w===newSeat?NEW:OLD).make(Engine,{},rolesOf(decks[w])));
  const S=SEARCH?[0,1].map(w=>(w===newSeat?makeSearch:OLDS)(Engine,(C,x)=>pols[x],{N:5,R:6,H:4,seed:seed*77+w+1})):null;
  const R=rng(seed), oldR=Math.random; Math.random=R; let G; const steps=[]; let cur=null;
  const ask=async(w,r)=>{ const ans=pols[w].choose(G,w,r);
    if(withLog&&cur&&!G.__sim){ (cur.choices=cur.choices||[]).push({who:w,title:r.title||"",min:r.min,max:r.max,
      items:(r.items||[]).map(x=>x.label||(x.card?NM(x.card):x.slot?Engine.sn(x.slot):"?")),picked:ans}); }
    return ans; };
  try{ G=Engine.createGame(DATA.defs,dd[0],dd[1],{names:["先攻側","後攻側"],rng:R,ask,onLog:()=>{}}); G.ev=()=>{};
    await Engine.setup(G); let n=0,tried={},tt=-1;
    while(!G.over&&n++<3000&&G.turn<=80){ if(G.turn!==tt){tried={};tt=G.turn;}
      const A0=Engine.legalActions(G); if(!A0.length) break; const A=A0.filter(x=>x.t==="end"||x.t==="attack"||(tried[x.label]||0)<2);
      if(withLog){ cur={turn:G.turn,who:G.cur,ai:G.cur===newSeat?"新":"旧",board:[sideV(G,0),sideV(G,1)],hand:G.p[G.cur].hand.map(NM),options:A.map(x=>x.label)}; steps.push(cur); }
      let a; try{ a=S?await S[G.cur].pick(G,A):pols[G.cur].pick(G,A); }catch(e){ a=pols[G.cur].pick(G,A); } a=a||A.find(x=>x.t==="end"); tried[a.label]=(tried[a.label]||0)+1;
      if(withLog){ cur.chose=a.label; cur.logFrom=G.log.length; }
      try{await Engine.doAction(G,a)}catch(e){ if(withLog) cur.error=String(e&&e.message||e).slice(0,200); const e2=Engine.legalActions(G).find(x=>x.t==="end"); if(e2) await Engine.doAction(G,e2); else break;}
      if(withLog){ cur.result=G.log.slice(cur.logFrom).map(l=>l.msg); delete cur.logFrom; } }
  } finally{ Math.random=oldR; }
  const me=newSeat>=0?newSeat:seatOfInterest;
  const win=(!G||!G.over||(G.winner!==0&&G.winner!==1))?-1:(G.winner===me?1:0);
  if(!withLog) return {win};
  return {win, log:{ decks:[dd[0].name,dd[1].name], seed, players:[0,1].map(w=>newSeat<0?"旧":w===newSeat?"新":"旧"),
    winner:G.over&&dd[G.winner]?G.winner:null, winnerName:G.over&&dd[G.winner]?dd[G.winner].name:null, reason:reasonOf(G), turns:G.turn,
    final:[sideV(G,0,true),sideV(G,1,true)], steps }};
}
(async()=>{ const t0=Date.now(), ids=Object.keys(DATA.decks).sort(); let w=0,n=0,stuck=0; const per={}, lost=[];
  for(const a of ids) for(const b of ids){ for(let s=0;s<N/2;s++) for(const seat of [0,1]){
      const seed=1000+s; /* 席を入れ替えても同じ山札順にして、運の差を打ち消す */
      const {win:r}=await game(a,b,seat,seed); if(r<0){stuck++;continue;} n++; w+=r;
      const k=DATA.decks[seat===0?a:b].name; per[k]=per[k]||{w:0,n:0}; per[k].n++; per[k].w+=r;
      if(r===0) lost.push({a,b,seat,seed,deck:k}); } }
  const p=w/n, se=Math.sqrt(p*(1-p)/n), z=(p-.5)/se;
  const verdict=z>2?'✅ 強くなった':z<-2?'❌ 弱くなった':'➖ 差なし（誤差の範囲）';
  const rows=Object.entries(per).map(([k,v])=>[k,v.w/v.n,v.n]).sort((x,y)=>y[1]-x[1]);
  const pc=x=>(x*100).toFixed(1)+'%';
  // ---- 負けた試合のログ ----
  let logNote="";
  if(LOGS>0&&lost.length){ fs.rmSync('logs',{recursive:true,force:true}); fs.mkdirSync('logs',{recursive:true});
    // 同じ山札順・同じ席で、いまのAIなら勝てたか（旧AI同士で同じ試合をやり直す）
    for(const L of lost){ const {win}=await game(L.a,L.b,-1,L.seed,false,L.seat); L.oldWins=win===1; }
    // デッキごとに均等に、旧AIなら勝てた試合を優先して選ぶ
    const byDeck={}; for(const L of lost)(byDeck[L.deck]=byDeck[L.deck]||[]).push(L);
    for(const k in byDeck) byDeck[k].sort((x,y)=>(y.oldWins?1:0)-(x.oldWins?1:0));
    const pick=[]; let round=0; while(pick.length<LOGS){ let any=false; for(const k of Object.keys(byDeck).sort()){ const L=byDeck[k][round]; if(L&&pick.length<LOGS){pick.push(L);any=true;} } if(!any) break; round++; }
    const index=[];
    for(const [i,L] of pick.entries()){ const nw=await game(L.a,L.b,L.seat,L.seed,true); const od=await game(L.a,L.b,-1,L.seed,true,L.seat); /* 同じ山札順・同じ席で、両方いまのAIだった場合 */
      const f=`logs/${String(i+1).padStart(3,'0')}.json`;
      fs.writeFileSync(f,JSON.stringify({id:i+1,newAiDeck:L.deck,newAiSeat:L.seat===0?"先攻側":"後攻側",seed:L.seed,oldAiWouldWin:L.oldWins,new:nw.log,old:od.log}));
      index.push({file:f.slice(5),deck:L.deck,vs:DATA.decks[L.seat===0?L.b:L.a].name,seat:L.seat===0?"先攻側":"後攻側",seed:L.seed,oldAiWouldWin:L.oldWins,reason:nw.log.reason,turns:nw.log.turns}); }
    fs.writeFileSync('logs/index.json',JSON.stringify(index,null,1));
    const ow=pick.filter(x=>x.oldWins).length;
    logNote=`\n負けた試合のログ：${pick.length}試合（うち旧AIなら勝てた試合 ${ow}）。Actions の Artifacts「duel-logs」からダウンロードできます。\n`; }
  let md=`## AI対戦チェック ${SEARCH?'（先読みあり）':'（ルールAI）'}\n\n**新しいAI vs 取り込み先のAI：${pc(p)}**（${n}戦、±${(se*196).toFixed(1)}%）→ ${verdict}\n\n`+
    `全デッキの組み合わせ×先攻後攻入れ替えで、片方だけ新しいAIを使って対戦。決着なし ${stuck}戦。${((Date.now()-t0)/60e3).toFixed(1)}分\n`+logNote+
    `\n<details><summary>デッキ別（新しいAIが使ったときの勝率）</summary>\n\n| デッキ | 勝率 | 戦数 |\n|---|---|---|\n`+rows.map(r=>`| ${r[0]} | ${pc(r[1])} | ${r[2]} |`).join('\n')+`\n\n</details>\n`;
  fs.writeFileSync('duel.md',md); fs.writeFileSync('duel.json',JSON.stringify({p,n,stuck,per},null,1)); console.log(md);
})();
