import { Tiktoken } from 'js-tiktoken/lite';
import eCl from 'js-tiktoken/ranks/cl100k_base';
import eO from 'js-tiktoken/ranks/o200k_base';
const cache={};
const tokenizer=key=>{if(!['cl100k','o200k'].includes(key))throw Error('Choose cl100k or o200k.');return cache[key]??=(new Tiktoken(key==='cl100k'?eCl:eO));};
const sample='MakeKit studies how documentation becomes a useful tool. Good evidence makes a useful tool.';
const sampleB='Good documentation makes a useful tool and supports reproducible research.';
const capped=s=>{if(typeof s!=='string'||s.length>80000)throw Error('Enter text, up to 80,000 characters.');return s};
const arr=a=>{if(!Array.isArray(a)||a.length>5000||a.some(x=>!Number.isInteger(x)||x<0))throw Error('Enter no more than 5,000 nonnegative integer token IDs.');return a;};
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
];
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const tokenTools=aiTools.map(([sub,name,provider,ex,run])=>({id:'engine-ai-utilities-'+slug(name),group:'AI utilities',sub,name,provider,example:JSON.stringify(ex),hint:'Enter JSON inputs as shown. Tokenization runs on your device.',run:s=>{const v=JSON.parse(s);if(!Array.isArray(v))throw Error('Enter a JSON array.');const out=run(...v);return typeof out==='string'?out:JSON.stringify(out??null,null,2);}}));
