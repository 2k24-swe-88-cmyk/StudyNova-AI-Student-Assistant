const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export async function onRequestPost({request,env}){
  if(!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY||!env.OPENROUTER_API_KEY||!env.OPENROUTER_MODEL)
    return json({error:"AI service is not configured. Set the server environment variables."},503);
  const authorization=request.headers.get("Authorization");
  if(!authorization?.startsWith("Bearer "))return json({error:"Sign in to use AI Tutor."},401);
  try{
    const auth=await fetch(env.SUPABASE_URL.replace(/\/$/,"")+"/auth/v1/user",{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:authorization}});
    if(!auth.ok)return json({error:"Invalid or expired session."},401);
    const body=await request.text();
    if(body.length>40000)return json({error:"Request is too large."},413);
    let parsed;try{parsed=JSON.parse(body)}catch{return json({error:"Invalid JSON."},400)}
    const messages=parsed.messages;
    if(!Array.isArray(messages)||!messages.length||messages.length>16||messages.at(-1)?.role!=="user"||messages.some(m=>!["user","assistant"].includes(m?.role)||typeof m.content!=="string"||!m.content.trim()||m.content.length>4000))
      return json({error:"Please send valid study messages (max 4,000 characters each)."},400);
    const result=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+env.OPENROUTER_API_KEY,"X-Title":"StudyNova Student Assistant"},body:JSON.stringify({model:env.OPENROUTER_MODEL,messages:[{role:"system",content:"You are StudyNova, an encouraging and accurate student tutor. Teach concepts in simple terms, show relevant steps, ask helpful follow-up questions, and encourage independent learning. Match the student's language. If unsure, say so. Keep responses concise and structured."},...messages],max_tokens:900,temperature:0.6})});
    if(!result.ok)return json({error:"AI provider could not respond. Check model, credit or rate limits."},502);
    const data=await result.json();const reply=data.choices?.[0]?.message?.content;
    if(typeof reply!=="string"||!reply.trim())return json({error:"AI provider returned an empty response."},502);
    return json({reply});
  }catch{return json({error:"AI service is temporarily unavailable."},502)}
}
export function onRequestGet(){return json({error:"Use POST."},405)}
