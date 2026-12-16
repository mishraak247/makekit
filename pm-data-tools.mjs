const VERSION=/^(?:\d+!)?\d+(?:\.\d+)*(?:(?:a|b|rc)\d+)?(?:\.post\d+)?(?:\.dev\d+)?(?:\+[a-z\d]+(?:\.[a-z\d]+)*)?$/;
const TAG_GROUP=/^[a-z\d_]+(?:\.[a-z\d_]+)*$/;
const fail = message => { throw new Error(message); };

export function inspectWheelFilename(input) {
  if(typeof input!=='string'||input.length>512)fail('Enter one wheel filename up to 512 characters.');
  const filename=input.replace(/^[\t ]+|[\t ]+$/g,'');
  if(!filename.endsWith('.whl')||/[^a-zA-Z\d_.+!\-]/.test(filename))fail('Enter the .whl filename only, not a path or URL.');
  const parts=filename.slice(0,-4).split('-');
  if(![5,6].includes(parts.length))fail('Expected distribution-version[-build]-python-ABI-platform.whl.');
  const [distribution,version]=parts;
  const [python,abi,platform]=parts.slice(-3);
  const buildTag=parts.length===6?parts[2]:null;
  if(!/^[a-zA-Z\d](?:[a-zA-Z\d_]*[a-zA-Z\d])?$/.test(distribution))fail('Use a wheel distribution name with letters, digits and underscores.');
  if(!VERSION.test(version))fail('The version is not in the supported normalized Python version syntax.');
  if(buildTag!==null&&!/^\d[a-zA-Z\d_.]*$/.test(buildTag))fail('An optional build tag must start with a digit.');
  if(![python,abi,platform].every(x=>TAG_GROUP.test(x)))fail('Python, ABI and platform tags must contain letters, digits or underscores, optionally grouped with dots.');
  const [pythonTags,abiTags,platformTags]=[python,abi,platform].map(x=>[...new Set(x.split('.'))]);
  if(pythonTags.length*abiTags.length*platformTags.length>128)fail('Too many tag combinations (max 128).');
  const advertisedTags=[];
  for(const p of pythonTags)for(const a of abiTags)for(const s of platformTags)advertisedTags.push(p+'-'+a+'-'+s);
  return {filename,distribution,version,buildTag,pythonTags,abiTags,platformTags,advertisedTags,
    note:'Filename labels only. Archive contents, installed interpreter and runtime compatibility are not checked.'};
}

export function summarizeNumstat(input) {
  if(typeof input!=='string'||input.length>150000)fail('Paste up to 150,000 characters of plain git diff --numstat output.');
  if(input.includes('\0'))fail('This tool accepts newline-separated output without the -z option.');
  const files=[];
  let textRows=0,binaryRows=0,added=0,deleted=0;
  const lines=input.split(/\r?\n/);
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    if(files.length>=2000)fail('Paste at most 2,000 file rows.');
    const p=line.split('\t');
    if(p.length!==3||!p[2]||/^[ ]*$/.test(p[2])||/[\u0000-\u001f\u007f]/.test(p[2]))fail('Line '+(i+1)+': expected added, deleted and path separated by tabs.');
    const [a,d,path]=p;
    if(a==='-'&&d==='-'){binaryRows++;files.push({path,added:null,deleted:null,binary:true});continue;}
    if(!/^\d{1,16}$/.test(a)||!/^\d{1,16}$/.test(d))fail('Line '+(i+1)+': counts must be whole numbers or both binary markers (-).');
    const x=Number(a),y=Number(d);
    if(![x,y,added+x,deleted+y].every(Number.isSafeInteger))fail('Line '+(i+1)+': counts exceed the exact integer limit.');
    added+=x;deleted+=y;textRows++;files.push({path,added:x,deleted:y,binary:false});
  }
  if(!files.length)fail('No file rows found. Paste the output of git diff --numstat.');
  return {rows:files.length,textRows,binaryRows,addedLines:added,deletedLines:deleted,netLines:added-deleted,files,
    note:'Binary line counts are unknown and excluded. Paths, quoted text and rename notation are shown as printed by Git. Counts reflect rows, not deduplicated files.'};
}

const json=x=>JSON.stringify(x,null,2);
export const pmDataTools=[
  {id:'pm-python-wheel-filename',name:'Inspect Python wheel filename tags',group:'Developer',sub:'Package releases',
   aliases:'python pip wheel whl filename tags compatibility platform abi build tag compressed pep 427 pep 425',
   labelA:'Wheel filename (.whl)',example:'sample_pkg-1.2.3-2-py2.py3-none-any.whl',
   hint:'Read the distribution, version, optional build and advertised Python, ABI and platform tags from a .whl filename. Does not inspect or install the package.',
   run:input=>json(inspectWheelFilename(input))},
  {id:'pm-git-numstat-summary',name:'Summarize Git diff numstat',group:'Developer',sub:'Git and releases',
   aliases:'git diff numstat changed files line count additions insertions deletions binary patch summary',
   labelA:'Paste git diff --numstat output (tab-separated)',example:'12\t3\tsrc/index.js\n1\t6\tREADME.md\n-\t-\tassets/logo.png',
   hint:'Add up inserted and deleted text lines, and identify binary rows. Paste plain --numstat output, without -z. Nothing is executed.',
   run:input=>json(summarizeNumstat(input))}
];
