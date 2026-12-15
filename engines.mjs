import lodash from 'lodash';
import * as D from 'date-fns';
import * as M from 'mathjs';
import * as C from 'culori';
import * as G from '@turf/turf';

export const moreTools = [];
const nameId=x=>x.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const stringify=x=>typeof x==='string'?x:JSON.stringify(x??null,(k,v)=>ArrayBuffer.isView(v)?Array.from(v):v,2);
const j=(group,sub,name,provider,example,run,hint)=>moreTools.push({id:'engine-'+nameId(group)+'-'+nameId(name),group,sub,name,provider,
  example:JSON.stringify(example),hint:hint||'Enter the inputs as a JSON array. Use the example to see the order.',
  run:s=>{const v=JSON.parse(s);if(!Array.isArray(v))throw Error('Enter a JSON array.');return stringify(run(...v));}});
const obj={name:'Ada',active:true,score:9},list=[3,1,4,1,5],row=[{team:'a',score:2},{team:'b',score:5},{team:'a',score:4}];
const Lodash=[
['Arrays','Chunk an array','chunk',[list,2]],
['Arrays','Remove falsy items','compact',[[0,null,false,2,"",3]]],
['Arrays','Read first item','head',[list]],
['Arrays','Read last item','last',[list]],
['Arrays','Read array index','nth',[list,2]],
['Arrays','Read first N items','take',[list,3]],
['Arrays','Read last N items','takeRight',[list,3]],
['Arrays','Drop first N items','drop',[list,2]],
['Arrays','Drop last N items','dropRight',[list,2]],
['Arrays','Flatten one level','flatten',[[1,[2,3],[4]]]],
['Arrays','Flatten all levels','flattenDeep',[[1,[2,[3]],4]]],
['Arrays','Flatten to a depth','flattenDepth',[[1,[2,[3]],4],1]],
['Arrays','Combine arrays','concat',[[1,2],[3,4],[5]]],
['Arrays','Zip aligned columns','zip',[['a','b'],[1,2],[true,false]]],
['Arrays','Unzip aligned rows','unzip',[[['a',1],['b',2]]]],
['Arrays','Build object from pairs','fromPairs',[[['a',1],['b',2]]]],
['Arrays','Interleave delimiters','join',[[1,2,3],' / ']],
['Arrays','Find first matching index','indexOf',[list,1]],
['Arrays','Find last matching index','lastIndexOf',[list,1]],
['Arrays','Array difference','difference',[[1,2,3],[1,3]]],
['Arrays','Array intersection','intersection',[[1,2,3],[2,3,4]]],
['Arrays','Array union','union',[[1,2,3],[2,3,4]]],
['Arrays','Symmetric array difference','xor',[[1,2,3],[2,3,4]]],
['Arrays','Remove duplicate values','uniq',[list]],
['Arrays','Remove duplicates by field','uniqBy',[row,'team']],
['Arrays','Filter out specific values','without',[list,1,5]],
['Arrays','Reverse array order','reverse',[list]],
['Arrays','Sort records by fields','sortBy',[row,['team','score']]],
['Arrays','Sort records by directions','orderBy',[row,['team','score'],['asc','desc']]],
['Arrays','Sorted insertion index','sortedIndex',[[10,20,30],25]],
['Records','Group rows by field','groupBy',[row,'team']],
['Records','Count rows by field','countBy',[row,'team']],
['Records','Index records by field','keyBy',[row,'team']],
['Records','Extract field from rows','map',[row,'score']],
['Records','Filter matching records','filter',[row,{team:'a'}]],
['Records','Reject matching records','reject',[row,{team:'a'}]],
['Records','Find a matching record','find',[row,{score:5}]],
['Records','Partition matching records','partition',[row,{team:'a'}]],
['Records','Check if every record matches','every',[row,{team:'a'}]],
['Records','Check if any record matches','some',[row,{team:'b'}]],
['Records','Sum a numeric field','sumBy',[row,'score']],
['Records','Average a numeric field','meanBy',[row,'score']],
['Records','Find largest record by field','maxBy',[row,'score']],
['Records','Find smallest record by field','minBy',[row,'score']],
['Objects','Select named fields','pick',[obj,['name','score']]],
['Objects','Remove named fields','omit',[obj,['active']]],
['Objects','List object values','values',[obj]],
['Objects','List key-value entries','toPairs',[obj]],
['Objects','Invert object keys and values','invert',[{red:'#f00',green:'#0f0'}]],
['Objects','Group keys by shared value','invertBy',[{a:'x',b:'x',c:'y'}]],
['Objects','Read nested field','get',[{a:{b:4}},'a.b',null]],
['Objects','Check nested field exists','has',[{a:{b:4}},'a.b']],
['Objects','Deep object equality','isEqual',[{one:[1,2]},{one:[1,2]}]],
['Objects','Compare partial object','isMatch',[obj,{active:true}]],
['Objects','Apply default fields','defaults',[{color:'green'},{color:'blue',size:10}]],
['Strings','Remove accent marks','deburr',['Café São Paulo']],
['Strings','Convert to kebab case','kebabCase',['Release Candidate One']],
['Strings','Convert to Start Case','startCase',['releaseCandidateOne']],
['Strings','Repeat text','repeat',['★',3]],
['Strings','Truncate with omission','truncate',['A long readable headline',{length:15,omission:'…'}]],
['Strings','Pad text on both sides','pad',['42',8,'-']],
['Strings','Pad start of text','padStart',['42',6,'0']],
['Strings','Pad end of text','padEnd',['42',6,'.']],
['Strings','Trim selected characters','trim',['---release---','-']],
['Strings','Tokenize words','words',['newRelease v2 déjà vu']]
];
for(const [sub,n,op,e] of Lodash)j('Data workbench',sub,n,'Lodash',e,(...args)=>{
  if(op==='repeat'&&(!Number.isSafeInteger(args[1])||args[1]<0||String(args[0]).length*args[1]>250000))throw Error('Repeat output is limited to 250,000 characters.');
  if(['pad','padStart','padEnd'].includes(op)&&(!Number.isInteger(args[1])||args[1]<0||args[1]>250000))throw Error('Padded output is limited to 250,000 characters.');
  if(op==='chunk'&&(!Number.isInteger(args[1])||args[1]<1))throw Error('Chunk size must be a positive integer.');
  if(op==='words')return lodash.words(String(args[0]));
  if(op==='truncate')return lodash.truncate(String(args[0]),{length:Math.max(0,Math.min(250000,Number(args[1]?.length)||30)),omission:String(args[1]?.omission??'…').slice(0,100)});
  return lodash[op](...args);
});
const d1='2026-12-15T12:30:00',d2='2025-02-03T09:10:05';
const parseDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(v)||!D.isValid(D.parseISO(v)))throw Error('Use a valid ISO date or date-time.');return D.parseISO(v);};
const dateTools=[
['Calendar','Add calendar months','addMonths',[d1,2],1],['Calendar','Add calendar quarters','addQuarters',[d1,2],1],['Calendar','Add calendar years','addYears',[d1,2],1],['Calendar','Add calendar weeks','addWeeks',[d1,2],1],['Calendar','Add business days','addBusinessDays',[d1,8],1],['Calendar','Subtract calendar months','subMonths',[d1,2],1],['Calendar','Subtract calendar years','subYears',[d1,2],1],
['Calendar','Set day of month','setDate',[d1,5],1],['Calendar','Set year','setYear',[d1,2028],1],['Calendar','Next Monday','nextMonday',[d1],1],['Calendar','Next Friday','nextFriday',[d1],1],['Calendar','Previous Sunday','previousSunday',[d1],1],['Calendar','Day of year','getDayOfYear',[d1],1],['Calendar','Quarter of year','getQuarter',[d1],1],['Calendar','Days in month','getDaysInMonth',[d1],1],['Calendar','Days in year','getDaysInYear',[d1],1],['Calendar','ISO week-year','getISOWeekYear',[d1],1],['Calendar','Weeks in ISO week-year','getISOWeeksInYear',[d1],1],
['Boundaries','First day of month','startOfMonth',[d1],1],['Boundaries','Last day of month','lastDayOfMonth',[d1],1],['Boundaries','First day of quarter','startOfQuarter',[d1],1],['Boundaries','Last day of quarter','lastDayOfQuarter',[d1],1],['Boundaries','First day of year','startOfYear',[d1],1],['Boundaries','Last day of year','lastDayOfYear',[d1],1],['Boundaries','Start of ISO week','startOfISOWeek',[d1],1],['Boundaries','End of ISO week','endOfISOWeek',[d1],1],['Boundaries','Start of hour','startOfHour',[d1],1],['Boundaries','End of hour','endOfHour',[d1],1],
['Differences','Calendar weeks between dates','differenceInCalendarWeeks',[d1,d2],2],['Differences','Calendar months between dates','differenceInCalendarMonths',[d1,d2],2],['Differences','Calendar quarters between dates','differenceInCalendarQuarters',[d1,d2],2],['Differences','Calendar years between dates','differenceInCalendarYears',[d1,d2],2],['Differences','Business days between dates','differenceInBusinessDays',[d1,d2],2],['Differences','Whole hours between dates','differenceInHours',[d1,d2],2],['Differences','Whole minutes between dates','differenceInMinutes',[d1,d2],2],['Differences','Whole seconds between dates','differenceInSeconds',[d1,d2],2],['Differences','Human-readable date distance','formatDistanceStrict',[d1,d2],2],
['Checks','Check if weekend','isWeekend',[d1],1],['Checks','Check if leap year','isLeapYear',[d1],1],['Checks','Check if last day of month','isLastDayOfMonth',[d1],1],['Checks','Check same calendar day','isSameDay',[d1,d2],2],['Checks','Check same ISO week','isSameISOWeek',[d1,d2],2],['Checks','Check same month','isSameMonth',[d1,d2],2],['Checks','Check same quarter','isSameQuarter',[d1,d2],2],['Checks','Check same year','isSameYear',[d1,d2],2],['Checks','Check later date','isAfter',[d1,d2],2],['Checks','Check earlier date','isBefore',[d1,d2],2],
['Formatting','Format an ISO date','formatISO',[d1],1],['Formatting','Format an RFC 3339 date','formatRFC3339',[d1],1],['Formatting','Format an RFC 7231 HTTP date','formatRFC7231',[d1],1],['Formatting','Format international date','intlFormat',[d1,{year:'numeric',month:'long',day:'numeric'},{locale:'en-IN'}],1],['Formatting','Format a duration object','formatDuration',[{years:1,months:2,days:3}],0],['Calendar','Find earliest date','min',[[d1,d2]],-1],['Calendar','Find latest date','max',[[d1,d2]],-1],['Calendar','Closest date in a list','closestTo',[d1,[d2,'2026-12-14','2026-12-31']],-2]
];
for(const [sub,n,op,e,mode] of dateTools)j('Date laboratory',sub,n,'date-fns',e,(...v)=>{
  const a=mode===-1?[v[0].map(parseDate)]:mode===-2?[parseDate(v[0]),v[1].map(parseDate)]:v.map((x,i)=>i<mode?parseDate(x):x);
  const result=D[op](...a);
  if(result instanceof Date){if(!D.isValid(result))throw Error('Date result is outside the supported range.');return D.formatISO(result);}
  return result;
},'Provide a JSON array as shown in the example. Calendar operations use your browser time zone. Business days exclude weekends, not public holidays.');

