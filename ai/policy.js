// パラメータつきAI（サイトのAIと同じ骨組み。Wで動きを変える）
const BASE={bench:4,drawHand:5,drawHand2:2,lowDeck:8,useItems:1,useAbil:1,enActive:100,enNeed:10,enVal:1,boss:1,setupEx:100,retreat:1,toolActive:1,stadium:1,evoFirst:1,itemBeforeSup:1,supAlways:0};
function make(Engine,W0,ROLES,G0){
  const W={...BASE,...W0}; const RL=ROLES||{}; let CG=null;
  const D=c=>c&&Engine.DEFS[c.n]||{};
  const sd=s=>s?Engine.sd(s):{};
  const hp=(G,s)=>{try{return Engine.maxHP(G,s)-s.dmg}catch(e){return 999}};
  const best=s=>CG?bestAtk(CG,s):Math.max(0,...(sd(s).attacks||[]).map(a=>a.dmg||0));
  const need=s=>{const at=sd(s).attacks||[];if(!at.length)return 0;const b=at.reduce((m,a)=>(a.dmg||0)>=(m.dmg||0)?a:m,at[0]);return Math.max(0,(b.cost||[]).length-s.energy.length)};
  const val=s=>{const d=sd(s);return (d.mega?40:0)+(d.ex?25:0)+(d.stage==="stage2"?20:d.stage==="stage1"?10:0)+best(s)/10};

  const NMd=c=>D(c).name||"";
  const IMP={atk:5,sub:4,accel:4,eng:4,line:4,srch:2,draw:2,disrupt:2,gust:2,switch:1,recov:1,tech:2,stad:1,ene:1};
  // ワザの文から「弾」になるカード名を拾う（例：マキシの熱血、ロケット団）
  let AMC=null,AMK=null;
  const AMM=new Map(); const ammoOf=P=>{ if(AMM.has(P)) return AMM.get(P); const v=ammoOf0(P); AMM.set(P,v); return v; };
  const ammoOf0=P=>{const out=new Set();const all=[...P.hand,...P.deck,...P.discard,...(P.prizes||[])].map(c=>D(c)).concat(Engine.field(P).map(s=>sd(s)));for(const dd of all)for(const a of (dd.attacks||[])){const m=(a.text||"").match(/手札から、?(?:名前に)?「(.+?)」/);if(m)out.add(m[1]);}return out;};
  const AM0=P=>ammoOf(P);
  const EVH={}; const evoHigh=n=>{ if(n in EVH) return EVH[n]; let r=false; for(const k in Engine.DEFS){ const e=Engine.DEFS[k]; if((e.evolvesFrom||[]).includes(n)&&(IMP[RL[e.name]]||0)>=4){ r=true; break; } } return EVH[n]=r; };
  const imp=(P,c)=>{const n=NMd(c);let v=IMP[RL[n]]||1;for(const a of ammoOf(P)) if(n.includes(a)) v+=6;return v;};
  // ワザの見込みダメージ（文から読む）
  function estDmg(G,s,at){ if(!at) return 0; const P=G.p.find(p=>Engine.field(p).includes(s))||G.p[G.cur], t=at.text||"", base=at.dmg||0; let m;
    const hand=P.hand.map(NMd), disc=P.discard.map(NMd);
    if((m=t.match(/手札から、?名前に「(.+?)」とつく.*?を好きなだけトラッシュし、その枚数×(\d+)/))) return hand.filter(n=>n.includes(m[1])).length*+m[2];
    if((m=t.match(/手札から「(.+?)」を好きなだけ.*?その枚数×(\d+)ダメージ追加/))) return base+hand.filter(n=>n===m[1]).length*+m[2];
    if((m=t.match(/手札から「(.+?)」を1枚選び.*?(\d+)ダメージ追加/))) return base+(hand.includes(m[1])?+m[2]:0);
    if((m=t.match(/トラッシュにある、?名前に「(.+?)」とつくサポートの枚数×(\d+)/))) return disc.filter(n=>n.includes(m[1])).length*+m[2];
    if((m=t.match(/ダメカンの数×(\d+)/))) return Math.round(s.dmg/10)*+m[1];
    if((m=t.match(/自分のベンチの「(.+?)」が持つワザ/))){ let b=0; for(const q of P.bench){ if(!Engine.sn(q).includes(m[1].replace('のポケモン',''))&&!(sd(q).name||'').includes(m[1].replace('のポケモン',''))) continue; for(const a2 of (sd(q).attacks||[])) if(a2.name!==at.name&&!/ベンチの/.test(a2.text||'')) b=Math.max(b,estDmg(G,q,a2)); } return b; }
    return base; }
  // ベンチも狙えるワザ：「相手の（ベンチ）ポケモン1匹に（も）、Nダメージ」「ダメカンをN個のせる」→ {n:ベンチに入るダメージ, counters:ダメカンか}
  function snipeOf(at){ const t=(at&&at.text)||""; let m=t.match(/相手の(?:ベンチ)?ポケモン1匹に(?:も)?、(\d+)ダメージ/); if(m) return {n:+m[1],counters:false};
    m=t.match(/相手の(?:ベンチ)?ポケモン1匹に、ダメカンを(\d+)個のせる/); if(m) return {n:10*m[1],counters:true};
    m=t.match(/相手のポケモンを(\d+)回選び.*?選んだ回数×(\d+)ダメージ/); if(m) return {n:m[1]*m[2],counters:true,per:+m[2],times:+m[1],any:true}; return null; }
  // ワザ at で、相手のベンチ s に実際に入るダメージ（ベンチは弱点・抵抗力なし。軽減などはエンジンで計算）
  function snipeDmg(G,att,at,s){ const sp=snipeOf(at); if(!sp) return 0; if(sp.counters) return sp.n;
    const pi=G.p.findIndex(p=>Engine.field(p).includes(att)), oi=1-pi; const I=Engine.INT&&Engine.INT(); if(pi<0||!I||!I.calcDamage) return sp.n;
    try{ return I.calcDamage(G,{G,P:G.p[pi],O:G.p[oi],pi,oi,att,atk:at,a:at},s,sp.n); }catch(e){ return sp.n; } }
  // ワザ at で取れるサイドの見込み（前を倒す＋ベンチ狙撃で倒す）
  function prizeGain(G,att,at){ const O=G.p[1-G.p.findIndex(p=>Engine.field(p).includes(att))]; if(!O||!O.active) return 0; let g=0;
    if(realDmg(G,att,at,O.active)>=hp(G,O.active)) g+=prizes(O.active);
    const sp=snipeOf(at);
    if(sp&&sp.any){ // 回数を振り分けるワザ：倒せる相手を、取れるサイドの多い順に予算内で
      let left=sp.times, g2=0; for(const s of [O.active,...O.bench].sort((x,y)=>prizes(y)-prizes(x))){ const k=Math.ceil(hp(G,s)/sp.per); if(k<=left){ left-=k; g2+=prizes(s); } } return Math.max(g,g2); }
    if(sp) g+=Math.max(0,...O.bench.map(s=>snipeDmg(G,att,at,s)>=hp(G,s)?prizes(s):0)); return g; }
  // 相手 t がバトル場にいるとして、ワザ at で実際に入るダメージ（エンジンの計算をそのまま使う）。失敗したら見込みダメージ
  function realDmg(G,att,at,t){ const base=estDmg(G,att,at); if(!base) return 0;
    const pi=G.p.findIndex(p=>Engine.field(p).includes(att)), oi=1-pi, P=G.p[pi], O=G.p[oi]; if(pi<0||!O.active) return base;
    const I=Engine.INT&&Engine.INT(); if(!I||!I.calcDamage) return base;
    const bi=O.bench.indexOf(t), act=O.active;
    try{ if(bi>=0){ O.active=t; O.bench[bi]=act; }
      return I.calcDamage(G,{G,P,O,pi,oi,att,atk:at,a:at},t,base); }
    catch(e){ return base; }
    finally{ if(bi>=0){ O.bench[bi]=t; O.active=act; } } }
  function bestAtk(G,s){ const at=sd(s).attacks||[]; let b=0; for(const a of at) b=Math.max(b,estDmg(G,s,a)); return b; }
  // ボス使用時に選んだ相手を、その効果の選択に引き継ぐ。
  let bossTarget=null;
  const prizes=s=>sd(s).mega?3:sd(s).ex?2:1;
  function choose(G,who,req){ CG=G;
    const it=req.items||[],n=it.length,t=req.title||""; if(!n) return [];
    const want=Math.max(req.min||0,Math.min(req.max||0,n)); const idx=[...it.keys()];
    if(req.options){ if(it.some(x=>/枚/.test(x.label||""))) return [n-1];
      const nums=idx.map(i=>{const m=(it[i].label||"").match(/（(\d+)/);return m?+m[1]:-1}); if(nums.some(v=>v>0)) return [nums.indexOf(Math.max(...nums))];
      const no=idx.find(i=>/(使わない|しない|いいえ|やめる)/.test(it[i].label||"")), yes=idx.find(i=>/(使う|する|はい)/.test(it[i].label||""));
      return [yes!=null?yes:no!=null&&n>1?idx.find(i=>i!==no):0]; }
    const P=G.p[who], mine=s=>Engine.field(P).includes(s);
    if(G.curAtk&&/(好きなだけ|見せる)/.test(t)&&!it.some(x=>x.slot)){ let k=Math.max(req.min||0,Math.min(req.max||0,n));
      try{ const att=G.curAtk.att, O=G.p[1-who]; const ats=sd(att).attacks||[]; const a2=ats.find(q=>/その枚数×(\d+)/.test(q.text||"")); if(a2&&O.active){ const unit=+(a2.text.match(/その枚数×(\d+)/)[1]); const base=/追加/.test(a2.text)?(a2.dmg||0):0; const left=hp(G,O.active); const needK=Math.max(1,Math.ceil((left-base)/unit)); if(needK<=k) k=Math.max(req.min||0,needK); } }catch(e){}
      return idx.slice(0,k); }
    // ダメカンを1個ずつ振り分ける（ファントムダイブ等）：残りの個数で倒しきれる相手を、取れるサイドが多い順・必要数が少ない順に（改善案#3）
    const dc=t.match(/ダメカンをのせる.*（(\d+)\/(\d+)個目）/);
    if(dc&&it.length&&it.every(x=>x.slot)){ const k=+dc[1], N=+dc[2], left=N-k+1;
      const planned=x=>{const m=(x.label||"").match(/予定 (\d+)個/); return m?+m[1]:0;};
      const sc2=x=>{ const s=x.slot; if(mine(s)) return -1e9; const rem=hp(G,s)-planned(x)*10; if(rem<=0) return -1000-planned(x);
        const needN=Math.ceil(rem/10); if(needN<=left) return 10000+prizes(s)*1000-needN*10+val(s);
        return 500-rem+val(s)+(planned(x)?50:0); };
      let bi=0; it.forEach((x,i)=>{ if(sc2(x)>sc2(it[bi])) bi=i; }); return [bi]; }
    if(bossTarget&&who===G.cur&&want===1){
      const i=it.findIndex(x=>x.slot===bossTarget);
      if(i>=0){ bossTarget=null; return [i]; }
    }
    const sc=i=>{const x=it[i];
      if(x.slot){const s=x.slot,own=mine(s);
        if(/(バトル場|前に出|入れ替え|新しい)/.test(t)&&own) {
          // 主力ワザの必要枚数を満たし、打点がある交代先を優先する。
          const ready=need(s)===0;
          return (ready&&best(s)>0?1000:0)+val(s)*(ready?2:1)+s.energy.length*5-s.dmg/10;
        }
        if(/(エネ|つける)/.test(t)&&own) return (s===P.active?30:0)+val(s)+need(s)*8;
        if(/回復/.test(t)&&own) return s.dmg;
        if(!own){ const ca=G.curAtk; const sp=ca&&ca.at&&snipeOf(ca.at);
          if(sp&&sp.any){ ca.__p=ca.__p||new Map(); const got=(ca.__p.get(s)||0)*sp.per, needN=Math.ceil(Math.max(0,hp(G,s)-got)/sp.per);
            return needN>0?8000+prizes(s)*100-needN*10:500-hp(G,s); }
          if(sp&&ca.att){ const d=snipeDmg(G,ca.att,ca.at,s); if(d>=hp(G,s)) return 5000+prizes(s)*100+val(s); }
          return 1000-hp(G,s)+val(s); }
        return val(s);}
      const d=D(x.card);
      if(/バトル場/.test(t)&&d.kind==="pokemon") return (d.ex||d.mega?0:W.setupEx)+(d.hp||0)/10-(d.retreat||0)*3;
      if(/(トラッシュ|捨て|戻す|山札の下)/.test(t)&&!/(加え|手札に)/.test(t)) return -imp(P,x.card)*10+(d.kind==="energy"?-3:0);
      let ib=imp(P,x.card)*6;
      if(d.kind==="pokemon"&&d.stage==="basic"&&evoHigh(d.name)) ib+=20;
      if(d.kind==="pokemon") return ib+(d.mega?40:0)+(d.ex?20:0)+(d.stage==="stage2"?15:d.stage==="stage1"?10:0)+(Engine.field(P).some(s=>(d.evolvesFrom||[]).includes(Engine.sn(s)))?50:0);
      if(d.kind==="energy"||d.kind==="special") return ib+15; if(d.kind==="supporter") return ib+20; return ib+10;};
    const order=idx.sort((a,b)=>sc(b)-sc(a));
    let k=want; if(/(トラッシュ|捨て)/.test(t)&&!/(加え|手札に)/.test(t)) k=Math.max(req.min||0,Math.min(k,req.min||0));
    if(/バトル場/.test(t)&&!/ベンチ/.test(t)) k=Math.max(1,req.min||1);
    const out=order.slice(0,Math.max(req.min||0,k));
    // 回数を振り分けるワザ（オイルマシンガン等）：選んだ回数を覚えて、倒しきったら次の相手へ
    const ca=G.curAtk, sp=ca&&ca.at&&snipeOf(ca.at); if(sp&&sp.any){ ca.__p=ca.__p||new Map(); for(const i of out){ const sl=it[i]&&it[i].slot; if(sl&&!mine(sl)) ca.__p.set(sl,(ca.__p.get(sl)||0)+1); } }
    return out;
  }
  function pick(G,A){ CG=G; bossTarget=null;
    const P=G.p[G.cur],O=G.p[1-G.cur],a=P.active,by=t=>A.filter(x=>x.t===t),nm=x=>x.card?Engine.NM(x.card):"";
    const ev=by("evolve").concat(by("candy"));
    // 進化の順番：メガ → ふしぎなアメで2進化（特性やワザがすぐ使える。1進化は別のたね用に残る）→ ふつうの進化（改善案#10）
    const evS=x=>{ const d=D(x.evo||x.card); return (d.mega?100:0)+(x.t==="candy"||d.stage==="stage2"?50:0)+(d.ability?5:0); };
    const low=P.deck.length<=W.lowDeck&&P.hand.length>2;
    // 進化させる前に、そのポケモンの特性（ドロンチの「ていさつしれい」等）がこの番まだ使えるなら先に使う。進化すると特性が消える（改善案#15）
    if(W.evoFirst&&ev.length&&!low&&W.useAbil){ const evSlots=new Set(ev.map(x=>x.slot).filter(Boolean));
      const pre=by("ability").find(x=>x.slot&&evSlots.has(x.slot)&&!/(入れ替える|きぜつ|トラッシュする)/.test(((sd(x.slot).abilities||[]).find(q=>q.name===x.name)||{}).text||""));
      if(pre) return pre; }
    if(W.evoFirst&&ev.length) return ev.sort((x,y)=>evS(y)-evS(x))[0];
    const abTxt=x=>{const s0=x.slot; const ab0=s0?(sd(s0).abilities||[]).find(q=>q.name===x.name):null; return ab0?ab0.text||"":""};
    const selfSw=x=>/(自分の(ベンチ|バトル)|このポケモンをバトルポケモンと)[^。]*入れ替える/.test(abTxt(x));
    const swAb=by("ability").filter(selfSw);
    const ab=(low||!W.useAbil)?[]:by("ability").filter(x=>!selfSw(x)).concat(by("handAb")); if(ab.length) return ab[0];
    // 相手の山札が薄いときは、相手の手札を山札に戻すカード（ジャッジマン等）で山札切れの勝ち筋を消さない（改善案#14）
    const oppThin=O.deck.length<=6&&P.deck.length>O.deck.length;
    const drawSup=by("sup").filter(x=>/(決心|研究|ジャッジ|リーリエ|ナンジャモ|シアノ|ペパー|ヒカリ|アカマツ|ラムダ|タケシ|ゼイユ|ムク|サーファー|トウコ|マツバ|偵察|探検|タロ|カナリィ|ヒガナ|ビワ|スグリ|アテナ|ランス)/.test(nm(x))).filter(x=>!(oppThin&&/ジャッジ/.test(nm(x))));
    // グッズは「タダで使えるもの → 手札を捨てるもの」の順。捨てるグッズは、捨てても困らない手札が足りるときだけ（次にやること#2）
    const COST={"ハイパーボール":2,"シークレットボックス":3};
    const benchFull=P.bench.length>=(Engine.benchMax?Engine.benchMax(G,G.cur):5);
    const spare=x=>P.hand.filter(c=>c!==x.card&&imp(P,c)<=2&&!(D(c).kind==="pokemon"&&RL[NMd(c)]==="atk")).length;
    const itemOK=x=>{ const n=nm(x), k=COST[n]||0;
      if(/(ポフィン|プレシャスキャリー|ネストボール)/.test(n)&&benchFull) return false;
      if(k&&spare(x)<k) return false;
      return true; };
    const itemRank=x=>{ const n=nm(x); if(/(ポフィン|プレシャスキャリー|ネストボール)/.test(n)) return 0; if(COST[n]) return 3; if(/(ポケパッド|ゴング|シグナル|ランタン|むしとり|ポケギア|りぼう|レシーバー)/.test(n)) return 1; return 2; };
    const items=by("item").filter(x=>!/(いれかえ|入れ替え|キャッチャー|レッドカード|スタンプ|ハンマー|タンカ|リサイクル|インカム|アイス|笛|ベル|重力玉|サーキュレーター)/.test(nm(x))).filter(itemOK).sort((x,y)=>itemRank(x)-itemRank(y));
    const AM=ammoOf(P); const isAmmo=x=>[...AM].some(a=>nm(x).includes(a));
    for(let q=drawSup.length-1;q>=0;q--) if(isAmmo(drawSup[q])&&P.hand.length>2&&!/(ランス|アテナ)/.test(nm(drawSup[q]))) drawSup.splice(q,1);
    const hasAmmo=P.hand.some(c=>[...AM].some(a2=>NMd(c).includes(a2))); for(let q=drawSup.length-1;q>=0;q--) if(hasAmmo&&P.hand.length>=3&&/手札をすべて山札に|手札を山札にもどし/.test(D(drawSup[q].card).text||"")) drawSup.splice(q,1);
    const supPick=()=>drawSup.sort((x,y)=>(/(決心|研究)/.test(nm(y))?1:0)-(/(決心|研究)/.test(nm(x))?1:0))[0];
    if(AM0(P).size&&!P.hand.some(c=>[...AM0(P)].some(a=>NMd(c).includes(a)))&&!low){ const fx=A.filter(x=>(x.t==="sup"||x.t==="item")&&/サポート/.test(D(x.card).text||"")&&/手札に加える/.test(D(x.card).text||"")); if(fx.length) return fx[0]; }
    const devSup=by("sup").filter(x=>{const tx=D(x.card).text||"";return /たねポケモン/.test(tx)&&/(手札に加える|ベンチに出す)/.test(tx)}); if(devSup.length&&P.bench.length<2&&!low) return devSup[0];
    // 手札を山札に戻す妨害グッズ：相手の手札が多く、相手の山札に余裕があるときだけ（今までは使っていなかった）
    if(!oppThin&&O.deck.length>=8&&O.hand.length>=4){
      const st=by("item").find(x=>/アンフェアスタンプ/.test(nm(x))); if(st&&P.hand.length<=4) return st;
      const rc=by("item").find(x=>/スペシャルレッドカード/.test(nm(x))); if(rc&&(P.prizes||[]).length>=(O.prizes||[]).length) return rc; }
    if(W.itemBeforeSup&&items.length&&W.useItems&&!low) return items[0];
    // ドロー系サポートより先にたねポケモンを展開する。
    const bench=by("bench"); if(bench.length&&P.bench.length<W.bench){ const evIn=c=>P.hand.concat(P.deck).some(h=>(D(h).evolvesFrom||[]).includes(NMd(c))); const bs=x=>imp(P,x.card)*3+(evIn(x.card)?8:0)+(D(x.card).ex?-2:0); return bench.sort((x,y)=>bs(y)-bs(x))[0]; }
    if(W.itemBeforeSup){ if(drawSup.length&&(P.hand.length<=W.drawHand||W.supAlways)&&!low) return supPick(); }
    else { if(drawSup.length&&(P.hand.length<=W.drawHand||W.supAlways)&&!low) return supPick(); if(items.length&&W.useItems&&!low) return items[0]; }
    if(!W.evoFirst&&ev.length) return ev[0];
    const st=by("stadium"); if(W.stadium&&st.length&&!G.stadium) return st[0];
    const en=by("energy");
    if(en.length){
      // 主力ワザの必要枚数に届いていない候補があれば、そちらに付ける。
      // 属性を見る：付けたあと、そのポケモンの「一番強いワザ」の不足（属性込み）が減る付け方を優先
      const I=Engine.INT&&Engine.INT();
      const deficit=(cost,us)=>{ const pool=[...us]; let miss=0; for(const t of cost) if(t!=="none"){ let i=pool.indexOf(t); if(i<0) i=pool.indexOf("any"); if(i<0) miss++; else pool.splice(i,1); } return miss+Math.max(0,cost.filter(t=>t==="none").length-pool.length); };
      const mainCost=s0=>{ const at=sd(s0).attacks||[]; if(!at.length) return null; let b=at[0],bd=-1; for(const q of at){ const v=estDmg(G,s0,q); if(v>bd){bd=v;b=q;} } try{ return I&&I.attackCost?I.attackCost(G,s0,b):(b.cost||[]); }catch(e){ return b.cost||[]; } };
      const helps=x=>{ const s0=x.slot, c=mainCost(s0); if(!c||!I||!I.units||!x.card) return need(s0)>0;
        try{ const before=deficit(c,I.units(G,s0)); s0.energy.push(x.card); const after=deficit(c,I.units(G,s0)); s0.energy.pop(); return after<before; }catch(e){ return need(s0)>0; } };
      const after=x=>{ const s0=x.slot, c=mainCost(s0); if(!c||!I||!I.units||!x.card) return need(s0);
        try{ s0.energy.push(x.card); const d=deficit(c,I.units(G,s0)); s0.energy.pop(); return d; }catch(e){ return need(s0); } };
      // 山札が少ないときは、引く効果のあるエネルギー（リッチエネルギー等）を避ける（改善案#9）
      let en2=en; if(P.deck.length<=W.lowDeck){ const nd=en.filter(x=>!/リッチエネルギー/.test(nm(x))); if(nd.length) en2=nd; }
      const useful=en2.filter(helps);
      const short=(useful.length?useful:en2).filter(x=>need(x.slot)>0);
      const candidates=short.length?short:(useful.length?useful:en2);
      // 分散させない：付けたあとワザまでの不足が一番少ない（先に主力ワザが使える）ポケモンに集める（改善案#7）
      // 前のポケモンが相手の前に実ダメージを与えられないなら、付けてすぐワザが打てて相手の前を倒せるベンチを優先（改善案#6：付けて→逃げて→攻撃）
      const frontDead=a&&O.active&&!(sd(a).attacks||[]).some(q=>realDmg(G,a,q,O.active)>0);
      const canRetreat=P.bench.length&&(A.some(x=>x.t==="retreat")||by("item").some(x=>/(いれかえ|入れ替え)/.test(nm(x)))||swAb.length);
      const benchKO=x=>{ const s0=x.slot; if(!frontDead||!canRetreat||s0===a||after(x)>0) return 0; const hpO=hp(G,O.active);
        return (sd(s0).attacks||[]).some(q=>realDmg(G,s0,q,O.active)>=hpO||O.bench.some(b=>snipeDmg(G,s0,q,b)>=hp(G,b)))?1:0; };
      const score=x=>{ const s=x.slot; return benchKO(x)*1000+(s===a&&need(s)>0&&!frontDead?W.enActive:0)-after(x)*W.enNeed*3+val(s)*W.enVal+(s===a?5:0); };
      return candidates.sort((x,y)=>score(y)-score(x))[0];
    }
    const tl=by("tool").filter(x=>W.toolActive?x.slot===a:true); if(tl.length) return tl[0];
    const atks=by("attack");
    const boss=by("sup").find(x=>/ボスの指令/.test(nm(x)));
    if(W.boss&&boss&&a&&O.active&&atks.length){
      // 使えるワザだけで見積もり、前を倒して勝てるときは呼ばない。
      const attacks=sd(a).attacks||[];
      // 弱点・抵抗力・ダメージ軽減（どうぐ・特性など）まで入れた、その相手に実際に入るダメージで見る
      const real=s=>Math.max(0,...atks.map(x=>realDmg(G,a,attacks[x.i],s)));
      const gain=s=>hp(G,s)<=real(s)?Math.min(prizes(s),P.prizes?.length??3):0;
      let most=gain(O.active);
      for(const s of O.bench){
        const count=gain(s);
        if(count>most){ most=count; bossTarget=s; }
      }
      if(bossTarget) return boss;
    }
    const sakaki=by("sup").find(x=>/サカキ/.test(nm(x)));
    if(W.boss&&sakaki&&a&&atks.length&&O.active){
      const mb=bestAtk(G,a);
      if(hp(G,O.active)>mb&&O.bench.some(s=>hp(G,s)<=mb)) return sakaki;
    }
    if(W.retreat&&a&&atks.length&&O.active){ const ha=hp(G,O.active), ea=bestAtk(G,a); const better=P.bench.filter(s=>need(s)===0&&bestAtk(G,s)>=ha&&ea<ha); if(better.length){ if(swAb.length) return swAb[0]; const rt=A.find(x=>x.t==="retreat"); if(rt) return rt; const sw=by("item").filter(x=>/(いれかえ|入れ替え|ふうせん)/.test(nm(x))); if(sw.length) return sw[0]; const sk=by("sup").filter(x=>/サカキ/.test(nm(x))); if(sk.length) return sk[0]; } }
    if(W.retreat&&!atks.length&&a){ if(swAb.length&&P.bench.some(s=>need(s)===0&&best(s)>0)) return swAb[0]; const rt=A.find(x=>x.t==="retreat"); if(rt&&P.bench.some(s=>need(s)===0&&best(s)>0)) return rt;
      const sw=by("item").filter(x=>/(いれかえ|入れ替え)/.test(nm(x))); if(sw.length&&P.bench.some(s=>need(s)===0&&best(s)>0)) return sw[0];}
    if(drawSup.length&&P.hand.length<=W.drawHand2) return drawSup[0];
    if(!atks.length&&!low){ const anyS=by("sup").filter(x=>!/(ボスの指令|サカキ|アポロ)/.test(nm(x))&&(!isAmmo(x)||/(ランス|アテナ|ラムダ)/.test(nm(x)))); if(anyS.length) return anyS.sort((x,y)=>(/(レシーバー|ラムダ|アテナ|ランス)/.test(nm(y))?1:0)-(/(レシーバー|ラムダ|アテナ|ランス)/.test(nm(x))?1:0))[0]; const anyI=by("item").filter(x=>!/(レッドカード|スタンプ|ハンマー)/.test(nm(x))); if(anyI.length) return anyI[0]; }
    // 攻撃で番を終える前に、手札枚数によらず残ったサポートを検討する。
    if(atks.length&&P.deck.length>W.lowDeck){
      const spare=by("sup").filter(x=>!/(ボスの指令|サカキ|アポロ)/.test(nm(x))&&!isAmmo(x));
      const safe=spare.filter(x=>!hasAmmo||!/手札を(すべて|全て)?(山札|トラッシュ|もど)/.test(D(x.card).text||""));
      if(safe.length) return safe.find(x=>drawSup.includes(x))||safe[0];
    }
    if(atks.length){const d=sd(a); const at=x=>x.i!=null?(d.attacks||[])[x.i]:null;
      // 実際に入るダメージで比べる。倒せるワザが複数あれば、必要エネルギーが少ない（反動が小さいことが多い）方
      const r=x=>at(x)?realDmg(G,a,at(x),O.active):0, ko=x=>O.active&&r(x)>=hp(G,O.active), cost=x=>((at(x)||{}).cost||[]).length;
      const pg=x=>at(x)?prizeGain(G,a,at(x)):0; return atks.sort((x,y)=>(pg(y)-pg(x))||(ko(y)-ko(x))||(ko(x)&&ko(y)?cost(x)-cost(y):r(y)-r(x)))[0];}
    return A.find(x=>x.t==="end");
  }
  return {choose,pick,W};
}
module.exports={make,BASE};
