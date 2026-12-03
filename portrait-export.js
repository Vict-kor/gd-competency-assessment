'use strict';

function portraitText(value) {
  return String(value ?? '').normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[\u2010-\u2015]/g,'-');
}
function portraitExportModel() {
  const blocks = [{type:'title',text:'Портрет кандидата'},
    {type:'meta',text:`Уровень кандидата: ${state.seniority || 'Не указан'}`}];
  blocks.push({type:'meta',text:`Дата: ${new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'long',day:'numeric',timeZone:'Europe/Moscow'}).format(new Date())}`});
  const answered = Object.keys(state.ratings).length;
  blocks.push({type:'note',text:`Уточнено требований: ${answered} из ${items.length}. Не уточнено: ${items.length-answered}.`});
  const pending = Object.keys(state.pendingPriorities).length;
  if (pending) blocks.push({type:'note',text:`У ${pending} требований ранее был выбран уровень «Обязательно». Нужно выбрать новый приоритет.`});
  let selected = false;
  for (const [rating,label] of config.ratingOptions) {
    if (rating === 'irrelevant') continue;
    const groups = requirementGroups(rating);
    if (!groups.length) continue;
    selected = true;
    blocks.push({type:'h1',text:label});
    for (const group of groups) {
      blocks.push({type:'h2',text:group.title});
      group.criteria.forEach(item => blocks.push({type:'bullet',text:item.label}));
    }
  }
  if (!selected) blocks.push({type:'body',text:'Приоритеты требований ещё не выбраны.'});
  const flagged = state.materials.filter(source => source.flag);
  if (flagged.length) {
    blocks.push({type:'h1',text:'Профессиональные источники'});
    for (const [flag,label] of [['green','Грин-флаг'],['red','Ред-флаг']]) {
      const sources = flagged.filter(source => source.flag === flag);
      if (!sources.length) continue;
      blocks.push({type:'h2',text:label});
      sources.forEach(source => blocks.push({type:'bullet',text:`${source.title}${source.author ? ` - ${source.author}` : ''}`,url:source.url || ''}));
    }
  }
  const archived = Object.entries(state.legacyRatings).filter(([,rating]) => rating !== 'irrelevant');
  if (archived.length) {
    blocks.push({type:'h1',text:'Отметки из прежней формы'});
    blocks.push({type:'body',text:'Эти пункты сохранены отдельно и требуют проверки. Они не включены автоматически в текущие требования.'});
    const labels = ratingLabels();
    archived.forEach(([id,rating]) => blocks.push({type:'bullet',text:`${config.previousCriteria[id]} - ${labels[rating]}`}));
  }
  return {title:'Портрет кандидата',blocks:blocks.map(block => ({...block,text:portraitText(block.text)}))};
}

async function buildPortraitDocx(model = portraitExportModel()) {
  const {Document,Paragraph,TextRun,ExternalHyperlink,Footer,PageNumber,HeadingLevel,AlignmentType,Packer} = globalThis.docx;
  const sizes = {title:36,subtitle:28,h1:30,h2:25,meta:24,note:21,body:24,bullet:24};
  const children = model.blocks.map(block => {
    const heading = {title:HeadingLevel.TITLE,h1:HeadingLevel.HEADING_1,h2:HeadingLevel.HEADING_2}[block.type];
    const text = new TextRun({text:block.text,font:'Times New Roman',size:sizes[block.type],color:'000000',bold:['subtitle','h1','h2'].includes(block.type)});
    const content = block.url ? new ExternalHyperlink({link:safeMaterialUrl(block.url),children:[text]}) : text;
    return new Paragraph({children:[content],...(heading ? {heading} : {}),
      ...(block.type === 'bullet' ? {bullet:{level:0}} : {}),
      keepNext:['title','subtitle','h1','h2'].includes(block.type),widowControl:true,
      spacing:{before:block.type === 'h1' ? 240 : block.type === 'h2' ? 90 : 0,after:block.type === 'title' ? 160 : block.type === 'meta' ? 60 : 100,line:264}});
  });
  const doc = new Document({title:model.title,creator:'Skillset',description:'Профиль требований к кандидату',
    styles:{default:{
      document:{run:{font:'Times New Roman',size:24,color:'000000'},paragraph:{spacing:{after:120,line:264}}},
      title:{run:{font:'Times New Roman',size:36,color:'000000',bold:false},paragraph:{keepNext:true}},
      heading1:{run:{font:'Times New Roman',size:30,color:'000000',bold:true},paragraph:{keepNext:true}},
      heading2:{run:{font:'Times New Roman',size:25,color:'000000',bold:true},paragraph:{keepNext:true}},
      listParagraph:{run:{font:'Times New Roman',size:24,color:'000000'}},
      hyperlink:{run:{font:'Times New Roman',size:24,color:'000000'}}
    }},
    sections:[{properties:{page:{size:{width:12240,height:15840},margin:{top:1440,right:1440,bottom:1440,left:1440,header:600,footer:600}}},
      footers:{default:new Footer({children:[new Paragraph({alignment:AlignmentType.CENTER,children:[new TextRun({children:[PageNumber.CURRENT],font:'Times New Roman',size:20})]})]})},children}]});
  return Packer.toBlob(doc);
}

