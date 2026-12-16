export const fixtureCases={
 'urgent-css-grid-area-builder':{
 a:'\nnav nav .\nnav nav main\n',
 verify:x=>x.includes('"nav nav ."')&&x.includes('repeat(3,')&&x.includes('.layout > .area-nav { grid-area: nav; }'),
 badA:'main main\nmain .',needle:'not rectangular'
 }
};
