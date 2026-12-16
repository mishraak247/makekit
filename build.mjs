import {fourTools} from './makekit-four-pack.mjs';
import {fastTools} from './makekit-fast-pack.mjs';
import {afternoonTools} from './afternoon-tools.mjs';
import path from 'node:path';
import fs from 'node:fs/promises';
import {build} from 'esbuild';
import {videoLinkTools} from './video-link.mjs';
import {readRepoIndex} from './scripts/pack-repo-index.mjs';
import {tools} from './core.js';
import {fileTools} from './files.js';
import {variants} from './expansion.js';
import {moreTools} from './engines.mjs';
import {tokenTools} from './token-tools.mjs';
import {extraTools} from './extras.mjs';
import {commonTools} from './common.mjs';
import {docTools} from './doc-lab.mjs';
import {dataTools} from './data-lab.mjs';
import {mediaTools} from './media-lab.mjs';
import {everydayTools} from './everyday-lab.mjs';
import {careerTools} from './career.mjs';
import {docProTools} from './doc-pro.mjs';
import {dataProTools} from './data-pro.mjs';
import {mediaProTools} from './media-pro.mjs';
import {everydayProTools} from './everyday-pro.mjs';
import {aiProTools} from './ai-pro.mjs';
import {formPhotoTools} from './form-photo.mjs';
import {mobileGapTools} from './mobile-gaps.mjs';
import {docDiscoveryTools} from './doc-discovery.mjs';
import {ocrLocalTools,ocrLocalAssets} from './ocr-local.mjs';
import {docNextTools} from './doc-next.mjs';
import {dailyNextTools} from './daily-next.mjs';
import {spreadsheetDateTools} from './spreadsheet-dates.mjs';
import {fillablePdfTools} from './fillable-pdf.mjs';
import {mixedPdfTools} from './mixed-pdf.mjs';
import {originalJpegTools} from './pdf-original-jpeg.mjs';
import {spreadsheetXlsxTools} from './spreadsheet-xlsx.mjs';
import {dataNextTools} from './data-next-tools.mjs';
import {dataBatchTools} from './data-batch.mjs';
import {creatorBatchTools} from './creator-batch.mjs';
import {documentsBatchTools} from './documents-batch.mjs';
import {everydayReleaseTools} from './everyday-release.mjs';
import {printLayoutTools} from './print-layout.mjs';
import {printableLabelTools} from './printable-labels.mjs';
const webOnly=items=>items.map(t=>({...t,offlineExport:false}));
const newPacks=[['makekit-four-pack','MakeKitFourPack',webOnly(fourTools)],['makekit-fast-pack','MakeKitFastPack',webOnly(fastTools)],['afternoon-tools','MakeKitAfternoonTools',webOnly(afternoonTools)],['data-next-tools','MakeKitDataNext',webOnly(dataNextTools)],['print-layout','MakeKitPrintLayout',webOnly(printLayoutTools)],['data-batch','MakeKitDataBatch',webOnly(dataBatchTools)],['creator-batch','MakeKitCreatorBatch',webOnly(creatorBatchTools)],['documents-batch','MakeKitDocumentsBatch',webOnly(documentsBatchTools)],['everyday-release','MakeKitEverydayRelease',webOnly(everydayReleaseTools)],['printable-labels','MakeKitPrintableLabels',webOnly(printableLabelTools)],['spreadsheet-xlsx','MakeKitSpreadsheetXlsx',spreadsheetXlsxTools],['mixed-pdf','MakeKitMixedPdf',webOnly(mixedPdfTools)],['pdf-original-jpeg','MakeKitOriginalJpeg',webOnly(originalJpegTools)],['fillable-pdf','MakeKitFillablePdf',fillablePdfTools],['spreadsheet-dates','MakeKitSpreadsheetDates',spreadsheetDateTools],['daily-next','MakeKitDailyNext',dailyNextTools],['doc-next','MakeKitDocNext',webOnly(docNextTools)],['form-photo','MakeKitFormPhoto',formPhotoTools],['mobile-gaps','MakeKitMobileGaps',mobileGapTools],['doc-discovery','MakeKitDocDiscovery',webOnly(docDiscoveryTools)],['ocr-local','MakeKitLocalOCR',webOnly(ocrLocalTools)],['career','MakeKitCareer',careerTools],['doc-pro','MakeKitDocPro',docProTools],['data-pro','MakeKitDataPro',dataProTools],['media-pro','MakeKitMediaPro',mediaProTools],['everyday-pro','MakeKitEverydayPro',everydayProTools],['ai-pro','MakeKitAIPro',aiProTools.filter(t=>t.id!=='ai-pro-kappa')]];
const newTools=newPacks.flatMap(([, , items])=>items);
const all=[...tools,...fileTools,...variants,...moreTools,...tokenTools,...extraTools,...commonTools,...docTools,...dataTools,...mediaTools,...everydayTools,...newTools,...videoLinkTools];
if(all.length!==1095||new Set(all.map(t=>t.id)).size!==all.length)throw Error('Catalog count or unique IDs failed.');
const files=['index.html','video-download.html','video-download.css','repos.html','repos.css','repos.js','workbench.html','workbench.css','jobs.html','jobs.css','jobs.js','builders.html','research.html','style.css','core.js','files.js','expansion.js','app.js','usage.js','theme.js','lazy.js','save-files.js','ranking.js','logo.svg','logo-alt.svg','skills.html','skills-ui.js','prompt.html','prompt.js','prompt.css','builders.js','LICENSE'];
await fs.mkdir('dist',{recursive:true});
for(const f of files)await fs.copyFile(f,path.join('dist',f));
await fs.mkdir('dist/vendor',{recursive:true});
await fs.copyFile('node_modules/pdf-lib/dist/pdf-lib.min.js','dist/vendor/pdf-lib.min.js');
for(const name of ['pdf','pdf.worker','pdf.renderer'])
  await fs.copyFile('node_modules/pdfjs-dist/legacy/build/'+name+'.mjs','dist/vendor/'+name+'.mjs');
