/* No network activity: exact-cent receipt arithmetic and duplex study PDFs. */
const fail=message=>{throw new Error(message);};
const sum=a=>a.reduce((s,x)=>s+x,0);
const money=c=>String(Math.floor(c/100))+'.'+String(c%100).padStart(2,'0');
function inputJSON(s,limit=90000){
  if(typeof s!=='string'||s.length>limit)fail('Input is too long.');
  try{const v=JSON.parse(s);if(v&&typeof v==='object'&&!Array.isArray(v))return v;}catch{}
  fail('Enter a JSON object. Use the example to see the accepted fields.');
}
function text(v,label,max=110){
  if(typeof v!=='string'||!v.trim()||v.trim().length>max||/[\u0000-\u001f\u007f\u2028\u2029]/.test(v))fail(label+' must be a short, single-line name.');
  return v.trim();
}
function array(v,label,min,max){if(!Array.isArray(v)||v.length<min||v.length>max)fail(label+' needs '+min+'–'+max+' entries.');return v;}
function distinct(v,label){if(new Set(v).size!==v.length)fail(label+' must not repeat a name.');return v;}
function cents(v,label){
  if(typeof v!=='number'&&typeof v!=='string')fail(label+' must be an amount.');
  const s=String(v).trim();
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(s))fail(label+' must use a nonnegative amount with zero to two decimal places, such as 12.50.');
  const [whole,frac='']=s.split('.');
  return Number(whole)*100+Number(frac.padEnd(2,'0'));
}
function allocate(amount,weights){
  const total=BigInt(sum(weights));
  if(total===0n){
    if(amount)fail('A charge cannot be split proportionally when the item subtotal is zero.');
    return weights.map(()=>0);
  }
  const products=weights.map((n,k)=>{
    const product=BigInt(amount)*BigInt(n);
    return {k,cents:Number(product/total),rem:product%total};
  });
  const left=amount-sum(products.map(x=>x.cents));
  products.sort((a,b)=>a.rem===b.rem?a.k-b.k:a.rem>b.rem?-1:1);
  for(let j=0;j<left;j++)products[j].cents++;
  products.sort((a,b)=>a.k-b.k);
  return products.map(x=>x.cents);
}
const charges=[['tax','Tax'],['service','Service'],['tip','Tip']];
export function splitReceipt(a){
  const people=distinct(array(a.people,'People',2,40).map(x=>text(x,'Participant',45)),'Participants');
  const index=new Map(people.map((name,k)=>[name,k])), totals=people.map(name=>({name,items:0,charges:{},lines:[]}));
  const rows=array(a.items,'Receipt lines',1,180);
  for(const [k,line] of rows.entries()){
    if(!line||typeof line!=='object')fail('Receipt line '+(k+1)+' must be an object.');
    const name=text(line.name,'Item '+(k+1)),amount=cents(line.amount,'Amount for '+name);
    const sharing=distinct(array(line.sharedBy,'People sharing '+name,1,people.length).map(x=>text(x,'Participant',45)),'People sharing '+name);
    for(const person of sharing)if(!index.has(person))fail('Unknown participant in '+name+': '+person);
    // Tie order is explicit on the line: one rounding cent to each earlier listed sharer if needed.
    const portions=allocate(amount,sharing.map(()=>1));
    sharing.forEach((person,j)=>{const row=totals[index.get(person)];row.items+=portions[j];row.lines.push({name,cents:portions[j]});});
  }
  const subtotal=sum(totals.map(x=>x.items)),fees={};
  for(const [key,label] of charges){
    fees[key]=cents(a[key]??0,label);
    const portions=allocate(fees[key],totals.map(x=>x.items));
    portions.forEach((n,k)=>{totals[k].charges[key]=n;});
  }
  const total=subtotal+sum(Object.values(fees));
  if(a.receiptTotal!==undefined){
    const printed=cents(a.receiptTotal,'Printed receipt total');
    if(printed!==total)fail('Receipt check: entered lines and charges total '+money(total)+', but the printed total is '+money(printed)+'.');
  }
  const currency=a.currency??'';
  if(typeof currency!=='string'||(currency&&!/^[A-Z]{3}$/.test(currency)))fail('Use a three-letter currency label, such as INR or USD, or omit currency.');
  return {subtotal,fees,total,currency,people:totals.map(x=>({...x,total:x.items+sum(Object.values(x.charges))}))};
}
function receiptText(result){
  const label=result.currency?' '+result.currency:'';
  const out=['Receipt split'+(result.currency?' ('+result.currency+')':''),'','Grand total: '+money(result.total)+label,'Items: '+money(result.subtotal)];
  for(const [key,display] of charges)if(result.fees[key])out.push(display+': '+money(result.fees[key]));
  for(const person of result.people){
    const extras=charges.filter(([key])=>person.charges[key]).map(([key,name])=>name.toLowerCase()+' '+money(person.charges[key]));
    out.push('',person.name+': '+money(person.total)+label,'  Items '+money(person.items)+(extras.length?' + '+extras.join(' + '):''));
    for(const line of person.lines)out.push('  '+line.name+': '+money(line.cents));
  }
  return out.join('\n');
}
const receiptExample={
  currency:'INR',people:['Anika','Kiran','Sam'],
  items:[{name:'Shared dosa platter',amount:'301.00',sharedBy:['Anika','Kiran','Sam']},{name:'Mango lassi',amount:'95.50',sharedBy:['Anika']},{name:'Chai',amount:70,sharedBy:['Kiran','Sam']}],
  tax:'23.33',service:'0.00',tip:'46.65',receiptTotal:'536.48'
};

