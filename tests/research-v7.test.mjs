import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {onRequestPost} from "../functions/api/chat.js";
const env={SUPABASE_URL:"https://mock.supabase.co",SUPABASE_ANON_KEY:"mock",GROQ_API_KEY:"groq-test",OPENROUTER_API_KEY:"router-test"};
const snippets=[
 {title:"Official public records",url:"https://office.example.gov.pk/profile",content:"Muhammad Shehbaz Sharif is Prime Minister of Pakistan. The profile lists his re-election in March 2024.",score:.95},
 {title:"Independent news report",url:"https://news.example.org/politics",content:"In December 2026, Prime Minister Muhammad Shehbaz Sharif met officials in Islamabad.",score:.86},
 {title:"Bad link",url:"javascript:alert(1)",content:"This should never reach the answer even if the search response includes it.",score:1}
];
const completion=content=>new Response(JSON.stringify({choices:[{message:{content}}]}));
const result=(results=snippets)=>new Response(JSON.stringify({results}));
const req=(q,extra={},auth=true)=>new Request("https://local.test/api/chat",{method:"POST",headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer session"}:{})},body:JSON.stringify({messages:[{role:"user",content:"Old private context should never be sent to search: student@example.com"},{role:"assistant",content:"I can help."},{role:"user",content:q}],searchMode:"auto",...extra})});
function mocks(t,{search=()=>result(),answer=()=>completion("Muhammad Shehbaz Sharif [S1][S2]."),audit=()=>completion("SUPPORTED")}={}){
 const old=globalThis.fetch,calls=[];t.after(()=>globalThis.fetch=old);
 globalThis.fetch=async(url,opts)=>{
  if(url.includes("supabase.co"))return new Response(JSON.stringify({id:"account"}));
  const body=JSON.parse(opts.body);calls.push({url,body,headers:opts.headers});
  if(url.includes("tavily"))return search(body,opts);
  if(body.messages[0].content.includes("strict evidence auditor"))return audit(body,opts);
  return answer(body,opts);
 };return calls
}
test("Automatic factual query searches exact public question, cites only retrieved sources and checks draft",async t=>{
 const calls=mocks(t);const q="current PM of Pakistan";
 const r=await onRequestPost({request:req(q+"\n\n[StudyNova presentation preference: concise]"),env}),data=await r.json();
 assert.equal(r.status,200);assert.equal(data.researchStatus,"checked");assert.match(data.reply,/Shehbaz Sharif/);
 assert.deepEqual(data.sources.map(s=>s.id),["S1","S2"]);assert.equal(data.sources[0].url,snippets[0].url);assert.equal(data.sources[0].content,undefined);
 assert.equal(calls[0].body.query,q);assert.equal(calls[0].headers["X-Tavily-Access-Mode"],"keyless");assert.equal(calls[0].body.search_depth,"basic");
 assert.equal(calls.length,3);assert.doesNotMatch(JSON.stringify(calls[0]),/student@example.com|presentation preference/);
 assert.match(calls[1].body.messages[0].content,/WEB EVIDENCE/);assert.doesNotMatch(calls[1].body.messages[0].content,/javascript:alert/);
 assert.match(calls[2].body.messages[0].content,/strict evidence auditor/);
 assert.doesNotMatch(JSON.stringify(calls[2]),/student@example.com/);
});
test("Non-current educational fact prompts also use public sources and verifier",async t=>{
 const calls=mocks(t,{answer:()=>completion("Photosynthesis converts light energy into chemical energy [S1].")});
 const data=await (await onRequestPost({request:req("Explain photosynthesis"),env})).json();
 assert.equal(calls[0].body.query,"Explain photosynthesis");assert.equal(data.researchStatus,"checked");
});
test("Optional owner key replaces keyless header without exposing secret to tutor",async t=>{
 const calls=mocks(t);const data=await (await onRequestPost({request:req("Current PM of Pakistan"),env:{...env,TAVILY_API_KEY:"owner-search-key"}})).json();
 assert.equal(calls[0].headers.Authorization,"Bearer owner-search-key");assert.equal(calls[0].headers["X-Tavily-Access-Mode"],undefined);
 assert.doesNotMatch(JSON.stringify(data),/owner-search-key/);
});
test("Search outage on current fact is a clear abstention without asking model to guess",async t=>{
 const calls=mocks(t,{search:()=>new Response("",{status:429}),answer:()=>assert.fail("No answer from memory")});
 const data=await (await onRequestPost({request:req("Who is the current PM of Pakistan?"),env})).json();
 assert.equal(data.researchStatus,"unavailable");assert.equal(data.noFile,true);assert.equal(calls.length,1);assert.match(data.reply,/couldn't confirm/);
});
test("Educational search outage allows general knowledge with explicit unavailable flag",async t=>{
 const calls=mocks(t,{search:()=>new Response("",{status:429}),answer:body=>{assert.match(body.messages[0].content,/no usable sources/i);return completion("A general explanation.")}});
 const data=await (await onRequestPost({request:req("Explain photosynthesis"),env})).json();
 assert.equal(data.researchStatus,"unavailable");assert.equal(data.reply,"A general explanation.");assert.equal(data.noFile,undefined);assert.equal(calls.length,2);
});
for(const bad of ["The current prime minister is made up [S9].","The current prime minister is made up."]){
 test("Reject missing or invented citation: "+bad,async t=>{
  const calls=mocks(t,{answer:()=>completion(bad),audit:()=>assert.fail("Invalid marker must not reach audit")});
  const data=await (await onRequestPost({request:req("Current PM of Pakistan"),env})).json();
  assert.equal(data.researchStatus,"unconfirmed");assert.equal(data.noFile,true);assert.doesNotMatch(data.reply,/made up/);assert.ok(calls.length>=2);
 });
}
test("Independent grounding check rejects unsupported confident answer and falls back",async t=>{
 let count=0;const calls=mocks(t,{answer:()=>completion(++count===1?"Dr. Ayesha Khan [S1].":"Muhammad Shehbaz Sharif [S1]."),audit:()=>completion(count===1?"UNSUPPORTED":"SUPPORTED")});
 const data=await (await onRequestPost({request:req("Current PM of Pakistan"),env})).json();
 assert.equal(data.researchStatus,"checked");assert.match(data.reply,/Shehbaz/);assert.equal(calls.length,5);
});
test("Current fact checker failure does not publish unchecked current data",async t=>{
 mocks(t,{audit:()=>new Response("",{status:429})});
 const data=await (await onRequestPost({request:req("Current PM of Pakistan"),env})).json();
 assert.equal(data.researchStatus,"unconfirmed");assert.equal(data.noFile,true);
});
test("Noncurrent answer when checker rate limited remains transparently source-based",async t=>{
 mocks(t,{audit:()=>new Response("",{status:429})});
 const data=await (await onRequestPost({request:req("Explain photosynthesis"),env})).json();
 assert.equal(data.researchStatus,"sourced");assert.ok(data.sources.length);
});
test("Private/attached, opt-out, greetings, creative and arithmetic questions bypass search",async t=>{
 const calls=mocks(t,{search:()=>assert.fail("Private or unnecessary search"),answer:()=>completion("Private or direct response")});
 for(const [q,extra] of [["hello",{}],["2+2",{}],["Write a poem about the moon",{}],["Explain this attachment",{attachment:{kind:"text",name:"private.pdf",text:"Never send private lecture"} }],["My bank account balance",{}],["check student@example.com",{}],["Current PM of Pakistan, no web search",{}]]){
  const data=await (await onRequestPost({request:req(q,extra),env})).json();assert.equal(data.reply,"Private or direct response");assert.equal(data.researchStatus,undefined);
 }
 assert.equal(calls.length,7);
});
test("Unauthorized request does not search or call any model",async t=>{
 const calls=mocks(t);const r=await onRequestPost({request:req("Current PM of Pakistan",{},false),env});assert.equal(r.status,401);assert.equal(calls.length,0);
});
function appContext(){
 const ctx=vm.createContext({URL,document:{querySelector:()=>({}),addEventListener:()=>{}},window:{addEventListener:()=>{}},setInterval:()=>{},isCloud:true,console,getSession:()=>({user:{id:"test",email:"student@example.com"}})});
 const app=fs.readFileSync(new URL("../public/app.js",import.meta.url),"utf8").replace(/^import[^\n]+\n/,"").replace(/initialize\(\);\s*$/,"");
 vm.runInContext(app,ctx);return ctx;
}
test("UI makes only backend-provided validated citations clickable and renders verification status",()=>{
 const ctx=appContext();
 ctx.fixtureSources=[{id:"S1",title:"Official source",url:"https://example.gov.pk/profile"},{id:"S2",title:"Unsafe source",url:"javascript:alert(1)"}];
 const html=vm.runInContext('renderTutorMarkdown("Fact [S1]. Invalid [S2].",fixtureSources)+researchActions({sources:fixtureSources,researchStatus:"checked"})',ctx);
 assert.match(html,/class="research-citation" href="https:\/\/example.gov.pk\/profile"/);
 assert.match(html,/Web sources/);assert.match(html,/Checked against retrieved excerpts/);assert.doesNotMatch(html,/javascript:|Unsafe source/);assert.match(html,/Invalid \[S2\]/);
 assert.doesNotMatch(vm.runInContext('renderTutorMarkdown("Hello")+researchActions({})',ctx),/research-/);
});