for(const dir of ['cmaps','standard_fonts','wasm','iccs'])
  await fs.cp('node_modules/pdfjs-dist/'+dir,'dist/vendor/'+dir,{recursive:true});
for(const [source,target] of ocrLocalAssets){
 await fs.mkdir(path.dirname('dist/'+target),{recursive:true});
 await fs.copyFile(source,'dist/'+target);
}
await fs.writeFile('dist/_headers',"/ocr/*\n  Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'\n");

const repoSnapshot=await readRepoIndex();
await fs.writeFile('dist/repo-index.json',JSON.stringify(repoSnapshot));
await fs.writeFile('dist/catalog.json',JSON.stringify(all.map(({id,name,group,offlineExport})=>({id,name,group,offlineExport}))));
const meta=[...videoLinkTools,...moreTools.map(t=>({...t,bundle:'engines.js'})),...tokenTools.map(t=>({...t,bundle:'token-tools.js'})),...extraTools.map(t=>({...t,bundle:'extras.js'})),...commonTools.map(t=>({...t,bundle:'common.js'})),...docTools.map(t=>({...t,bundle:'doc-lab.js'})),...dataTools.map(t=>({...t,bundle:'data-lab.js'})),...mediaTools.map(t=>({...t,bundle:'media-lab.js'})),...everydayTools.map(t=>({...t,bundle:'everyday-lab.js'})),...newPacks.flatMap(([name, , items])=>items.map(t=>({...t,bundle:name+'.js'})))];
await fs.writeFile('dist/catalog-enhanced.js','window.MakeKitCatalog='+JSON.stringify(meta)+';\n');
await build({entryPoints:['engines.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',globalName:'MakeKitEngines',outfile:'dist/engines.js',legalComments:'eof'});
await build({entryPoints:['token-tools.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',globalName:'MakeKitTokens',outfile:'dist/token-tools.js',legalComments:'eof'});
await build({entryPoints:['extras.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',globalName:'MakeKitExtras',outfile:'dist/extras.js',legalComments:'eof'});
await build({entryPoints:['common.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',globalName:'MakeKitCommon',outfile:'dist/common.js',legalComments:'eof'});
for(const [entry,out,globalName] of [['doc-lab.mjs','doc-lab.js','MakeKitDocumentLab'],['data-lab.mjs','data-lab.js','MakeKitDataLab'],['media-lab.mjs','media-lab.js','MakeKitMediaLab'],['everyday-lab.mjs','everyday-lab.js','MakeKitEverydayLab'],['skills-generator.mjs','skills-engine.js','MakeKitSkillEngine'],['custom-tools.mjs','custom-tools.js','MakeKitCommunity']])await build({entryPoints:[entry],bundle:true,minify:true,platform:'browser',format:'iife',globalName,outfile:'dist/'+out,legalComments:'eof'});
for(const [entry,globalName] of newPacks)await build({entryPoints:[entry+'.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',globalName,outfile:'dist/'+entry+'.js',legalComments:'eof'});
await build({entryPoints:['video-download-ui.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',outfile:'dist/video-download.js',legalComments:'eof'});
await build({entryPoints:['workbench-ui.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',outfile:'dist/workbench.js',legalComments:'eof'});
await build({entryPoints:['exports.mjs'],bundle:true,minify:true,platform:'browser',format:'iife',globalName:'MakeKitExports',outfile:'dist/exports.js',legalComments:'eof'});
await build({entryPoints:['mini-builder.mjs'],bundle:true,minify:false,platform:'browser',format:'iife',globalName:'MakeKitBuilder',outfile:'dist/builder-bundle.js',legalComments:'eof'});
const seen=new Set(), notices=[];
async function walk(p){
 for(const e of await fs.readdir(p,{withFileTypes:true})){
  if(!e.isDirectory()||e.name.startsWith('.'))continue;
  const d=path.join(p,e.name);
  if(e.name.startsWith('@')){await walk(d);continue;}
  try{
   const meta=JSON.parse(await fs.readFile(path.join(d,'package.json'),'utf8')),key=meta.name+'@'+meta.version;
   if(!seen.has(key)){seen.add(key);const names=(await fs.readdir(d)).filter(n=>/^(licen[sc]e|copying|notice|copyright)(\.|$)/i.test(n));
    const contents=await Promise.all(names.map(n=>fs.readFile(path.join(d,n),'utf8').catch(()=>'')));
    notices.push('--- '+key+' · '+(typeof meta.license==='string'?meta.license:JSON.stringify(meta.license)||'see package')+' ---\n'+contents.join('\n\n'));
   }
   await walk(path.join(d,'node_modules')).catch(()=>{});
  }catch{}
 }
}
await walk('node_modules');
await fs.writeFile('dist/THIRD-PARTY-NOTICES.txt','Bundled libraries and build dependency notices\n\n'+notices.sort().join('\n\n'));
console.log('Built '+all.length+' direct tools, plus the separate builders.');
