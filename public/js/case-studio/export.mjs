import { needsInitial, auditPolicy } from './audit-model.mjs';
import { teacherFields, localPicture, sourceURL } from './author-model.mjs';

const policies = {allowed:'AI je povolená.',stages:'AI je povolená jen v určených etapách.',assistant:'AI smí poskytovat pomocné otázky.',audit:'Použitou odpověď AI odborně ověřte.','after-own':'Nejprve zapište vlastní návrh řešení.',none:'Pracujte samostatně bez AI.'};
const docxType='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const clean = value => String(value ?? '').replace(/\r\n?/g,'\n').replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,'');
const text = value => clean(value).trim();
const xml = value => clean(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));
const field = (label,value) => text(value) && label+' · '+text(value);
const rowsOf = value => Array.isArray(value) ? value.filter(Boolean) : [];

// Select public fields explicitly. Student exports never enumerate or read the teacher key.
export function caseExportModel(set, key, {audience='student',privateKeys=false,cardIndex,phase='assignment'}={}) {
  if (!['student','teacher'].includes(audience)) throw Error('Vyberte žákovskou nebo učitelskou verzi.');
  const teacher=audience==='teacher';
  if (teacher && (!privateKeys || !Array.isArray(key?.cards))) throw Error('K učitelskému klíči potřebujete přístup autora v přihlášené škole.');
  if (!Array.isArray(set?.cards) || !set.cards.length) throw Error('Sada ještě nemá karty k exportu.');
  if (cardIndex!==undefined && (!Number.isInteger(cardIndex) || !set.cards[cardIndex])) throw Error('Vybraná karta již není dostupná.');
  const supplement=phase==='follow-up';
  if (!['assignment','follow-up'].includes(phase) || (teacher && supplement)) throw Error('Neplatná fáze výukové karty.');
  const policy=auditPolicy(set);
  const instructions=[field('Předmět',set.subject),field('Téma',set.topic),field('Úroveň',set.audience),
    field('Cíl',set.objectives),field('Kompetence',set.competencies),
    set.duration ? 'Čas na kartu · '+set.duration+' min' : '',set.format==='oral'?'Ústní obhajoba':'Písemná práce',
    policies[policy],policy==='stages' ? field('Povolené etapy pro práci s AI',rowsOf(set.aiStages).join(', ')) : '',
    field('Povolené zdroje',Array.isArray(set.allowedSources)?set.allowedSources.join('\n'):set.allowedSources)].filter(Boolean);
  return {
    title:text(set.title)||'Pracovní karty',audience,versionLabel:teacher?'Učitelská verze s klíčem':supplement?'Druhá fáze po vlastním návrhu':'Žákovská verze',
    cards:set.cards.flatMap((card,ci)=>{
      if (cardIndex!==undefined && cardIndex!==ci) return [];
      const blocks=[];
      const add=(kind,value,extra={})=>{if(text(value))blocks.push({kind,text:text(value),...extra});};
      if(supplement) add('meta','Změnu a další podklady předejte po zaznamenání původního řešení žáka.');
      else instructions.forEach(value=>add('meta',value));
      for (const [si,item] of rowsOf(card.cases).entries()) {
        const gated=needsInitial(set,item);
        if(supplement && (!gated || (!item.change && !rowsOf(item.samples).length)))continue;
        add('heading','Případ '+(si+1)+' · '+(item.title || 'Bez názvu'));
        if (supplement) {
          for(const sample of rowsOf(item.samples))add('body',field(sample.kind==='source'?'Zadaný podklad':'Cvičný výrok k ověření',sample.text));
          add('body',field('Změna podmínek',item.change));
          add('question','Kterou část vlastního návrhu po získání nového podkladu zachováte nebo upravíte? Zdůvodněte své rozhodnutí.');
          blocks.push({kind:'space',text:''});continue;
        }
        add('body',item.story);
        const media=sourceURL(item.media);
        if (media) add('image',item.mediaAlt || 'Příloha k případu',{media,caption:text(item.mediaCaption)});
        if (gated && !teacher && rowsOf(item.samples).length) add('meta','Podklady pro posouzení odpovědi získáte po předání vlastního návrhu.');
        else for (const sample of rowsOf(item.samples)) add('body',field(sample.kind==='source'?'Zadaný podklad':'Cvičný výrok k ověření',sample.text));
        for (const ref of rowsOf(item.sources)) add('meta',field('Podklad',ref));
        for (const [qi,q] of rowsOf(item.questions).entries()) {
          add('question','Otázka '+(qi+1)+' · '+q);
          if (!teacher) blocks.push({kind:'space',text:''});
        }
        if (set.hints!==false) add('meta',field('Volitelná nápověda',item.hint));
        if (teacher) {
          const guide=key.cards[ci]?.cases?.[si];
          for (const [name,label] of Object.entries(teacherFields)) add('body',field(label,guide?.[name]));
          add('body',field('Změna podmínek po vlastním návrhu',item.change));
        } else if (item.change) {
          add('meta','Po předání vlastního návrhu si vyžádejte změnu podmínek a obhajte další postup.');
          blocks.push({kind:'space',text:''});
        }
      }
      if (supplement && blocks.length===1)return [];
      return [{number:ci+1,title:text(card.title)||'Karta '+(ci+1),blocks}];
    }),
  };
}

