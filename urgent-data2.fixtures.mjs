const d='A'.repeat(64)+'  keep';
export const fixtureCases={
 'urgent-data-npm-lifecycle-preview':{a:'{"scripts":{"preqa":"echo pre","qa":"echo test","postqa":"echo post","x":"echo other"}}',b:'npm run qa',verify:r=>JSON.parse(r).declaredSteps.map(x=>x.name).join(',')==='preqa,qa,postqa',badA:'{"scripts":[]}',badB:'npm ci',needle:'scripts must be'},
 'urgent-data-json-text-sequence':{a:'\x1e 123456789012345678901 \n\x1e "a  b"\n',verify:r=>r==='123456789012345678901\n"a  b"\n',badA:'\x1e{"a":1}',needle:'terminating LF'},
 'urgent-data-fixed-width-table':{a:'😀xAB\n😂yCD\n',b:'2,2',verify:r=>JSON.stringify(JSON.parse(r).rows)===JSON.stringify([['😀x','AB'],['😂y','CD']]),badA:'12345',badB:'2,2',needle:'expected 4'},
 'urgent-data-compare-sha256-manifests':{a:d,b:d.toLowerCase(),verify:r=>JSON.parse(r).unchanged===1,badA:d+'\n'+d,badB:d,needle:'duplicate filename'}
};
