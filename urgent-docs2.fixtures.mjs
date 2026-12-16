import {zipSync,strToU8} from 'fflate';
const wi='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const pp='http://schemas.openxmlformats.org/presentationml/2006/main';
const rp='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pk='http://schemas.openxmlformats.org/package/2006/relationships';
const zip=(files)=>zipSync(Object.fromEntries(Object.entries(files).map(([name,data])=>[name,strToU8(data)])));
export function deck({dtd=false}={}){
 const s=(show='')=>'<p:sld '+show+' xmlns:p="'+pp+'"><p:cSld/></p:sld>';
 const r=(id,target,extra='')=>'<Relationship Id="'+id+'" Target="'+target+'" Type="'+rp+'/slide" '+extra+'/>';
 return zip({
  'ppt/presentation.xml':'<p:presentation xmlns:p="'+pp+'" xmlns:r="'+rp+'"><p:sldIdLst><p:sldId id="256" r:id="b"/><p:sldId id="257" r:id="a"/><p:sldId id="258" r:id="x"/><p:sldId id="259" r:id="c"/></p:sldIdLst></p:presentation>',
  'ppt/_rels/presentation.xml.rels':'<Relationships xmlns="'+pk+'">'+r('a','slides/slide1.xml')+r('b','/ppt/slides/slide2.xml')+r('x','https://example.org/slide.xml','TargetMode="External"')+r('c','slides/slide3.xml')+'</Relationships>',
  'ppt/slides/slide1.xml':s(),
  'ppt/slides/slide2.xml':(dtd?'<!DOCTYPE p:sld SYSTEM "https://example.org/do-not-fetch.dtd">':'')+s('show="false"'),
  'ppt/slides/slide3.xml':s('show="0"'),
  'ppt/slides/slide4.xml':s('show="0"')
 });
}
export function word(){
 return zip({
  'word/document.xml':'<w:document xmlns:w="'+wi+'" xmlns:x="urn:test"><w:body><w:p><w:ins w:id="1" w:author="Synthetic Author" w:date="2026-12-16T00:00:00Z"><w:r><w:t>omit-private-insertion</w:t></w:r></w:ins><w:del w:id="2"><w:r><w:delText>omit-private-deletion</w:delText></w:r></w:del><x:ins/></w:p></w:body></w:document>',
  'word/header1.xml':'<w:hdr xmlns:w="'+wi+'"><w:p><w:pPr><w:pPrChange w:id="3"/></w:pPr></w:p></w:hdr>'
 });
}
export const cases=[
 {id:'pptx-hidden-slide-inventory',name:'List hidden PowerPoint slides',path:'fixture.pptx',mime:'application/vnd.openxmlformats-officedocument.presentationml.presentation',bytes:deck,includes:['"slideCount": 4','"hiddenCount": 2','"slideNumber": 1','"slideNumber": 4','"slideNumber": 3','ppt/slides/slide2.xml','Slide relationship missing'],excludes:['example.org','slide4.xml']},
 {id:'docx-tracked-revision-inventory',name:'Audit tracked changes in a DOCX',path:'fixture.docx',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',bytes:word,includes:['"markerCount": 3','"partsScanned": 2','"insertion": 1','"deletion": 1','paragraph-format','Synthetic Author','word/header1.xml'],excludes:['omit-private-insertion','omit-private-deletion']}
];
