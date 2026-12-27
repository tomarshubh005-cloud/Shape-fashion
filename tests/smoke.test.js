import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { designs, categories } from '../public/catalog.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const closeups = ['round-boat','square-heart','v-leaf','notch','keyhole','cutout',
  'back-basic','back-square','back-advanced','back-dori','back-statement','back-premium'];

test('Shape Fashion storefront and API smoke checks', async t => {
  const dir = await mkdtemp(path.join(tmpdir(),'shape-check-'));
  const token = randomUUID();
  const child = spawn(process.execPath, ['server.js'], {
    cwd:root, env:{...process.env, PORT:'0', HOST:'127.0.0.1', STUDIO_DATA_DIR:dir, STUDIO_ADMIN_TOKEN:token},
    stdio:['ignore','pipe','pipe']
  });
  let errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child,'exit');
      child.kill();
      await exit;
    }
    await rm(dir,{recursive:true,force:true});
  });
  const port = await new Promise((resolve,reject) => {
    const timer = setTimeout(() => reject(new Error('Server startup timed out: '+errors)),10000);
    let output = '';
    child.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/localhost:(\d+)/);
      if (match) { clearTimeout(timer); resolve(Number(match[1])); }
    });
    child.once('error', err => { clearTimeout(timer); reject(err); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited '+code+': '+errors)); });
  });
  const base = 'http://127.0.0.1:'+port;
  const call = async (url, method='GET', data, auth, origin) => {
    const headers = {};
    if (data !== undefined) headers['Content-Type']='application/json';
    if (auth) headers.Authorization='Bearer '+auth;
    if (origin) headers.Origin=origin;
    const response=await fetch(base+url,{method,headers,body:data===undefined?undefined:JSON.stringify(data)});
    return {status:response.status, body:await response.json()};
  };
  const day = new Date();
  day.setDate(day.getDate()+5);
  const date = [day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
  const person={name:'Preview Sample',email:'preview@example.invalid',phone:'0000000000'};
  let bookingId, quoteId;

  await t.test('homepage, scripts, styles and catalog images are served', async () => {
    for (const url of ['/','/app.js','/zoom.js','/catalog.js','/style.css','/mark.svg','/images/shape-fashion-logo.png']) {
      const res=await fetch(base+url,{method:'HEAD'});
      assert.equal(res.status,200,url);
    }
    assert.equal(new Set(designs.map(d=>d.id)).size,designs.length);
    for (const d of designs) {
      assert.ok(categories.some(c=>c.id===d.category),d.id);
      const url='/images/enhanced/'+d.image.replace(/\.png$/,'.jpg');
      const res=await fetch(base+url,{method:'HEAD'});
      assert.equal(res.status,200,url);
      assert.match(res.headers.get('content-type'),/image\/jpeg/);
    }
    for (const name of closeups) {
      const res=await fetch(base+'/images/closeup/'+name+'.jpg',{method:'HEAD'});
      assert.equal(res.status,200,name);
    }
  });
  await t.test('availability validates dates and returns slots', async () => {
    assert.equal((await call('/api/availability?date=bad')).status,400);
    const r=await call('/api/availability?date='+date);
    assert.equal(r.status,200);
    assert.ok(r.body.times.includes('10:00'));
  });
  await t.test('consultations validate and reserve a slot', async () => {
    assert.equal((await call('/api/requests','POST',{kind:'consultation'})).status,400);
    assert.equal((await call('/api/requests','POST',{...person,kind:'consultation',date,time:'09:00'})).status,400);
    const data={...person,kind:'consultation',date,time:'10:00'};
    const r=await call('/api/requests','POST',data);
    assert.equal(r.status,201); bookingId=r.body.id;
    assert.equal((await call('/api/requests','POST',data)).status,409);
    assert.ok(!(await call('/api/availability?date='+date)).body.times.includes('10:00'));
  });
  await t.test('quote requests require a real design and same origin', async () => {
    assert.equal((await call('/api/requests','POST',{...person,kind:'quote',design:'missing'})).status,400);
    const data={...person,kind:'quote',design:designs[0].id};
    assert.equal((await call('/api/requests','POST',data,undefined,'https://example.invalid')).status,403);
    const r=await call('/api/requests','POST',data);
    assert.equal(r.status,201); quoteId=r.body.id;
  });
  await t.test('studio access is protected and status changes persist', async () => {
    assert.equal((await call('/api/admin/requests')).status,401);
    assert.equal((await call('/api/admin/requests','GET',undefined,'incorrect')).status,401);
    const r=await call('/api/admin/requests','GET',undefined,token);
    assert.equal(r.status,200);
    assert.equal(r.body.requests.length,2);
    assert.equal((await call('/api/admin/requests/'+bookingId,'PATCH',{status:'Invalid'},token)).status,400);
    assert.equal((await call('/api/admin/requests/'+bookingId,'PATCH',{status:'Cancelled'},token)).status,200);
    assert.ok((await call('/api/availability?date='+date)).body.times.includes('10:00'));
    assert.equal((await call('/api/admin/requests/'+quoteId,'PATCH',{status:'Confirmed'},token)).status,200);
    const updated=(await call('/api/admin/requests','GET',undefined,token)).body.requests;
    assert.equal(updated.find(r=>r.id===quoteId).status,'Confirmed');
    assert.equal(updated.find(r=>r.id===bookingId).status,'Cancelled');
  });
  await t.test('website drafts, media and publishing are protected and persistent', async () => {
    assert.equal((await call('/api/admin/content')).status,401);
    const initial=(await call('/api/admin/content','GET',undefined,token)).body;
    const draft=structuredClone(initial.draft);
    const original=(await call('/api/content')).body.home.heroLead;
    draft.home.heroLead='New studio heading';
    const upload=await call('/api/admin/media','POST',{
      type:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
    },token);
    assert.equal(upload.status,201);
    const media=upload.body.image;
    assert.equal((await fetch(base+media)).status,404);
    draft.sections.push({id:'section-test',title:'New collection',text:'Explore the collection.',enabled:true,image:media});
    draft.designs.push({id:'D-test',name:'New design',category:'neck',detail:'A new neckline.',image:media,extra:250});
    const saved=await call('/api/admin/content','PATCH',{draft,revision:initial.revision},token);
    assert.equal(saved.status,200);
    assert.equal((await call('/api/content')).body.home.heroLead,original);
    assert.equal((await call('/api/admin/content/publish','POST',{revision:initial.revision},token)).status,409);
    assert.equal((await call('/api/admin/content/publish','POST',{revision:saved.body.revision},token)).status,200);
    assert.equal((await call('/api/content')).body.home.heroLead,'New studio heading');
    assert.equal((await fetch(base+media)).status,200);
    assert.equal((await call('/api/requests','POST',{...person,kind:'quote',design:'D-test'})).status,201);
    assert.equal((await call('/api/admin/media','POST',{type:'image/svg+xml',data:'PHN2Zz48L3N2Zz4='},token)).status,400);
  });
  await t.test('viewer only moves on explicit interaction', async () => {
    const source=await readFile(path.join(root,'public','zoom.js'),'utf8');
    const handler=source.split("stage.addEventListener('pointermove'")[1].split("stage.addEventListener('pointerup'")[0];
    assert.match(handler,/if \(!previous\) return/);
    const app=await readFile(path.join(root,'public','app.js'),'utf8');
    assert.ok(!app.includes("addEventListener('pointermove'"));
  });
});
