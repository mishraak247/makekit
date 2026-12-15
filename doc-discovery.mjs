const MB=1024*1024, MAX_FILE=20*MB, MAX_BATCH=30*MB, MAX_PAGES=175, MAX_TEXT=650000;
const PDF='.pdf,application/pdf';
const fail=m=>{throw new Error(m);};
const out=(s,name,type='text/plain')=>({blob:new Blob([s],{type:type+';charset=utf-8'}),name,message:name+' is ready to save.'});
const json=x=>JSON.stringify(x,null,2);
const pageBase=typeof document==='undefined'?null:document.currentScript?.src||document.baseURI;
let libPromise;
async function browserPDF(file){
  if(!pageBase)fail('The browser PDF reader is not available in this environment.');
  const base=new URL('./vendor/',pageBase);
  const entry=new URL('pdf.mjs',base);
  const lib=await (libPromise??=import(entry.href).catch(err=>{libPromise=undefined;throw err;}));
  lib.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.mjs',base).href;
  const task=lib.getDocument({
    data:new Uint8Array(await file.arrayBuffer()),
    cMapUrl:new URL('cmaps/',base).href,cMapPacked:true,
    standardFontDataUrl:new URL('standard_fonts/',base).href,
    wasmUrl:new URL('wasm/',base).href,
    isEvalSupported:false,enableXfa:false,disableFontFace:true,useSystemFonts:false,useWasm:false,
    stopAtErrors:true,
  });
  try{return await task.promise;}catch(e){await task.destroy().catch(()=>{});throw e;}
}
function filesOK(a,{many=false,max=12}={}){
  if(!Array.isArray(a)||!a.length||(!many&&a.length!==1)||a.length>max)fail(many?'Choose 1–'+max+' PDFs.':'Choose exactly one PDF.');
  let size=0;
  for(const f of a){if(!f||typeof f.size!=='number'||f.size<1||f.size>MAX_FILE)fail('Choose nonempty PDFs no larger than 20 MB each.');size+=f.size;}
  if(size>MAX_BATCH)fail('The PDFs must total no more than 30 MB.');
}
function displayName(f){return String(f.name||'document.pdf').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,120);}
const flat=s=>String(s??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
function textPart(item){
  return typeof item?.str==='string'&&Array.isArray(item.transform)&&item.transform.length>=6&&item.transform.every(Number.isFinite);
}
function pdfTextItems(content){
  if(!Array.isArray(content?.items))return [];
  if(content.items.length>35000)fail('A page contains too many text elements for this browser tool.');
  let chars=0;const items=[];
  for(const item of content.items)if(textPart(item)){chars+=item.str.length;if(chars>MAX_TEXT)fail('A page contains too much selectable text.');items.push(item);}
  return items;
}
function linear(items){
  let line='',y=null,size=0,rows=[];
  for(const t of items){
    const v=t.transform[5], h=Math.max(1,Math.abs(t.height)||Math.hypot(t.transform[2],t.transform[3]));
    if(line&&y!==null&&Math.abs(y-v)>Math.max(2,Math.min(h,size)*.6)){rows.push(line.trimEnd());line='';}
    if(line&&t.str&& !/[\s]$/.test(line)&&!/^\s|^[,.!?:;)]/.test(t.str))line+=' ';
    line+=t.str;y=v;size=h;
    if(t.hasEOL){rows.push(line.trimEnd());line='';y=null;}
  }
  if(line.trim())rows.push(line.trimEnd());
  return rows.join('\n').trim();
}
function columnHint(items,width){
  // Require sizable text runs on both sides and several aligned rows, not ordinary indentation.
  const sample=items.filter(x=>x.str.trim().length>=5&&Math.abs(x.transform[1])<.5&&x.dir!=='ttb').slice(0,1800);
  const candidates=[.38,.44,.5,.56,.62].map(x=>x*width);
  for(const line of candidates){
    const left=sample.filter(x=>x.transform[4]+Math.abs(x.width||0)<line-7);
    const right=sample.filter(x=>x.transform[4]>line+7);
    if(left.length<4||right.length<4)continue;
    let aligned=0;const ys=new Set(left.map(t=>Math.round(t.transform[5]/8)));
    const unique=new Set(right.map(t=>Math.round(t.transform[5]/8)));
    for(const y of unique)if(ys.has(y)||ys.has(y-1)||ys.has(y+1))aligned++;
    const crosses=sample.length-left.length-right.length;
    if(aligned>=4&&crosses/sample.length<.22)return true;
  }
  return false;
}
function annotationRects(a){
  const raw=a?.quadPoints;if(!raw||!raw.length)return [];
  let groups=[];
  if(ArrayBuffer.isView(raw)||Array.isArray(raw)&&typeof raw[0]==='number'){
    if(raw.length>1600||raw.length%8!==0)return [];
    for(let i=0;i<raw.length;i+=8)groups.push(Array.from(raw.slice(i,i+8)));
  }else if(Array.isArray(raw)&&raw.length<=200){
    const quadrants=raw.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))?Array.from({length:Math.floor(raw.length/4)},(_,i)=>raw.slice(i*4,i*4+4)):raw;
    groups=quadrants.map(q=>Array.isArray(q)&&q.length===4?q.flatMap(p=>[p?.x,p?.y]):[]);
  }
  return groups.flatMap(q=>{
    if(q.length!==8||!q.every(Number.isFinite))return [];
    const xs=[q[0],q[2],q[4],q[6]],ys=[q[1],q[3],q[5],q[7]],r=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
    return r[2]-r[0]>=2&&r[3]-r[1]>=1?[r]:[];
  });
}
function matchHighlight(a,items,rotation){
  const rects=annotationRects(a);
  if(!rects.length||rotation%360||rects.length*items.length>200000)return '';
  const chosen=new Set();
  for(const [l,b,r,t] of rects){
    let matched=false;
    for(const [i,x] of items.entries()){
      if(!x.str.trim()||Math.abs(x.transform[1])>.4||x.dir==='ttb')continue;
      const y=x.transform[5], left=x.transform[4], w=Math.abs(x.width), h=Math.abs(x.height)||Math.hypot(x.transform[2],x.transform[3]);
      if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1||!/[\p{L}\p{N}]/u.test(x.str))continue;
      if(y+h*.36>=b&&y+h*.36<=t){const ratio=Math.max(0,Math.min(r,left+w)-Math.max(l,left))/w;if(ratio>=.94){chosen.add(i);matched=true;}else if(ratio>.08){return '';}}
    }
    if(!matched)return '';
  }
  const text=linear(items.filter((_,i)=>chosen.has(i))).replace(/\s+/g,' ');
  return text.length<=1600?text:'';
}
const md=s=>String(s??'').replace(/[\\`*_{}\[\]()#+.!|>~<]/g,'\\$&').replace(/[\u0000-\u001f\u007f]/g,' ');
function noteInfo(a,index){
  const subtype=typeof a?.subtype==='string'?a.subtype:({1:'Text',3:'FreeText',9:'Highlight',10:'Underline',11:'Squiggly',12:'StrikeOut'}[a?.annotationType]||'');
  if(!['Text','FreeText','Highlight','Underline','Squiggly','StrikeOut'].includes(subtype))return null;
  return {index,subtype,comment:flat(a.contentsObj?.str??a.contents??'').slice(0,3000),author:flat(a.titleObj?.str??a.title??'').slice(0,120),marked:!['Text','FreeText'].includes(subtype)};
}
const countWords=s=>s.match(/[\p{L}\p{N}]+/gu)?.length||0;
function roleStats(tree){
  const roles=new Map(),seen=new Set(),stack=[tree];let count=0;
  while(stack.length&&count<20000){
    const node=stack.pop();if(!node||typeof node!=='object'||seen.has(node))continue;
    seen.add(node);count++;if(typeof node.role==='string')roles.set(node.role,(roles.get(node.role)||0)+1);
    if(Array.isArray(node.children))for(let i=Math.min(node.children.length,1000)-1;i>=0;i--)stack.push(node.children[i]);
  }
  return {counts:Object.fromEntries(roles),truncated:stack.length>0};
}
export function makeDocDiscoveryTools(open=browserPDF){
  async function withDoc(file,process,max=MAX_PAGES){
    let d;
    try{
      d=await open(file);
      if(!Number.isInteger(d.numPages)||d.numPages<1||d.numPages>max)fail('This tool accepts PDFs with 1–'+max+' pages.');
      return await process(d);
    }catch(err){
      if(err?.name==='PasswordException')fail('This PDF needs a password. Unlock your own copy in a PDF reader, then try again.');
      if(err?.name==='InvalidPDFException')fail('This file does not appear to contain a readable PDF.');
      throw err;
    }finally{if(d?.loadingTask?.destroy)await d.loadingTask.destroy();else if(d)await d.destroy?.();}
  }
  async function pageOf(d,i,run){const p=await d.getPage(i);try{return await run(p);}finally{p.cleanup?.();}}
  async function labels(d){try{return await d.getPageLabels()||[];}catch{return [];}}
  function pageLabel(i,ls){const s=flat(ls[i-1]);return s&&s!==String(i)?'Page '+i+' (printed label '+s.slice(0,40)+')':'Page '+i;}
  async function documentText(d,ls,limit=MAX_TEXT){
    const sections=[];let used=0;
    for(let i=1;i<=d.numPages;i++){
      const t=await pageOf(d,i,async p=>linear(pdfTextItems(await p.getTextContent())));
      const part='--- '+pageLabel(i,ls)+' ---\n'+(t||'[No extractable text on this page]');
      used+=part.length;if(used>limit)fail('The extracted text exceeds this tool’s limit. Split the PDF and retry.');
      sections.push(part);
    }
    return sections.join('\n\n');
  }
  const tool=(id,name,sub,run,extra={})=>({id,group:'Document & research lab',sub,name,file:true,accept:PDF,example:'',run,...extra});
  return [
    tool('discovery-pdf-text','Extract text from a PDF with page markers','PDF reading',async fs=>{
      filesOK(fs);
      return withDoc(fs[0],async d=>out(await documentText(d,await labels(d)),'pdf-text-by-page.txt'));
    },{hint:'Extracts selectable text with page labels and marks no-text pages. Does not OCR or guarantee correct column order.',aliases:['PDF to text','PDF to TXT','copy PDF text']}),
    tool('discovery-pdf-search','Search for text across PDFs','PDF reading',async(fs,value)=>{
      filesOK(fs,{many:true});const query=flat(value);
      if(query.length<2||query.length>180)fail('Enter a phrase between 2 and 180 characters.');
      const fold=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' '), needle=fold(query), matches=[], notes=[];
      let pages=0, clipped=false;
      for(const [index,f] of fs.entries()){
        await withDoc(f,async d=>{
          pages+=d.numPages;if(pages>MAX_PAGES)fail('Search no more than '+MAX_PAGES+' pages in total.');
          const ls=await labels(d);let empty=0;
          for(let i=1;i<=d.numPages;i++){
            const text=await pageOf(d,i,async p=>fold(linear(pdfTextItems(await p.getTextContent()))));
            if(!text){empty++;continue;}if(text.length>MAX_TEXT)fail('A page has too much searchable text.');
            let offset=0,local=0;
            for(;;){const n=text.indexOf(needle,offset);if(n<0)break;
              if(matches.length>=200||local>=20){clipped=true;break;}
              const snippet=(n>65?'…':'')+text.slice(Math.max(0,n-65),n+needle.length+65)+(n+needle.length+65<text.length?'…':'');
              matches.push({source:index+1,file:displayName(f),page:i,pageLabel:flat(ls[i-1])||null,snippet});local++;offset=n+needle.length;
            }
          }
          if(empty)notes.push({source:index+1,file:displayName(f),pagesWithNoText:empty});
        });
      }
      return json({phrase:query,pagesSearched:pages,matches,resultsLimited:clipped,scannedOrBlankPages:notes});
    },{example:'climate policy',param:'Text or phrase to find',multiple:true,minFiles:1,hint:'Searches existing PDF text locally, regardless of case. Up to 20 results per page and 200 total. Scans without text are reported, not searched.',aliases:['find text in PDF files','PDF corpus search']}),
    tool('discovery-pdf-resume','Preview a PDF résumé’s extracted reading order','PDF reading',async fs=>{
      filesOK(fs);
      return withDoc(fs[0],async d=>{
        const ls=await labels(d),detail=[],flags=[];
        for(let i=1;i<=d.numPages;i++){
          const result=await pageOf(d,i,async p=>{
            const items=pdfTextItems(await p.getTextContent()),text=linear(items),w=Math.abs((p.view?.[2]||0)-(p.view?.[0]||0))||612;
            return {text,hasText:!!text,possiblyMultiColumn:columnHint(items,w),rotation:p.rotate||0};
          });
          if(!result.hasText)flags.push(pageLabel(i,ls)+': no selectable text was found.');
          if(result.possiblyMultiColumn)flags.push(pageLabel(i,ls)+': possible columns; check whether roles and dates stay together.');
          if(result.rotation)flags.push(pageLabel(i,ls)+': rotated page; review the text order manually.');
          detail.push({page:i,...result});
        }
        const text=detail.map(x=>x.text).join('\n');
        if(text.length>170000)fail('Extracted résumé text is too large; use a shorter document.');
        if(text&&!/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text))flags.push('No common email pattern found in extracted text.');
        if(text&&!/^\s*(?:experience|employment|education|skills|work experience|projects)\s*:?\s*$/mi.test(text))flags.push('No common English résumé section headings found on their own lines.');
        return ['PDF résumé reading-order preview','This shows text extraction in the order returned by the PDF reader. It is not an ATS score and cannot predict an employer’s software.',...flags.map(x=>'• '+x),...detail.map(x=>'\n--- '+pageLabel(x.page,ls)+' ---\n'+(x.text||'[No extractable text]'))].join('\n');
      },12);
    },{hint:'Check whether a résumé’s jobs, dates and headings extract in a sensible order. Flags are heuristics, not pass/fail ratings.',aliases:['ATS reading order preview','CV copy paste check']}),
    tool('discovery-pdf-notes','Export embedded PDF highlights and comments to Markdown','PDF reading',async fs=>{
      filesOK(fs);
      return withDoc(fs[0],async d=>{
        const ls=await labels(d),src=md(displayName(fs[0])),rows=['# PDF notes: '+src],count={total:0};let bytes=0;
        for(let i=1;i<=d.numPages;i++){
          const items=await pageOf(d,i,async p=>{
            const raw=await p.getAnnotations({intent:'display'});if(raw.length>2000)fail('One page has more than 2,000 annotations. Split the document first.');
            const filtered=raw.map(noteInfo).filter(Boolean);
            const text=filtered.some(x=>x.marked)?pdfTextItems(await p.getTextContent()):[];
            return filtered.map(a=>({...a,quote:a.marked?matchHighlight(raw[a.index],text,p.rotate||0):''}));
          });
          if(!items.length)continue;
          rows.push('','## '+md(pageLabel(i,ls)));
          for(const it of items){
            if(++count.total>800)fail('This document has more than 800 matching notes. Split it and retry.');
            const label=it.subtype+(it.author?' by '+it.author:'');
            const line='- **'+md(label)+'**'+(it.comment?': '+md(it.comment):'')+(it.quote?'\n  > '+md(it.quote):(it.marked?'\n  _Highlighted text could not be matched reliably._':''));
            bytes+=line.length;if(bytes>MAX_TEXT)fail('Embedded notes exceed this tool’s output budget.');
            rows.push(line);
          }
        }
        if(!count.total)rows.push('','No supported embedded notes or highlight annotations were found.');
        return out(rows.join('\n'),'pdf-embedded-notes.md','text/markdown');
      });
    },{hint:'Reads embedded annotations only, not Zotero’s private library. Includes highlighted text only when annotation geometry matches selectable text.',aliases:['Zotero annotation export','PDF highlights to Markdown']}),
    tool('discovery-pdf-accessibility','Run a PDF accessibility preflight','PDF accessibility',async fs=>{
      filesOK(fs);
      return withDoc(fs[0],async d=>{
        const info=await d.getMetadata().catch(()=>({info:{}})),ls=await labels(d);
        const outline=await d.getOutline().catch(()=>null),docInfo=info.info||{},flags=[],pageSignals=[];
        for(let i=1;i<=d.numPages;i++){
          const x=await pageOf(d,i,async p=>{
            const [content,tree,anns]=await Promise.all([p.getTextContent(),p.getStructTree(),p.getAnnotations({intent:'display'})]);
            const roles=roleStats(tree);
            return {textWords:countWords(linear(pdfTextItems(content))),structureTree:!!tree,roles:roles.counts,structureScanLimited:roles.truncated,linkAnnotations:anns.filter(a=>a.subtype==='Link'||a.annotationType===2).length,taggedHeadings:Object.entries(roles.counts).filter(([k])=>/^H(?:[1-9]\d*)?$/.test(k)).reduce((n,[,v])=>n+v,0)};
          });
          pageSignals.push({page:i,label:flat(ls[i-1])||null,...x});
        }
        const title=flat(docInfo.Title||info.metadata?.get?.('dc:title'))||null;
        const lang=flat(docInfo.Language||info.metadata?.get?.('dc:language'))||null;
        let declaredLanguage=null;try{declaredLanguage=flat(await d.getLanguage?.())||null;}catch{}
        let marked=null;try{const m=await d.getMarkInfo?.();marked=m?.get?.('Marked')??m?.Marked??null;}catch{}
        const numTextless=pageSignals.filter(x=>!x.textWords).length;
        if(!title)flags.push('No title surfaced in readable PDF metadata.');
        if(!lang&&!declaredLanguage)flags.push('No document language surfaced in readable metadata; verify the document catalog manually.');
        if(!pageSignals.some(x=>x.structureTree))flags.push('No page structure tree was exposed by the PDF reader.');
        if(numTextless)flags.push(numTextless+' page(s) have no extractable words; check whether they are scans, intentionally blank, or otherwise unreadable.');
        if(d.numPages>=5&&!outline?.length)flags.push('No outline was found. Consider a bookmark outline for longer documents.');
        return json({notAComplianceCheck:true,title,documentCatalogLanguage:declaredLanguage,metadataLanguage:lang,marked,topLevelBookmarks:outline?.length||0,flags,pageSignals,manualChecks:['Confirm reading and keyboard tab order in an assistive technology.','Verify that alternate text conveys meaning, tables have proper headers, and headings reflect the document hierarchy.','Use a PDF/UA validator plus human review to assess formal conformance.']});
      });
    },{hint:'A diagnostic for document title, accessible structure and extractable text. Does not verify PDF/UA, WCAG, alternate text meaning or reading order.',aliases:['PDF tags check','screen reader PDF check']}),
  ];
}
export const docDiscoveryTools=makeDocDiscoveryTools();
