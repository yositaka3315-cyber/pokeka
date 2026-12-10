// 先読みAI同士の相性表（シャード分割）。SHARD/NS/N/BUDGET_MIN
const fs=require('fs'); const {Engine,DATA,rolesOf}=require('./sim'); const {make}=require('./policy'); const {makeSearch}=require('./search');
const SHARD=+process.env.SHARD||0, NS=+process.env.NS||20, N=+process.env.N||100, BUDGET=(+process.env.BUDGET_MIN||320)*60e3;
const OUT=process.env.OUT||`results/shard-${String(SHARD).padStart(2,'0')}.json`; fs.mkdirSync('results',{recursive:true});
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>17;s^=s<<5;s>>>=0;return s/4294967296}}
async function game(dA,dB,seed){
  const cl=x=>JSON.parse(JSON.stringify(x));
  const da={name:DATA.decks[dA].name,cards:cl(DATA.decks[dA].cards)}, db={name:DATA.decks[dB].name,cards:cl(DATA.decks[dB].cards)};
  const pols=[make(Engine,{},rolesOf(dA)),make(Engine,{},rolesOf(dB))]; const polFor=(C,w)=>pols[w];
  const S=makeSearch(Engine,polFor,{N:5,R:10,H:4,seed:seed*77+1});
  const R=rng(seed); const oldR=Math.random; Math.random=R; let G;
  try{ G=Engine.createGame(DATA.defs,da,db,{names:["A","B"],rng:R,ask:async(w,r)=>pols[w].choose(G,w,r),onLog:()=>{}}); G.ev=()=>{};
    await Engine.setup(G); let steps=0,tried={},tt=-1;
    while(!G.over&&steps++<3000&&G.turn<=80){ if(G.turn!==tt){tried={};tt=G.turn;}
      const A0=Engine.legalActions(G); if(!A0.length) break; const A=A0.filter(x=>x.t==="end"||x.t==="attack"||(tried[x.label]||0)<2);
      let a; try{ a=await S.pick(G,A); }catch(e){ a=pols[G.cur].pick(G,A); } a=a||A.find(x=>x.t==="end"); tried[a.label]=(tried[a.label]||0)+1;
      try{await Engine.doAction(G,a)}catch(e){const e2=Engine.legalActions(G).find(x=>x.t==="end"); if(e2) await Engine.doAction(G,e2); else break;} }
  } finally{ Math.random=oldR; }
  return G&&G.over?G.winner:-1;
}
(async()=>{ const t0=Date.now(); const ids=Object.keys(DATA.decks).sort(); const res=fs.existsSync(OUT)?JSON.parse(fs.readFileSync(OUT)):{}; let k=0;
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){ if((k++)%NS!==SHARD) continue; const a=ids[i],b=ids[j],key=a+'|'+b; if(res[key]) continue;
    if(Date.now()-t0>BUDGET){ console.log('time budget reached'); break; }
    let af=0,nf=0,as=0,ns=0,stuck=0;
    for(let s=0;s<N/2;s++){ const r1=await game(a,b,100000+s); if(r1<0)stuck++; else {nf++; if(r1===0)af++;}
      const r2=await game(b,a,200000+s); if(r2<0)stuck++; else {ns++; if(r2===1)as++;} }
    res[key]={af,nf,as,ns,stuck}; fs.writeFileSync(OUT,JSON.stringify(res));
    console.log(key,DATA.decks[a].name,'vs',DATA.decks[b].name,Math.round((af+as)/(nf+ns)*100)+'%',((Date.now()-t0)/60e3).toFixed(1)+'min'); }
  console.log('done',Object.keys(res).length);
})();