function editableParagraph(value, style='Normal', options='') {
  return '<w:p><w:pPr><w:pStyle w:val="'+style+'"/>'+options+'</w:pPr><w:r>'+
    text(value).split('\n').map((part,i)=>(i?'<w:br/>':'')+'<w:t xml:space="preserve">'+xml(part)+'</w:t>').join('')+'</w:r></w:p>';
}
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const wml='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const drawing='http://schemas.openxmlformats.org/drawingml/2006/';
function inlinePicture(image, seq, description) {
  const scale=Math.min(5_200_000/image.width,3_100_000/image.height);
  const x=Math.round(image.width*scale),y=Math.round(image.height*scale);
  return '<w:p><w:r><w:drawing><wp:inline xmlns:wp="'+drawing+'wordprocessingDrawing"><wp:extent cx="'+x+'" cy="'+y+'"/>'+
    '<wp:docPr id="'+seq+'" name="Podklad '+seq+'" descr="'+xml(description)+'"/><a:graphic xmlns:a="'+drawing+'main"><a:graphicData uri="'+drawing+'picture">'+
    '<pic:pic xmlns:pic="'+drawing+'picture"><pic:nvPicPr><pic:cNvPr id="'+seq+'" name="Podklad" descr="'+xml(description)+'"/><pic:cNvPicPr/></pic:nvPicPr>'+
    '<pic:blipFill><a:blip r:embed="image'+image.id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+x+'" cy="'+y+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
}

export function caseDocxParts(model, pictures=new Map()) {
  const paragraphs=[];
  let seq=0;
  for (const [i,card] of model.cards.entries()) {
    paragraphs.push(editableParagraph(model.title,'Title',i?'<w:pageBreakBefore/>':''),
      editableParagraph(model.versionLabel,'Meta'),editableParagraph(card.title,'Heading1'));
    for (const block of card.blocks) {
      if (block.kind==='space') {
        paragraphs.push(editableParagraph('','Writing'),editableParagraph('','Writing'));
      } else if (block.kind==='image') {
        if(pictures.has(block.media))paragraphs.push(inlinePicture(pictures.get(block.media),++seq,block.text));
        paragraphs.push(editableParagraph(block.text,'Caption'),editableParagraph(block.caption || block.media,'Meta'));
      } else {
        const style=({heading:'Heading2',question:'Question',meta:'Meta'})[block.kind] || 'Normal';
        paragraphs.push(editableParagraph(block.text,style));
      }
    }
  }
  const styles=[
    ['Title','Název sady','<w:keepNext/>','<w:b/><w:sz w:val="36"/>'],
    ['Heading1','Nadpis 1','<w:keepNext/><w:outlineLvl w:val="0"/>','<w:b/><w:sz w:val="30"/>'],
    ['Heading2','Nadpis 2','<w:keepNext/><w:spacing w:before="180"/><w:outlineLvl w:val="1"/>','<w:b/><w:sz w:val="26"/>'],
    ['Question','Otázka','<w:keepNext/>','<w:b/>'],['Meta','Podklad a pokyny','','<w:color w:val="514C5D"/>'],
    ['Caption','Popis přílohy','','<w:i/>'],
    ['Writing','Prostor pro odpověď','<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="BFBAC7"/></w:pBdr><w:spacing w:after="120"/>',''],
  ].map(([id,name,paragraph,run])=>'<w:style w:type="paragraph" w:styleId="'+id+'"><w:name w:val="'+name+'"/><w:basedOn w:val="Normal"/><w:pPr>'+paragraph+'</w:pPr><w:rPr>'+run+'</w:rPr></w:style>').join('');
  return {
    '[Content_Types].xml':declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    '_rels/.rels':declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="office" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels':declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="styles" Type="'+rel+'/styles" Target="styles.xml"/>'+[...pictures.values()].map(image=>'<Relationship Id="image'+image.id+'" Type="'+rel+'/image" Target="media/image'+image.id+'.png"/>').join('')+'</Relationships>',
    'word/styles.xml':declaration+'<w:styles xmlns:w="'+wml+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="24"/><w:lang w:val="cs-CZ"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:widowControl/><w:spacing w:after="95"/></w:pPr></w:style>'+styles+'</w:styles>',
    'word/document.xml':declaration+'<w:document xmlns:w="'+wml+'" xmlns:r="'+rel+'"><w:body>'+paragraphs.join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>',
  };
}
export async function caseDocx(model, ZIP=globalThis.JSZip, pictures=new Map()) {
  if (!ZIP) throw Error('Knihovna pro export DOCX se nenačetla. Obnovte kabinet a zkuste export znovu.');
  const zip=new ZIP();
  for(const [path,value] of Object.entries(caseDocxParts(model,pictures))) zip.file(path,value,{createFolders:false});
  for(const image of pictures.values()) zip.file('word/media/image'+image.id+'.png',image.bytes,{createFolders:false});
  return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:docxType});
}