function delimiter(input){
  let quoted=false,tabs=0,commas=0;
  for(let j=0;j<input.length;j++){
    const ch=input[j];
    if(ch==='"'){
      if(quoted&&input[j+1]==='"'){j++;continue;}
      quoted=!quoted;
    }
    if(quoted)continue;
    if(ch==='\n')break;
    if(ch==='\t')tabs++;
    if(ch===',')commas++;
  }
  return tabs?'\t':commas?',':'\t';
}
export function parseCards(input){
  if(typeof input!=='string'||input.length>125000)fail('Use at most 125,000 characters of card text.');
  const s=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^(?:[ \t]*\n)+/,'').trimEnd();
  if(!s.trim())fail('Paste two columns: question and answer.');
  const sep=delimiter(s),rows=[];
  let row=[],field='',inQuotes=false,closed=false;
  const pushField=()=>{row.push(field);field='';closed=false;};
  const pushRow=()=>{pushField();if(row.some(x=>x.trim()))rows.push(row);row=[];if(rows.length>301)fail('Print at most 300 cards per PDF.');};
  for(let j=0;j<s.length;j++){
    const ch=s[j];
    if(inQuotes){
      if(ch==='"'){
        if(s[j+1]==='"'){field+='"';j++;}
        else {inQuotes=false;closed=true;}
      }else field+=ch;
    }else if(ch===sep)pushField();
    else if(ch==='\n')pushRow();
    else if(closed&&ch===' ')continue;
    else if(closed)fail('Unexpected text after a quoted cell.');
    else if(ch==='"'&&field==='')inQuotes=true;
    else if(ch==='"'&&sep===',')fail('Quotes in CSV must be inside a quoted cell and doubled.');
    else field+=ch;
  }
  if(inQuotes)fail('A quoted cell is missing its closing quote.');
  pushRow();
  if(rows[0]?.length===2&&/^(question|front|term)$/i.test(rows[0][0].trim())&&/^(answer|back|definition)$/i.test(rows[0][1].trim()))rows.shift();
  if(!rows.length)fail('Add at least one question-and-answer pair.');
  if(rows.length>300)fail('Print at most 300 cards per PDF.');
  return rows.map((r,k)=>{
    if(r.length!==2||r.some(c=>!c.trim()||c.length>1400))fail('Card '+(k+1)+' needs exactly two nonempty cells of up to 1,400 characters each.');
    return r.map(c=>c.trim());
  });
}
function printSettings(raw){
  const a=raw?.trim()?inputJSON(raw,3000):{};
  const paper=a.paper??'A4',edge=a.flip??'long',cols=a.columns??2,rows=a.rows??3, size=a.fontSize??13;
  if(paper!=='A4'&&paper!=='Letter')fail('Paper must be "A4" or "Letter".');
  if(edge!=='long'&&edge!=='short')fail('Flip must be "long" or "short" for portrait printing.');
  if(!Number.isInteger(cols)||cols<1||cols>3||!Number.isInteger(rows)||rows<1||rows>5)fail('Use one to three columns and one to five rows.');
  if(!Number.isInteger(size)||size<8||size>22)fail('Font size must be 8 to 22 points.');
  return {paper,edge,cols,rows,size};
}
export function backSlot(row,col,rows,cols,edge){
  return edge==='long'?{row,col:cols-1-col}:{row:rows-1-row,col};
}
function wrapText(body,font,size,width){
  const lines=[],measure=v=>font.widthOfTextAtSize(v,size);
  for(const paragraph of body.split('\n')){
    let line='';
    for(const word of paragraph.trim().split(/\s+/u)){
      if(!word)continue;
      const longer=line?line+' '+word:word;
      if(measure(longer)<=width){line=longer;continue;}
      if(line)lines.push(line);
      line='';
      for(const letter of word){
        if(line&&measure(line+letter)>width){lines.push(line);line='';}
        line+=letter;
      }
    }
    lines.push(line);
  }
  return lines;
}
async function makePdf(input,rawSettings){
  const lib=globalThis.PDFLib;
  if(!lib?.PDFDocument)fail('The PDF library could not be loaded.');
  const cards=parseCards(input),{paper,edge,cols,rows,size}=printSettings(rawSettings);
  const {PDFDocument,StandardFonts,rgb,Duplex,PrintScaling,PageSizes}=lib;
  const doc=await PDFDocument.create(),font=await doc.embedFont(StandardFonts.Helvetica),head=await doc.embedFont(StandardFonts.HelveticaBold);
  const [w,h]=PageSizes[paper],margin=28,cellW=(w-2*margin)/cols,cellH=(h-2*margin)/rows,gutter=12,lineHeight=size*1.25,capacity=cols*rows,sheets=Math.ceil(cards.length/capacity);
  const prepared=cards.map((row,k)=>row.map((body,side)=>{
    let lines;
    try{lines=wrapText(body,font,size,cellW-2*gutter);}catch{fail('Card '+(k+1)+' '+(side?'answer':'question')+' contains a character the embedded PDF font cannot print. Try Latin-script text without emoji.');}
    if(lines.length*lineHeight>cellH-2*gutter-13)fail('Card '+(k+1)+' '+(side?'answer':'question')+' does not fit. Use a smaller font, fewer cards per sheet, or shorter text.');
    return lines;
  }));
  const prefs=doc.catalog.getOrCreateViewerPreferences();
  prefs.setDuplex(edge==='long'?Duplex.DuplexFlipLongEdge:Duplex.DuplexFlipShortEdge);
  prefs.setPrintScaling(PrintScaling.None);
  doc.setTitle('MakeKit printable flashcards');
  const gray=rgb(.48,.48,.48),ink=rgb(.08,.08,.08);
  for(let sheet=0;sheet<sheets;sheet++)for(let side=0;side<2;side++){
    const page=doc.addPage([w,h]),desc='Sheet '+(sheet+1)+' / '+sheets+'  |  '+(side?'Answers':'Questions')+'  |  Flip '+edge+' edge  |  Actual size (100%)';
    page.drawText(desc,{x:margin,y:h-17,size:8,font:head,color:gray});
    for(let row=0;row<=rows;row++){const y=margin+cellH*row;page.drawLine({start:{x:margin,y},end:{x:w-margin,y},color:gray,thickness:.4});}
    for(let col=0;col<=cols;col++){const x=margin+cellW*col;page.drawLine({start:{x,y:margin},end:{x,y:h-margin},color:gray,thickness:.4});}
    for(let slot=0;slot<capacity;slot++){
      const k=sheet*capacity+slot;if(k>=prepared.length)break;
      const row=Math.floor(slot/cols),col=slot%cols;
      const pos=side?backSlot(row,col,rows,cols,edge):{row,col},x=margin+pos.col*cellW+gutter,top=h-margin-pos.row*cellH-gutter;
      page.drawText(String(k+1),{x,y:top-8,font:head,size:8,color:gray});
      prepared[k][side].forEach((line,j)=>page.drawText(line,{x,y:top-14-size-j*lineHeight,font,size,color:ink}));
    }
  }
  const blob=new Blob([await doc.save()],{type:'application/pdf'});
  return {blob,name:'flashcards-'+paper.toLowerCase()+'-'+edge+'-edge.pdf',message:cards.length+' flashcards on '+sheets+' sheet(s). Print '+paper+' portrait, double-sided, flip on the '+edge+' edge at actual size (100%).'};
}
export const dailyNextTools=[
  {id:'daily-next-itemized-receipt-split',name:'Split an itemized receipt by person',group:'Everyday',sub:'Meals and shared expenses',labelA:'Receipt lines, who shared them, and charges',example:JSON.stringify(receiptExample,null,2),hint:'Each dish can have different sharers. Supply the final tax, service and tip as amounts, not percentages. Charges follow each person’s item subtotal and rounding cents are assigned deterministically. No account or upload.',run:s=>receiptText(splitReceipt(inputJSON(s)))},
  {id:'daily-next-duplex-flashcards',name:'Print double-sided flashcards from CSV',group:'Everyday',sub:'Study and print',pdf:true,paired:true,labelA:'Paste question and answer columns (CSV or tab-separated)',labelB:'Print settings (optional JSON)',example:'Question,Answer\n"What is photosynthesis?","Plants turn light, carbon dioxide and water into sugars."\n"What is an acute angle?","An angle smaller than 90 degrees."\n"What is a simile?","A comparison using like or as."',example2:'{"paper":"A4","flip":"long","columns":2,"rows":3,"fontSize":13}',hint:'Paste two columns from a spreadsheet or CSV. The PDF matches front and back slots for the selected portrait flip edge. It prints Latin-script text; unsupported characters will be flagged rather than dropped.',run:makePdf}
];
