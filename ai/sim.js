globalThis.window=globalThis; globalThis.document={querySelector:()=>null,addEventListener:()=>{},createElement:()=>({style:{}}),body:{classList:{add(){},remove(){},toggle(){}}}};
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
const fs=require('fs'); const DIR=process.env.OUTDIR||'/tmp/pk';
const {Engine,DATA}=new Function(fs.readFileSync(DIR+'/engine.js','utf8')+'\n'+fs.readFileSync(DIR+'/data.js','utf8')+'\n;return {Engine,DATA};')();
const MEMO=require(DIR+'/memo.js');
const rolesOf=d=>{const m=MEMO.find(x=>x.name===DATA.decks[d].name);return m?Object.fromEntries(m.cards.map(c=>[c[0],c[1]])):{}};
module.exports={Engine,DATA,rolesOf};