const vec=[1,3,5,9,10],matrix=[[2,1],[5,4]],matrix2=[[3,2],[1,7]],complex='3 + 4i';
const mathList=[
['Statistics','Sample standard deviation','std',[vec]],['Statistics','Population standard deviation','std',[vec,'uncorrected']],['Statistics','Sample variance','variance',[vec]],['Statistics','Population variance','variance',[vec,'uncorrected']],['Statistics','Median absolute deviation','mad',[vec]],['Statistics','Mode of data','mode',[[1,2,2,3]]],['Statistics','Geometric mean','geometricMean',[vec]],['Statistics','Harmonic mean','harmonicMean',[vec]],['Statistics','Quantiles of data','quantileSeq',[vec,[.25,.5,.75]]],['Statistics','Data range','rangeStats',[vec]],['Statistics','Pearson correlation','corr',[vec,[2,4,7,9,12]]],['Statistics','Root mean square','rms',[vec]],
['Matrices','Matrix determinant','det',[matrix]],['Matrices','Matrix inverse','inv',[matrix]],['Matrices','Matrix transpose','transpose',[matrix]],['Matrices','Matrix trace','trace',[matrix]],['Matrices','Matrix rank','rank',[matrix]],['Matrices','Matrix addition','add',[matrix,matrix2]],['Matrices','Matrix subtraction','subtract',[matrix,matrix2]],['Matrices','Matrix multiplication','multiply',[matrix,matrix2]],['Matrices','Elementwise matrix multiplication','dotMultiply',[matrix,matrix2]],['Matrices','Elementwise matrix division','dotDivide',[matrix,matrix2]],['Matrices','Matrix norm','norm',[matrix]],['Matrices','Identity matrix','identity',[3]],['Matrices','Build a diagonal matrix','diag',[[1,2,3]]],['Matrices','Solve a linear system','lusolve',[matrix,[4,9]]],['Matrices','Kronecker product','kron',[matrix,matrix2]],
['Vectors','Vector dot product','dot',[[1,2,3],[3,4,5]]],['Vectors','Vector cross product','cross',[[1,2,3],[3,4,5]]],['Vectors','Euclidean distance','distance',[[1,2,3],[3,4,5]]],['Vectors','Vector norm','norm',[[3,4]]],['Vectors','Manhattan vector norm','norm',[[3,4],1]],['Vectors','Normalize vector','normalVector',[[3,4]]],
['Combinatorics','Factorial','factorial',[6]],['Combinatorics','Count combinations','combinations',[8,3]],['Combinatorics','Count permutations','permutations',[8,3]],['Combinatorics','Multinomial count','multinomial',[[3,2,1]]],['Combinatorics','Greatest common divisor','gcd',[48,18]],['Combinatorics','Least common multiple','lcm',[12,18]],['Combinatorics','Extended Euclidean algorithm','xgcd',[30,18]],
['Functions','Natural logarithm','log',[20]],['Functions','Base-10 logarithm','log10',[1500]],['Functions','Base-2 logarithm','log2',[64]],['Functions','Exponential','exp',[2]],['Functions','Square root','sqrt',[81]],['Functions','Cube root','cbrt',[27]],['Functions','Nth root','nthRoot',[81,4]],['Functions','Raise to a power','pow',[4,3]],['Functions','Sine in radians','sin',[.5]],['Functions','Cosine in radians','cos',[.5]],['Functions','Tangent in radians','tan',[.5]],['Functions','Inverse sine','asin',[.5]],['Functions','Inverse cosine','acos',[.5]],['Functions','Inverse tangent','atan',[.5]],['Functions','Quadrant-aware arctangent','atan2',[2,-3]],['Functions','Hyperbolic sine','sinh',[.5]],['Functions','Hyperbolic cosine','cosh',[.5]],['Functions','Hyperbolic tangent','tanh',[.5]],
['Complex numbers','Complex magnitude','abs',[complex]],['Complex numbers','Complex conjugate','conj',[complex]],['Complex numbers','Complex argument','arg',[complex]],['Complex numbers','Real component','re',[complex]],['Complex numbers','Imaginary component','im',[complex]],['Complex numbers','Complex addition','add',[complex,'2 - 2i']],['Complex numbers','Complex multiplication','multiply',[complex,'2 - 2i']]
];
for(const [sub,n,op,e] of mathList)j('Research math',sub,n,'math.js',e,(...args)=>{
  if(JSON.stringify(args).length>12000)throw Error('Math operation input is limited to 12 KB.');
  if(['factorial','combinations','permutations'].includes(op)&&(!Number.isInteger(args[0])||args[0]<0||args[0]>170))throw Error('Use an integer from 0 to 170.');
  if(op==='identity'&&(!Number.isInteger(args[0])||args[0]<1||args[0]>80))throw Error('Matrix dimensions are limited to 80.');
  const matrices=args.filter(Array.isArray);if(matrices.some(a=>a.length>500||a.some(row=>Array.isArray(row)&&row.length>80)||a.some(Array.isArray)&&a.length>80))throw Error('Use shorter vectors or matrices no larger than 80 × 80.');
  if(op==='kron'&&matrices.length===2&&matrices[0].length*matrices[1].length*(matrices[0][0]?.length||1)*(matrices[1][0]?.length||1)>100000)throw Error('Kronecker output is limited to 100,000 cells.');
  if(['geometricMean','harmonicMean','rms'].includes(op)){
    const v=args[0];if(!Array.isArray(v)||!v.length||!v.every(Number.isFinite))throw Error('Enter an array of numbers.');
    if(op!=='rms'&&v.some(x=>x<=0))throw Error('Use strictly positive numbers.');
    return op==='geometricMean'?Math.exp(v.reduce((a,b)=>a+Math.log(b),0)/v.length):
      op==='harmonicMean'?v.length/v.reduce((a,b)=>a+1/b,0):Math.hypot(...v)/Math.sqrt(v.length);
  }
  if(op==='rank'){
    const a=args[0];if(!Array.isArray(a)||!a.length||a.some(r=>!Array.isArray(r)||r.length!==a[0].length||!r.every(Number.isFinite)))throw Error('Enter a rectangular numeric matrix.');
    const r=a.map(x=>x.slice());let pivots=0;const magnitude=r.reduce((m,row)=>Math.max(m,...row.map(Math.abs)),0);
    const eps=Number.EPSILON*Math.max(r.length,r[0].length)*magnitude;
    for(let c=0;c<r[0].length&&pivots<r.length;c++){let k=pivots;for(let i=pivots+1;i<r.length;i++)if(Math.abs(r[i][c])>Math.abs(r[k][c]))k=i;
      if(Math.abs(r[k][c])<=eps)continue;[r[pivots],r[k]]=[r[k],r[pivots]];
      for(let i=pivots+1;i<r.length;i++){const f=r[i][c]/r[pivots][c];for(let col=c;col<r[0].length;col++)r[i][col]-=f*r[pivots][col];}
      pivots++;
    }return pivots;
  }
  if(op==='rangeStats')return M.max(args[0])-M.min(args[0]);
  if(op==='normalVector'){const norm=M.norm(args[0]);if(!norm)throw Error('A zero vector cannot be normalized.');return args[0].map(x=>x/norm);}
  if(sub==='Complex numbers')args=args.map(x=>{if(typeof x!=='string'||x.length>80)throw Error('Enter a short complex number string.');return M.complex(x);});
  const r=M[op](...args);
  if(typeof r==='number'&&!Number.isFinite(r))throw Error('Result is not finite.');
  return r?.toArray?.()??(r?.isComplex?r.toString():r);
});

