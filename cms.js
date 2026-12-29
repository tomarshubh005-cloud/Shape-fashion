import { randomUUID } from 'node:crypto';
import { initialContent } from './public/content.js';
import { categories, designs } from './public/catalog.js';

const json = (res, code, data) => {
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
};
const homeKeys = Object.keys(initialContent().home);
const allowedImages = new Set(designs.map(d => d.image));
const types = {
  'image/jpeg': b => b.length > 3 && b[0] === 255 && b[1] === 216 && b[2] === 255,
  'image/png': b => b.length > 8 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
  'image/webp': b => b.length > 12 && b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP'
};
async function readJSON(req, limit) {
  let size=0, chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>limit) throw new Error('Request is too large.');
    chunks.push(chunk);
  }
  try {
    const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!value || Array.isArray(value) || typeof value!=='object') throw 0;
    return value;
  } catch { throw new Error('Invalid request data.'); }
}
export async function createCMS(db) {
  await db.exec('CREATE TABLE IF NOT EXISTS website_content (id INTEGER PRIMARY KEY CHECK(id=1), published TEXT NOT NULL, draft TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0);');
  await db.exec('CREATE TABLE IF NOT EXISTS website_media (id TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL);');
  const seed=JSON.stringify(initialContent());
  await db.run('INSERT OR IGNORE INTO website_content (id,published,draft,revision) VALUES (1,?,?,0)',seed,seed);
  const row=()=>db.get('SELECT * FROM website_content WHERE id=1');
  const published=async()=>JSON.parse((await row()).published);
  const mediaExists=async id=>!!(await db.get('SELECT id FROM website_media WHERE id=?',id));
  const mediaId=/^\/media\/([0-9a-f-]{36})$/;
  async function imageOK(value, optional=false) {
    if(optional && value==='') return true;
    if(allowedImages.has(value)) return true;
    const m=typeof value==='string' && value.match(mediaId);
    return !!m && await mediaExists(m[1]);
  }
  async function validate(value) {
    const string=(v,max,required=false)=>typeof v==='string' && v.length<=max && (!required || v.trim().length>0);
    if(!value.home || homeKeys.some(k=>!string(value.home[k],k==='heroText'||k.includes('Text')||k==='studioMore'?1500:120,true)))
      throw new Error('Please fill in all homepage text fields.');
    if(!Array.isArray(value.sections) || value.sections.length>30 || !Array.isArray(value.designs) || value.designs.length>300)
      throw new Error('Too many sections or designs.');
    const sectionIds=new Set(), designIds=new Set();
    for(const s of value.sections) {
      if(!s || !string(s.id,80,true) || sectionIds.has(s.id) || !string(s.title,120,true) ||
        !string(s.text,3000,true) || typeof s.enabled!=='boolean' || !(await imageOK(s.image,true)))
        throw new Error('Each section needs a title, text and a valid image.');
      sectionIds.add(s.id);
    }
    for(const d of value.designs) {
      if(!d || !string(d.id,30,true) || !/^[\p{L}\p{N}–_-]+$/u.test(d.id) || designIds.has(d.id) ||
        !string(d.name,120,true) || !string(d.detail,1500,true) ||
        !categories.some(c=>c.id===d.category) || !(await imageOK(d.image)) ||
        !(d.extra===null || (Number.isFinite(d.extra) && d.extra>=0 && d.extra<=1000000)))
        throw new Error('Each design needs a unique ID, name, category, image and valid price.');
      designIds.add(d.id);
    }
    return {
      home:Object.fromEntries(homeKeys.map(k=>[k,value.home[k].trim()])),
      sections:value.sections.map(({id,title,text,enabled,image})=>({id,title:title.trim(),text:text.trim(),enabled,image})),
      designs:value.designs.map(({id,name,category,detail,image,extra})=>({id,name:name.trim(),category,detail:detail.trim(),image,extra}))
    };
  }
  async function handle(req,res,p,authorized) {
    if(p==='/api/content' && req.method==='GET') {json(res,200,await published());return true;}
    if(p.startsWith('/api/admin/content') || p==='/api/admin/media' || p.startsWith('/api/admin/media/')) {
      if(!authorized(req)) {json(res,401,{error:'Studio access requires a valid admin token.'});return true;}
      if(p==='/api/admin/content' && req.method==='GET') {
        const r=await row(); json(res,200,{draft:JSON.parse(r.draft),published:JSON.parse(r.published),revision:r.revision});return true;
      }
      try {
        if(p==='/api/admin/content' && req.method==='PATCH') {
          const b=await readJSON(req,1000000), r=await row();
          if(b.revision!==r.revision) {json(res,409,{error:'Another editor changed the draft. Reload before saving.'});return true;}
          const draft=await validate(b.draft);
          await db.run('UPDATE website_content SET draft=?, revision=revision+1 WHERE id=1',JSON.stringify(draft));
          json(res,200,{draft,revision:r.revision+1});return true;
        }
        if(p==='/api/admin/content/publish' && req.method==='POST') {
          const b=await readJSON(req,10000), r=await row();
          if(b.revision!==r.revision) {json(res,409,{error:'Another editor changed the draft. Reload before publishing.'});return true;}
          const draft=await validate(JSON.parse(r.draft));
          await db.run('UPDATE website_content SET published=?, revision=revision+1 WHERE id=1',JSON.stringify(draft));
          json(res,200,{revision:r.revision+1});return true;
        }
        if(p==='/api/admin/media' && req.method==='POST') {
          const b=await readJSON(req,4500000);
          if(!Object.hasOwn(types,b.type) || typeof b.data!=='string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.data)) throw new Error('Choose a JPEG, PNG or WebP image.');
          const bytes=Buffer.from(b.data,'base64');
          if(bytes.length>3*1024*1024 || !types[b.type](bytes)) throw new Error('Choose a valid image under 3 MB.');
          const id=randomUUID();
          await db.run('INSERT INTO website_media (id,type,bytes) VALUES (?,?,?)',id,b.type,bytes);
          json(res,201,{image:'/media/'+id});return true;
        }
        const match=p.match(/^\/api\/admin\/media\/([0-9a-f-]{36})$/);
        if(match && req.method==='GET') {
          const m=await db.get('SELECT type,bytes FROM website_media WHERE id=?',match[1]);
          if(!m) {json(res,404,{error:'Image not found.'});return true;}
          const bytes=Buffer.isBuffer(m.bytes)?m.bytes:Buffer.from(m.bytes);
          res.writeHead(200,{'Content-Type':m.type,'Content-Length':bytes.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(bytes);return true;
        }
      } catch(err) {
        json(res,400,{error:err.message || 'Unable to save changes.'});return true;
      }
      json(res,404,{error:'Endpoint not found.'});return true;
    }
    const match=p.match(mediaId);
    if(match && ['GET','HEAD'].includes(req.method)) {
      const content=await published();
      const used=content.designs.some(d=>d.image===p) || content.sections.some(s=>s.enabled && s.image===p);
      const m=used && await db.get('SELECT type,bytes FROM website_media WHERE id=?',match[1]);
      if(!m) {json(res,404,{error:'Image not found.'});return true;}
      const bytes=Buffer.isBuffer(m.bytes)?m.bytes:Buffer.from(m.bytes);
      res.writeHead(200,{'Content-Type':m.type,'Content-Length':bytes.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
      res.end(req.method==='HEAD'?undefined:bytes);return true;
    }
    return false;
  }
  return {handle,published};
}
