// StudyNova local document generation. No network upload, API keys or external storage.
import {zipSync,strToU8} from "./vendor/study-export/fflate-browser.mjs";
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL="http://schemas.openxmlformats.org/package/2006/relationships";
const RELDOC="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const TYPES="http://schemas.openxmlformats.org/package/2006/content-types";
const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const S="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const safeXML=value=>String(value??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const plain=s=>String(s||"").replace(/!\[([^\]]*)\]\([^)]*\)/g,"$1").replace(/\[([^\]]+)\]\(([^)]*)\)/g,"$1 ($2)").replace(/\*\*([^*]+)\*\*|__([^_]+)__/g,(_,a,b)=>a||b).replace(/(?<!\w)\*([^*]+)\*(?!\w)/g,"$1").replace(/`([^`]+)`/g,"$1").replace(/~~([^~]+)~~/g,"$1").trim();
function splitCells(line){
 let text=line.trim().replace(/^\|/,"").replace(/\|$/,"");
 return text.split(/(?<!\\)\|/).map(c=>plain(c.replace(/\\\|/g,"|").trim()));
}
export function parseStudyContent(input){
 const lines=String(input||"").replace(/\r\n?/g,"\n").split("\n"),blocks=[];
 let paragraph=[];
 const flush=()=>{if(paragraph.length){blocks.push({type:"p",text:plain(paragraph.join(" "))});paragraph=[]}};
 for(let i=0;i<lines.length;i++){
  const raw=lines[i],line=raw.trim();
  if(/^(```|~~~)/.test(line)){flush();let code=[];while(++i<lines.length&&!/^(```|~~~)/.test(lines[i].trim()))code.push(lines[i]);blocks.push({type:"code",text:code.join("\n")});continue}
  if(line.includes("|")&&i+1<lines.length&&/^\s*\|?\s*:?-{2,}/.test(lines[i+1])&&splitCells(lines[i+1]).every(x=>/^:?-{2,}:?$/.test(x))){flush();let header=splitCells(raw),rows=[header];i+=2;
   while(i<lines.length&&lines[i].trim()&&lines[i].includes("|")){let row=splitCells(lines[i]);if(row.length!==header.length)break;rows.push(row);i++}
   i--;blocks.push({type:"table",rows});continue
  }
  const heading=line.match(/^(#{1,6})\s+(.*)$/);
  if(heading){flush();blocks.push({type:"heading",level:heading[1].length,text:plain(heading[2])});continue}
  if(/^[-*_]{3,}\s*$/.test(line)){flush();continue}
  const bullet=line.match(/^([-+*]|\d+[.)])\s+(.*)$/);
  if(bullet){flush();blocks.push({type:"list",text:(/\d/.test(bullet[1])?bullet[1]:"•")+" "+plain(bullet[2])});continue}
  if(!line){flush();continue}
  paragraph.push(line.replace(/^>\s?/,""));
 }
 flush();return blocks.filter(b=>b.type==="table"||b.text);
}
const titleFrom=blocks=>{const first=blocks.find(b=>b.type==="heading")||blocks.find(b=>b.type==="p");return (first?.text||"StudyNova study material").slice(0,100)};
const fileName=(title,ext)=>{const name=title.normalize("NFKD").replace(/[^\p{L}\p{N} _-]/gu,"").trim().replace(/\s+/g,"-").slice(0,65).replace(/^[-_.]+|[-_.]+$/g,"");return (name&& !/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)?name:"StudyNova-study-material")+"."+ext};
const relationships=items=>XML+'<Relationships xmlns="'+REL+'">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+type+'" Target="'+target+'"/>').join("")+'</Relationships>';
const contentTypes=items=>XML+'<Types xmlns="'+TYPES+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+items.map(([part,type])=>'<Override PartName="'+part+'" ContentType="'+type+'"/>').join("")+'</Types>';
function archive(parts,type){return new Blob([zipSync(Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,strToU8(v)])),{level:4})],{type})}
function wordRun(text,style="",color="182D55",size=22,bold=false){
 const props='<w:rPr><w:rFonts w:ascii="'+(style==="code"?"Consolas":"Calibri")+'" w:hAnsi="'+(style==="code"?"Consolas":"Calibri")+'" w:cs="Arial"/><w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/>'+(bold?'<w:b/><w:bCs/>':'')+'</w:rPr>';
 return String(text).split("\n").map(line=>'<w:r>'+props+'<w:t xml:space="preserve">'+safeXML(line)+'</w:t></w:r>').join("<w:r><w:br/></w:r>");
}
function wordPara(text,type="p",level=1){
 const h=type==="heading",code=type==="code",list=type==="list",bidi=/[\u0600-\u08ff]/.test(text);
 return '<w:p><w:pPr><w:spacing w:before="'+(h?210:0)+'" w:after="'+(h?100:code?70:120)+'" w:line="280" w:lineRule="auto"/>'+(h?'<w:keepNext/><w:outlineLvl w:val="'+Math.min(level-1,8)+'"/>':"")+(code?'<w:shd w:val="clear" w:color="auto" w:fill="EFF5F8"/>':"")+(list?'<w:ind w:left="260" w:hanging="0"/>':"")+(bidi?'<w:bidi/><w:jc w:val="right"/>':"")+'</w:pPr>'+wordRun(text,code?"code":"",h?"304B8E":"182D55",h?(level===1?36:level===2?29:25):code?19:22,h)+'</w:p>';
}
function wordTable(rows){
 const n=rows[0].length,w=Math.max(200,Math.floor(9360/n));
 return '<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+["top","left","bottom","right","insideH","insideV"].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="CEDDE6"/>').join("")+'</w:tblBorders><w:tblCellMar><w:top w:w="85" w:type="dxa"/><w:bottom w:w="85" w:type="dxa"/><w:left w:w="115" w:type="dxa"/><w:right w:w="115" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+rows[0].map(()=>'<w:gridCol w:w="'+w+'"/>').join("")+'</w:tblGrid>'+rows.map((row,i)=>'<w:tr>'+(i===0?'<w:trPr><w:tblHeader/></w:trPr>':"")+row.map(c=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="'+(i===0?"304B8E":i%2?"F2F8FA":"FFFFFF")+'"/></w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>'+wordRun(c,"",i===0?"FFFFFF":"182D55",20,i===0)+'</w:p></w:tc>').join("")+'</w:tr>').join("")+'</w:tbl>';
}
export function createWord(blocks){
 const content=blocks.map(b=>b.type==="table"?wordTable(b.rows):wordPara(b.text,b.type,b.level)).join("");
 const doc=XML+'<w:document xmlns:w="'+W+'"><w:body>'+content+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1260" w:right="1260" w:bottom="1260" w:left="1260" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
 return archive({"[Content_Types].xml":contentTypes([["/word/document.xml","application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"]]),"_rels/.rels":relationships([["rId1",RELDOC+"/officeDocument","word/document.xml"]]),"word/document.xml":doc},"application/vnd.openxmlformats-officedocument.wordprocessingml.document");
}
const colName=n=>{let s="";for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
const excelStyles=XML+'<styleSheet xmlns="'+S+'"><fonts count="2"><font><sz val="11"/><color rgb="FF182D55"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF304B8E"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF5F8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
function buildSheet(rows){
 const cols=Math.max(...rows.map(r=>r.length),1),widths=Array.from({length:cols},(_,i)=>Math.min(65,Math.max(12,...rows.map(r=>Math.min(63,Array.from(String(r[i]??"")).length)+3))));
 const cells=rows.map((row,r)=>{
  const style=r===0?1:r%2?2:0,ref=r+1;const height=Math.min(120,Math.max(25,...row.map((v,c)=>Math.ceil(String(v??"").length/Math.max(10,widths[c]-3))*16+7)));
  return '<row r="'+ref+'" ht="'+height+'" customHeight="1">'+row.map((v,c)=>{
   const value=String(v??"").slice(0,32767),a=colName(c)+ref;
   // Never turn untrusted AI text into an Excel formula. Numeric data only when unambiguous.
   const numeric=r>0&&/^-?(?:0|[1-9]\d{0,13})(?:\.\d{1,10})?$/.test(value)&&Number.isFinite(Number(value));
   return numeric?'<c r="'+a+'" s="'+style+'"><v>'+Number(value)+'</v></c>':'<c r="'+a+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+safeXML(value)+'</t></is></c>';
  }).join("")+'</row>';
 }).join("");
 return XML+'<worksheet xmlns="'+S+'"><dimension ref="A1:'+colName(cols-1)+rows.length+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="22"/><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+cells+'</sheetData></worksheet>';
}
export function createWorkbook(blocks){
 const tables=blocks.filter(b=>b.type==="table");
 const notes=blocks.filter(b=>b.type!=="table").map(b=>[b.type==="heading"?"Heading":b.type==="code"?"Code":b.type==="list"?"Item":"Note",b.text]);
 const sheets=tables.map((b,i)=>({name:tables.length===1?"Study data":"Table "+(i+1),rows:b.rows}));
 if(notes.length||!sheets.length)sheets.push({name:"Study notes",rows:[["Section","Content"],...notes]});
 const parts={"_rels/.rels":relationships([["rId1",RELDOC+"/officeDocument","xl/workbook.xml"]]),"xl/styles.xml":excelStyles};
 parts["[Content_Types].xml"]=contentTypes([["/xl/workbook.xml","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"],["/xl/styles.xml","application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"],...sheets.map((_,i)=>["/xl/worksheets/sheet"+(i+1)+".xml","application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"])]);
 parts["xl/workbook.xml"]=XML+'<workbook xmlns="'+S+'" xmlns:r="'+RELDOC+'"><bookViews><workbookView/></bookViews><sheets>'+sheets.map((sheet,i)=>'<sheet name="'+safeXML(sheet.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>';
 parts["xl/_rels/workbook.xml.rels"]=relationships([...sheets.map((_,i)=>["rId"+(i+1),RELDOC+"/worksheet","worksheets/sheet"+(i+1)+".xml"]),["rId"+(sheets.length+1),RELDOC+"/styles","styles.xml"]]);
 sheets.forEach((sheet,i)=>parts["xl/worksheets/sheet"+(i+1)+".xml"]=buildSheet(sheet.rows));
 return archive(parts,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}
let pdfProvider,fontBytes;
async function loadPdf(){
 if(!pdfProvider)pdfProvider=new Promise((resolve,reject)=>{if(window.jspdf?.jsPDF){resolve(window.jspdf.jsPDF);return}const script=document.createElement("script");script.src=new URL("./vendor/study-export/jspdf.umd.min.js",import.meta.url).href;script.onload=()=>window.jspdf?.jsPDF?resolve(window.jspdf.jsPDF):reject(Error("PDF engine did not load."));script.onerror=()=>reject(Error("PDF engine could not load."));document.head.append(script)}).catch(e=>{pdfProvider=null;throw e});
 return pdfProvider;
}
async function pdfFonts(){
 if(!fontBytes)fontBytes=Promise.all(["DejaVuSans.ttf","DejaVuSans-Bold.ttf"].map(async n=>{const response=await fetch(new URL("./vendor/study-export/"+n,import.meta.url));if(!response.ok)throw Error("PDF font unavailable.");const bytes=new Uint8Array(await response.arrayBuffer());let text="";for(let i=0;i<bytes.length;i+=0x8000)text+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(text)})).catch(e=>{fontBytes=null;throw e});return fontBytes;
}
async function createPdf(blocks){
 const [JsPDF,fonts]=await Promise.all([loadPdf(),pdfFonts()]);
 const pdf=new JsPDF({unit:"mm",format:"a4",compress:true,putOnlyUsedFonts:true});
 ["normal","bold"].forEach((v,i)=>{const n=i?"DejaVuSans-Bold.ttf":"DejaVuSans.ttf";pdf.addFileToVFS(n,fonts[i]);pdf.addFont(n,"StudySans",v)});
 const navy=[48,75,142],ink=[24,45,85],teal=[70,136,189],margin=18,maxY=276,usable=174;
 let y=25;
 function header(){pdf.setFillColor(...navy);pdf.rect(0,0,210,5,"F");pdf.setFont("StudySans","bold");pdf.setFontSize(9);pdf.setTextColor(...navy);pdf.text("StudyNova",margin,15);pdf.setDrawColor(201,219,229);pdf.line(margin,18,192,18);y=25}
 function newPage(){pdf.addPage();header()}
 function check(h){if(y+h>maxY)newPage()}
 function textBlock(text,size=10,bold=false,color=ink,indent=0,pad=3,code=false){
  pdf.setFont("StudySans",bold?"bold":"normal");pdf.setFontSize(size);pdf.setTextColor(...color);
  const lh=size*.46;
  let lines=[];
  for(const segment of String(text).split("\n"))lines.push(...pdf.splitTextToSize(segment||" ",usable-indent-(code?5:0)));
  for(const line of lines){check(lh+2);pdf.setFont("StudySans",bold?"bold":"normal");pdf.setFontSize(size);pdf.setTextColor(...color);if(code){pdf.setFillColor(235,243,247);pdf.rect(margin+indent-1,y-lh+1,usable-indent+1,lh+1,"F")}pdf.text(line,margin+indent,y);y+=lh}
  y+=pad;
 }
 function table(rows){
  if(rows[0].length>7){for(const row of rows)textBlock(row.join("  |  "),9,false,ink,0,2);return}
  const cols=rows[0].length,w=usable/cols;const drawRow=(row,idx)=>{
   pdf.setFont("StudySans",idx===0?"bold":"normal");pdf.setFontSize(8.6);
   const lines=row.map(cell=>pdf.splitTextToSize(String(cell||""),w-5));
   let count=Math.max(...lines.map(x=>x.length),1),offset=0;
   while(offset<count){if(y+8>maxY)newPage();const take=Math.min(count-offset,Math.max(1,Math.floor((maxY-y-5)/4.2))),h=take*4.2+5;
    pdf.setFillColor(...(idx===0?navy:idx%2?[240,247,249]:[255,255,255]));pdf.setDrawColor(213,226,235);pdf.setLineWidth(.16);
    pdf.setFont("StudySans",idx===0?"bold":"normal");pdf.setFontSize(8.6);pdf.setTextColor(...(idx===0?[255,255,255]:ink));
    for(let c=0;c<cols;c++)pdf.rect(margin+c*w,y,w,h,"FD");
    for(let c=0;c<cols;c++){for(let r=0;r<take;r++){const line=lines[c][offset+r];if(line!==undefined)pdf.text(line,margin+c*w+2.5,y+4.4+r*4.2)}}
    y+=h;offset+=take;if(offset<count)newPage();
   }
  };
  check(20);rows.forEach((r,i)=>drawRow(r,i));y+=4;
 }
 header();
 for(const b of blocks){
  if(b.type==="table"){table(b.rows);continue}
  if(b.type==="heading"){check(14);y+=2;textBlock(b.text,b.level===1?17:b.level===2?14:12,true,navy,0,3)}
  else if(b.type==="code")textBlock(b.text,8.9,false,ink,2,4,true);
  else textBlock(b.text,10.2,false,ink,b.type==="list"?3:0,3);
 }
 const n=pdf.getNumberOfPages();for(let i=1;i<=n;i++){pdf.setPage(i);pdf.setFont("StudySans","normal");pdf.setFontSize(8);pdf.setTextColor(...teal);pdf.setDrawColor(201,219,229);pdf.line(margin,284,192,284);pdf.text("StudyNova • AI-assisted material",margin,289);pdf.text(i+" / "+n,192,289,{align:"right"})}
 return pdf.output("blob");
}
export async function createStudyFile(format,content){
 if(!["pdf","docx","xlsx"].includes(format))throw Error("Choose PDF, Word or Excel.");
 const blocks=parseStudyContent(String(content||"").slice(0,80000));if(!blocks.length)throw Error("There is no answer to export.");
 const blob=format==="pdf"?await createPdf(blocks):format==="docx"?createWord(blocks):createWorkbook(blocks);
 return {name:fileName(titleFrom(blocks),format),blob};
}
