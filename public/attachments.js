// Browser-only extraction. No file uploads until the user presses Send.
export const MAX_FILE=8*1024*1024;
export const MAX_TEXT=10000;
export const MAX_PAGES=12;
const jpgLimit=690000;
const safeName=file=>String(file.name||"Attachment").slice(0,150);
export function fileKind(file){
 const name=safeName(file).toLowerCase();
 if(file.size<=0)throw Error("The file is empty.");
 if(file.size>MAX_FILE)throw Error("Choose a file under 8 MB.");
 if(/\.(png|jpe?g|webp)$/.test(name)||["image/jpeg","image/png","image/webp"].includes(file.type))return "image";
 if(name.endsWith(".pdf"))return "pdf";
 if(name.endsWith(".docx"))return "docx";
 if(/\.(txt|md|csv)$/.test(name))return "text";
 throw Error("Supported files: PDF, DOCX, TXT, MD, CSV, JPG, PNG and WEBP.");
}
export function boundedText(text){
 const clean=String(text||"").replace(/\u0000/g,"").trim();
 if(!clean)throw Error("No readable text was found in the file.");
 return {text:clean.slice(0,MAX_TEXT),limited:clean.length>MAX_TEXT};
}
function jpeg(canvas,limit=jpgLimit){
 let value="";
 for(let q=.88;q>=.38;q-=.10){value=canvas.toDataURL("image/jpeg",q);if(value.length<=limit)return value}
 const shrink=document.createElement("canvas"),scale=Math.min(.8,Math.sqrt(limit/value.length)*.90);
 shrink.width=Math.max(1,Math.floor(canvas.width*scale));shrink.height=Math.max(1,Math.floor(canvas.height*scale));
 shrink.getContext("2d").drawImage(canvas,0,0,shrink.width,shrink.height);
 value=shrink.toDataURL("image/jpeg",.65);if(value.length>limit)throw Error("The image is too detailed. Crop or resize it and try again.");return value;
}
async function asJpeg(file,max=1600,limit=jpgLimit){
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>45_000_000)throw Error("The image is too large to process.");
  const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  return jpeg(canvas,limit);
 }finally{URL.revokeObjectURL(url)}
}
// Inspect zip metadata before passing the file to the DOCX reader. This bounds expansion and rejects malformed archives.
export function checkDocxZip(buffer){
 const v=new DataView(buffer);if(v.byteLength<22)throw Error("Invalid DOCX document.");
 let end=-1;for(let i=v.byteLength-22;i>=Math.max(0,v.byteLength-65557);i--){if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===v.byteLength){end=i;break}}
 if(end<0)throw Error("Invalid DOCX document.");
 const total=v.getUint16(end+10,true),dirSize=v.getUint32(end+12,true),dir=v.getUint32(end+16,true);
 if(!total||total>1800||dir+dirSize>end||v.getUint16(end+4,true)!==0||v.getUint16(end+6,true)!==0)throw Error("Unsupported or oversized DOCX archive.");
 let pos=dir,sum=0,found=false;
 for(let i=0;i<total;i++){
  if(pos+46>end||v.getUint32(pos,true)!==0x02014b50)throw Error("Invalid DOCX archive.");
  const flags=v.getUint16(pos+8,true),size=v.getUint32(pos+24,true),n=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true);
  if(flags&1||pos+46+n+extra+comment>end)throw Error("Encrypted or invalid DOCX archive.");
  sum+=size;if(sum>35*1024*1024)throw Error("The DOCX expands to too much data.");
  const filename=new TextDecoder().decode(new Uint8Array(buffer,pos+46,n));if(filename==="word/document.xml")found=true;
  pos+=46+n+extra+comment;
 }
 if(!found)throw Error("This is not a valid DOCX document.");
}
let mammothLoading;
async function getMammoth(){
 if(globalThis.mammoth)return globalThis.mammoth;
 if(!mammothLoading)mammothLoading=new Promise((resolve,reject)=>{
  const script=document.createElement("script");script.src="vendor/mammoth/mammoth.browser.min.js";script.onload=()=>globalThis.mammoth?resolve(globalThis.mammoth):reject(Error("Word file reader unavailable."));script.onerror=()=>{mammothLoading=null;reject(Error("Word file reader could not load."))};document.head.append(script);
 });
 return mammothLoading;
}
async function readPdf(file){
 const pdfjs=await import("./vendor/pdfjs/pdf.min.mjs");
 pdfjs.GlobalWorkerOptions.workerSrc=new URL("./vendor/pdfjs/pdf.worker.min.mjs",import.meta.url).href;
 const root=new URL("./vendor/pdfjs/",import.meta.url).href;
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:root+"cmaps/",cMapPacked:true,standardFontDataUrl:root+"standard_fonts/",wasmUrl:root+"wasm/",iccUrl:root+"iccs/",isEvalSupported:false,enableXfa:false,disableFontFace:false,maxImageSize:35_000_000});
 try{
  const doc=await task.promise;let accumulated="",read=0,blank=0;
  for(let i=1;i<=Math.min(doc.numPages,MAX_PAGES);i++){
   const page=await doc.getPage(i),content=await page.getTextContent();
   const text=content.items.map(item=>(item.str||"")+(item.hasEOL?"\n":" ")).join("").trim();read=i;
   if(text)accumulated+="[Page "+i+"]\n"+text+"\n\n";else blank++;
   if(accumulated.length>=MAX_TEXT)break;
  }
  if(accumulated.trim()){
   const b=boundedText(accumulated);
   return {kind:"text",name:safeName(file),text:b.text,detail:"PDF · "+read+" of "+doc.numPages+" pages"+(b.limited?" · text truncated":"")+(blank?" · scanned pages skipped":"")+(read<doc.numPages?" · partial document":"")};
  }
  // A scanned PDF has no embedded text. Analyze the first page visually instead of fabricating text.
  const page=await doc.getPage(1),v=page.getViewport({scale:1}),scale=Math.min(1600/Math.max(v.width,v.height),3);
  const viewport=page.getViewport({scale}),canvas=document.createElement("canvas");
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  await page.render({canvas,canvasContext:canvas.getContext("2d"),viewport}).promise;
  return {kind:"image",name:safeName(file),dataUrl:jpeg(canvas),detail:"Scanned PDF · page 1 of "+doc.numPages+" only"};
 }finally{await task.destroy()}
}
export async function readStudyAttachment(file){
 const kind=fileKind(file),name=safeName(file);
 if(kind==="image")return {kind:"image",name,dataUrl:await asJpeg(file),detail:"Image · visual analysis"};
 if(kind==="pdf")return readPdf(file);
 let raw;
 if(kind==="docx"){const arrayBuffer=await file.arrayBuffer();checkDocxZip(arrayBuffer);const reader=await getMammoth();raw=(await reader.extractRawText({arrayBuffer},{externalFileAccess:false})).value}
 else raw=await file.text();
 const b=boundedText(raw);
 return {kind:"text",name,text:b.text,detail:(kind==="docx"?"Word":"Text")+" · "+b.text.length.toLocaleString()+" characters"+(b.limited?" · truncated":"")};
}
export async function readProfilePhoto(file){
 if(fileKind(file)!=="image")throw Error("Choose a JPG, PNG or WebP photo.");
 return asJpeg(file,160,35000);
}
