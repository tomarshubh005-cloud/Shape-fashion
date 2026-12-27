import http from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { createCMS } from './cms.js';
import { db } from './db.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, 'public');
if (!process.env.TURSO_DATABASE_URL) {
  const dataDir = process.env.STUDIO_DATA_DIR || path.join(root, 'data');
  await mkdir(dataDir, { recursive: true });
}
await db.exec(`
CREATE TABLE IF NOT EXISTS requests (
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
 phone TEXT NOT NULL, design TEXT, preferred_date TEXT, preferred_time TEXT,
 notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'New',
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);`);
const cms = await createCMS(db);
const port = Number(process.env.PORT || 3000);
const adminToken = process.env.STUDIO_ADMIN_TOKEN || '';
const times = ['10:00','11:00','12:00','14:00','15:00','16:00'];
const json = (res, code, body) => {
  res.writeHead(code, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(body));
};
const authorized = req => {
  const given = Buffer.from((req.headers.authorization || '').replace(/^Bearer /, ''));
  const expected = Buffer.from(adminToken);
  return expected.length > 0 && given.length === expected.length && timingSafeEqual(given, expected);
};
async function body(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > 12000) throw new Error('Request is too large.');
  }
  try { const obj = JSON.parse(raw); if (!obj || Array.isArray(obj) || typeof obj !== 'object') throw 0; return obj; }
  catch { throw new Error('Invalid request data.'); }
}
const clean = (v, max) => typeof v === 'string' ? v.trim().slice(0,max+1) : '';
const localDay = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
const validDate = s => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s+'T12:00:00');
  const last = new Date(); last.setDate(last.getDate()+365);
  return !Number.isNaN(d.valueOf()) && localDay(d) === s &&
    s > localDay(new Date()) && s <= localDay(last);
};
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
const rate = new Map();
const app = async (req,res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('X-Frame-Options','DENY');
  try {
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    if (p.startsWith('/media/') && await cms.handle(req,res,p,authorized)) return;
    if (p.startsWith('/api/')) {
      if (!['GET','POST','PATCH'].includes(req.method)) return json(res,405,{error:'Method not allowed.'});
      if (req.method !== 'GET') {
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return json(res,403,{error:'Invalid origin.'});
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) return json(res,415,{error:'JSON required.'});
      }
      if (await cms.handle(req,res,p,authorized)) return;
      if (p === '/api/availability' && req.method === 'GET') {
        const date = url.searchParams.get('date') || '';
        if (!validDate(date)) return json(res,400,{error:'Choose a future date within one year.'});
        const busy = (await db.all("SELECT preferred_time FROM requests WHERE kind='consultation' AND preferred_date=? AND status!='Cancelled'",date)).map(r=>r.preferred_time);
        return json(res,200,{times:times.filter(t=>!busy.includes(t))});
      }
      if (p === '/api/requests' && req.method === 'POST') {
        const key = req.socket.remoteAddress;
        const now = Date.now();
        const attempts = (rate.get(key) || []).filter(t=>now-t<600000);
        if (attempts.length >= 30) return json(res,429,{error:'Please try again later.'});
        rate.set(key,[...attempts,now]);
        const b = await body(req);
        const kind=clean(b.kind,20), name=clean(b.name,100), email=clean(b.email,254), phone=clean(b.phone,30), notes=clean(b.notes,1500);
        if (!['consultation','quote'].includes(kind) || !name || name.length>100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || !/^[+\d\s().-]{7,30}$/.test(phone) || phone.replace(/\D/g,'').length<7 || notes.length>1500)
          return json(res,400,{error:'Please enter a valid name, email and phone number.'});
        let design=null, date=null, time=null;
        if (kind === 'quote') {
          design=clean(b.design,30);
          if (!(await cms.published()).designs.some(d=>d.id===design)) return json(res,400,{error:'Please select a design.'});
        } else {
          date=clean(b.date,10); time=clean(b.time,5);
          if (!validDate(date) || !times.includes(time)) return json(res,400,{error:'Please choose a valid future date and time.'});
          const busy=await db.get("SELECT id FROM requests WHERE kind='consultation' AND preferred_date=? AND preferred_time=? AND status!='Cancelled'",date,time);
          if (busy) return json(res,409,{error:'That time is no longer available. Please choose another.'});
        }
        const result=await db.run('INSERT INTO requests (kind,name,email,phone,design,preferred_date,preferred_time,notes) VALUES (?,?,?,?,?,?,?,?)',kind,name,email,phone,design,date,time,notes);
        return json(res,201,{id:Number(result.lastInsertRowid)});
      }
      if (p.startsWith('/api/admin/')) {
        if (!authorized(req)) return json(res,401,{error:'Studio access requires a valid admin token.'});
        if (p === '/api/admin/requests' && req.method === 'GET')
          return json(res,200,{requests:await db.all('SELECT * FROM requests ORDER BY id DESC')});
        const match=p.match(/^\/api\/admin\/requests\/(\d+)$/);
        if (match && req.method === 'PATCH') {
          const b=await body(req);
          if (!['New','Confirmed','Completed','Cancelled'].includes(b.status)) return json(res,400,{error:'Invalid status.'});
          const row=await db.get('SELECT * FROM requests WHERE id=?',Number(match[1]));
          if (!row) return json(res,404,{error:'Request not found.'});
          if (row.kind==='consultation' && b.status!=='Cancelled' && await db.get("SELECT id FROM requests WHERE id!=? AND kind='consultation' AND preferred_date=? AND preferred_time=? AND status!='Cancelled'",row.id,row.preferred_date,row.preferred_time))
            return json(res,409,{error:'This slot is already occupied.'});
          await db.run('UPDATE requests SET status=? WHERE id=?',b.status,row.id);
          return json(res,200,{ok:true});
        }
      }
      return json(res,404,{error:'Endpoint not found.'});
    }
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    const relative=decodeURIComponent(p === '/' ? '/index.html' : p);
    const file=path.resolve(publicDir, '.'+relative);
    if (!file.startsWith(publicDir+path.sep)) { res.writeHead(403); return res.end(); }
    const info=await stat(file).catch(()=>null);
    if (!info?.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200,{'Content-Type':mime[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"});
    res.end(req.method==='HEAD' ? undefined : await readFile(file));
  } catch (err) {
    if (!res.headersSent) json(res,400,{error:err.message === 'Request is too large.' || err.message === 'Invalid request data.' ? err.message : 'Unable to process the request.'});
    else res.end();
  }
};
const server = http.createServer(app);
if (!process.env.VERCEL) { server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Shape Fashion Studio: http://localhost:${server.address().port}`)); }
export default app;
