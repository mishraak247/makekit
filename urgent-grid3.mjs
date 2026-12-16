const bad=m=>{throw new Error(m)};
const reserved=new Set(['auto','span','initial','inherit','unset','revert','revert-layer','default']);
export function buildGridAreas(input) {
 if(typeof input!=='string'||input.length>6000)bad('Use a text layout up to 6,000 characters.');
 const lines=input.split(/\r?\n/);
 while(lines.length&&!lines[0].trim())lines.shift();
 while(lines.length&&!lines.at(-1).trim())lines.pop();
 if(!lines.length||lines.length>24)bad('Use between 1 and 24 rows.');
 const areas=new Map();
 let columns;
 const rows=lines.map((line,i)=>{
  if(!line.trim())bad('Row '+(i+1)+' is blank. Use dots for empty cells.');
  const cells=line.trim().split(/[ \t]+/);
  columns??=cells.length;
  if(columns>24)bad('Use at most 24 columns.');
  if(cells.length!==columns)bad('Row '+(i+1)+' has '+cells.length+' cells; expected '+columns+'.');
  cells.forEach((name,j)=>{
   if(name==='.')return;
   if(!/^[a-z][a-z0-9_-]{0,31}$/.test(name)||reserved.has(name))bad('Row '+(i+1)+', column '+(j+1)+': use a dot or a lowercase area name starting with a letter, not a reserved CSS keyword.');
   if(!areas.has(name))areas.set(name,{top:i,bottom:i,left:j,right:j,count:0});
   const a=areas.get(name);
   a.bottom=i;a.left=Math.min(a.left,j);a.right=Math.max(a.right,j);a.count++;
  });
  return cells;
 });
 for(const [name,{top,bottom,left,right,count}] of areas){
  const expected=(bottom-top+1)*(right-left+1);
  if(count!==expected){
   for(let i=top;i<=bottom;i++)for(let j=left;j<=right;j++){
    if(rows[i][j]!==name)bad('Area "'+name+'" is not rectangular: row '+(i+1)+', column '+(j+1)+' must also be "'+name+'".');
   }
  }
 }
 return [
  '.layout {',
  '  display: grid;',
  '  grid-template-columns: repeat('+columns+', minmax(0, 1fr));',
  '  grid-template-areas:',
  ...rows.map((cells,i)=>'    "'+cells.join(' ')+'"'+(i===rows.length-1?';':'')),
  '}',
  ...Array.from(areas.keys(),name=>'.layout > .area-'+name+' { grid-area: '+name+'; }'),
  ''
 ].join('\n');
}
export const urgentGrid3Tools=[{
 id:'urgent-css-grid-area-builder',name:'Build CSS Grid template areas',group:'Developer',sub:'CSS and layout',
 aliases:'css grid template areas ASCII builder generator named layout cells rectangle frontend',
 labelA:'Layout (space-separated names; use a dot for an empty cell)',
 example:'header header header\nsidebar main main\nfooter footer footer',
 hint:'Sketch a grid using area names and dots. Copy the generated CSS and add classes like area-header to direct children of .layout. Reports gaps, split areas and unequal rows.',
 run:buildGridAreas
}];
