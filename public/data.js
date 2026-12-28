export const config = globalThis.STUDYNOVA_CONFIG || {};
export const isCloud = Boolean(config.supabaseUrl && config.supabaseAnonKey);
const base = String(config.supabaseUrl || "").replace(/\/$/, "");
const sessionKey = "studynova-session-v1";
const demoKey = "studynova-demo-v1";
export const uid = () => globalThis.crypto.randomUUID();
export function today(offset = 0) {
  const d = new Date(); d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}
export function demoSeed() {
  const mk = (kind, payload) => ({id: uid(), kind, payload, created_at: new Date().toISOString()});
  return [
    mk("task",{title:"Review data structures",subject:"Computer Science",due:today(0),priority:"High",done:false}),
    mk("task",{title:"Finish calculus problem set",subject:"Mathematics",due:today(1),priority:"Medium",done:false}),
    mk("task",{title:"Read Chapter 4",subject:"English",due:today(3),priority:"Low",done:false}),
    mk("task",{title:"Prepare weekly study plan",subject:"General",due:today(-1),priority:"Medium",done:true}),
    mk("note",{title:"Operating systems essentials",subject:"Computer Science",body:"Processes, threads and scheduling.\nA process has its own memory; threads share memory within a process."}),
    mk("note",{title:"Calculus quick reference",subject:"Mathematics",body:"Derivative of xⁿ = nxⁿ⁻¹.\nPractice product rule and chain rule."}),
    mk("card",{question:"What is a stack?",answer:"A last-in, first-out (LIFO) data structure.",subject:"Computer Science",known:false}),
    mk("card",{question:"What is the derivative of x²?",answer:"2x",subject:"Mathematics",known:false}),
    mk("focus",{minutes:25,date:today()})
  ];
}
export function computeStats(rows) {
  const tasks = rows.filter(r=>r.kind==="task"), completed = tasks.filter(r=>r.payload.done).length;
  const focusMinutes = rows.filter(r=>r.kind==="focus" && r.payload.date===today()).reduce((n,r)=>n+Number(r.payload.minutes||0),0);
  return {total:tasks.length, completed, pending:tasks.length-completed, progress:tasks.length?Math.round(completed/tasks.length*100):0, notes:rows.filter(r=>r.kind==="note").length, cards:rows.filter(r=>r.kind==="card").length, focusMinutes};
}
function readJson(storage,key,fallback) {try{return JSON.parse(storage.getItem(key))??fallback}catch{return fallback}}
export function getDemoRows(){let rows=readJson(localStorage,demoKey,null);if(!Array.isArray(rows)){rows=demoSeed();localStorage.setItem(demoKey,JSON.stringify(rows));}return rows}
export function saveDemoRows(rows){localStorage.setItem(demoKey,JSON.stringify(rows))}
export function getSession(){return readJson(localStorage,sessionKey,null)}
export function storeSession(s){if(s){if(!s.expires_at && s.expires_in)s.expires_at=Math.floor(Date.now()/1000)+Number(s.expires_in);localStorage.setItem(sessionKey,JSON.stringify(s))}else localStorage.removeItem(sessionKey);return s}
async function request(path,options={},token) {
  const res=await fetch(base+path,{...options,headers:{apikey:config.supabaseAnonKey,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...options.headers}});
  const raw=await res.text();let result;try{result=raw?JSON.parse(raw):null}catch{result=raw}
  if(!res.ok)throw new Error(result?.message||result?.error_description||result?.msg||result?.error||"Request failed ("+res.status+")");
  return result;
}
export async function signIn(email,password) {
  return storeSession(await request("/auth/v1/token?grant_type=password",{method:"POST",body:JSON.stringify({email,password})}));
}
export async function signUp(email,password,name) {
  const res=await request("/auth/v1/signup",{method:"POST",body:JSON.stringify({email,password,data:{full_name:name}})});
  if(res.access_token)storeSession(res);return res;
}
export async function refreshSession() {
  const session=getSession();if(!session?.refresh_token)return null;
  if(session.access_token && Number(session.expires_at||0)*1000>Date.now()+120000)return session;
  try{return storeSession(await request("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:session.refresh_token})}))}catch{storeSession(null);return null}
}
export async function signOut(){let s=getSession();try{if(s?.access_token)await request("/auth/v1/logout",{method:"POST"},s.access_token)}catch{/* Local logout must remain possible when offline. */}finally{storeSession(null)}}
async function token(){const s=await refreshSession();if(!s?.access_token)throw new Error("Your session expired. Please sign in again.");return s.access_token}
export async function loadRows(){return isCloud?request("/rest/v1/student_records?select=*&order=created_at.desc",{},await token()):getDemoRows()}
export async function saveRow(row,rows) {
  if(!isCloud){saveDemoRows([row,...rows.filter(r=>r.id!==row.id)]);return row;}
  const s=await refreshSession();if(!s?.user?.id)throw new Error("Please sign in again.");
  const body={id:row.id,kind:row.kind,payload:row.payload,user_id:s.user.id};
  const result=await request("/rest/v1/student_records?on_conflict=id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(body)},s.access_token);
  return result[0];
}
export async function deleteRow(id,rows){if(!isCloud){saveDemoRows(rows.filter(r=>r.id!==id));return}await request("/rest/v1/student_records?id=eq."+encodeURIComponent(id),{method:"DELETE"},await token())}
export async function askTutor(messages,owner,attachment=null,options={}) {
  if(!isCloud)return demoReply(messages.at(-1)?.content||"");
  const res=await fetch(config.chatEndpoint||"/api/chat",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(owner?(await tutorSession(owner)).access_token:await token())},body:JSON.stringify({messages:tutorContext(messages),...(attachment?{attachment}:{}),...(options.research?{searchMode:"auto"}:{})})});
  let data;try{data=await res.json()}catch{throw new Error("AI endpoint is unavailable. Check deployment configuration.")}
  if(!res.ok)throw new Error(data.error||"AI request failed.");return options.research?{reply:data.reply,sources:data.sources,researchStatus:data.researchStatus,noFile:data.noFile}:data.reply;
}
export function demoReply(input) {
  const q=input.toLowerCase();
  if(q.includes("quiz")||q.includes("flashcard"))return "Demo practice routine:\n1. Choose one topic and write down three questions.\n2. Answer each from memory.\n3. Check your notes and turn missed questions into flashcards.\n\nConnect OpenRouter to generate topic-specific questions.";
  if(q.includes("plan")||q.includes("schedule"))return "Demo study plan:\n• 25 min — review core notes.\n• 5 min — take a break.\n• 25 min — solve practice questions.\n• 10 min — check mistakes and update your task list.\n\nConnect OpenRouter for a personalized AI plan.";
  if(q.includes("summar"))return "Demo summary framework:\n1. Identify the main idea.\n2. Note 3–5 key concepts.\n3. Explain them in your own words.\n4. Add a practical example.\n\nConnect OpenRouter to summarize your own material.";
  return "This is a guided demo response, not a live AI answer. Try asking for a study plan, a quiz, or a summary framework. Once OpenRouter and Supabase are configured, I can answer specific academic questions in detail.";
}

// Auth extensions. Google secrets remain in Supabase; only the public key is used here.
const flowKey = "studynova-pkce-v1";
const pendingLifetime = 60 * 60 * 1000;
let recoverySession = null;
const post = body => ({method:"POST",body:JSON.stringify(body)});
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
async function beginFlow(kind) {
  const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier));
  const challenge=base64url(new Uint8Array(digest));
  localStorage.setItem(flowKey,JSON.stringify({kind,verifier,created:Date.now()}));
  return {code_challenge:challenge,code_challenge_method:"s256"};
}
const redirectUrl=()=>location.origin;
export async function googleLogin() {
  const challenge=await beginFlow("google");
  const params=new URLSearchParams({provider:"google",redirect_to:redirectUrl(),scopes:"openid email profile",...challenge});
  location.assign(base+"/auth/v1/authorize?"+params);
}
export async function verifySignupCode(email,token) {
  const s=await request("/auth/v1/verify",post({email,token,type:"email"}));
  if(!s?.access_token || !s?.refresh_token)throw new Error("Verification did not return a session. Please sign in.");
  return storeSession(s);
}
export async function resendSignupCode(email) {
  await request("/auth/v1/resend",post({email,type:"signup"}));
}
export async function requestPasswordReset(email) {
  const challenge=await beginFlow("recovery");
  try{await request("/auth/v1/recover?"+new URLSearchParams({redirect_to:redirectUrl()}),post({email,...challenge}));}
  catch(e){localStorage.removeItem(flowKey);throw e}
}
export function hasRecoverySession(){return Boolean(recoverySession)}
export async function updateRecoveredPassword(password) {
  if(!recoverySession?.access_token)throw new Error("Please request a new password reset link.");
  await request("/auth/v1/user",{method:"PUT",body:JSON.stringify({password})},recoverySession.access_token);
  try {await request("/auth/v1/logout?scope=local",{method:"POST"},recoverySession.access_token)}catch{}
  recoverySession=null;
  storeSession(null);
}
export function cancelRecovery(){recoverySession=null;}
export async function handleAuthReturn() {
  const url=new URL(location.href);
  const query=url.searchParams, fragment=new URLSearchParams(url.hash.slice(1));
  const code=query.get("code"), error=query.get("error")||fragment.get("error");
  const hasImplicit=fragment.has("access_token")||fragment.has("refresh_token");
  if(!code&&!error&&!hasImplicit)return null;
  // Never accept tokens injected in the URL fragment as a login session.
  for(const key of ["code","error","error_code","error_description"])query.delete(key);
  url.hash="";
  history.replaceState(null,"",url.pathname+url.search);
  if(error){localStorage.removeItem(flowKey);throw new Error("Authentication could not be completed. Please try again.")}
  if(hasImplicit&&!code)return {kind:"email-link"};
  const pending=readJson(localStorage,flowKey,null);
  localStorage.removeItem(flowKey);
  if(!pending?.verifier||!["google","recovery"].includes(pending.kind)||Date.now()-pending.created>pendingLifetime)
    throw new Error("This login or reset link has expired. Start again in this browser.");
  const session=await request("/auth/v1/token?grant_type=pkce",post({auth_code:code,code_verifier:pending.verifier}));
  if(!session?.access_token||!session?.refresh_token)throw new Error("Could not complete authentication.");
  if(pending.kind==="recovery"){
    storeSession(null);recoverySession=session;return {kind:"recovery"};
  }
  storeSession(session);
  return {kind:"google"};
}

