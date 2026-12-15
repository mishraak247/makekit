import assert from 'node:assert/strict';
import { makeDocDiscoveryTools } from './doc-discovery.mjs';

const segment=(str,x,y,{width=str.length*5,eol=true}={})=>({str,transform:[12,0,0,12,x,y],width,height:12,hasEOL:eol,dir:'ltr'});
const cleanName='first.pdf', notesName='résumé.pdf',manyName='many.pdf', longName='large.pdf';
const file=name=>new File(['minimal PDF proxy fixture'],name,{type:'application/pdf'});
const text1=[segment('Climate Policy',40,730,{width:65}),segment('Find this in the public record.',40,710)];
const item=(subtype,data)=>({subtype,...data});
const highlight=item('Highlight',{quadPoints:new Float32Array([39,742,106,742,39,729,106,729]),contentsObj:{str:'Verify this claim'},titleObj:{str:'Ada (reviewer)'}});
const partial=item('Highlight',{quadPoints:[40,742,56,742,40,729,56,729],contentsObj:{str:'partial-width match should be skipped'}});
const comment=item('Text',{contentsObj:{str:'<script>no eval</script> [click](https://example.org)'},titleObj:{str:'Reviewer'}});
const link=item('Link',{url:'https://example.org'});
const tag={role:'Root',children:[{role:'H1',children:[{type:'content',id:'p0'}]},{role:'P',children:[{type:'content',id:'p1'}]}]};
const resumeItems=[segment('Student',40,730),...Array.from({length:5},(_,i)=>[segment('History  '+i,40,700-i*20),segment('Details  '+i,365,700-i*20)]).flat()];
const pages={
 [cleanName]:[{text:text1,tree:tag,annotations:[highlight,partial,comment,link]},{text:[],tree:null,annotations:[]}],
 [notesName]:[{text:resumeItems,tree:null,annotations:[]},{text:[segment('CLIMATE POLICY update',40,630)],annotations:[highlight],rotate:90}],
 [manyName]:[{text:[segment('climate policy '.repeat(40),40,730)]}],
 [longName]:Array.from({length:176},()=>({text:[]})),
};
let close=0,clean=0;
const makeProxy=async f=>{
 if(f.name==='locked.pdf')throw Object.assign(Error(),{name:'PasswordException'});
 if(f.name==='broken.pdf')throw Object.assign(Error(),{name:'InvalidPDFException'});
 const fixture=pages[f.name];
 return {
   numPages:fixture.length,
   getPage:async i=>({
     getTextContent:async()=>({items:fixture[i-1].text||[]}),
     getAnnotations:async()=>fixture[i-1].annotations||[],
     getStructTree:async()=>fixture[i-1].tree||null,
     view:[0,0,612,792],rotate:fixture[i-1].rotate||0,
     cleanup:()=>{clean++;},
   }),
   getPageLabels:async()=>f.name===cleanName?['i','A-1']:null,
   getMetadata:async()=>({info:{Title:'Example brief'},metadata:{get:k=>k==='dc:language'?'en-US':null}}),
   getMarkInfo:async()=>({Marked:true}),
   getOutline:async()=>[{title:'Introduction'}],
   destroy:async()=>{close++;},
 };
};
const all=makeDocDiscoveryTools(makeProxy);
const tools=Object.fromEntries(all.map(t=>[t.id,t]));
assert.equal(all.length,5);
assert.equal(new Set(all.map(t=>t.id)).size,5);
const run=(name,files,input)=>tools['discovery-pdf-'+name].run(files.map(file),input);
const text=await (await run('text',[cleanName])).blob.text();
assert.match(text,/--- Page 1 \(printed label i\) ---\nClimate Policy/);
assert.match(text,/--- Page 2 \(printed label A-1\) ---\n\[No extractable/);
const results=JSON.parse(await run('search',[cleanName,notesName],'CLIMATE   Policy'));
assert.equal(results.matches.length,2);
assert.equal(results.matches[0].pageLabel,'i');
assert.equal(results.matches[1].file,notesName);
assert.deepEqual(results.scannedOrBlankPages,[{source:1,file:cleanName,pagesWithNoText:1}]);
assert.equal(JSON.parse(await run('search',[manyName],'climate policy')).matches.length,20);
assert.equal(JSON.parse(await run('search',[manyName],'climate policy')).resultsLimited,true);
await assert.rejects(run('search',[cleanName],' '),/2 and 180/);
const resume=await run('resume',[notesName]);
assert.match(resume,/not an ATS score/);
assert.match(resume,/possible columns/);
assert.match(resume,/rotated page/);
assert.match(resume,/Student/);
assert.match(resume,/No common email/);
const notes=await (await run('notes',[cleanName])).blob.text();
assert.match(notes,/> Climate Policy/);
assert.match(notes,/Verify this claim/);
assert.match(notes,/could not be matched reliably/);
assert.doesNotMatch(notes,/<script>/);
assert.equal((notes.match(/Climate Policy/g)||[]).length,1);
const rotated=await (await run('notes',[notesName])).blob.text();
assert.match(rotated,/could not be matched reliably/);
assert.doesNotMatch(rotated,/CLIMATE POLICY/);
const access=JSON.parse(await run('accessibility',[cleanName]));
assert.equal(access.notAComplianceCheck,true);
assert.equal(access.metadataLanguage,'en-US');
assert.equal(access.pageSignals[0].taggedHeadings,1);
assert.equal(access.pageSignals[0].linkAnnotations,1);
assert.equal(access.pageSignals[1].structureTree,false);
assert.equal(access.pageSignals[1].label,'A-1');
assert.match(access.flags[0],/no extractable words/);
await assert.rejects(run('text',[]),/exactly one/);
await assert.rejects(run('text',['locked.pdf']),/needs a password/);
await assert.rejects(run('text',['broken.pdf']),/readable PDF/);
await assert.rejects(run('text',[longName]),/175 pages/);
assert.equal(close,10);assert.ok(clean>=14);
console.log('5 local PDF discovery tools passed PDF.js proxy fixture tests.');
