import test from "node:test";
import assert from "node:assert/strict";
globalThis.STUDYNOVA_CONFIG={supabaseUrl:"https://example.supabase.co",supabaseAnonKey:"test-public-key"};
const data=await import("../public/data.js?auth-tests");
const memory=new Map();
Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}});
const session={access_token:"mock-access",refresh_token:"mock-refresh",expires_in:3600,user:{id:"sample-user"}};
const initialFetch=globalThis.fetch;
let navigated,replaced;
const origin="https://example.pages.dev";
function setup(){
 memory.clear();navigated=null;replaced=null;
 globalThis.location={origin,href:origin+"/",assign:u=>navigated=u};
 globalThis.history={replaceState:(state,title,url)=>{replaced=url}};
 data.cancelRecovery();
}
function response(body,status=200){return new Response(JSON.stringify(body),{status})}
test("Google uses PKCE with only basic identity scopes and exchanges matching callback",async t=>{
 setup();t.after(()=>globalThis.fetch=initialFetch);
 await data.googleLogin();
 const target=new URL(navigated),challenge=target.searchParams.get("code_challenge");
 assert.equal(target.origin,"https://example.supabase.co");assert.equal(target.pathname,"/auth/v1/authorize");
 assert.equal(target.searchParams.get("provider"),"google");assert.equal(target.searchParams.get("redirect_to"),origin);
 assert.equal(target.searchParams.get("scopes"),"openid email profile");assert.equal(target.searchParams.get("code_challenge_method"),"s256");
 const pending=JSON.parse(memory.get("studynova-pkce-v1"));
 assert.equal(Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(pending.verifier))).toString("base64url"),challenge);
 globalThis.location.href=origin+"/?code=google-code";
 globalThis.fetch=async(url,opts)=>{assert.match(url,/grant_type=pkce/);assert.deepEqual(JSON.parse(opts.body),{auth_code:"google-code",code_verifier:pending.verifier});return response(session)};
 assert.deepEqual(await data.handleAuthReturn(),{kind:"google"});
 assert.equal(data.getSession().user.id,"sample-user");assert.equal(replaced,"/");assert.equal(memory.has("studynova-pkce-v1"),false);
});
test("unrequested OAuth callbacks and fragment-injected tokens do not sign in",async()=>{
 setup();globalThis.location.href=origin+"/?code=unrequested";
 await assert.rejects(data.handleAuthReturn(),/expired/);
 assert.equal(data.getSession(),null);
 globalThis.location.href=origin+"/#access_token=bad&refresh_token=bad";
 assert.deepEqual(await data.handleAuthReturn(),{kind:"email-link"});
 assert.equal(data.getSession(),null);assert.equal(replaced,"/");
});
test("server verifies signup OTP before storing session; failed OTP is rejected",async t=>{
 setup();t.after(()=>globalThis.fetch=initialFetch);
 globalThis.fetch=async(url,opts)=>{
  assert.match(url,/\/auth\/v1\/verify$/);
  assert.deepEqual(JSON.parse(opts.body),{email:"student@example.com",token:"123456",type:"email"});
  return response({message:"Invalid code"},403);
 };
 await assert.rejects(data.verifySignupCode("student@example.com","123456"),/Invalid code/);
 assert.equal(data.getSession(),null);
 globalThis.fetch=async()=>response(session);
 await data.verifySignupCode("student@example.com","123456");
 assert.equal(data.getSession().user.id,"sample-user");
});
test("resend uses signup confirmation endpoint",async t=>{
 setup();t.after(()=>globalThis.fetch=initialFetch);
 globalThis.fetch=async(url,opts)=>{assert.match(url,/\/auth\/v1\/resend$/);assert.deepEqual(JSON.parse(opts.body),{email:"student@example.com",type:"signup"});return response({})};
 await data.resendSignupCode("student@example.com");
});
test("password recovery uses PKCE, keeps recovery token out of normal session, and updates through Supabase",async t=>{
 setup();t.after(()=>globalThis.fetch=initialFetch);
 const calls=[];
 globalThis.fetch=async(url,opts)=>{calls.push({url,opts});return response(calls.length===2?session:{})};
 await data.requestPasswordReset("student@example.com");
 assert.match(calls[0].url,/\/recover\?/);assert.equal(JSON.parse(calls[0].opts.body).code_challenge_method,"s256");
 globalThis.location.href=origin+"/?code=recovery-code";
 assert.deepEqual(await data.handleAuthReturn(),{kind:"recovery"});
 assert.equal(data.hasRecoverySession(),true);assert.equal(data.getSession(),null);
 await data.updateRecoveredPassword("NewPassword!123");
 assert.equal(calls[2].opts.method,"PUT");assert.match(calls[2].url,/\/auth\/v1\/user$/);
 assert.equal(calls[2].opts.headers.Authorization,"Bearer mock-access");
 assert.deepEqual(JSON.parse(calls[2].opts.body),{password:"NewPassword!123"});
 assert.equal(data.hasRecoverySession(),false);assert.equal(data.getSession(),null);
});
test("password reset cannot update without completed recovery",async()=>{
 setup();await assert.rejects(data.updateRecoveredPassword("NewPassword!123"),/request a new/);
});
