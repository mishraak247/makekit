const DAY_MS=86400000;
const epochs={'1900':Date.UTC(1899,11,31),'1904':Date.UTC(1904,0,1)};
const maxDate=Date.UTC(9999,11,31);

export function excelSerialDate(raw,system){
 if(!Object.hasOwn(epochs,system))throw Error('Select the 1900 or 1904 date system.');
 const token=String(raw).trim();
 if(!/^\d+(?:\.\d+)?$/.test(token))throw Error('Use a non-negative serial number with a dot for decimals.');
 const number=Number(token);
 if(!Number.isFinite(number)||number>=3000000)throw Error('Serial date is outside the supported calendar.');
 const day=Math.floor(number),milliseconds=Math.min(DAY_MS-1,Math.round((number-day)*DAY_MS));
 const offset=system==='1900'&&day>=60?day-1:day;
 const midnight=epochs[system]+offset*DAY_MS;
 if(midnight>maxDate)throw Error('Serial date is outside the supported calendar.');
 const iso=new Date(midnight+milliseconds).toISOString();
 if(system==='1900'&&day===60){
   return {date:'',time:iso.slice(11,23),warning:'Fictitious 1900-02-29 in Excel; no Gregorian date.'};
 }
 return {date:iso.slice(0,10),time:iso.slice(11,23),warning:''};
}
export function convertExcelSerialDates(input){
 const raw=String(input);
 if(raw.length>100000)throw Error('Limit input to 100,000 characters.');
 const lines=raw.trim().split(/\r?\n/);
 const system=lines.shift()?.trim();
 if(!system||!Object.hasOwn(epochs,system))throw Error('Put 1900 or 1904 alone on the first line.');
 const tokens=lines.join(' ').split(/[\s,;]+/).filter(Boolean);
 if(!tokens.length)throw Error('Enter one or more serial numbers after the date system.');
 if(tokens.length>3000)throw Error('Limit each run to 3,000 serial numbers.');
 const rows=tokens.map((token,i)=>{
   try{
     const {date,time,warning}=excelSerialDate(token,system);
     return [token,date,time,warning].join('\t');
   }catch(error){throw Error('Value '+(i+1)+': '+error.message);}
 });
 return ['Serial\tDate ('+system+' system)\tTime\tWarning',...rows].join('\n');
}

export const spreadsheetDateTools=[{
 id:'excel-serial-date-converter',name:'Excel serial date converter',group:'Data & code',sub:'Spreadsheet dates',
 example:'1900\n59, 60, 61.5, 46000.75',
 hint:'Enter 1900 or 1904 on the first line, then serial numbers separated by space, commas or newlines. Use a dot for decimals. Output is a timezone-free date and time; Excel’s fictitious 1900 leap day is flagged.',
 run:convertExcelSerialDates
}];
