// 新しいAI（このブランチの ai/policy.js）と、いまのAI（main の policy.js）を対戦させて勝率を出す。
// 使い方: BASE=/tmp/base/policy.js N=4 node ai/duel.js  → duel.md / duel.json を書き出す
// 先読み(search.js)も比べたいときは SEARCH=1（遅い：1戦数秒）
const fs=require('fs'), path=require('path');
const {Engine,DATA,rolesOf}=require('./sim');
const NEW=require('./policy'), OLD=require(path.resolve(process.env.BASE||'/tmp/base/policy.js'));
const N=+process.env.N||6, SEARCH=process.env.SEARCH==='1';
const makeSearch=SEARCH?require('./search').makeSearch:null;
const OLDS=SEARCH&&process.env.BASE_SEARCH?require(path.resolve(process.env.BASE_SEARCH)).makeSearch:makeSearch;
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}
// newSeat: 新AIが座る席(0=先攻側の席,1=後攻側の席)。戻り値: 新AIが勝ったら1, 負け0, 決着なし-1
async function game(dA,dB,newSeat,seed){
  const cl=x=>JSON.parse(JSON.stringify(x));
  const decks=[dA,dB], dd=decks.map(d=>({name:DATA.decks[d].name,cards:cl(DATA.decks[d].cards)}));
  const pols=[0,1].map(w=>(w===newSeat?NEW:OLD).make(Engine,{},rolesOf(decks[w])));
  const S=SEARCH?[0,1].map(w=>(w===newSeat?makeSearch:OLDS)(Engine,(C,x)=>pols[x],{N:5,R:6,H:4,seed:seed*77+w+1})):null;
  const R=rng(seed), oldR=Math.random; Math.random=R; let G;
  try{ G=Engine.createGame(DATA.defs,dd[0],dd[1],{names:["A","B"],rng:R,ask:async(w,r)=>pols[w].choose(G,w,r),onLog:()=>{}}); G.ev=()=>{};
    await Engine.setup(G); let steps=0,tried={},tt=-1;
    while(!G.over&&steps++<3000&&G.turn<=80){ if(G.turn!==tt){tried={};tt=G.turn;}
      const A0=Engine.legalActions(G); if(!A0.length) break; const A=A0.filter(x=>x.t==="end"||x.t==="attack"||(tried[x.label]||0)<2);
      let a; try{ a=S?await S[G.cur].pick(G,A):pols[G.cur].pick(G,A); }catch(e){ a=pols[G.cur].pick(G,A); } a=a||A.find(x=>x.t==="end"); tried[a.label]=(tried[a.label]||0)+1;
      try{await Engine.doAction(G,a)}catch(e){const e2=Engine.legalActions(G).find(x=>x.t==="end"); if(e2) await Engine.doAction(G,e2); else break;} }
  } finally{ Math.random=oldR; }
  if(!G||!G.over) return -1; return G.winner===newSeat?1:0;
}
(async()=>{ const t0=Date.now(), ids=Object.keys(DATA.decks).sort(); let w=0,n=0,stuck=0; const per={};
  for(const a of ids) for(const b of ids){ for(let s=0;s<N/2;s++) for(const seat of [0,1]){
      const r=await game(a,b,seat,1000+s); /* 席を入れ替えても同じ山札順にして、運の差を打ち消す */ if(r<0){stuck++;continue;} n++; w+=r;
      const k=DATA.decks[seat===0?a:b].name; per[k]=per[k]||{w:0,n:0}; per[k].n++; per[k].w+=r; } }
  const p=w/n, se=Math.sqrt(p*(1-p)/n), z=(p-.5)/se;
  const verdict=z>2?'✅ 強くなった':z<-2?'❌ 弱くなった':'➖ 差なし（誤差の範囲）';
  const rows=Object.entries(per).map(([k,v])=>[k,v.w/v.n,v.n]).sort((x,y)=>y[1]-x[1]);
  const pc=x=>(x*100).toFixed(1)+'%';
  let md=`## AI対戦チェック ${SEARCH?'（先読みあり）':'（ルールAI）'}\n\n**新しいAI vs いまのAI：${pc(p)}**（${n}戦、±${(se*196).toFixed(1)}%）→ ${verdict}\n\n`+
    `全デッキの組み合わせ×先攻後攻入れ替えで、片方だけ新しいAIを使って対戦。決着なし ${stuck}戦。${((Date.now()-t0)/60e3).toFixed(1)}分\n\n`+
    `<details><summary>デッキ別（新しいAIが使ったときの勝率）</summary>\n\n| デッキ | 勝率 | 戦数 |\n|---|---|---|\n`+rows.map(r=>`| ${r[0]} | ${pc(r[1])} | ${r[2]} |`).join('\n')+`\n\n</details>\n`;
  fs.writeFileSync('duel.md',md); fs.writeFileSync('duel.json',JSON.stringify({p,n,stuck,per},null,1)); console.log(md);
})();