function pdfWrap(text, font, size, maxWidth) {
  const width = value => Array.from(value).reduce((sum,char) => sum+(font.widths[char.codePointAt(0)] ?? 600),0)*size/1000;
  const result = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (width(word) > maxWidth) {
        if (line) { result.push(line); line=''; }
        for (const char of word) {
          if (line && width(line+char) > maxWidth) { result.push(line); line=''; }
          line+=char;
        }
      } else if (line && width(line+' '+word) > maxWidth) { result.push(line); line=word; }
      else line += (line ? ' ' : '')+word;
    }
    result.push(line);
  }
  return result;
}
function layoutPortraitPdf(model) {
  const styles = {
    title:{size:18,line:25,before:0,after:12,bold:true,keep:true},
    subtitle:{size:14,line:20,before:0,after:10,bold:true,keep:true},
    meta:{size:12,line:16,before:0,after:4},
    note:{size:10.5,line:15,before:4,after:10},
    h1:{size:15,line:21,before:14,after:8,bold:true,keep:true},
    h2:{size:12.5,line:18,before:6,after:4,bold:true,keep:true},
    body:{size:12,line:16.5,before:0,after:7},
    bullet:{size:12,line:16.5,before:0,after:5,indent:16},
  };
  const prepared = model.blocks.map(block => {
    const style=styles[block.type];
    return {...block,style,lines:pdfWrap(block.text,PORTRAIT_FONTS[style.bold ? 'bold':'regular'],style.size,468-(style.indent||0))};
  });
  const pages = [[]];
  let y=720;
  function nextPage() { if (pages.at(-1).length) { pages.push([]); y=720; } }
  for (let index=0;index<prepared.length;index++) {
    const block=prepared[index], s=block.style;
    let keepHeight=s.before+s.line*block.lines.length+s.after;
    if (s.keep) {
      for (let next=index+1;next<prepared.length;next++) {
        const n=prepared[next];
        keepHeight+=n.style.before+n.style.line*(n.style.keep ? n.lines.length : Math.min(3,n.lines.length))+n.style.after;
        if (!n.style.keep) break;
      }
      if (y-keepHeight < 72) nextPage();
    }
    if (y-s.before-s.line*Math.min(3,block.lines.length) < 72) nextPage();
    y-=s.before;
    for (let line=0;line<block.lines.length;line++) {
      if (y-s.line < 72 || (block.lines.length-line===2 && y-s.line*2 < 72)) nextPage();
      const baseline=y-s.size;
      if (block.type==='bullet' && line===0) pages.at(-1).push({text:'-',x:72,y:baseline,size:s.size,font:'regular'});
      pages.at(-1).push({text:block.lines[line],x:72+(s.indent||0),y:baseline,size:s.size,font:s.bold?'bold':'regular',url:block.url || ''});
      y-=s.line;
    }
    y-=s.after;
  }
  pages.forEach((page,index) => page.push({text:String(index+1),x:300,y:40,size:9,font:'regular'}));
  return pages;
}
function buildPortraitPdf(model = portraitExportModel()) {
  const pages=layoutPortraitPdf(model);
  const encoder=new TextEncoder();
  const bytes=text=>encoder.encode(text);
  const concat=arrays=>{const output=new Uint8Array(arrays.reduce((sum,array)=>sum+array.length,0));let at=0;for(const array of arrays){output.set(array,at);at+=array.length;}return output;};
  const objects=[];
  const reserve=()=>{objects.push(null);return objects.length;};
  const put=(id,data)=>{objects[id-1]=typeof data==='string'?bytes(data):data;};
  const add=data=>{const id=reserve();put(id,data);return id;};
  const stream=(data,extra='')=>concat([bytes(`<< /Length ${data.length} ${extra} >>\nstream\n`),data,bytes('\nendstream')]);
  const cidByCode=new Map();
  for(const page of pages) for(const line of page) for(const char of line.text) {
    const cp=char.codePointAt(0);
    if (!PORTRAIT_FONTS[line.font].cmap[cp]) throw new Error(`В PDF не поддерживается символ «${char}». Уберите его или скачайте DOCX.`);
    if(!cidByCode.has(cp)) cidByCode.set(cp,cidByCode.size+1);
  }
  const hex=value=>value.toString(16).padStart(4,'0').toUpperCase();
  const utf16=text=>Array.from({length:text.length},(_,index)=>hex(text.charCodeAt(index))).join('');
  const encoded=text=>Array.from(text).map(char=>hex(cidByCode.get(char.codePointAt(0)))).join('');
  const codes=[...cidByCode.entries()];
  let unicode='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /PortraitUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
  for(let i=0;i<codes.length;i+=100){const part=codes.slice(i,i+100);unicode+=`${part.length} beginbfchar\n`+part.map(([cp,cid])=>`<${hex(cid)}> <${utf16(String.fromCodePoint(cp))}>`).join('\n')+'\nendbfchar\n';}
  unicode+='endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
  const unicodeRef=add(stream(bytes(unicode)));
  const fontRefs={};
  for(const key of ['regular','bold']) {
    const font=PORTRAIT_FONTS[key];
    const binary=atob(font.data), raw=Uint8Array.from(binary,char=>char.charCodeAt(0));
    const fileRef=add(stream(raw,`/Length1 ${raw.length}`));
    const descriptorRef=add(`<< /Type /FontDescriptor /FontName /${font.name} /Flags 32 /FontBBox [${font.bbox.map(Math.round).join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(font.ascent)} /Descent ${Math.round(font.descent)} /CapHeight ${Math.round(font.capHeight)} /StemV 80 /FontFile2 ${fileRef} 0 R >>`);
    const mapping=new Uint8Array((codes.length+1)*2);
    for(const [cp,cid] of codes){const glyph=font.cmap[cp] || 0;mapping[cid*2]=glyph>>8;mapping[cid*2+1]=glyph&255;}
    const mappingRef=add(stream(mapping));
    const widths=codes.map(([cp])=>Math.round(font.widths[cp] ?? 600)).join(' ');
    const descendant=add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${font.name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptorRef} 0 R /DW 600 /W [1 [${widths}]] /CIDToGIDMap ${mappingRef} 0 R >>`);
    fontRefs[key]=add(`<< /Type /Font /Subtype /Type0 /BaseFont /${font.name} /Encoding /Identity-H /DescendantFonts [${descendant} 0 R] /ToUnicode ${unicodeRef} 0 R >>`);
  }
  const pagesRef=reserve(), pageRefs=[];
  const literal=text=>'('+text.replace(/([\\()])/g,'\\$1')+')';
  for(const lines of pages){
    const commands=lines.map(line=>`BT /${line.font==='bold'?'FB':'FR'} ${line.size} Tf 0 g 1 0 0 1 ${line.x.toFixed(2)} ${line.y.toFixed(2)} Tm <${encoded(line.text)}> Tj ET`).join('\n');
    const contentRef=add(stream(bytes(commands)));
    const annotations=[];
    for(const line of lines.filter(line=>line.url && line.text)) {
      const font=PORTRAIT_FONTS[line.font];
      const width=Array.from(line.text).reduce((sum,char)=>sum+(font.widths[char.codePointAt(0)]??600),0)*line.size/1000;
      annotations.push(add(`<< /Type /Annot /Subtype /Link /Rect [${line.x.toFixed(2)} ${(line.y-3).toFixed(2)} ${(line.x+width).toFixed(2)} ${(line.y+line.size).toFixed(2)}] /Border [0 0 0] /A << /S /URI /URI ${literal(safeMaterialUrl(line.url))} >> >>`));
    }
    pageRefs.push(add(`<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /FR ${fontRefs.regular} 0 R /FB ${fontRefs.bold} 0 R >> >> /Contents ${contentRef} 0 R ${annotations.length?`/Annots [${annotations.map(ref=>`${ref} 0 R`).join(' ')}]`:''} >>`));
  }
  put(pagesRef,`<< /Type /Pages /Kids [${pageRefs.map(ref=>`${ref} 0 R`).join(' ')}] /Count ${pageRefs.length} >>`);
  const catalog=add(`<< /Type /Catalog /Pages ${pagesRef} 0 R >>`);
  const info=add(`<< /Title <FEFF${utf16(model.title)}> /Creator (Skillset) /Producer (Skillset offline portrait export) >>`);
  const chunks=[bytes('%PDF-1.7\n'),new Uint8Array([37,226,227,207,211,10])], offsets=[0];
  let size=chunks.reduce((sum,chunk)=>sum+chunk.length,0);
  objects.forEach((object,index)=>{offsets.push(size);const chunk=concat([bytes(`${index+1} 0 obj\n`),object,bytes('\nendobj\n')]);chunks.push(chunk);size+=chunk.length;});
  const xref=size;
  const trailer=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.slice(1).map(offset=>`${String(offset).padStart(10,'0')} 00000 n \n`).join('')+`trailer\n<< /Size ${objects.length+1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  chunks.push(bytes(trailer));
  return new Blob(chunks,{type:'application/pdf'});
}
async function downloadPortrait(format) {
  const button=$(format==='docx'?'#portrait-docx-button':'#portrait-pdf-button');
  const previous=button.textContent;
  button.disabled=true; button.textContent='Готовим файл…';
  try {
    save();
    const model=portraitExportModel();
    const blob=format==='docx' ? await buildPortraitDocx(model) : buildPortraitPdf(model);
    downloadFile(blob,`gd-candidate-portrait-${new Date().toISOString().slice(0,10)}.${format}`);
    toast(`Портрет ${format.toUpperCase()} подготовлен к скачиванию`);
  } catch(error) { toast(error.message || 'Не удалось создать файл.'); }
  finally {button.disabled=false;button.textContent=previous;}
}