export function casePdf(model, PDF, addFont, pictures=new Map()) {
  const pdf=new PDF({unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true});
  addFont(pdf);
  pdf.setProperties({title:model.title+' · '+model.versionLabel,creator:'ANTE Studio'});
  const margin=18, width=pdf.internal.pageSize.getWidth()-2*margin, bottom=pdf.internal.pageSize.getHeight()-20;
  let y=0, currentCard;
  function header() {
    pdf.setFontSize(9); pdf.setTextColor('#484050');
    pdf.text('ANTE Studio  /  '+model.versionLabel+'  /  Karta '+currentCard.number,margin,12);
    pdf.setDrawColor('#CEC8D8');pdf.line(margin,16,margin+width,16); y=24;
  }
  function room(height) {if (y+height>bottom) {pdf.addPage();header();}}
  function write(value, size, leading, color='#261E32', keep=0) {
    pdf.setFontSize(size);
    for(const paragraph of text(value).split('\n')) {
      const lines=pdf.splitTextToSize(paragraph,width);
      if (keep && lines.length*leading+keep<bottom-24)room(lines.length*leading+keep);
      for(const line of lines) {
        room(leading);pdf.setFontSize(size);pdf.setTextColor(color);pdf.text(line,margin,y);y+=leading;
      }
    }
  }
  for(const [i,card] of model.cards.entries()) {
    currentCard=card;if(i)pdf.addPage();header();
    write(model.title,19,8);write(card.title,14,7,'#4D2B80');
    for(const block of card.blocks) {
      if(block.kind==='space') {
        room(12);pdf.setDrawColor('#A8A2AE');
        for(let line=0;line<2;line++){y+=5;pdf.line(margin,y,margin+width,y);} y+=4;
      } else if(block.kind==='image') {
        const image=pictures.get(block.media);
        if(image){
          const h=Math.min(75,width*image.height/image.width),w=h*image.width/image.height;
          room(h+13);pdf.addImage(image.bytes,'PNG',margin,y,w,h,'figure'+image.id);y+=h+5;
        }
        write(block.text,10,5);write(block.caption||block.media,9,4.4,'#514C5D');y+=2;
      } else if(block.kind==='heading'){
        room(15);y+=3;write(block.text,14,6,'#4D2B80',6);y+=1;
      } else {
        const meta=block.kind==='meta';
        write(block.text,meta?10.3:11.5,meta?5:5.7,meta?'#514C5D':'#261E32',block.kind==='question'?12:0);y+=1.2;
      }
    }
  }
  const total=pdf.getNumberOfPages();
  for(let n=1;n<=total;n++){pdf.setPage(n);pdf.setFontSize(9);pdf.setTextColor('#514C5D');pdf.text(n+' / '+total,margin+width,bottom+11,{align:'right'});}
  return pdf.output('blob');
}
async function embeddedPictures(model) {
  const pictures=new Map(),unavailable=[];
  const sources=new Set(model.cards.flatMap(c=>c.blocks.filter(b=>b.kind==='image').map(b=>localPicture(b.media)).filter(Boolean)));
  for(const src of sources) {
    try {
      const img=new Image();img.src=src;await img.decode();
      const scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale)); canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if (!blob) throw Error('Obrázek nelze zpracovat.');
      pictures.set(src,{id:pictures.size+1,width:canvas.width,height:canvas.height,bytes:new Uint8Array(await blob.arrayBuffer())});
    } catch { unavailable.push(src); }
  }
  return {pictures,unavailable};
}
export async function downloadCaseSet(set, key, options={}) {
  const model=caseExportModel(set,key,options);
  if (!model.cards.length)throw Error('Zvolená karta nemá další podklady k předání.');
  const format=options.format;
  if (!['pdf','docx'].includes(format))throw Error('Nepodporovaný formát exportu.');
  const {pictures,unavailable}=await embeddedPictures(model);
  let file;
  if(format==='docx')file=await caseDocx(model,globalThis.JSZip,pictures);
  else {
    const [{jsPDF},{addCzechFont}]=await Promise.all([import('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/+esm'),import('../utils/pdf-font-utils.js')]);
    file=casePdf(model,jsPDF,addCzechFont,pictures);
  }
  const base=(model.title.normalize('NFKC').replace(/[^\p{L}\d]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,75)||'Karty');
  const label=model.audience==='teacher'?'-ucitelsky-klic':options.phase==='follow-up'?'-druha-faze':'-zadani';
  const url=URL.createObjectURL(file),a=document.createElement('a');
  a.href=url;a.download=base+label+(options.cardIndex===undefined?'':'-'+(options.cardIndex+1))+'.'+format;
  document.body.append(a);
  try {a.click();} finally {a.remove();setTimeout(()=>URL.revokeObjectURL(url),30_000);}
  return {unavailable};
}
