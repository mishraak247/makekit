import {mediaTools} from './media-lab.mjs';
export async function runMediaImageTests(){
  const c=document.createElement('canvas');c.width=c.height=16;
  const g=c.getContext('2d');g.fillStyle='#435f50';g.fillRect(0,0,8,16);g.fillStyle='#fff';g.fillRect(8,1,7,12);
  const img=new File([await new Promise(ok=>c.toBlob(ok,'image/png'))],'makekit-fixture.png',{type:'image/png'});
  const out=[];
  for(const t of mediaTools.filter(x=>x.group==='Images'))try{
    const x=await t.run(t.multiple?[img,img]:[img],t.example);
    if(x?.blob){if(x.blob.type!=='image/png'||!x.name.endsWith('.png'))throw Error('Expected a PNG blob and filename.');
      const b=await createImageBitmap(x.blob);if(!b.width||!b.height)throw Error('Decoded output dimensions are empty.');
      const exact={'lab-media-resize-cover':[1280,720],'lab-media-solid-padding':[112,112],'lab-media-photo-contact-sheet':[768,256]};
      if(exact[t.id]&&(b.width!==exact[t.id][0]||b.height!==exact[t.id][1]))throw Error('Unexpected output dimensions.');
      b.close();
    }else{const obj=JSON.parse(x);if(t.id==='lab-media-image-color-sample'&&obj.hex!=='#435f50ff')throw Error('Wrong sampled fixture color.');
      if(t.id==='lab-media-transparency-report'&&obj.fullyTransparentPixels===0)throw Error('Transparency fixture was not detected.');
      if(t.id==='lab-media-palette-from-photo'&&(!Array.isArray(obj)||obj.length<2))throw Error('Expected distinct palette colors.');}
    out.push({id:t.id,passed:true});
  }catch(e){out.push({id:t.id,passed:false,error:e.message});}
  return out;
}