const spaces={rgb:'rgb(110 135 195)',hsl:'hsl(222 40% 60%)',lab:'lab(57 11 -34)',lch:'lch(57 36 288)',oklab:'oklab(0.62 0 -0.08)',oklch:'oklch(0.62 0.08 270)'};
const color=s=>{const p=C.parse(s);if(!p)throw Error('Enter a valid CSS color.');return p};
for(const [from,sample] of Object.entries(spaces))for(const to of Object.keys(spaces))if(from!==to){
  j('Color laboratory','Color spaces',from.toUpperCase()+' → '+to.toUpperCase(),'Culori',[sample],s=>{const p=color(s);if(p.mode!==from)throw Error('Enter a color in '+from.toUpperCase()+' notation.');return C.formatCss(C.converter(to)(p));});
}
function edit(s,channel,f){const x=C.oklch(color(s));x[channel]=f(x[channel]||0);return C.formatCss(x);}
function palette(s,n,step){return Array.from({length:n},(_,i)=>edit(s,'h',x=>(x+step*i+3600)%360)).join('\n')}
const colorExtras=[
['Blend','Blend two colors',['#3c64ff','#f9a359',.25],(a,b,t)=>{if(!(t>=0&&t<=1))throw Error('Blend amount must be 0–1.');return C.formatHex(C.interpolate([color(a),color(b)],'oklab')(t))}],
['Blend','Generate gradient color stops',['#3c64ff','#f9a359',7],(a,b,n)=>{if(!Number.isInteger(n)||n<2||n>64)throw Error('Use 2–64 color stops.');const fn=C.interpolate([color(a),color(b)],'oklab');return Array.from({length:n},(_,i)=>C.formatHex(fn(i/(n-1)))).join('\n')}],
['Adjust','Add alpha to a color',['#3c64ff',.4],(s,a)=>{if(!(a>=0&&a<=1))throw Error('Alpha must be 0–1.');return C.formatRgb({...C.rgb(color(s)),alpha:a})}],
['Adjust','Lighten perceptual color',['#3c64ff',.15],(s,a)=>edit(s,'l',v=>Math.min(1,Math.max(0,v+a)))],
['Adjust','Darken perceptual color',['#3c64ff',.15],(s,a)=>edit(s,'l',v=>Math.min(1,Math.max(0,v-a)))],
['Adjust','Reduce color chroma',['#3c64ff',.1],(s,a)=>edit(s,'c',v=>Math.max(0,v-a))],
['Adjust','Rotate perceptual hue',['#3c64ff',120],(s,a)=>edit(s,'h',v=>((v+a)%360+360)%360)],
['Palettes','Create complementary colors',['#3c64ff'],s=>palette(s,2,180)],
['Palettes','Create triadic colors',['#3c64ff'],s=>palette(s,3,120)],
['Palettes','Create tetradic colors',['#3c64ff'],s=>palette(s,4,90)],
['Palettes','Create analogous colors',['#3c64ff'],s=>palette(s,3,30)],
['Inspect','Measure perceptual color distance',['#5fc','#f9a359'],(a,b)=>C.differenceEuclidean('oklab')(color(a),color(b))],
['Inspect','Find relative luminance',['#3c64ff'],s=>C.wcagLuminance(color(s))],
['Inspect','Check whether color fits sRGB',['oklch(0.65 0.36 22)'],s=>C.displayable(color(s))],
['Adjust','Clamp color to sRGB gamut',['oklch(0.65 0.36 22)'],s=>C.formatRgb(C.clampRgb(color(s)))]
];
for(const [sub,n,e,x] of colorExtras)j('Color laboratory',sub,n,'Culori',e,x);