// StudyNova tutor history v2
const tutorDemoKey = "studynova-demo-chats-v2";
async function tutorSession(owner) {
  const session = await refreshSession();
  if (!owner || !session?.access_token || session.user?.id !== owner)
    throw new Error("Your session changed. Please sign in again.");
  return session;
}
export async function loadTutorChats(owner) {
  if (!isCloud) return readJson(localStorage, tutorDemoKey, []);
  const s = await tutorSession(owner);
  return request("/rest/v1/tutor_chats?select=id,title,messages,updated_at&order=updated_at.desc&limit=100", {}, s.access_token);
}
export async function saveTutorChat(chat, owner) {
  const entry = {id:chat.id, title:chat.title, messages:chat.messages, updated_at:chat.updated_at};
  if (!isCloud) {
    const old = readJson(localStorage,tutorDemoKey,[]);
    localStorage.setItem(tutorDemoKey,JSON.stringify([entry,...old.filter(c=>c.id!==entry.id)]));
    return entry;
  }
  const s = await tutorSession(owner);
  const result = await request("/rest/v1/tutor_chats?on_conflict=id", {
    method:"POST", headers:{Prefer:"resolution=merge-duplicates,return=representation"},
    body:JSON.stringify({...entry,user_id:s.user.id})
  },s.access_token);
  if (!result?.[0]) throw new Error("Chat was not saved.");
  return result[0];
}
export async function deleteTutorChat(id, owner) {
  if (!isCloud) {
    const old = readJson(localStorage,tutorDemoKey,[]);
    localStorage.setItem(tutorDemoKey,JSON.stringify(old.filter(c=>c.id!==id)));
    return;
  }
  const s = await tutorSession(owner);
  await request("/rest/v1/tutor_chats?id=eq."+encodeURIComponent(id),{method:"DELETE"},s.access_token);
}
export function tutorContext(messages) {
  const recent=[];
  for (const m of messages.slice(-16).reverse()) {
    if (!["user","assistant"].includes(m?.role) || typeof m.content!=="string" || !m.content.trim()) continue;
    const next=[{role:m.role,content:m.content.slice(0,4000)},...recent];
    if (JSON.stringify({messages:next}).length>39000) break;
    recent.unshift(next[0]);
  }
  return recent;
}

export async function updateDisplayName(name,owner){
 if(typeof name!=="string"||!name.trim()||name.length>60)throw Error("Enter a name of up to 60 characters.");
 const s=await tutorSession(owner);
 const u=await request("/auth/v1/user",{method:"PUT",body:JSON.stringify({data:{full_name:name.trim()}})},s.access_token);
 if(u?.id!==owner||getSession()?.user?.id!==owner)throw Error("Your session changed. Please sign in again.");
 storeSession({...getSession(),user:u});return u;
}
