// 特定デッキだけで、変更前（取り込み先）と変更後のAIを比べる。
// 使い方: DECK=ドラパルト BASE=/tmp/base/policy.js N=20 node ai/deckcheck.js → deckcheck.md
// そのデッキ側だけ新AI/旧AIを入れ替え、相手（旧AI）・相手デッキ・山札順・席は同じにして、勝ち負けがどう変わったかを数える。
const fs=require('fs'), path=require('path');
const {Engine,DATA,rolesOf}=require('./sim');
const NEW=require('./policy'), OLD=require(path.resolve(process.env.BASE||'/tmp/base/policy.js'));
const N=+process.env.N||20, RX=new RegExp(process.env.DECK||'ドラパルト');
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}
async function game(dA,dB,seat,useNew,seed,stats){
  const cl=x=>JSON.parse(JSON.stringify(x)), decks=[dA,dB], dd=decks.map(d=>({name:DATA.decks[d].name,cards:cl(DATA.decks[d].cards)}));
  const pols=[0,1].map(w=>(w===seat&&useNew?NEW:OLD).make(Engine,{},rolesOf(decks[w])));
  const R=rng(seed), oR=Math.random; Math.random=R; let G, myTurns=0, firstAtk=0;
  try{ G=Engine.createGame(DATA.defs,dd[0],dd[1],{names:["A","B"],rng:R,ask:async(w,r)=>pols[w].choose(G,w,r),onLog:()=>{}}); G.ev=()=>{};
    await Engine.setup(G); let n=0,tried={},tt=-1;
    while(!G.over&&n++<3000&&G.turn<=80){ if(G.turn!==tt){tried={};tt=G.turn; if(G.cur===seat) myTurns++;}
      const A0=Engine.legalActions(G); if(!A0.length) break; const A=A0.filter(x=>x.t==="end"||x.t==="attack"||(tried[x.label]||0)<2);
      let a=pols[G.cur].pick(G,A)||A.find(x=>x.t==="end"); tried[a.label]=(tried[a.label]||0)+1;
      if(G.cur===seat&&a.t==="attack"&&!firstAtk) firstAtk=myTurns;
      try{await Engine.doAction(G,a)}catch(e){const e2=Engine.legalActions(G).find(x=>x.t==="end"); if(e2) await Engine.doAction(G,e2); else break;} }
  } finally{ Math.random=oR; }
  if(stats) stats.atk.push(firstAtk||null);
  return (!G.over||(G.winner!==0&&G.winner!==1))?-1:(G.winner===seat?1:0);
}
(async()=>{ const ids=Object.keys(DATA.decks).sort(), mine=ids.filter(d=>RX.test(DATA.decks[d].name)); if(!mine.length){console.log('デッキが見つからない:',RX);process.exit(1);}
  const t0=Date.now(); let nw=0,ow=0,n=0,lw=0,wl=0; const sN={atk:[]}, sO={atk:[]}; const opp={};
  for(const d of mine) for(const o of ids) for(let s=0;s<N/2;s++) for(const seat of [0,1]){
    const [a,b]=seat===0?[d,o]:[o,d], seed=2000+s;
    const r1=await game(a,b,seat,true,seed,sN), r0=await game(a,b,seat,false,seed,sO); if(r1<0||r0<0) continue;
    n++; nw+=r1; ow+=r0; if(r0===0&&r1===1) lw++; if(r0===1&&r1===0) wl++;
    const k=DATA.decks[o].name; opp[k]=opp[k]||{n:0,nw:0,ow:0}; opp[k].n++; opp[k].nw+=r1; opp[k].ow+=r0; }
  const pc=x=>(x*100).toFixed(1)+'%', avg=a=>{const v=a.filter(x=>x); return v.length?(v.reduce((x,y)=>x+y,0)/v.length).toFixed(2):'-';}, none=a=>a.filter(x=>!x).length;
  const flips=lw+wl, z=flips?(lw-wl)/Math.sqrt(flips):0, verdict=z>2?'✅ 良くなった':z<-2?'❌ 悪くなった':'➖ 差なし';
  let md=`## デッキ別チェック：${DATA.decks[mine[0]].name}\n\n**変更前 ${pc(ow/n)} → 変更後 ${pc(nw/n)}**（${n}戦、相手は旧AI、相手デッキ・山札順・席は同じ）→ ${verdict}\n\n`+
    `- 負け→勝ち **${lw}** 戦 ／ 勝ち→負け **${wl}** 戦\n`+
    `- 最初にワザを使った自分の番（平均）：変更前 ${avg(sO.atk)} → 変更後 ${avg(sN.atk)}。一度もワザを使えなかった試合：${none(sO.atk)} → ${none(sN.atk)}\n`+
    `- ${((Date.now()-t0)/60e3).toFixed(1)}分\n\n<details><summary>相手デッキ別</summary>\n\n| 相手 | 変更前 | 変更後 | 戦数 |\n|---|---|---|---|\n`+
    Object.entries(opp).sort((x,y)=>(y[1].nw-y[1].ow)-(x[1].nw-x[1].ow)).map(([k,v])=>`| ${k} | ${pc(v.ow/v.n)} | ${pc(v.nw/v.n)} | ${v.n} |`).join('\n')+`\n\n</details>\n`;
  fs.writeFileSync('deckcheck.md',md); console.log(md); })();
