import http from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {onRequestPost,onRequestGet} from "./functions/api/chat.js";
const publicDir=resolve("public");
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".wasm":"application/wasm",".svg":"image/svg+xml",".ttf":"font/ttf",".json":"application/json"};
const server=http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,"http://localhost");
    if(url.pathname==="/api/chat"){
      const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>1100000){res.writeHead(413);res.end("Too large");return}chunks.push(chunk)}
      const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Buffer.concat(chunks)}:{})});
      const response=await (req.method==="POST"?onRequestPost:onRequestGet)({request,env:process.env});
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
    }
    const file=resolve(publicDir,"."+decodeURIComponent(url.pathname==="/"?"/index.html":url.pathname));
    if(!file.startsWith(publicDir+sep)){res.writeHead(403);res.end("Forbidden");return;}
    const content=await readFile(file);res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream","Cache-Control":"no-cache"});res.end(content);
  }catch{res.writeHead(404,{"Content-Type":"text/plain"});res.end("Not found")}
});
const arg=(name)=>{const i=process.argv.indexOf(name);return i<0?undefined:process.argv[i+1]};
const port=Number(arg("--port")||process.env.PORT||5173);const host=arg("--host")||"localhost";
server.listen(port,host,()=>console.log("Local: http://"+host+":"+port));
