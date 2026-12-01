/**
 * Friedland: vendor all fund logos locally before browser-side PPT generation.
 * Run from app/frontend with `node scripts/repair-fund-logos.mjs`.
 * Requires the `sharp` package (already a Next.js dependency on supported setups).
 * Sources: fund_logos.csv; CAPZA gets an explicitly corroborated black-on-white asset.
 * Any unavailable genuine logo gets an *explicitly marked* name-only placeholder.
 */
import { readFile, mkdir, writeFile, rename, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';

const FRONTEND = resolve(import.meta.dirname, '..');
const ROOT = resolve(FRONTEND, '../..');
const DATA = join(ROOT, 'app/backend/data');
const PUBLIC = join(FRONTEND, 'public/logos');
const FILE = join(DATA, 'fund_logos.csv');
const REPORT = join(ROOT, 'fund-logo-coverage-report.csv');
const RETRIES = 2;
const MAX_BYTES = 5 * 1024 * 1024;
const PER_REQUEST_MS = 14000;
const CURRENT_DATE = new Date().toISOString().slice(0, 10);

const OVERRIDES = {
  // Existing fund-031.png looks blank on white; use an externally published black logo.
  'fund-031': 'https://group.opteven.com/app/uploads/2022/08/capza.png',
};
const FALLBACK_DOMAINS = {
  'fund-045': 'epf-partners.com',   // archival site, not a confirmed current logo
  'fund-050': 'finadvance.fr',      // archival site, not a confirmed current logo
  'fund-084': '',                   // ambiguous sites sharing the Ocean Peak Capital name
  'fund-101': 'sparringcapital.com',
};
const escapeXml = (s) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function parseCsv(s) {
  // Small strict CSV parser supporting standard quoted fields, commas, and double quotes.
  const rows=[]; let row=[], cell='', quote=false;
  for(let i=0;i<s.length;i++) {
    const c=s[i];
    if (quote) { if(c==='"' && s[i+1]==='"'){cell+='"';i++;} else if(c==='"')quote=false;else cell+=c; }
    else if(c==='"')quote=true;
    else if(c===','){row.push(cell);cell='';}
    else if(c==='\n'){row.push(cell.replace(/\r$/,'')); if(row.some(Boolean))rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quote)throw Error('Malformed CSV: unmatched quote');
  if(cell||row.length){row.push(cell);rows.push(row);}
  const header=rows.shift().map(x=>x.replace(/^\uFEFF/,''));
  return rows.map(a=>Object.fromEntries(header.map((h,i)=>[h,a[i]??''])));
}
function csv(rows, keys) {
  return keys.join(',')+'\n'+rows.map(row=>keys.map(k=> {
    const v=String(row[k]??'');return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
  }).join(',')).join('\n')+'\n';
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function fetchImage(url) {
  for(let attempt=0;attempt<=RETRIES;attempt++) {
    try {
      const res=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; FriedlandLogoArchive/1.0)','Accept':'image/avif,image/webp,image/png,image/svg+xml,image/jpeg,image/gif,image/*;q=0.8'},redirect:'follow',signal:AbortSignal.timeout(PER_REQUEST_MS)});
      if(!res.ok)throw Error('HTTP '+res.status);
      const type=res.headers.get('content-type')||'';
      if (!(/image\//i.test(type) || /\.(svg|png|jpe?g|gif|webp)(\?|$)/i.test(url)))throw Error('Non-image MIME: '+type);
      const declared=Number(res.headers.get('content-length')||0);
      if(declared>MAX_BYTES)throw Error('Too large: '+declared);
      const b=Buffer.from(await res.arrayBuffer());
      if(b.length>MAX_BYTES)throw Error('Too large: '+b.length);
      if(b.length<100)throw Error('Too small: '+b.length);
      return b;
    } catch (e) {if(attempt===RETRIES)throw e;await sleep(450*(attempt+1));}
  }
}
async function convert(source) {
  const image=sharp(source,{density:240,limitInputPixels:30_000_000,failOn:'error'});
  const meta=await image.metadata();
  if(!meta.width||!meta.height||meta.width<2||meta.height<2)throw Error('Invalid image dimensions');
  return image.rotate().resize({width:900,height:360,fit:'inside',withoutEnlargement:true}).png({compressionLevel:9}).toBuffer();
}
async function fallbackImage(name) {
  const label=escapeXml(name.replace(/\b(SAS|SA|SCA|S\.A\.)\b/g,'').trim());
  const fontSize=label.length>25?29:label.length>18?38:55;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="220" viewBox="0 0 900 220"><rect width="900" height="220" fill="#ffffff"/><text x="450" y="118" text-anchor="middle" dominant-baseline="central" fill="#242424" font-family="Arial,Helvetica,sans-serif" font-size="${fontSize}" font-weight="bold">${label}</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
async function pool(items,limit,worker){let i=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(i<items.length)await worker(items[i++]);}));}

await mkdir(PUBLIC,{recursive:true});
const funds=parseCsv(await readFile(join(DATA,'funds.csv'),'utf8'));
const sources=parseCsv(await readFile(FILE,'utf8'));
if(funds.length<100 || new Set(funds.map(f=>f.fund_id)).size!==funds.length) throw Error(`Unexpected funds.csv: ${funds.length}`);
const sourceById=new Map(sources.map(s=>[s.fund_id,s]));
const report=[];
await pool(funds,5,async fund=>{
  const id=fund.fund_id;
  const entry=sourceById.get(id);
  const prior=entry?.logo_url??'';
  const name=fund.management_company;
  const output=join(PUBLIC,`${id}.png`);
  let bytes=null, provenance='', resolvedUrl='', failure='';
  const urls=[];
  if(OVERRIDES[id])urls.push(OVERRIDES[id]);
  if(prior.startsWith('http'))urls.push(prior);
  if(prior.startsWith('/logos/')) {
    try{bytes=await convert(await readFile(join(FRONTEND,'public',prior.slice(1))));provenance='existing_local';resolvedUrl=prior;}catch(e){failure=`local: ${String(e.message).slice(0,70)}`;}
  }
  // Try external CAPZA override even when an existing local image is present.
  if(OVERRIDES[id])bytes=null;
  for(const url of [...new Set(urls)]) {
    if(bytes)break;
    try{bytes=await convert(await fetchImage(url));provenance=url===OVERRIDES[id]?'verified_external_override':'archived_external';resolvedUrl=url;}
    catch(e){failure+=` ${new URL(url).hostname}: ${String(e.message).slice(0,80)}`;}
  }
  // A favicon is a recognizable brand mark sometimes, but not a full wordmark: mark accordingly.
  if(!bytes){const domain=FALLBACK_DOMAINS[id]||(()=>{try{return prior.startsWith('http')?new URL(prior).hostname:'';}catch{return '';}})();
    if(domain){const icon=`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=256`;
      try{bytes=await convert(await fetchImage(icon));provenance='favicon_fallback';resolvedUrl=icon;}
      catch(e){failure+=` favicon: ${String(e.message).slice(0,70)}`;}
    }
  }
  if(!bytes){bytes=await fallbackImage(name);provenance='generated_name_placeholder';resolvedUrl='';}
  const tmp=output+'.tmp';await writeFile(tmp,bytes);await rename(tmp,output);
  const row=entry??{fund_id:id,logo_url:'',white_logo:'no',source:'',collected_on:''};
  row.logo_url=`/logos/${id}.png`;
  // The downloaded CAPZA logo is black-on-white. Keep the existing white-logo flag for
  // other sources; the existing PPT renderer uses it to convert white-on-transparent to black.
  row.white_logo=id==='fund-031'||['favicon_fallback','generated_name_placeholder'].includes(provenance)?'no':(entry?.white_logo||'no');
  row.source=provenance;
  row.collected_on=CURRENT_DATE;
  sourceById.set(id,row);
  report.push({fund_id:id,management_company:name,asset:row.logo_url,kind:provenance,original_url:prior,resolved_url:resolvedUrl,error:failure.trim()});
  console.log(`${id} ${name.slice(0,29).padEnd(29)} ${provenance}`);
});
const outputRows=funds.map(f=>sourceById.get(f.fund_id));
const cols=['fund_id','logo_url','white_logo','source','collected_on'];
const reportCols=['fund_id','management_company','asset','kind','original_url','resolved_url','error'];
await writeFile(FILE,csv(outputRows,cols));
await writeFile(REPORT,csv(report.sort((a,b)=>a.fund_id.localeCompare(b.fund_id)),reportCols));
const tally={};for(const row of report)tally[row.kind]=(tally[row.kind]??0)+1;
console.log('\n=== Friedland logo coverage ===');
console.log('Assets available in repository:',report.length,'/',funds.length);
console.log('Provenance:',JSON.stringify(tally));
console.log('Quality exceptions (fallback, not confirmed logo):',report.filter(r=>['favicon_fallback','generated_name_placeholder'].includes(r.kind)).length);
console.log('Report:',REPORT);
if(report.length!==funds.length)process.exitCode=2;
