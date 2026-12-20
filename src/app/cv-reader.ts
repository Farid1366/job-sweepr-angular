// File bytes and document text never leave the browser.
export async function readResume(file:File):Promise<string> {
  if (!file.size || file.size>8*1024*1024) throw Error('size');
  const extension=file.name.toLowerCase().split('.').pop();
  if (extension==='txt') return (await file.text()).slice(0,100000);
  if (extension==='docx') {
    const {unzipSync,strFromU8}=await import('fflate');
    const parts=unzipSync(new Uint8Array(await file.arrayBuffer()),{
      filter:entry=>entry.name==='word/document.xml' && entry.originalSize<=8*1024*1024
    });
    const doc=parts['word/document.xml'];
    if (!doc || doc.length>8*1024*1024) throw Error('invalid');
    const xml=strFromU8(doc);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('invalid');
    const dom=new DOMParser().parseFromString(xml,'application/xml');
    if(dom.querySelector('parsererror')) throw Error('invalid');
    return Array.from(dom.getElementsByTagNameNS('*','p')).map(p=>
      Array.from(p.getElementsByTagNameNS('*','t')).map(t=>t.textContent).join('')
    ).join('\n').slice(0,100000);
  }
  if(extension==='pdf'){
    const pdf=await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc=new URL('pdf/pdf.worker.min.mjs',document.baseURI).href;
    const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),useWorkerFetch:false,
      disableFontFace:true,disableAutoFetch:true,disableStream:true,useWasm:false});
    try{
      const doc=await task.promise;
      if(doc.numPages>30) throw Error('pages');
      let text='';
      for(let i=1;i<=doc.numPages && text.length<100000;i++){
        const page=await doc.getPage(i);
        const content=await page.getTextContent();
        text+=content.items.map(x=>'str' in x?x.str+(x.hasEOL?'\n':' '):'').join('')+'\n';
        page.cleanup();
      }
      return text;
    }finally{await task.destroy()}
  }
  throw Error('type');
}
