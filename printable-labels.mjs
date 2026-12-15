const POINTS=72/25.4;
const presets={A4:[210,297],LETTER:[215.9,279.4]};
const fail=m=>{throw Error(m)};
export function labelLayout(input){
 const raw=String(input).trim();
 if(raw.length>90000)fail('Input is too long. Split the labels into batches.');
 const [header,...lines]=raw.split(/\r\n?|\n/);
 const [paper,...str]=header.trim().split(/\s*,\s*/);const page=presets[paper?.toUpperCase()];
 if(!page||str.length!==9||!str.every(x=>/^\d+(?:\.\d{1,3})?$/.test(x)))fail('Use A4 or Letter, followed by left, top, width, height, horizontal gap, vertical gap, columns, rows, first slot.');
 const [left,top,width,height,gapX,gapY,cols,rows,start]=str.map(Number);
 if(width<22||height<11||cols<1||rows<1||!Number.isInteger(cols)||!Number.isInteger(rows)||!Number.isInteger(start)||start<1||start>cols*rows||cols*rows>150)fail('Check the label dimensions, whole-number rows/columns and first slot.');
 if(left+width*cols+gapX*(cols-1)>page[0]+1e-7||top+height*rows+gapY*(rows-1)>page[1]+1e-7)fail('Those dimensions do not fit on the selected paper.');
 const labels=lines.map(x=>x.trim()).filter(Boolean);
 if(!labels.length||labels.length>600||labels.some(x=>x.length>220))fail('Enter 1 to 600 labels, up to 220 characters per label.');
 const slots=cols*rows;
 const placement=labels.map((text,i)=>{
  const n=i+start-1,k=n%slots;
  return {text,page:Math.floor(n/slots),x:(left+k%cols*(width+gapX))*POINTS,y:page[1]*POINTS-(top+Math.floor(k/cols)*(height+gapY)+height)*POINTS};
 });
 const total=placement.at(-1).page+1;if(total>40)fail('This would exceed 40 pages. Split the batch.');
 return {page:page.map(x=>x*POINTS), width:width*POINTS,height:height*POINTS,total,placement};
}
function wrap(font,text,size,max){
 const result=[];let line='';
 for(const word of text.split(/\s+/)){
  if(font.widthOfTextAtSize(word,size)>max) return null;
  const joined=line?line+' '+word:word;
  if(line&&font.widthOfTextAtSize(joined,size)>max){result.push(line);line=word;}else line=joined;
 }
 if(line)result.push(line);return result;
}
export async function makePrintableLabels(input,pdf=globalThis.PDFLib){
 if(!pdf)fail('PDF support has not loaded.');
 const layout=labelLayout(input);const d=await pdf.PDFDocument.create(),font=await d.embedFont(pdf.StandardFonts.Helvetica);
 const pages=Array.from({length:layout.total},()=>d.addPage(layout.page));const pad=4;
 for(const [i,label] of layout.placement.entries()){
  let fit=null,size=11;
  for(;size>=7;size--){
   let lines;
   try{lines=wrap(font,label.text,size,layout.width-2*pad);}catch{fail('Label '+(i+1)+' contains characters not supported by this PDF font. Use Latin text.');}
   if(lines?.length&&lines.length*(size+2)+2*pad<=layout.height){fit=lines;break;}
  }
  if(!fit)fail('Label '+(i+1)+' does not fit. Shorten it or use larger labels.');
  fit.forEach((line,j)=>pages[label.page].drawText(line,{x:label.x+pad,y:label.y+layout.height-pad-size-j*(size+2),size,font}));
 }
 return {blob:new Blob([await d.save()],{type:'application/pdf'}),name:'makekit-label-sheets.pdf',message:layout.placement.length+' labels on '+layout.total+' sheet(s). Print at Actual size (100%); test on plain paper first.'};
}
export const printableLabelTools=[{id:'printable-sheet-labels',name:'Make printable label sheets',group:'Everyday',sub:'Printing',pdf:true,offlineExport:false,example:'A4, 10, 14, 60, 25, 4, 2, 3, 9, 3\nKitchen storage\nSpare USB cables\nShelf A4',hint:'First line: paper, left, top, label width, label height, horizontal gap, vertical gap, columns, rows, first slot. Sizes are in millimeters; paper is A4 or Letter. Then enter one Latin-text label per line. Prints without borders.',run:input=>makePrintableLabels(input)}];
