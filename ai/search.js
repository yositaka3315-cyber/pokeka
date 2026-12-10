// 先読み：迷う場面で候補ごとに盤面をコピーして数ターン試し打ちし、勝ちやすい手を選ぶ
function makeSearch(Engine,polFor,opt={}){
  const N=opt.N||5, R=opt.R||6, H=opt.H||4;
  let seed=opt.seed||12345; const rnd=()=>{seed^=seed<<13;seed>>>=0;seed^=seed>>17;seed^=seed<<5;seed>>>=0;return seed/4294967296};
  const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  function clone(G,me){
    const H0={}; for(const k in G) if(typeof G[k]!=='function') H0[k]=G[k];
    const C=structuredClone(H0);
    // 見えない情報をまぜる（相手の手札・山札・サイド、自分の山札・サイド）
    const op=C.p[1-me]; { const pool=shuf([...op.hand,...op.deck,...op.prizes]); const h=op.hand.length,pz=op.prizes.length; op.hand.splice(0,h,...pool.splice(0,h)); op.prizes.splice(0,pz,...pool.splice(0,pz)); op.deck.splice(0,op.deck.length,...pool); }
    const my=C.p[me]; { const pool=shuf([...my.deck,...my.prizes]); const pz=my.prizes.length; my.prizes.splice(0,pz,...pool.splice(0,pz)); my.deck.splice(0,my.deck.length,...pool); }
    C.rng=()=>rnd(); C.ev=()=>{}; C.undo=null; C.lastBoard=null;
    C.ask=async(w,r)=>polFor(C,w).choose(C,w,r);
    return C;
  }
  function evalG(C,me){ if(C.over) return C.winner===me?1:C.winner===1-me?-1:0;
    const my=C.p[me],op=C.p[1-me]; let v=(op.prizes.length-my.prizes.length)*0.12;
    const hpl=s=>{try{return (Engine.maxHP(C,s)-s.dmg)/Engine.maxHP(C,s)}catch(e){return 0}};
    v+=0.03*((my.active?hpl(my.active):0)-(op.active?hpl(op.active):0));
    v+=0.01*(my.bench.length-op.bench.length);
    return Math.max(-0.95,Math.min(0.95,v)); }
  async function rollout(C,me,first){
    const t0=C.turn; let steps=0, tried={}, tt=-1;
    try{
      if(first){ await Engine.doAction(C,first); }
      while(!C.over&&C.turn<t0+H&&steps++<400){ if(C.turn!==tt){tried={};tt=C.turn;}
        const A0=Engine.legalActions(C); if(!A0.length) break;
        const A=A0.filter(x=>x.t==="end"||x.t==="attack"||(tried[x.label]||0)<2);
        const a=polFor(C,C.cur).pick(C,A)||A.find(x=>x.t==="end"); tried[a.label]=(tried[a.label]||0)+1;
        try{ await Engine.doAction(C,a); }catch(e){ const e2=Engine.legalActions(C).find(x=>x.t==="end"); if(e2) await Engine.doAction(C,e2); else break; }
      }
    }catch(e){ return -0.5; }
    return evalG(C,me);
  }
  // 候補：ヒューリスティックの一手＋攻撃の各ワザ＋にげる＋入れ替え系＋サポート各種＋番を終える
  function candidates(G,A,h){
    const seen=new Set(), out=[]; const add=a=>{ if(!a) return; const k=a.t+"|"+a.label; if(seen.has(k)) return; seen.add(k); out.push(a); };
    add(h);
    const key=A.filter(x=>x.t==="attack"); key.forEach(add);
    A.filter(x=>x.t==="retreat").forEach(add);
    A.filter(x=>x.t==="sup").forEach(add);
    A.filter(x=>x.t==="ability"&&/入れ替え/.test(x.label||"")).forEach(add);
    return out.slice(0,N);
  }
  async function pick(G,A){
    const me=G.cur, pol=polFor(G,me); const h=pol.pick(G,A);
    if(!h) return h;
    // 迷う場面だけ考える：攻撃・サポート・にげるが候補にあるとき
    if(!A.some(x=>x.t==="attack"||x.t==="sup"||x.t==="retreat")) return h;
    const C0=candidates(G,A,h); if(C0.length<2) return h;
    let best=h, bv=-9;
    for(const a of C0){ let s=0; for(let r=0;r<R;r++){ const C=clone(G,me); const idx=A.indexOf(a); const A2=Engine.legalActions(C); const a2=A2.find(x=>x.t===a.t&&x.label===a.label); if(!a2){s-=1;continue;} s+=await rollout(C,me,a2); } const v=s/R+(a===h?0.02:0); if(v>bv){bv=v;best=a;} }
    return best;
  }
  return {pick};
}
module.exports={makeSearch};
