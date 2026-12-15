'use strict';
const coreX=typeof module!=='undefined'?require('./core.js'):{nums};
const variants=[];
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const groupName='Quick conversions';
const pairs=[
['Storage','bytes','kilobytes (kB)',.001],['Storage','bytes','kibibytes (KiB)',1/1024],['Storage','megabytes (MB)','gigabytes (GB)',.001],['Storage','mebibytes (MiB)','gibibytes (GiB)',1/1024],['Storage','gigabytes (GB)','terabytes (TB)',.001],['Storage','gibibytes (GiB)','tebibytes (TiB)',1/1024],['Storage','megabytes (MB)','mebibytes (MiB)',1e6/2**20],['Storage','gigabytes (GB)','gibibytes (GiB)',1e9/2**30],['Storage','terabytes (TB)','tebibytes (TiB)',1e12/2**40],['Storage','bits','bytes',1/8],
['Bitrate','kilobits per second (kbps)','megabits per second (Mbps)',.001],['Bitrate','megabits per second (Mbps)','megabytes per second (MB/s)',1/8],['Bitrate','gigabits per second (Gbps)','megabytes per second (MB/s)',125],['Bitrate','megabits per second (Mbps)','mebibytes per second (MiB/s)',1e6/(2**20*8)],['Bitrate','megabytes per minute','megabits per second (Mbps)',8/60],
['Typography','CSS pixels','points',.75],['Typography','CSS pixels','picas',1/16],['Typography','CSS pixels','CSS inches',1/96],['Typography','CSS pixels','CSS centimeters',2.54/96],['Typography','CSS pixels','CSS millimeters',25.4/96],['Typography','CSS inches','points',72],['Typography','points','picas',1/12],['Typography','CSS quarter-millimeters (Q)','CSS pixels',96/101.6],
['Print & layout','inches','centimeters',2.54],['Print & layout','inches','millimeters',25.4],['Print & layout','feet','meters',.3048],['Print & layout','square inches','square centimeters',6.4516],['Print & layout','pixels per inch','pixels per centimeter',1/2.54],['Print & layout','dots per inch','dots per millimeter',1/25.4],
['Time & animation','milliseconds','seconds',.001],['Time & animation','microseconds','milliseconds',.001],['Time & animation','nanoseconds','microseconds',.001],['Time & animation','seconds','minutes',1/60],['Time & animation','minutes','hours',1/60],['Time & animation','hours','days (24-hour)',1/24],['Time & animation','days (24-hour)','weeks (7-day)',1/7],
['Angle & frequency','degrees','radians',Math.PI/180],['Angle & frequency','turns','degrees',360],['Angle & frequency','turns','radians',2*Math.PI],['Angle & frequency','hertz (Hz)','kilohertz (kHz)',.001],['Angle & frequency','kilohertz (kHz)','megahertz (MHz)',.001],['Angle & frequency','hertz (Hz)','cycles per minute',60],
['Ratios & metrics','ratio','percent',100],['Ratios & metrics','percent','basis points',100],['Ratios & metrics','ratio','parts per million',1e6],['Ratios & metrics','parts per million','parts per billion',1000],
['Production logistics','grams','ounces',1/28.349523125],['Production logistics','kilograms','pounds',1/.45359237],['Production logistics','liters','US gallons',1/3.785411784],['Production logistics','meters','yards',1/.9144]
];
for(const [sub,a,b,k] of pairs)for(const [from,to,f] of [[a,b,k],[b,a,1/k]]){
  const name=from[0].toUpperCase()+from.slice(1)+' to '+to;
  variants.push({id:'convert-'+slug(name),name,group:groupName,sub,example:'1',hint:'Enter one number in '+from+'.',run:s=>{
    const val=coreX.nums(s,1,1)[0]*f;if(!Number.isFinite(val))throw Error('Result is outside the supported range.');
    return +val.toPrecision(12)+' '+to;
  }});
}

if(typeof module!=='undefined')module.exports={variants};
