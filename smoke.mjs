import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {createHash,randomBytes} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const key=randomBytes(32).toString('base64url'),secret=randomBytes(23).toString('hex');
const mf=new Miniflare(convertV4MiniflareOptions({
 modules:true,script:readFileSync('dist/worker.js','utf8'),
 compatibilityDate:'2026-07-01',compatibilityFlags:['nodejs_compat'],
 durableObjects:{LUMEN:{className:'LumenStore',useSQLite:true}},
 bindings:{LUMEN_ACTIVATION_SHA256:createHash('sha256').update(key).digest('hex')}
}));
const site='https://example.com';
let cookie='',context='',ticket='';
async function req(path,payload,status=200,origin=site){
 const r=await mf.dispatchFetch(site+'/api/'+path,{method:payload?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Lumen-Context':context,'X-Lumen-Developer':ticket,Cookie:cookie},body:JSON.stringify(payload||undefined)});
 console.log(path,r.status);
 const txt=await r.text();if(r.status!==status)throw Error(txt.slice(0,170));
 if(r.headers.has('set-cookie')){assert.match(r.headers.get('set-cookie'),/HttpOnly.*SameSite=Strict.*Secure/i);cookie=r.headers.get('set-cookie').split(';')[0]}
 return JSON.parse(txt)
}
try{
 const s=await req('session');assert.equal(s.session,null);
 assert((await req('desarrollo/estado')).ready);
 await req('desarrollo/directorio',null,401);
 await req('desarrollo/activar',{secret,key},403,'https://another.invalid');
 ticket=(await req('desarrollo/activar',{secret,key})).token;
 await req('desarrollo/activar',{secret,key},409);
 const inv=await req('desarrollo/codigo',{secret});
 const user={name:'Ana',username:'ana',code:inv.code,registrationKey:inv.key,password:randomBytes(19).toString('hex'),companyName:'Prueba'};
 await req('register',user,201);
 let data=await req('session');context=data.session.context;
 await req('workspace');await req('users');await req('agenda',{action:'save',item:{title:'Test',kind:'task',date:'2027-01-12'}});
 assert.equal((await req('agenda')).items.length,1);
 await req('logout',{});await req('login',user);context=(await req('session')).session.context;
 const company=(await req('desarrollo/directorio')).companies[0];
 await req('desarrollo/licencia',{company:company.id,previous:null,code:company.code,cancel:true,secret});
 await req('workspace',null,401);
 await req('login',user,403);
 console.log('Verified');
}finally{await mf.dispose()}



