// 暗号化された index.html を PASS で開いて、対戦ルール(Engine)・カードデータ(DATA)・カードの役割(MEMO)を取り出す
const fs=require('fs'), crypto=require('crypto'), path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const g=(re)=>{const m=html.match(re); if(!m) throw new Error('not found '+re); return m[1];};
const SALT=Buffer.from(g(/SALT="([^"]+)"/),'base64'), IV=Buffer.from(g(/IV="([^"]+)"/),'base64'), CT=Buffer.from(g(/CT="([^"]+)"/),'base64'), IT=+g(/ITER=(\d+)/);
const PASS=process.env.PASS; if(!PASS) throw new Error('PASS がありません（GitHub の Secrets に POKEKA_PASS を登録してください）');
const key=crypto.pbkdf2Sync(PASS,SALT,IT,32,'sha256');
const d=crypto.createDecipheriv('aes-256-gcm',key,IV); d.setAuthTag(CT.subarray(CT.length-16));
const plain=Buffer.concat([d.update(CT.subarray(0,CT.length-16)),d.final()]).toString('utf8');
const OUT=process.env.OUTDIR||'/tmp/pk'; fs.mkdirSync(OUT,{recursive:true});
const i=plain.indexOf('<title>ポケカ対戦テーブル</title>'); const a=plain.indexOf('\n<script>\n',i)+'\n<script>\n'.length; const b=plain.indexOf('\n</script>\n',a);
fs.writeFileSync(OUT+'/engine.js',plain.slice(a,b));
const line=p=>plain.split('\n').find(l=>l.startsWith(p));
fs.writeFileSync(OUT+'/data.js',line('const DATA='));
fs.writeFileSync(OUT+'/memo.js',line('const MEMO=')+'\nmodule.exports=MEMO;');
console.log('ok',OUT);
