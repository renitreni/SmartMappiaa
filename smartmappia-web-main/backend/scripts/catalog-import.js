'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const db = require('../lib/database/pool');
const { hashPassword } = require('../lib/passwords');
const storage = require('../lib/objectStorage');
const { config } = require('../lib/config');

const apply = process.argv.includes('--apply');
const planArg = process.argv.indexOf('--plan');
if (planArg < 0 || !process.argv[planArg + 1]) throw Error('Usage: node scripts/catalog-import.js --plan <private/plan.json> [--apply]');
const planPath = path.resolve(process.argv[planArg + 1]);
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8').replace(/^\uFEFF/, ''));
const local = new URL(config.database.url);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(local.hostname) || local.pathname !== '/smartmappia_local' || process.env.NODE_ENV === 'production') {
  throw Error('Importer only supports the local smartmappia_local development database');
}
const apiBase = process.env.CATALOG_IMPORT_API || 'http://127.0.0.1:4000';
if (!['127.0.0.1','localhost','[::1]'].includes(new URL(apiBase).hostname)) throw Error('API must be local');
if (!['127.0.0.1','localhost','[::1]'].includes(new URL(config.objectStorage.endpoint).hostname)) throw Error('Media storage must be local');
const privateDir = path.join(__dirname, '../data/catalog-import');
const handoffPath = path.join(privateDir, 'account-handoff.json');
const handoff = fs.existsSync(handoffPath) ? JSON.parse(fs.readFileSync(handoffPath,'utf8')) : {};
function saveHandoff() {
  fs.mkdirSync(privateDir,{recursive:true});
  fs.writeFileSync(handoffPath+'.tmp',JSON.stringify(handoff,null,2),{mode:0o600});
  fs.renameSync(handoffPath+'.tmp',handoffPath);
}
function credential(email,role,merchant=null) {
  if (!handoff[email]) {
    handoff[email]={email,role,merchant,password:crypto.randomBytes(20).toString('base64url')+'9!',login: 'http://localhost:5173/login',state:'planned'};
    saveHandoff();
  }
  return handoff[email];
}
function id(key) {
  const h=crypto.createHash('sha256').update('smartmappia-local-catalog-v1:'+key).digest('hex');
  return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;
}
async function request(route,body,token) {
  const response=await fetch(apiBase+'/api'+route,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const value=await response.json().catch(()=>({}));
  if (!response.ok) throw Error(`${route}: HTTP ${response.status}: ${value.error || 'request failed'}`);
  return value;
}
async function login(email) {
  const entry=handoff[email];
  if (!entry?.password) throw Error(`Existing ${email}: use its existing password locally in the private handoff; no password reset was performed`);
  const session=await request('/auth/login',{email,password:entry.password});
  if (!session.token) throw Error('Unexpected login session response');
  return session.token;
}
const merchants=[...plan.merchants,
  {key:'restaurant',name:'Local Restaurant Role Test',email:'restaurant@smartmappia.com',vertical:'food'},
  {key:'shop',name:'Local Shop Role Test',email:'shop@smartmappia.com',vertical:'shop'}];
const accounts=[{email:'superadmin@smartmappia.com',role:'admin',super:true},{email:'admin@smartmappia.com',role:'admin',super:false},
  {email:'driver@smartmappia.com',role:'driver'},{email:'passenger@smartmappia.com',role:'passenger'},...merchants.map(m=>({email:m.email,role:'merchant',merchant:m.name}))];

async function main() {
  const existing=(await db.query('SELECT u.id,u.email,p.role,p.is_super_admin,u.disabled_at FROM app_users u LEFT JOIN profiles p ON p.id=u.id')).rows;
  const byEmail=new Map(existing.map(a=>[a.email.toLowerCase(),a]));
  const conflicts=accounts.filter(a=>byEmail.has(a.email) && (byEmail.get(a.email).role!==a.role || (a.super!==undefined && !!byEmail.get(a.email).is_super_admin!==a.super) || byEmail.get(a.email).disabled_at));
  const report={database:local.hostname+local.pathname,apply,accounts:accounts.map(a=>({...a,action:byEmail.has(a.email)?'preserve':'create'})),
    merchants:merchants.length,products:plan.products.length,published:plan.products.filter(p=>p.status==='published').length,
    drafts:plan.products.filter(p=>p.status==='draft').length,assets:plan.assets.length,matchedImages:plan.products.filter(p=>p.image).length,
    duplicateRows:plan.duplicates.length,reviewEntries:plan.products.filter(p=>p.review.length).length,conflicts};
  console.log(JSON.stringify(report,null,2));
  if (conflicts.length) throw Error('Account role/disabled-state conflict: review required; nothing changed');
  if (!apply) return;
  if (!(await db.query("SELECT to_regclass('public.catalog_import_entries') AS name")).rows[0].name) {
    throw Error('Run npm run db:migrate before importing');
  }
  if (!fs.existsSync(path.join(path.dirname(planPath),'before-import.dump'))) throw Error('Create private before-import.dump backup first');
  const lock=await db.getPool().connect();
  await lock.query('SELECT pg_advisory_lock(724318002)');
  try {
    // The sole bootstrap account follows the repository server-side seed mechanism.
    // Unlike seedAccount, it never resets an existing password or re-enables a user.
    const bootstrap='superadmin@smartmappia.com';
    if (!byEmail.has(bootstrap)) {
      const c=credential(bootstrap,'admin');
      await db.transaction(async client=>{
        const user=(await client.query('INSERT INTO app_users(email,password_hash,email_verified_at) VALUES($1,$2,now()) RETURNING id',[bootstrap,await hashPassword(c.password)])).rows[0];
        await client.query("INSERT INTO profiles(id,email,role,full_name,is_super_admin,driver_approved) VALUES($1,$2,'admin','Local Super Administrator',true,true)",[user.id,bootstrap]);
      });
      c.state='created'; saveHandoff();
    }
    const adminToken=await login(bootstrap);
    if (!byEmail.has('admin@smartmappia.com')) {
      const result=await request('/admin/admins',{email:'admin@smartmappia.com',full_name:'Local Administrator',is_super_admin:false},adminToken);
      handoff['admin@smartmappia.com']={email:'admin@smartmappia.com',role:'admin',merchant:null,password:result.password,login:'http://localhost:5173/login',state:'created'};
      saveHandoff();
    }
    for (const role of ['driver','passenger']) {
      const email=role+'@smartmappia.com';
      if (byEmail.has(email)) continue;
      const c=credential(email,role);
      await request('/auth/signup',{email,password:c.password,role});
      await request('/auth/sync',{role,full_name:'Local '+role,whatsapp_number:'+966500000001'},await login(email));
      c.state='created'; saveHandoff();
    }
    await storage.ensureBucket(config.merchantImages.bucket);
    for (const merchant of merchants) {
      let row=(await db.query('SELECT m.* FROM merchants m JOIN profiles p ON p.id=m.owner_id WHERE lower(p.email)=$1',[merchant.email])).rows[0];
      if (row && row.vertical!==merchant.vertical) throw Error('Merchant vertical conflict: '+merchant.email);
      if (!row) {
        if (byEmail.has(merchant.email)) throw Error('Existing unlinked account requires review: '+merchant.email);
        const merchantId=id('merchant:'+merchant.key);
        const sameName=(await db.query('SELECT id FROM merchants WHERE lower(name)=lower($1) AND id<>$2',[merchant.name,merchantId])).rows;
        if (sameName.length) throw Error('Existing business name requires verified ownership mapping: '+merchant.name);
        // Pending records intentionally have no invented geographic pin or approval.
        await db.query("INSERT INTO merchants(id,name,vertical,status,is_active,description) VALUES($1,$2,$3,'pending',false,$4) ON CONFLICT(id) DO NOTHING",
          [merchantId,merchant.name,merchant.vertical,'Local catalog import; location and listing approval require review.']);
        const c=credential(merchant.email,'merchant',merchant.name);
        await request(`/admin/${merchant.vertical==='food'?'food/merchants':'shop/stores'}/${merchantId}/owner`,{email:merchant.email,password:c.password,full_name:merchant.name},adminToken);
        c.state='created'; saveHandoff();
        row=(await db.query('SELECT * FROM merchants WHERE id=$1',[merchantId])).rows[0];
      }
      merchant.id=row.id;
      if (merchant.logo && !row.logo_url) {
        const asset=plan.assets.find(a=>a.source===merchant.logo);
        const bytes=fs.readFileSync(path.join(path.dirname(planPath),'source-files',asset.sha256));
        if (crypto.createHash('sha256').update(bytes).digest('hex')!==asset.sha256) throw Error('Logo checksum mismatch');
        const ext=path.extname(asset.source).toLowerCase();
        const key=merchant.id+'/catalog-import/logo-'+asset.sha256+ext;
        await storage.putObject(config.merchantImages.bucket,key,bytes,ext==='.png'?'image/png':'image/jpeg');
        await db.query('UPDATE merchants SET logo_url=$1 WHERE id=$2 AND logo_url IS NULL',['/api/files/public/'+config.merchantImages.bucket+'/'+key,merchant.id]);
      }
    }
    await storage.ensureBucket(config.merchantImages.bucket);
    const assets=new Map(plan.assets.map(a=>[a.source,a]));
    const uploaded=new Set();
    for (const item of plan.products) {
      const merchant=merchants.find(m=>m.key===item.merchant);
      if (!merchant) throw Error('Unmapped merchant '+item.merchant);
      const previous=(await db.query('SELECT * FROM catalog_import_entries WHERE source_key=$1',[item.key])).rows[0];
      // Safe additive image enrichment only; never overwrite a merchant's edits.
      if (previous && (previous.image_url || !item.image)) continue;
      let imageUrl=null;
      if (item.image) {
        const asset=assets.get(item.image);
        const bytes=fs.readFileSync(path.join(path.dirname(planPath),'source-files',asset.sha256));
        if(crypto.createHash('sha256').update(bytes).digest('hex')!==asset.sha256) throw Error('Asset checksum mismatch');
        const ext=path.extname(asset.source).toLowerCase();
        const key=merchant.id+'/catalog-import/'+asset.sha256+ext;
        const mime={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'}[ext];
        if (!mime) throw Error('Unsupported public image type '+ext);
        if (!uploaded.has(key)) {await storage.putObject(config.merchantImages.bucket,key,bytes,mime);uploaded.add(key);}
        imageUrl='/api/files/public/'+config.merchantImages.bucket+'/'+key;
      }
      await db.transaction(async client=>{
        const recordId=id('product:'+item.key);
        if (previous) {
          if (previous.merchant_id!==merchant.id) throw Error('Imported ownership conflict '+item.key);
          const table=merchant.vertical==='food'?'menu_items':'products';
          if (previous.status==='published') await client.query(`UPDATE ${table} SET image_url=$1 WHERE id=$2 AND merchant_id=$3 AND image_url IS NULL`,[imageUrl,previous.record_id,merchant.id]);
          await client.query('UPDATE catalog_import_entries SET image_url=$1 WHERE source_key=$2 AND image_url IS NULL',[imageUrl,item.key]);
          return;
        }
        if (item.status==='published') {
          if (!(item.price>0) || (item.net_price && item.net_price>item.price)) throw Error('Invalid published price '+item.key);
          const categoryId=id('category:'+merchant.key+':'+item.category);
          const categoryTable=merchant.vertical==='food'?'menu_categories':'product_categories';
          const productTable=merchant.vertical==='food'?'menu_items':'products';
          await client.query(`INSERT INTO ${categoryTable}(id,merchant_id,name) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING`,[categoryId,merchant.id,item.category]);
          const sizeOptions=(item.variants||[]).map(v=>({id:v.label.toLowerCase(),label:v.label,price:v.price,enabled:true}));
          const extra=merchant.vertical==='food'?',size_options':'';
          await client.query(`INSERT INTO ${productTable}(id,merchant_id,category_id,name,price,net_price,image_url${extra}) VALUES($1,$2,$3,$4,$5,$6,$7${extra?',$8':''}) ON CONFLICT(id) DO NOTHING`,
            [recordId,merchant.id,categoryId,item.name,item.price,item.net_price,imageUrl,...(extra?[JSON.stringify(sizeOptions)]:[])]);
        }
        await client.query('INSERT INTO catalog_import_entries(source_key,merchant_id,record_id,kind,status,name,category,image_url,review,provenance,source_payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
          [item.key,merchant.id,recordId,merchant.vertical,item.status,item.name,item.category,imageUrl,JSON.stringify(item.review),JSON.stringify(item.provenance),JSON.stringify(item)]);
      });
    }
    const totals=(await db.query(`SELECT m.name,p.email,m.vertical,m.id,count(e.*) FILTER(WHERE e.status='published')::int published,
      count(e.*) FILTER(WHERE e.status='draft')::int drafts,count(e.*) FILTER(WHERE e.image_url IS NOT NULL)::int matched_images,
      count(e.*) FILTER(WHERE jsonb_array_length(e.review)>0)::int requiring_review,m.status,m.is_active,m.lat,m.lng
      FROM merchants m JOIN profiles p ON p.id=m.owner_id LEFT JOIN catalog_import_entries e ON e.merchant_id=m.id
      WHERE m.id=ANY($1::uuid[]) GROUP BY m.id,p.email ORDER BY m.name`,[merchants.map(m=>m.id)])).rows;
    fs.writeFileSync(path.join(privateDir,'report.json'),JSON.stringify(totals,null,2));
    console.log(JSON.stringify({completed:true,merchants:totals,privateHandoff:'backend/data/catalog-import/account-handoff.json'},null,2));
  } finally { await lock.query('SELECT pg_advisory_unlock(724318002)');lock.release(); }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>db.close());
