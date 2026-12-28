import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
function setup(){
 const html={innerHTML:""};const ctx=vm.createContext({document:{querySelector:()=>html,addEventListener:()=>{}},window:{addEventListener:()=>{}},setInterval:()=>{},isCloud:true,console,getSession:()=>({user:{id:"test",email:"test@example.com"}}),today:(i=0)=>{const d=new Date("2026-12-29T12:00:00Z");d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10)}});
 vm.runInContext(fs.readFileSync(new URL("../public/app.js",import.meta.url),"utf8").replace(/^import[^\n]+\n/,"").replace(/initialize\(\);\s*$/,""),ctx);return ctx
}
test("Normal answers have no save-answer menu, requested exports remain",()=>{
 const c=setup();assert.equal(vm.runInContext('answerFileActions({role:"assistant",content:"Hi"},0)',c),"");
 assert.match(vm.runInContext('answerFileActions({role:"assistant",fileFormat:"pdf"},0)',c),/Download PDF document/);
 vm.runInContext('messages=[{role:"user",content:"Hi"},{role:"assistant",content:"Hello"}]',c);
 assert.doesNotMatch(vm.runInContext("tutor()",c),/Save answer|answer-actions/);
});
test("Attachment-only messages have a neutral local prompt and no retry button",()=>{
 const c=setup();vm.runInContext('messages=[{role:"user",content:"",attachment:{kind:"text",name:"notes.txt",detail:"Plain text",text:"study material"}}]',c);
 const output=vm.runInContext("tutor()",c);
 assert.match(output,/Attachment added\. What would you like to do/);
 assert.doesNotMatch(output,/Retry answer|Please analyze this attachment/);
});
test("AI drafts parse complete JSON, reject incomplete data, and keep deadlines explicit",()=>{
 const c=setup(),evalIn=(code)=>vm.runInContext(code,c);
 assert.equal(evalIn('parseSmartReply("note",JSON.stringify({title:"Topic",body:"Content"})).subject'),"General");
 assert.throws(()=>evalIn('parseSmartReply("note", "{incomplete")'),/incomplete draft/);
 assert.throws(()=>evalIn('parseSmartReply("note", "{}")'),/complete notes/);
 assert.equal(evalIn('parseSmartReply("task", JSON.stringify({title:"Task",due:"2026-02-30"})).due'),"");
 assert.equal(evalIn('parseSmartReply("task", JSON.stringify({title:"Task",due:"2026-12-30",priority:"Unknown",checklist:["Read","Read"]})).checklist.length'),1);
 assert.equal(evalIn('parseSmartReply("task", JSON.stringify({title:"Task",due:"2026-12-30"})).due'),"2026-12-30");
});
test("Flashcards remove empty and duplicate cards; count stays bounded",()=>{
 const c=setup(),evalIn=(code)=>vm.runInContext(code,c);
 assert.equal(evalIn('parseSmartReply("card",JSON.stringify({cards:[{question:"A",answer:"B"},{question:"a",answer:"C"},{question:"",answer:"D"}]}),5).length'),1);
 assert.throws(()=>evalIn('parseSmartReply("card", JSON.stringify({cards:[]}))'),/usable flashcards/);
});
test("Focus totals use today and rolling 7 days; review filters mastered",()=>{
 const c=setup();assert.equal(vm.runInContext('focusTotals([{payload:{date:today(),minutes:25}},{payload:{date:today(-6),minutes:5}},{payload:{date:today(-7),minutes:80}}]).week',c),30);
 vm.runInContext('rows=[{kind:"card",id:"1",payload:{known:true}},{kind:"card",id:"2",payload:{known:false}}];flashReview=true',c);
 assert.equal(vm.runInContext('flashDeck()[0].id',c),"2");
});
test("Settings omit obsolete cards, keep privacy, security and optional backup",()=>{
 const c=setup(),html=vm.runInContext("settings()",c);
 assert.doesNotMatch(html,/Ocean theme|Study data/);
 assert.match(html,/Security & sign-in/);assert.match(html,/Download account backup/);
 assert.match(html,/settings-stack/);
 assert.match(vm.runInContext("bookScene()+oceanMotion()",c),/ocean-motion/);
});
