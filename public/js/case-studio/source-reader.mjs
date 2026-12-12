const maxBytes=8*1024*1024, limit=12000;
function xmlText(xml) {
  const page=new DOMParser().parseFromString(xml,'application/xml');
  if (page.querySelector('parsererror')) throw Error('Text podkladu nelze načíst.');
  const paragraphs=[...page.getElementsByTagNameNS('*','p')];
  return paragraphs.map(p=>[...p.getElementsByTagNameNS('*','t')].map(run=>run.textContent).join('')).join('\n');
}
async function zipText(zip, name, maxLength) {
  const entry=zip.file(name);
  if (!entry || !Number.isFinite(entry._data?.uncompressedSize) || entry._data.uncompressedSize>maxLength) {
    throw Error('Rozsah textu přesahuje limit. Vložte vybraný úryvek ručně.');
  }
  return xmlText(await entry.async('string'));
}
// Read only local text. Macros, links, media and document metadata are never executed or uploaded.
export async function readCaseSource(file) {
  if (!file || file.size>maxBytes) throw Error('Vyberte soubor do 8 MiB nebo vložte kratší úryvek.');
  const type=file.name.split('.').pop().toLowerCase();
  if (['txt','md'].includes(type)) return (await file.text()).slice(0,limit);
  if (type==='pdf' && globalThis.pdfjsLib) {
    const pdf=await globalThis.pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
    let value='';
    try {
      for(let i=1;i<=Math.min(pdf.numPages,15) && value.length<limit;i++){
        const page=await pdf.getPage(i),parts=await page.getTextContent();
        value+='\nStrana '+i+'\n'+parts.items.map(x=>(x.str || '')+(x.hasEOL?'\n':' ')).join('');
        page.cleanup();
      }
    } finally {await pdf.destroy();}
    return value.trim().slice(0,limit);
  }
  if (['docx','pptx'].includes(type) && globalThis.JSZip) {
    const zip=await globalThis.JSZip.loadAsync(await file.arrayBuffer());
    if(type==='docx')return (await zipText(zip,'word/document.xml',4*1024*1024)).slice(0,limit);
    const slides=Object.keys(zip.files).filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).slice(0,25);
    let value='';
    for(const [index,name] of slides.entries()) {
      if(value.length>=limit)break;
      value+='\nSnímek '+(index+1)+'\n'+await zipText(zip,name,512*1024);
    }
    return value.trim().slice(0,limit);
  }
  throw Error('Pro tento typ souboru vložte text podkladu ručně.');
}