const pt=(x,y)=>G.point([x,y]),xyA=[77.209,28.614],xyB=[72.878,19.076],xyC=[75.79,26.91];
const path=G.lineString([xyA,xyC,xyB]), pts=G.featureCollection([pt(...xyA),pt(...xyB),pt(...xyC)]);
const poly=G.polygon([[[77,28],[78,28],[78,29],[77,29],[77,28]]]);
const splitPoly=G.polygon([[[77.5,28.5],[78.5,28.5],[78.5,29.2],[77.5,29.2],[77.5,28.5]]]);
const point=x=>{if(!Array.isArray(x)||x.length!==2||!x.every(Number.isFinite)||Math.abs(x[0])>180||Math.abs(x[1])>90)throw Error('Use [longitude, latitude] within geographic bounds.');return G.point(x)};
const geos=[
['Distance & path','Distance between coordinates',[xyA,xyB],(a,b)=>G.distance(point(a),point(b))],
['Distance & path','Initial bearing between coordinates',[xyA,xyB],(a,b)=>G.bearing(point(a),point(b))],
['Distance & path','Great-circle midpoint',[xyA,xyB],(a,b)=>G.getCoord(G.midpoint(point(a),point(b)))],
['Distance & path','Destination from bearing and distance',[xyA,100,30],(a,k,b)=>G.getCoord(G.destination(point(a),k,b))],
['Distance & path','Rhumb-line distance',[xyA,xyB],(a,b)=>G.rhumbDistance(point(a),point(b))],
['Distance & path','Rhumb-line bearing',[xyA,xyB],(a,b)=>G.rhumbBearing(point(a),point(b))],
['Distance & path','Rhumb-line destination',[xyA,100,30],(a,k,b)=>G.getCoord(G.rhumbDestination(point(a),k,b))],
['Distance & path','Path length in kilometers',[path],x=>G.length(x)],
['Distance & path','Point along a path',[path,50],(x,k)=>G.getCoord(G.along(x,k))],
['Distance & path','Distance from point to path',[xyA,path],(a,l)=>G.pointToLineDistance(point(a),l)],
['Distance & path','Snap point to nearest place on path',[xyB,path],(a,l)=>G.nearestPointOnLine(l,point(a))],
['Distance & path','Closest point in a point collection',[xyA,pts],(a,p)=>G.nearestPoint(point(a),p)],
['Distance & path','Draw a circle GeoJSON',[xyA,10],(a,r)=>G.circle(point(a),r,{steps:48})],
['Distance & path','Generate great-circle route',[xyA,xyB],(a,b)=>G.greatCircle(point(a),point(b),{npoints:32})],
['Shapes','GeoJSON bounding box',[poly],x=>G.bbox(x,{recompute:true})],
['Shapes','Bounding box polygon',[[77,28,78,29]],x=>G.bboxPolygon(x)],
['Shapes','Center of bounding box',[poly],x=>G.center(x)],
['Shapes','Centroid of geometry',[poly],x=>G.centroid(x)],
['Shapes','Polygon center of mass',[poly],x=>G.centerOfMass(x)],
['Shapes','Mean center of point features',[pts],x=>G.centerMean(x)],
['Shapes','Median center of point features',[pts],x=>G.centerMedian(x,{counter:8})],
['Shapes','Polygon area in square meters',[poly],x=>G.area(x)],
['Shapes','Envelope polygon',[pts],x=>G.envelope(x)],
['Shapes','Convex hull polygon',[pts],x=>G.convex(x)],
['Shapes','Flatten multipart GeoJSON',[G.multiPoint([xyA,xyB])],x=>G.flatten(x)],
['Shapes','Extract coordinate positions',[poly],x=>G.coordAll(x)],
['Shapes','Remove redundant coordinates',[G.lineString([xyA,xyC,xyC,xyB])],x=>G.cleanCoords(x)],
['Shapes','Reduce GeoJSON precision',[path,3],(x,p)=>{if(!Number.isInteger(p)||p<0||p>10)throw Error('Precision must be a whole number 0–10.');return G.truncate(x,{precision:p});}],
['Spatial checks','Check if point lies in polygon',[xyA,poly],(x,y)=>G.booleanPointInPolygon(point(x),y)],
['Spatial checks','Check if geometries intersect',[poly,splitPoly],(x,y)=>G.booleanIntersects(x,y)],
['Spatial checks','Check disjoint geometries',[poly,splitPoly],(x,y)=>G.booleanDisjoint(x,y)],
['Spatial checks','Intersect two polygons',[poly,splitPoly],(x,y)=>G.intersect(G.featureCollection([x,y]))],
['Spatial checks','Union two polygons',[poly,splitPoly],(x,y)=>G.union(G.featureCollection([x,y]))],
['Transforms','Rotate a geographic feature',[poly,30],(x,n)=>G.transformRotate(x,n)],
['Transforms','Scale a geographic feature',[poly,1.2],(x,n)=>G.transformScale(x,n)]
];
for(const [sub,n,e,x] of geos)j('GeoJSON & maps',sub,n,'Turf.js',e,(...v)=>{
  if(JSON.stringify(v).length>16000)throw Error('Use a smaller geometry, up to 16 KB per operation.');
  return x(...v);
},'Enter a JSON array as shown. Coordinate pairs are longitude, then latitude. Distances default to kilometers.');

