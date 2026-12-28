import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
globalThis.STUDYNOVA_CONFIG={supabaseUrl:"https://mock.test",supabaseAnonKey:"fake"};
const data=await import("../public/data.js?history-tests");
const entries=new Map();
globalThis.localStorage={getItem:k=>entries.get(k)||null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
const session=(id)=>({access_token:id,refresh_token:"fake",expires_at:Math.floor(Date.now()/1000)+3600,user:{id}});
const chat={id:"mock-chat",title:"Python",messages:[{role:"user",content:"Explain Python."}],updated_at:new Date().toISOString()};
test("Chat history queries and updates use the signed-in owner's token",async t=>{
 const old=globalThis.fetch;t.after(()=>globalThis.fetch=old);
 data.storeSession(session("alice"));
 const calls=[];
 globalThis.fetch=async (url,opts)=>{
  calls.push({url,opts});
  return new Response(JSON.stringify([{...chat,user_id:"alice"}]));
 };
 assert.equal((await data.loadTutorChats("alice"))[0].title,"Python");
 await data.saveTutorChat(chat,"alice");
 await data.deleteTutorChat(chat.id,"alice");
 assert.equal(calls.length,3);
 assert.ok(calls.every(c=>c.opts.headers.Authorization==="Bearer alice"));
 assert.equal(JSON.parse(calls[1].opts.body).user_id,"alice");
 assert.match(calls[2].url,/id=eq.mock-chat/);
});
test("Account change prevents stale chat read, write, delete",async t=>{
 const old=globalThis.fetch;t.after(()=>globalThis.fetch=old);
 data.storeSession(session("bob"));
 globalThis.fetch=async()=>assert.fail("Must not call with stale account");
 await assert.rejects(data.loadTutorChats("alice"),/session changed/i);
 await assert.rejects(data.saveTutorChat(chat,"alice"),/session changed/i);
 await assert.rejects(data.deleteTutorChat(chat.id,"alice"),/session changed/i);
});
test("Tutor context stays within existing backend limits",()=>{
 const messages=Array.from({length:50},(_,i)=>({role:i%2?"user":"assistant",content:(i%2?"x":"\\").repeat(6500)}));
 const next=data.tutorContext(messages);
 assert.ok(next.length<=16);
 assert.ok(next.every(m=>m.content.length<=4000));
 assert.equal(next.at(-1).role,"user");
 assert.ok(JSON.stringify({messages:next}).length<=39000);
});
test("Rendered login and dashboard contain book graphics; copy code is escaped",()=>{
 const html={innerHTML:""};
 const context=vm.createContext({
  document:{querySelector:()=>html,addEventListener:()=>{}},window:{addEventListener:()=>{}},
  setInterval:()=>{}, isCloud:true, console
 });
 const source=fs.readFileSync(new URL("../public/app.js",import.meta.url),"utf8").replace(/^import[^\n]+\n/,"").replace(/initialize\(\);\s*$/,"");
 vm.runInContext(source,context);
 assert.match(vm.runInContext("bookScene()",context),/flying-open.*fly-note/);
 vm.runInContext("renderAuth()",context);
 assert.match(html.innerHTML,/auth-mobile-books/);
 assert.match(html.innerHTML,/book-scene/);
 assert.doesNotMatch(html.innerHTML,/class="orb-scene"/);
 const rendered=vm.runInContext("renderTutorMarkdown('\\x60\\x60\\x60python\\n<script>alert(1)</script>\\n\\x60\\x60\\x60')",context);
 assert.match(rendered,/Copy code/);
 assert.match(rendered,/&lt;script&gt;/);
 assert.doesNotMatch(rendered,/<script>/);
});
test("Tutor state saves and reopens conversations; new chat does not delete old messages",async()=>{
 const html={innerHTML:""};
 const stored=new Map();
 let i=0;
 const context=vm.createContext({
  document:{querySelector:()=>html,addEventListener:()=>{}},window:{addEventListener:()=>{}},
  setInterval:()=>{},setTimeout:()=>{},matchMedia:()=>({matches:true}),isCloud:true,console,
  getSession:()=>({access_token:"alice",user:{id:"alice"}}),uid:()=>"chat-"+ ++i,
  loadTutorChats:async()=>[...stored.values()],saveTutorChat:async c=>{const entry=JSON.parse(JSON.stringify(c));stored.set(entry.id,entry);return entry},
  deleteTutorChat:async id=>stored.delete(id),askTutor:async()=> "A **test** answer.",confirm:()=>true
 });
 const source=fs.readFileSync(new URL("../public/app.js",import.meta.url),"utf8").replace(/^import[^\n]+\n/,"").replace(/initialize\(\);\s*$/,"");
 vm.runInContext(source+"\nrender=()=>{};toast=()=>{};",context);
 await vm.runInContext("refreshTutorHistory()",context);
 await vm.runInContext("sendMessage('Question one')",context);
 assert.equal(stored.size,1);
 vm.runInContext("selectTutorChat(null)",context);
 await vm.runInContext("sendMessage('Question two')",context);
 assert.equal(stored.size,2);
 vm.runInContext("selectTutorChat('chat-1')",context);
 assert.equal(vm.runInContext("messages[0].content",context),"Question one");
 vm.runInContext("resetTutorHistory()",context);
 await vm.runInContext("refreshTutorHistory()",context);
 assert.equal(vm.runInContext("tutorChats.length",context),2);
 await vm.runInContext("handleTutorAction('delete-tutor-chat',{},'chat-1')",context);
 assert.equal(stored.size,1);
});
