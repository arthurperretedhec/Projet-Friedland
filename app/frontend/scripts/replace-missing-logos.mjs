/**
 * Targeted recovery of genuine fund logos from first-party sites.
 * Works on top of the existing fix/ppt-logo-coverage branch, does not touch other funds.
 * Astorg and Ocean Peak: explicitly located first-party logo assets.
 * Sparring Capital: discover a first-party logo in the site's header; otherwise leave existing asset
 * in place and report its official brand guide/PDF for a later asset extraction.
 * EPF Partners and Finadvance: do not use unrelated new-domain logos.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const BRANCH = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
if (BRANCH !== 'fix/ppt-logo-coverage') {
  throw new Error(`Please use the existing fix/ppt-logo-coverage branch. Current: ${BRANCH}`);
}
const PUBLIC = join(ROOT, 'app/frontend/public/logos');
const CSV_PATH = join(ROOT, 'app/backend/data/fund_logos.csv');
const REPORT_PATH = join(ROOT, 'fund-logo-coverage-report.csv');
const sharpLimit = 5 * 1024 * 1024;
const DATE = new Date().toISOString().slice(0, 10);

function parseCsv(s) {
  const lines = []; let row = [], field = '', quote = false;
  for (let i=0;i<s.length;i++) {
    const c=s[i];
    if (quote) { if(c==='"' && s[i+1]==='"'){field+='"';i++;} else if(c==='"')quote=false;else field+=c; }
    else if(c==='"')quote=true;
    else if(c===','){row.push(field);field='';}
    else if(c==='\n'){row.push(field.replace(/\r$/,''));if(row.some(Boolean))lines.push(row);row=[];field='';}
    else field+=c;
  }
  if(quote)throw Error('Unclosed CSV quote');
  if(field||row.length){row.push(field);lines.push(row);}
  const keys=(lines.shift()||[]).map(x=>x.replace(/^\uFEFF/,''));
  return {keys,rows:lines.map(values=>Object.fromEntries(keys.map((k,i)=>[k,values[i]||''])))};
}
function toCsv(rows,keys){
  return keys.join(',')+'\n'+rows.map(row=>keys.map(k=>{
    const v=String(row[k]??'');return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;
  }).join(',')).join('\n')+'\n';
}
async function getBytes(url) {
  const response=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; Friedland logo quality verification)','Accept':'image/png,image/svg+xml,image/webp,image/jpeg,image/*;q=0.9'},redirect:'follow',signal:AbortSignal.timeout(18000)});
  if(!response.ok)throw Error(`HTTP ${response.status}`);
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length<100 || bytes.length>sharpLimit)throw Error(`Unexpected size ${bytes.length}`);
  return bytes;
}
async function processImage(bytes) {
  const img=sharp(bytes,{limitInputPixels:30_000_000,failOn:'error',density:220});
  const m=await img.metadata();
  if(!m.width||!m.height || m.width < 10 || m.height < 10)throw Error('Invalid image dimensions');
  const png=await img.rotate().resize({width:1100,height:500,fit:'inside',withoutEnlargement:true}).png({compressionLevel:9}).toBuffer();
  // Detect near-invisible, white-on-transparent wordmarks and turn them dark blue without changing alpha.
  const {data,info}=await sharp(png).ensureAlpha().resize({width:Math.min(300,m.width)}).raw().toBuffer({resolveWithObject:true});
  let visible=0,light=0,dark=0;
  for(let i=0;i<data.length;i+=info.channels){
    if(data[i+3] < 100)continue;
    visible++;
    const lum=(data[i]+data[i+1]+data[i+2])/3;
    if(lum>223)light++;
    if(lum<100)dark++;
  }
  if(!visible)throw Error('Transparent/blank image');
  // Do not repaint logos with white opaque backgrounds; only transparent white wordmarks.
  const transparent=(await sharp(png).metadata()).hasAlpha;
  let rendered=png, recolored=false;
  if(transparent && light/visible>0.90 && dark/visible<0.025) {
    const {data:r,info:q}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    for(let i=0;i<r.length;i+=q.channels){
      if(r[i+3]>0){r[i]=25;r[i+1]=42;r[i+2]=73;}
    }
    rendered=await sharp(r,{raw:{width:q.width,height:q.height,channels:q.channels}}).png().toBuffer();
    recolored=true;
  }
  return {png:rendered,width:m.width,height:m.height,recolored};
}
function candidateAttributes(tag) {
  const attrs={}; const rx=/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while((match=rx.exec(tag)))attrs[match[1].toLowerCase()]=match[2]??match[3]??'';
  return attrs;
}
function discoverSparring(html) {
  const head=html.match(/<header\b[\s\S]*?<\/header\s*>/i)?.[0]||html.slice(0,Math.min(html.length,30000));
  const picks=[];
  for(const tag of head.match(/<img\b[^>]*>/gi)||[]) {
    const a=candidateAttributes(tag);
    const src=a['data-src']||a['src']||'';
    const meta=[a.alt,a.title,a.class,src].join(' ').toLowerCase();
    if(!/logo|sparring/.test(meta) || /portfolio|partici|favicon|partner|linkedin/.test(meta))continue;
    if(!src || src.startsWith('data:'))continue;
    const url=new URL(src,'https://sparringcapital.com/');
    if(!['sparringcapital.com','www.sparringcapital.com'].includes(url.hostname))continue;
    const score=(/logo/i.test(a.alt||'')?5:0)+(/logo/i.test(a.class||'')?3:0)+(/logo/i.test(url.pathname)?2:0)+(/sparring/i.test(url.pathname)?2:0);
    picks.push({url:url.href,score});
  }
  return picks.sort((a,b)=>b.score-a.score).map(p=>p.url);
}

const logoFile=parseCsv(await readFile(CSV_PATH,'utf8'));
const logos=new Map(logoFile.rows.map(r=>[r.fund_id,r]));
let report;
try { report=parseCsv(await readFile(REPORT_PATH,'utf8')); }
catch { report={keys:['fund_id','management_company','asset','kind','original_url','resolved_url','error'],rows:[]}; }
const existingReport=new Map(report.rows.map(r=>[r.fund_id,r]));
const work=[
 {id:'fund-020',name:'Astorg',url:'https://astorg-website.transforms.svdcdn.com/production/logos/Astorg_logo_Blue_RGB.png?auto=format&dm=1594388128&fit=clip&q=82&s=8c10de5a4ce95a56fe819e0b47081ac2&w=500',site:'https://www.astorg.com/'},
 {id:'fund-084',name:'Ocean Peak Capital',url:'https://cdn.prod.website-files.com/65e9e2270236397fb2e86a59/6605701ee266a3b022ac68bb_Group%201.png',site:'https://www.ocean-peak.group/'},
];
let sparringCandidates=[];
try {
 const response=await fetch('https://sparringcapital.com/',{signal:AbortSignal.timeout(16000),headers:{'User-Agent':'Mozilla/5.0'}});
 if(!response.ok)throw Error('Homepage HTTP '+response.status);
 sparringCandidates=discoverSparring(await response.text());
} catch(e) {console.log('SPARRING official-site discovery:',e.message);}
if(sparringCandidates.length)work.push({id:'fund-101',name:'Sparring Capital',url:sparringCandidates[0],site:'https://sparringcapital.com/'});
else console.log('SPARRING: no unambiguous direct logo asset found in first-party header HTML; existing asset preserved. See official PDF below.');

for(const entry of work) {
 const row=logos.get(entry.id);
 if(!row){console.log(entry.name,': not in manifest, skipping');continue;}
 try {
  const bytes=await getBytes(entry.url);
  const converted=await processImage(bytes);
  await writeFile(join(PUBLIC,`${entry.id}.png`),converted.png);
  row.logo_url=`/logos/${entry.id}.png`;
  row.white_logo='no';
  row.source='official_website_logo';
  row.collected_on=DATE;
  logos.set(entry.id,row);
  const previous=existingReport.get(entry.id)||{};
  existingReport.set(entry.id,{
   ...previous,fund_id:entry.id,management_company:entry.name,
   asset:row.logo_url,kind:'official_website_logo',
   original_url:previous.original_url||'',resolved_url:entry.url,error:''
  });
  console.log(`OK ${entry.id} ${entry.name}: ${converted.width}x${converted.height}${converted.recolored?' [white-to-navy contrast correction]':''} | ${entry.url}`);
 } catch(e) {console.log(`NOT REPLACED ${entry.id} ${entry.name}: ${e.message}`);}
}
for(const r of [{id:'fund-045',name:'EPF Partners',url:'https://www.epf-partners.com/',why:'Historical website inaccessible; not replaced'},
                 {id:'fund-050',name:'Finadvance',url:'https://www.finadvance.fr/',why:'Domain now publishes general finance articles, not the historical fund; not replaced'}]){
  console.log(`NOT REPLACED ${r.id} ${r.name}: ${r.why}`);
}
console.log('SPARRING official brand-guide / logo proof: https://sparringcapital.com/wp-content/uploads/2024/07/SPARRING-Application-du-reglement-SFDR.pdf');
await writeFile(CSV_PATH,toCsv([...logos.values()].sort((a,b)=>a.fund_id.localeCompare(b.fund_id)),logoFile.keys));
await writeFile(REPORT_PATH,toCsv([...existingReport.values()].sort((a,b)=>a.fund_id.localeCompare(b.fund_id)),report.keys));
console.log('Done. Only first-party confirmed image assets replaced. No commit/push performed.');