import { Tiktoken } from 'js-tiktoken/lite';
import eCl from 'js-tiktoken/ranks/cl100k_base';
import eO from 'js-tiktoken/ranks/o200k_base';
const cache={};
const tokenizer=key=>{if(!['cl100k','o200k'].includes(key))throw Error('Choose cl100k or o200k.');return cache[key]??=(new Tiktoken(key==='cl100k'?eCl:eO));};
const sample='MakeKit studies how documentation becomes a useful tool. Good evidence makes a useful tool.';
const sampleB='Good documentation makes a useful tool and supports reproducible research.';
const wt=s=>typeof s==='string'?(s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]):[];
const capped=s=>{if(typeof s!=='string'||s.length>80000)throw Error('Enter text, up to 80,000 characters.');return s};
const words2=s=>wt(capped(s));
const arr=a=>{if(!Array.isArray(a)||a.length>5000)throw Error('Enter an array with at most 5,000 items.');return a};
const set=a=>new Set(a);
const ratio=(a,b)=>b?a/b:0;
const termCount=s=>{const m=new Map();for(const w of words2(s))m.set(w,(m.get(w)||0)+1);return m};
const pairsAI=(s,n)=>{const w=words2(s);if(!Number.isInteger(n)||n<1||n>12)throw Error('N-gram size must be 1–12.');return w.slice(0,Math.max(0,w.length-n+1)).map((_,i)=>w.slice(i,i+n).join(' '))};
const editDist=(a,b)=>{const x=[...capped(a)],y=[...capped(b)];if(x.length*y.length>2e6)throw Error('Use shorter strings for edit distance.');let p=Array.from({length:y.length+1},(_,i)=>i);for(let i=1;i<=x.length;i++){const q=[i];for(let j=1;j<=y.length;j++)q[j]=Math.min(q[j-1]+1,p[j]+1,p[j-1]+Number(x[i-1]!==y[j-1]));p=q;}return p[y.length];};
const tokenize=(s,key)=>tokenizer(key).encode(capped(s),[],'all');
function chunk(s,max,overlap,key){
  if(!Number.isInteger(max)||max<16||max>4096||!Number.isInteger(overlap)||overlap<0||overlap>=max||overlap>512)throw Error('Use 16–4096 tokens per chunk and overlap 0–512, less than chunk size.');
  const tok=tokenizer(key),ids=tokenize(s,key),out=[];
  for(let p=0;p<ids.length;p+=max-overlap){out.push(tok.decode(ids.slice(p,p+max)));if(out.length>200)throw Error('More than 200 chunks: raise the chunk size.');if(p+max>=ids.length)break;}
  return out;
}
const aiTools=[
['Tokenization','Count cl100k text tokens','js-tiktoken',[sample],s=>tokenize(s,'cl100k').length],
['Tokenization','Count o200k text tokens','js-tiktoken',[sample],s=>tokenize(s,'o200k').length],
['Tokenization','Encode text to cl100k IDs','js-tiktoken',[sample],s=>tokenize(s,'cl100k')],
['Tokenization','Encode text to o200k IDs','js-tiktoken',[sample],s=>tokenize(s,'o200k')],
['Tokenization','Decode cl100k token IDs','js-tiktoken',[[9906,0]],a=>tokenizer('cl100k').decode(arr(a))],
['Tokenization','Decode o200k token IDs','js-tiktoken',[[13225,0]],a=>tokenizer('o200k').decode(arr(a))],
['Tokenization','Split text into overlapping token chunks','js-tiktoken',[sample,16,4,'o200k'],chunk],
['Tokenization','Trim text to token budget','js-tiktoken',[sample,12,'o200k'],(s,n,k)=>{if(!Number.isInteger(n)||n<0||n>10000)throw Error('Enter a token budget from 0 to 10,000.');return tokenizer(k).decode(tokenize(s,k).slice(0,n));}],
['Tokenization','Compare tokenizer lengths','js-tiktoken',[sample],s=>({cl100k:tokenize(s,'cl100k').length,o200k:tokenize(s,'o200k').length})],
['Tokenization','Calculate remaining context budget','js-tiktoken',[sample,128000,2048,'o200k'],(s,n,reserve,k)=>{if(![n,reserve].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('Use nonnegative integers for context and reserved output.');const input=tokenize(s,k).length;return {estimatedInputTokens:input,reservedOutput:reserve,remaining:n-reserve-input,excludesMessageOverhead:true};}],
['Tokenization','Estimate token charges','js-tiktoken',[sample,350,2,8,'o200k'],(s,n,inputRate,outputRate,k)=>{if(![n,inputRate,outputRate].every(x=>Number.isFinite(x)&&x>=0))throw Error('Use nonnegative output tokens and rates per million.');const input=tokenize(s,k).length;return {inputTokens:input,outputTokens:n,estimatedCharge:(input*inputRate+n*outputRate)/1e6,currency:'same as input rates; no taxes or extras'};}],
['Text comparison','Exact text equality','MakeKit',[sample,sample],(a,b)=>capped(a)===capped(b)],
['Text comparison','Case-insensitive equality','MakeKit',['MakeKit','makekit'],(a,b)=>capped(a).toLowerCase()===capped(b).toLowerCase()],
['Text comparison','Levenshtein edit distance','MakeKit',['evidence','evident'],editDist],
['Text comparison','Normalized edit similarity','MakeKit',['evidence','evident'],(a,b)=>1-ratio(editDist(a,b),Math.max([...a].length,[...b].length))],
['Text comparison','Word-set Jaccard overlap','MakeKit',[sample,sampleB],(a,b)=>{const x=set(words2(a)),y=set(words2(b));return ratio([...x].filter(v=>y.has(v)).length,new Set([...x,...y]).size);}],
['Text comparison','Term frequency cosine similarity','MakeKit',[sample,sampleB],(a,b)=>{const x=termCount(a),y=termCount(b);let xy=0,mx=0,my=0;for(const [k,n]of x){xy+=n*(y.get(k)||0);mx+=n*n;}for(const n of y.values())my+=n*n;return ratio(xy,Math.sqrt(mx*my));}],
['Text comparison','Shared vocabulary','MakeKit',[sample,sampleB],(a,b)=>{const y=set(words2(b));return [...set(words2(a))].filter(w=>y.has(w)).sort();}],
['Text comparison','Unique vocabulary on each side','MakeKit',[sample,sampleB],(a,b)=>{const x=set(words2(a)),y=set(words2(b));return {onlyA:[...x].filter(w=>!y.has(w)),onlyB:[...y].filter(w=>!x.has(w))};}],
['Text comparison','Word count delta','MakeKit',[sample,sampleB],(a,b)=>({first:words2(a).length,second:words2(b).length,change:words2(b).length-words2(a).length})],
['Text extraction','Generate word n-grams','MakeKit',[sample,2],pairsAI],
['Text extraction','Find repeated word n-grams','MakeKit',[sample,2],(s,n)=>{const freq=new Map();for(const x of pairsAI(s,n))freq.set(x,(freq.get(x)||0)+1);return [...freq].filter(([,k])=>k>1).sort((a,b)=>b[1]-a[1]);}],
['Text extraction','Extract URL strings','MakeKit',[sample+' https://example.org/docs'],s=>[...set(capped(s).match(/https?:\/\/[^\s<>"']+/giu)||[])].map(x=>x.replace(/[.,;!?]+$/,''))],
['Text extraction','Extract email-shaped strings','MakeKit',['Credits: name@example.org'],s=>[...set(capped(s).match(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/giu)||[])]],
['Text extraction','Redact email-shaped strings','MakeKit',['Credits: name@example.org'],s=>capped(s).replace(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/giu,'[email]')],
['Text extraction','Find Markdown citations','MakeKit',['See [Docs](https://example.org/docs) and [Notes](https://example.org/notes).'],s=>Array.from(capped(s).matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g),m=>({label:m[1],url:m[2]}))],
['Text extraction','Extract fenced code blocks','MakeKit',['Intro\n\u0060\u0060\u0060js\nconst a = 1;\n\u0060\u0060\u0060'],s=>{const result=[];let block=null;for(const ln of capped(s).split(/\r?\n/)){const m=/^ {0,3}([~\u0060]{3,})([\w+-]*)\s*$/.exec(ln);if(m&&[...m[1]].every(c=>c===m[1][0])){if(!block){block={fence:m[1],language:m[2],lines:[]};continue;}if(!m[2]&&m[1][0]===block.fence[0]&&m[1].length>=block.fence.length){result.push({language:block.language,code:block.lines.join('\n')});block=null;continue;}}if(block)block.lines.push(ln);}return result;}],
['Text extraction','Text section length audit','MakeKit',['# Intro\nShort section\n## Analysis\nLonger testing notes'],s=>capped(s).split(/^(?=#{1,6}\s)/m).filter(x=>x.trim()).map(x=>({title:x.split('\n')[0].replace(/^#+\s*/,''),words:wt(x).length,characters:[...x].length}))],
['Output review','Validate JSON Lines','MakeKit',['{"id":1}\n{"id":2}'],s=>{const errors=[];let valid=0;capped(s).split(/\r?\n/).forEach((x,i)=>{if(!x.trim())return;try{JSON.parse(x);valid++;}catch{errors.push(i+1);}});return {validRecords:valid,invalidLines:errors};}],
['Output review','Convert JSON Lines to JSON array','MakeKit',['{"id":1}\n{"id":2}'],s=>capped(s).split(/\r?\n/).filter(x=>x.trim()).map(x=>JSON.parse(x))],
['Output review','Convert JSON array to JSON Lines','MakeKit',[[{id:1},{id:2}]],a=>arr(a).map(x=>JSON.stringify(x)).join('\n')],
['Output review','Check required fields in records','MakeKit',[[{id:1,name:'Ada'},{id:2}],['id','name']],(a,b)=>arr(a).map((x,i)=>({row:i+1,missing:arr(b).filter(k=>!x||!Object.hasOwn(x,k)||x[k]==null)}))],
['Output review','Check duplicate record IDs','MakeKit',[[{id:1},{id:2},{id:1}],'id'],(a,k)=>{const m=new Map();arr(a).forEach((x,i)=>{if(x&&Object.hasOwn(x,k)){const v=x[k];m.set(v,[...(m.get(v)||[]),i+1]);}});return [...m].filter(([,i])=>i.length>1).map(([value,rows])=>({value,rows}));}],
['Output review','Binary classifier scorecard','MakeKit',[[1,0,1,0],[1,1,1,0]],(a,b)=>{if(arr(a).length!==arr(b).length||![...a,...b].every(x=>x===0||x===1))throw Error('Use equal-length arrays with only 0 and 1.');let tp=0,tn=0,fp=0,fn=0;a.forEach((x,i)=>{if(x&&b[i])tp++;else if(x)fn++;else if(b[i])fp++;else tn++;});const precision=ratio(tp,tp+fp),recall=ratio(tp,tp+fn);return {tp,tn,fp,fn,accuracy:ratio(tp+tn,a.length),precision,recall,f1:ratio(2*precision*recall,precision+recall)};}],
['Output review','Exact match rate for evaluation set','MakeKit',[['Paris','Tokyo','Ottawa'],['Paris','tokyo','Ottawa']],(a,b)=>{if(!arr(a).length||a.length!==arr(b).length||![...a,...b].every(x=>typeof x==='string'))throw Error('Use two equal nonempty string arrays.');const mismatches=a.flatMap((x,i)=>x===b[i]?[]:[i+1]);return {total:a.length,mismatches,exactMatchRate:1-mismatches.length/a.length};}]
];
for(const [sub,n,provider,e,x] of aiTools)j('AI utilities',sub,n,provider,e,x,'Enter JSON inputs as shown. Processing stays in your browser; no model is contacted.');
if(moreTools.length!==300)throw Error('Expected 300 open-source-backed and direct utility entries; got '+moreTools.length);
