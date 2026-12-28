import test from "node:test";
import assert from "node:assert/strict";
import {computeStats,demoReply,demoSeed,today} from "../public/data.js";
import {onRequestPost,onRequestGet} from "../functions/api/chat.js";
test("seed has all record types and unique IDs",()=>{
  const rows=demoSeed();assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.deepEqual(new Set(rows.map(r=>r.kind)),new Set(["task","note","card","focus"]));
});
test("dashboard computes completion and today's focus",()=>{
  const rows=[{kind:"task",payload:{done:true}},{kind:"task",payload:{done:false}},{kind:"note",payload:{}},{kind:"card",payload:{}},{kind:"focus",payload:{date:today(),minutes:25}},{kind:"focus",payload:{date:today(-1),minutes:25}}];
  assert.deepEqual(computeStats(rows),{total:2,completed:1,pending:1,progress:50,notes:1,cards:1,focusMinutes:25});
});
test("demo clearly identifies prewritten guidance",()=>assert.match(demoReply("Make a study plan"),/Demo study plan/));
const env={SUPABASE_URL:"https://example.supabase.co",SUPABASE_ANON_KEY:"public-test",OPENROUTER_API_KEY:"private-test",OPENROUTER_MODEL:"openrouter/free"};
const make=(body,auth="Bearer test")=>new Request("https://example.test/api/chat",{method:"POST",headers:{"Content-Type":"application/json",...(auth?{Authorization:auth}:{})},body:JSON.stringify(body)});
test("unconfigured service fails explicitly",async()=>assert.equal((await onRequestPost({request:make({}),env:{}})).status,503));
test("chat requires a bearer token",async()=>assert.equal((await onRequestPost({request:make({},""),env})).status,401));
test("GET is rejected",()=>assert.equal(onRequestGet().status,405));
test("AI endpoint validates user and forwards valid chat with server-held key",async t=>{
  const old=globalThis.fetch;t.after(()=>globalThis.fetch=old);let calls=[];
  globalThis.fetch=async(url,opts)=>{calls.push({url,opts});return new Response(JSON.stringify(calls.length===1?{id:"user-test"}:{choices:[{message:{content:"Test tutor response"}}]}),{status:200})};
  const res=await onRequestPost({request:make({messages:[{role:"user",content:"Explain a stack."}]}),env});
  assert.equal(res.status,200);assert.deepEqual(await res.json(),{reply:"Test tutor response"});assert.equal(calls.length,2);
  assert.equal(calls[1].opts.headers.Authorization,"Bearer private-test");
  const body=JSON.parse(calls[1].opts.body);assert.equal(body.model,"openrouter/free");assert.equal(body.messages[0].role,"system");
});
test("invalid roles are rejected before calling OpenRouter",async t=>{
  const old=globalThis.fetch;t.after(()=>globalThis.fetch=old);let count=0;
  globalThis.fetch=async()=>{count++;return new Response("{}",{status:200})};
  const res=await onRequestPost({request:make({messages:[{role:"system",content:"bad"}]}),env});
  assert.equal(res.status,400);assert.equal(count,1);
});
test("invalid Supabase session is rejected",async t=>{
  const old=globalThis.fetch;t.after(()=>globalThis.fetch=old);globalThis.fetch=async()=>new Response("{}",{status:401});
  const res=await onRequestPost({request:make({messages:[{role:"user",content:"test"}]}),env});assert.equal(res.status,401);
});
