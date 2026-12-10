const fs=require('fs'),path=require('path'); const dir=process.argv[2]||'all'; const out={};
for(const f of fs.readdirSync(dir,{recursive:true})) if(String(f).endsWith('.json')) Object.assign(out,JSON.parse(fs.readFileSync(path.join(dir,String(f)))));
fs.writeFileSync('table-search.json',JSON.stringify(out)); console.log('pairs',Object.keys(out).length);
