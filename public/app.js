import {isCloud,uid,today,computeStats,loadRows,saveRow,deleteRow,getSession,refreshSession,signIn,signUp,signOut,askTutor,googleLogin,verifySignupCode,resendSignupCode,requestPasswordReset,handleAuthReturn,updateRecoveredPassword,hasRecoverySession,cancelRecovery} from "./data.js";
const app=document.querySelector("#app"), editor=document.querySelector("#editor");
const I={
 spark:"<path d='M12 2c0 5.5-4.5 10-10 10 5.5 0 10 4.5 10 10 0-5.5 4.5-10 10-10C16.5 12 12 7.5 12 2Z'/><path d='M19 3v4m-2-2h4'/>",
 dashboard:"<rect x='3' y='3' width='7' height='7' rx='1'/><rect x='14' y='3' width='7' height='7' rx='1'/><rect x='3' y='14' width='7' height='7' rx='1'/><rect x='14' y='14' width='7' height='7' rx='1'/>",
 tasks:"<rect x='4' y='3' width='16' height='18' rx='2'/><path d='m8 8 1 1 2-2m2 1h4M8 14h1m3 0h5M8 17h9'/>",
 notes:"<path d='M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z'/><path d='M14 3v6h6M8 13h8m-8 4h6'/>",
 cards:"<rect x='3' y='6' width='15' height='14' rx='2'/><path d='M7 3h12a2 2 0 0 1 2 2v11M8 11h5m-5 4h7'/>",
 focus:"<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/>",
 settings:"<circle cx='12' cy='12' r='3'/><path d='M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'/>",
 logout:"<path d='M10 17l5-5-5-5m5 5H3M13 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6'/>",
 menu:"<path d='M4 6h16M4 12h16M4 18h16'/>",
 calendar:"<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M16 3v4M8 3v4M3 10h18'/>",
 plus:"<path d='M12 5v14M5 12h14'/>",
 check:"<path d='m5 12 4 4L19 6'/>",
 edit:"<path d='m16 3 5 5L9 20H4v-5L16 3Zm-2 2 5 5'/>",
 trash:"<path d='M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7'/>",
 search:"<circle cx='10.5' cy='10.5' r='6.5'/><path d='m16 16 4 4'/>",
 close:"<path d='m6 6 12 12M18 6 6 18'/>",
 play:"<path d='m8 5 12 7-12 7Z'/>",
 pause:"<path d='M9 5v14m6-14v14'/>",
 reset:"<path d='M3 12a9 9 0 1 1 3 6.7M3 4v8h8'/>",
 send:"<path d='m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13'/>",
 download:"<path d='M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'/>",
 user:"<circle cx='12' cy='7' r='4'/><path d='M4 21v-3a8 8 0 0 1 16 0v3'/>",
 star:"<path d='m12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.5l6.3-.9Z'/>"
};
const icon=(name)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(I[name]||I.spark)+'</svg>';
const esc=(v)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const nav=[["dashboard","Dashboard","dashboard"],["tasks","Assignments","tasks"],["notes","My notes","notes"],["flashcards","Flashcards","cards"],["focus","Focus timer","focus"],["tutor","AI tutor","spark"],["settings","Settings","settings"]];
let view="dashboard",rows=[],student="Student",authMode="login",taskFilter="all",search="",flashIndex=0,flashFlipped=false,messages=[],chatBusy=false,chatError="",menuOpen=false,toastTimer,loading=true;
let authEmail="",authNotice="",authBusy=false,lastResend=0;
let timer={mode:"focus",total:1500,remaining:1500,running:false,endAt:0};
const record=(kind,payload,id)=>({id:id||uid(),kind,payload,created_at:rows.find(r=>r.id===id)?.created_at||new Date().toISOString()});
const get=(kind)=>rows.filter(r=>r.kind===kind);
const initials=()=>student.trim().slice(0,1).toUpperCase()||"S";
const labelDate=(date)=>{if(!date)return "No due date";if(date===today())return "Today";if(date===today(1))return "Tomorrow";return new Date(date+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:date.slice(0,4)!==today().slice(0,4)?"numeric":undefined})};
const longDate=()=>new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
const brand=()=>'<div class="brand"><div class="logo">'+icon("spark")+'</div><div><div class="brand-name">Study<span>Nova</span></div><small>Student workspace</small></div></div>';
const orb=()=>'<div class="orb-scene" aria-hidden="true"><div class="orb-system"><div class="orb"></div><div class="orbit"></div><div class="orbit two"></div></div><span class="satellite one">✧</span><span class="satellite two">✦</span><span class="satellite three">✧</span></div>';
const btn=(title,action,klass="primary",ico="",attrs="")=>'<button type="button" class="button '+klass+'" data-action="'+action+'" '+attrs+'>'+ (ico?icon(ico):"")+esc(title)+'</button>';
const ib=(name,action,id="",title=name)=>'<button type="button" class="icon-btn" data-action="'+action+'" data-id="'+esc(id)+'" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+icon(name)+'</button>';
const empty=(title,desc,action,label,ico)=>'<div class="empty">'+icon(ico)+'<h3>'+esc(title)+'</h3><p>'+esc(desc)+'</p>'+(action?btn(label,action,"secondary","plus"):"")+'</div>';
const pageHead=(title,desc,action="",buttonLabel="",buttonIcon="plus")=>'<div class="page-head"><div><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div>'+(action?btn(buttonLabel,action,"primary",buttonIcon):"")+'</div>';
function toast(msg,error=false){const t=document.querySelector("#toast");t.textContent=msg;t.className="toast show"+(error?" error":"");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className="toast",3500)}
function navTo(target){search="";menuOpen=false;view=nav.some(x=>x[0]===target)?target:"dashboard";if(location.hash!=="#"+view)history.pushState(null,"","#"+view);render();window.scrollTo(0,0)}
function sidebar(){return '<aside class="sidebar'+(menuOpen?" open":"")+'">'+brand()+'<div class="nav-label">Workspace</div><nav class="nav-group" aria-label="Main navigation">'+nav.map(([key,label,ic])=>'<button class="nav-item '+(view===key?"active":"")+'" data-action="nav" data-view="'+key+'" '+(view===key?'aria-current="page"':"")+'>'+icon(ic)+label+'</button>').join("")+'</nav><div class="sidebar-bottom"><div class="side-promo"><div class="sparkle">'+icon("spark")+'</div><h3>Study smarter.</h3><p>Get help with concepts, quizzes and your study plan.</p>'+btn("Open AI tutor","open-tutor","pink small","spark")+'</div><div class="profile"><div class="avatar">'+esc(initials())+'</div><div class="profile-info"><strong>'+esc(student)+'</strong><small>'+(isCloud?"Student account":"Demo workspace")+'</small></div>'+ib(isCloud?"logout":"settings",isCloud?"logout":"open-settings","",isCloud?"Sign out":"Settings")+'</div></div></aside>'}
function render(){
  if(loading){app.innerHTML='<div class="loading">Loading StudyNova…</div>';return}
  if(isCloud&&(authMode==="reset"||!getSession()?.access_token)){renderAuth();return}
  let content=({dashboard:dashboard,tasks:tasks,notes:notes,flashcards:flashcards,focus:focus,tutor:tutor,settings:settings}[view]||dashboard)();
  app.innerHTML='<div class="shell">'+sidebar()+'<div class="mobile-overlay '+(menuOpen?"open":"")+'" data-action="menu"></div><main class="main"><header class="topbar"><div class="crumb">'+ib("menu","menu","","Open menu").replace('class="icon-btn"','class="icon-btn mobile-menu"')+'<span>Workspace /</span> <strong>'+esc(nav.find(n=>n[0]===view)?.[1]||"Dashboard")+'</strong></div><div class="top-actions"><button data-action="open-settings" class="avatar" title="Settings" aria-label="Open settings" style="border:0">'+esc(initials())+'</button></div></header><div class="content">'+content+'</div></main></div>';
  if(view==="tutor"){const log=document.querySelector(".chat-log");if(log)log.scrollTop=log.scrollHeight}
  if(view==="focus")updateTimer();
}
function metric(label,number,sub,ic){return '<div class="metric"><div class="metric-top"><span class="metric-icon">'+icon(ic)+'</span>'+esc(label)+'</div><div class="metric-value">'+esc(number)+'</div><div class="metric-sub">'+esc(sub)+'</div></div>'}
function taskRow(r,full=false){const t=r.payload;return '<div class="task-row '+(t.done?"completed":"")+'"><button type="button" class="check '+(t.done?"done":"")+'" data-action="toggle-task" data-id="'+esc(r.id)+'" aria-label="'+(t.done?"Mark incomplete":"Mark complete")+'" aria-pressed="'+Boolean(t.done)+'">'+(t.done?icon("check"):"")+'</button><div class="task-main"><div class="task-title">'+esc(t.title)+'</div><p>'+esc(t.subject||"General")+' · '+esc(labelDate(t.due))+'</p></div><span class="pill '+esc(String(t.priority||"").toLowerCase())+'">'+esc(t.priority||"Medium")+'</span>'+(full?'<div class="task-actions">'+ib("edit","edit",r.id,"Edit assignment")+ib("trash","delete",r.id,"Delete assignment")+'</div>':"")+'</div>'}
function dashboard(){const s=computeStats(rows);const pending=get("task").filter(r=>!r.payload.done).sort((a,b)=>(a.payload.due||"9999").localeCompare(b.payload.due||"9999")).slice(0,4);
const quick=(text,act,ic)=>'<button class="quick" data-action="'+act+'"><span class="metric-icon">'+icon(ic)+'</span>'+text+'</button>';
return '<div class="page-head"><div><h1>Hello, '+esc(student.split(" ")[0])+'! <span style="color:#d74498">✦</span></h1><p>Let’s make today a productive study day.</p></div><div class="date-label">'+icon("calendar")+esc(longDate())+'</div></div><section class="hero"><div class="hero-copy"><div class="hero-kicker">'+icon("spark")+' AI-powered learning</div><h2>Your study goals,<br><span>within reach.</span></h2><p>Get unstuck, master concepts and build better study habits with your AI tutor.</p>'+btn("Ask StudyNova","open-tutor","pink","spark")+'</div>'+orb()+'</section><section class="metrics" aria-label="Your statistics">'+metric("Pending tasks",s.pending,s.total+" total assignments","tasks")+metric("My notes",s.notes,"Saved study notes","notes")+metric("Focus today",s.focusMinutes+"m","Time well spent","focus")+metric("Flashcards",s.cards,"Ready to review","cards")+'</section><div class="dashboard-grid"><div class="panel"><div class="panel-head"><div><h2>Upcoming assignments</h2><p>Stay on top of your deadlines.</p></div>'+btn("New task","add-task","secondary small","plus")+'</div>'+ (pending.length?pending.map(r=>taskRow(r)).join(""):empty("All clear!","Add an assignment to get started.","add-task","New assignment","tasks"))+'<div style="margin-top:12px">'+btn("View assignments","open-tasks","ghost small")+'</div></div><div class="stack-panels"><div class="panel"><div class="panel-head"><div><h2>Your progress</h2><p>Assignment completion</p></div></div><div class="progress-wrap"><div class="ring-chart" style="--pct:'+s.progress+'%"><div class="ring-text">'+s.progress+'%<small>Complete</small></div></div><div class="progress-copy"><strong>'+s.completed+' of '+s.total+' done</strong><p>'+(s.total&&s.completed===s.total?"All tasks completed. Great work!":"Every small step counts.")+'</p></div></div><div class="bar" aria-label="'+s.progress+' percent complete"><span style="width:'+s.progress+'%"></span></div></div><div class="panel"><div class="panel-head"><h2>Quick actions</h2></div><div class="quick-grid">'+quick("Add note","add-note","notes")+quick("Flashcard","add-card","cards")+quick("Start focus","open-focus","focus")+quick("Ask tutor","open-tutor","spark")+'</div></div></div></div>'}
function searchBox(placeholder){return '<label class="search-input">'+icon("search")+'<input id="search" type="search" placeholder="'+esc(placeholder)+'" aria-label="'+esc(placeholder)+'" value="'+esc(search)+'"></label>'}
function tasks(){let list=get("task").filter(r=>(taskFilter==="all"||Boolean(r.payload.done)===(taskFilter==="done"))&&[r.payload.title,r.payload.subject].join(" ").toLowerCase().includes(search.toLowerCase())).sort((a,b)=>Number(a.payload.done)-Number(b.payload.done)||(a.payload.due||"9999").localeCompare(b.payload.due||"9999"));
return pageHead("Assignments","Organize deadlines and check off your goals.","add-task","New assignment")+'<div class="toolbar"><div class="filters" aria-label="Task filters">'+[["all","All"],["pending","Pending"],["done","Completed"]].map(([k,l])=>'<button class="filter '+(taskFilter===k?"active":"")+'" aria-pressed="'+(taskFilter===k)+'" data-action="filter" data-filter="'+k+'">'+l+'</button>').join("")+'</div>'+searchBox("Search assignments")+'</div><div class="panel task-list-card">'+ (list.length?list.map(r=>taskRow(r,true)).join(""):empty("No assignments found","Try a different filter or create a new assignment.","add-task","New assignment","tasks"))+'</div>'}
function notes(){const list=get("note").filter(r=>[r.payload.title,r.payload.subject,r.payload.body].join(" ").toLowerCase().includes(search.toLowerCase()));
return pageHead("My notes","A space for ideas, lessons and revision notes.","add-note","New note")+'<div class="toolbar">'+searchBox("Search notes")+'</div>'+(list.length?'<div class="notes-grid">'+list.map(r=>'<article class="panel note-card"><div><span class="pill">'+esc(r.payload.subject||"General")+'</span></div><h3>'+esc(r.payload.title)+'</h3><div class="note-body">'+esc(r.payload.body)+'</div><div class="note-footer"><span>'+esc(new Date(r.created_at).toLocaleDateString())+'</span><div class="task-actions">'+ib("edit","edit",r.id,"Open and edit note")+ib("trash","delete",r.id,"Delete note")+'</div></div></article>').join("")+'</div>':empty("No notes yet","Create a note to organize your study material.","add-note","New note","notes"))}
function flashcards(){const all=get("card");if(flashIndex>=all.length)flashIndex=0;const r=all[flashIndex], known=all.filter(c=>c.payload.known).length;
return pageHead("Flashcards","Build knowledge with active recall.","add-card","New flashcard")+(r?'<div class="flash-layout"><div><div class="panel flash-study" role="region" aria-label="Current flashcard" id="flash-study"><p>'+esc(r.payload.subject||"General")+' · '+(flashIndex+1)+' / '+all.length+'</p><h2>'+esc(flashFlipped?r.payload.answer:r.payload.question)+'</h2><p class="hint">'+(flashFlipped?"Answer":"Question")+'</p></div><div class="flash-actions">'+btn("Previous","prev-card","secondary")+btn(flashFlipped?"Show question":"Reveal answer","flip","primary")+btn("Next","next-card","secondary")+'</div><div class="flash-actions">'+btn(r.payload.known?"Mark for review":"Mark mastered","master-card","secondary","check", 'data-id="'+esc(r.id)+'"')+'</div></div><div class="panel"><h2>Review progress</h2><div class="progress-wrap" style="margin-top:15px"><div class="ring-chart" style="--pct:'+Math.round(known/all.length*100)+'%"><div class="ring-text">'+Math.round(known/all.length*100)+'%<small>Mastered</small></div></div></div><p>'+known+' of '+all.length+' cards mastered.</p><div class="bar"><span style="width:'+Math.round(known/all.length*100)+'%"></span></div></div></div><h2 class="section-title">Your deck</h2><div class="cards-grid">'+all.map(c=>'<article class="panel flash-card"><span class="pill '+(c.payload.known?"low":"")+'">'+(c.payload.known?"Mastered":esc(c.payload.subject||"General"))+'</span><h3>'+esc(c.payload.question)+'</h3><p>'+esc(c.payload.answer)+'</p><div class="note-footer"><button class="button ghost small" data-action="study-card" data-id="'+esc(c.id)+'">Study</button><div class="task-actions">'+ib("edit","edit",c.id,"Edit card")+ib("trash","delete",c.id,"Delete card")+'</div></div></article>').join("")+'</div>':empty("Your deck is empty","Create question-and-answer cards to practice.","add-card","New flashcard","cards"))}
const timeText=(secs)=>String(Math.floor(secs/60)).padStart(2,"0")+":"+String(secs%60).padStart(2,"0");
function focus(){const history=get("focus").sort((a,b)=>b.created_at.localeCompare(a.created_at));return pageHead("Focus timer","Make room for distraction-free learning.")+'<div class="focus-grid"><section class="panel timer-panel"><div class="filters">'+[["focus","25 min focus"],["short","5 min break"],["long","15 min break"]].map(([k,l])=>'<button class="filter '+(timer.mode===k?"active":"")+'" data-action="timer-mode" data-mode="'+k+'">'+l+'</button>').join("")+'</div><div class="timer-ring" id="timer-ring" style="--timer-pct:0%"><div class="timer-number"><span id="timer-text">'+timeText(timer.remaining)+'</span><small id="timer-label">'+(timer.running?"In progress":"Ready to begin")+'</small></div></div><div class="flash-actions">'+btn(timer.running?"Pause":"Start","timer-toggle","primary",timer.running?"pause":"play",'id="timer-button"')+btn("Reset","timer-reset","secondary","reset")+'</div></section><section class="panel"><div class="panel-head"><div><h2>Focus history</h2><p>Completed focus sessions</p></div></div>'+(history.length?history.slice(0,30).map(r=>'<div class="focus-history"><div><strong>'+esc(r.payload.minutes)+' min study session</strong><p>'+esc(labelDate(r.payload.date))+'</p></div><span class="pill low">Complete</span></div>').join(""):empty("No sessions yet","Your completed sessions will show here.",null,"","focus"))+'</section></div>'}
function renderTutorMarkdown(input) {
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

  function inline(s){
    let result="",from=0;
    for(const m of s.matchAll(/`([^`\n]+)`|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*/g)){
      result+=esc(s.slice(from,m.index));
      result+=m[1]!==undefined?"<code>"+esc(m[1])+"</code>":m[4]!==undefined?"<em>"+esc(m[4])+"</em>":"<strong>"+esc(m[2]??m[3])+"</strong>";
      from=m.index+m[0].length;
    }
    return result+esc(s.slice(from));
  }

  const lines=String(input??"").replace(/\r\n?/g,"\n").split("\n"),out=[];
  const fence=/^\s*(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
  const h=/^\s*(#{1,6})\s+(.+)$/;
  const li=/^\s*([-+*]|\d+[.)])\s+(.+)$/;
  const cells=s=>s.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(s=>s.trim());
  const table=i=>lines[i]?.includes("|")&&lines[i+1]?.includes("|")&&cells(lines[i+1]).every(s=>/^:?-{3,}:?$/.test(s))&&cells(lines[i]).length===cells(lines[i+1]).length;
  let i=0;

  while(i<lines.length){
    const l=lines[i],f=l.match(fence),hd=l.match(h),item=l.match(li);
    if(!l.trim()){i++;continue;}

    if(f){
      const code=[];i++;
      while(i<lines.length){
        const end=lines[i].trim();
        if(end.length>=f[1].length&&[...end].every(c=>c===f[1][0])){i++;break;}
        code.push(lines[i++]);
      }
      out.push('<div class="tutor-code-block">'+(f[2]?'<div class="tutor-code-label">'+esc(f[2])+'</div>':'')+'<pre><code>'+esc(code.join("\n"))+'</code></pre></div>');
    }else if(hd){
      const n=Math.min(6,hd[1].length+2);
      out.push("<h"+n+">"+inline(hd[2])+"</h"+n+">");i++;
    }else if(/^\s*(---+|\*\*\*+|___+)\s*$/.test(l)){
      out.push("<hr>");i++;
    }else if(table(i)){
      const head=cells(l),rows=[];i+=2;
      while(i<lines.length&&lines[i].includes("|")&&cells(lines[i]).length===head.length){rows.push(cells(lines[i++]));}
      out.push('<div class="tutor-table-wrap"><table><thead><tr>'+head.map(x=>'<th>'+inline(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+inline(x)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>');
    }else if(item){
      const ordered=/^\d/.test(item[1]),tag=ordered?"ol":"ul",items=[];
      while(i<lines.length){
        const m=lines[i].match(li);
        if(!m||/^\d/.test(m[1])!==ordered)break;
        items.push("<li>"+inline(m[2])+"</li>");i++;
      }
      out.push("<"+tag+">"+items.join("")+"</"+tag+">");
    }else{
      out.push("<p>"+inline(l)+"</p>");i++;
    }
  }
  return out.join("");
}

function tutor(){const suggestions=[["Make a study plan","Make a study plan for today's revision."],["Practice with a quiz","Quiz me on a topic I choose."],["Summarize a lesson","Teach me how to summarize a lesson."],["Explain a concept","Help me understand a difficult concept."]];return pageHead("AI tutor","Your personal learning companion.","clear-chat","New chat","plus")+'<section class="panel chat-panel"><header class="chat-header"><div class="mini-orb"></div><div><h3>StudyNova AI</h3><p>'+(isCloud?"AI-powered study assistant":"Guided demo · connect OpenRouter for live AI")+'</p></div></header><div class="chat-log" role="log" aria-live="polite">'+(messages.length?messages.map(m=>'<div class="message '+esc(m.role)+'">'+(m.role==="user"?'<div class="avatar">'+esc(initials())+'</div>':'<div class="mini-orb"></div>')+'<div class="bubble">'+(m.role==="assistant"?renderTutorMarkdown(m.content):esc(m.content))+'</div></div>').join(""):'<div class="chat-welcome"><div class="mini-orb"></div><h2>What are we learning today?</h2><p>Ask a question, plan a study session or practice what you already know.</p><div class="suggestions">'+suggestions.map(([l,q])=>btn(l,"suggest","secondary","spark",'data-prompt="'+esc(q)+'"')).join("")+'</div></div>')+(chatBusy?'<div class="message"><div class="mini-orb"></div><div class="bubble">Thinking…</div></div>':"")+(chatError?'<div class="form-msg" role="alert">'+esc(chatError)+'</div>':"")+'</div><form id="chat-form" class="composer"><div class="compose-inner"><textarea name="question" id="question" placeholder="Ask anything about your studies…" aria-label="Your question" maxlength="4000" rows="1" required '+(chatBusy?"disabled":"")+'></textarea><button class="button primary" type="submit" '+(chatBusy?"disabled":"")+'>'+icon("send")+'<span class="mobile-hide">Send</span></button></div><p>'+(isCloud?"AI may make mistakes. Verify important information.":"Demo replies are prewritten, not generated by AI.")+'</p></form></section>'}
function settings(){return pageHead("Settings","Manage your profile and study data.")+'<div class="settings-grid"><section class="panel"><h2>Profile</h2><p>'+ (isCloud?"Signed in as "+esc(getSession()?.user?.email||"your account"):"Customize the name shown in your local demo.")+'</p>'+(isCloud?btn("Sign out","logout","secondary","logout"):'<form id="profile-form" class="form-grid"><label>Display name<input name="name" maxlength="60" required value="'+esc(student)+'"></label><button class="button primary" type="submit">Save profile</button></form>')+'</section><section class="panel"><h2>Export your data</h2><p>Save your current assignments, notes, flashcards and focus sessions as a JSON backup.</p>'+btn("Export JSON","export","secondary","download")+'</section></div>'}
function renderAuth(){
const modes={
 login:["Welcome back","Sign in to your StudyNova workspace.","Sign in"],
 signup:["Create an account","Start your personal learning workspace.","Create account"],
 otp:["Verify your email","Enter the verification code sent to "+authEmail+", or use the link in your email.","Verify email"],
 forgot:["Reset your password","Enter your account email to receive a secure reset link.","Send reset link"],
 reset:["Choose a new password","Create a new password for your StudyNova account.","Update password"]
};
const [heading,description,submit]=modes[authMode]||modes.login;
const email='<label>Email address<input name="email" type="email" autocomplete="email" required value="'+esc(authEmail)+'"></label>';
const password='<label>'+(authMode==="reset"?"New password":"Password")+'<input name="password" type="password" autocomplete="'+(authMode==="login"?"current-password":"new-password")+'" required minlength="'+(authMode==="login"?6:8)+'"></label>';
let fields="";
if(authMode==="signup")fields='<label>Full name<input name="name" autocomplete="name" required maxlength="60"></label>'+email+password;
else if(authMode==="login")fields=email+password+'<button type="button" class="auth-link forgot-link" data-action="auth-forgot">Forgot password?</button>';
else if(authMode==="otp")fields='<label>Verification code<input name="otp" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6,10}" maxlength="10" placeholder="Enter your email code"></label>';
else if(authMode==="forgot")fields=email;
else if(authMode==="reset")fields=password+'<label>Confirm password<input name="confirm" type="password" autocomplete="new-password" required minlength="8"></label>';
const social=(authMode==="login"||authMode==="signup")?'<div class="auth-divider"><span>or</span></div><button type="button" class="button google-button" data-action="auth-google">Continue with Google</button>':"";
const switcher=authMode==="login"?'New here? <button type="button" data-action="auth-signup">Create account</button><br><button type="button" data-action="auth-otp">Verify an existing account</button>':authMode==="signup"?'Already have an account? <button type="button" data-action="auth-login">Sign in</button>':authMode==="otp"?'<button type="button" data-action="auth-resend">Resend code</button> · <button type="button" data-action="auth-login">Back to sign in</button>':'<button type="button" data-action="auth-login">Back to sign in</button>';
if(authMode==="otp"&&!authEmail)fields=email+fields;
app.innerHTML='<div class="auth-shell"><section class="auth-show"><h1>Your study goals, within reach.</h1><p>A place for assignments, notes, practice, focus and AI-powered help.</p>'+orb()+'</section><section class="auth-main"><div class="auth-card">'+brand()+'<h1>'+esc(heading)+'</h1><p>'+esc(description.replace("sent to ,","sent to your email,"))+'</p><form id="auth-form" class="form-grid">'+fields+'<div id="auth-msg" class="form-msg" role="status">'+esc(authNotice)+'</div><button type="submit" class="button primary">'+submit+'</button></form>'+social+'<div class="switch">'+switcher+'</div><footer class="auth-footer"><a href="privacy.html">Privacy Policy</a><span>·</span><a href="terms.html">Terms of Service</a></footer></div></section></div>';
}
function changeAuth(mode){if(authBusy)return;cancelRecovery();authMode=mode;authNotice="";render()}
function setAuthBusy(value){authBusy=value;document.querySelectorAll(".auth-card button").forEach(b=>b.disabled=value)}
function authStatus(message){authNotice=message;const msg=document.querySelector("#auth-msg");if(msg)msg.textContent=message}

function field(label,name,value="",type="text",extra=""){return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>'}
function textField(label,name,value="",extra=""){return '<label>'+esc(label)+'<textarea name="'+name+'" '+extra+'>'+esc(value)+'</textarea></label>'}
function openEditor(kind,r){const p=r?.payload||{}, title=(r?"Edit ":"New ")+({task:"assignment",note:"note",card:"flashcard"}[kind]);let fields="";
if(kind==="task")fields=field("Assignment title","title",p.title,"text",'required maxlength="150" placeholder="e.g. Finish data structures practice"')+field("Subject","subject",p.subject,"text",'maxlength="100" placeholder="e.g. Computer Science"')+'<div class="form-row">'+field("Due date","due",p.due||today(),"date","")+'<label>Priority<select name="priority">'+["Low","Medium","High"].map(x=>'<option '+(x===(p.priority||"Medium")?"selected":"")+'>'+x+'</option>').join("")+'</select></label></div>';
if(kind==="note")fields=field("Note title","title",p.title,"text",'required maxlength="150"')+field("Subject","subject",p.subject,"text",'maxlength="100"')+textField("Your notes","body",p.body,'required maxlength="30000" rows="8"');
if(kind==="card")fields=field("Subject","subject",p.subject,"text",'maxlength="100"')+textField("Question","question",p.question,'required maxlength="1000" rows="3"')+textField("Answer","answer",p.answer,'required maxlength="3000" rows="4"');
editor.innerHTML='<div class="dialog-head"><h2 id="editor-title">'+esc(title)+'</h2>'+ib("close","close-dialog","","Close dialog")+'</div><form id="record-form" class="form-grid" data-kind="'+kind+'" data-id="'+esc(r?.id||"")+'">'+fields+'<div class="form-msg" id="form-msg" role="alert"></div><div class="form-actions">'+btn("Cancel","close-dialog","secondary")+'<button type="submit" class="button primary">Save '+(kind==="task"?"assignment":kind==="card"?"flashcard":"note")+'</button></div></form>';editor.showModal();editor.querySelector("input,textarea")?.focus()}
function confirmDelete(id){editor.innerHTML='<div class="dialog-head"><h2 id="editor-title">Delete this item?</h2>'+ib("close","close-dialog","","Close dialog")+'</div><p>This record will be permanently removed from your workspace.</p><div class="form-actions" style="margin-top:20px">'+btn("Cancel","close-dialog","secondary")+btn("Delete","confirm-delete","danger","trash",'data-id="'+esc(id)+'"')+'</div>';editor.showModal()}
async function upsert(r){const saved=await saveRow(r,rows);rows=[saved,...rows.filter(x=>x.id!==saved.id)];return saved}
async function remove(id){await deleteRow(id,rows);rows=rows.filter(r=>r.id!==id);editor.close();toast("Item deleted.");render()}
function updateTimer(){const t=document.querySelector("#timer-text"), ring=document.querySelector("#timer-ring");if(t)t.textContent=timeText(timer.remaining);if(ring)ring.style.setProperty("--timer-pct",(100*(timer.total-timer.remaining)/timer.total)+"%")}
function setTimer(mode){const total={focus:1500,short:300,long:900}[mode];if(!total)return;timer={mode,total,remaining:total,running:false,endAt:0};render()}
setInterval(async()=>{if(!timer.running)return;timer.remaining=Math.max(0,Math.ceil((timer.endAt-Date.now())/1000));updateTimer();if(timer.remaining!==0)return;timer.running=false;const mode=timer.mode,minutes=timer.total/60;if(mode==="focus"){try{await upsert(record("focus",{minutes,date:today()}));toast("Focus session completed and saved!")}catch(e){toast("Session completed, but could not save: "+e.message,true)}}else toast("Break complete. Ready to focus?");render()},250)
async function sendMessage(question){question=question.trim();if(!question||chatBusy)return;messages.push({role:"user",content:question.slice(0,4000)});chatBusy=true;chatError="";render();try{const reply=await askTutor(messages);messages.push({role:"assistant",content:reply})}catch(e){chatError=e.message}finally{chatBusy=false;render();if(view==="tutor")document.querySelector("#question")?.focus()}}

async function initialize(){loading=true;render();try{if(isCloud){
 try{const returned=await handleAuthReturn();if(returned?.kind==="recovery"){authMode="reset";rows=[];return}if(returned?.kind==="email-link"){authMode="login";authNotice="If you have just confirmed your email, sign in with your password."}}catch(e){authNotice=e.message;authMode="login";}
 if(authMode==="reset"&&hasRecoverySession())return;
 const session=await refreshSession();if(session){student=session.user?.user_metadata?.full_name||session.user?.user_metadata?.name||session.user?.email?.split("@")[0]||"Student";rows=await loadRows()}else rows=[];
}else{student=localStorage.getItem("studynova-name")||"Student";rows=await loadRows()}}catch(e){toast(e.message,true)}finally{view=nav.some(n=>n[0]===location.hash.slice(1))?location.hash.slice(1):"dashboard";loading=false;render()}}

document.addEventListener("click",async e=>{const b=e.target.closest("[data-action]");if(!b)return;const a=b.dataset.action,id=b.dataset.id,r=rows.find(x=>x.id===id);try{
if(a==="nav")navTo(b.dataset.view);
else if(a.startsWith("open-"))navTo(a.slice(5));
else if(a==="menu"){menuOpen=!menuOpen;render()}
else if(a.startsWith("add-"))openEditor(a.slice(4));
else if(a==="edit"&&r)openEditor(r.kind,r);
else if(a==="delete"&&r)confirmDelete(id);
else if(a==="confirm-delete"){b.disabled=true;try{await remove(id)}catch(e){b.disabled=false;throw e}}
else if(a==="close-dialog")editor.close();
else if(a==="toggle-task"&&r){b.disabled=true;try{await upsert({...r,payload:{...r.payload,done:!r.payload.done}});render();toast(r.payload.done?"Assignment reopened.":"Assignment completed!")}catch(e){b.disabled=false;throw e}}
else if(a==="filter"){taskFilter=b.dataset.filter;render()}
else if(a==="flip"){flashFlipped=!flashFlipped;render()}
else if(a==="prev-card"||a==="next-card"){const length=get("card").length;flashIndex=(flashIndex+(a==="next-card"?1:-1)+length)%length;flashFlipped=false;render()}
else if(a==="study-card"){flashIndex=get("card").findIndex(c=>c.id===id);flashFlipped=false;render();document.querySelector("#flash-study")?.scrollIntoView({behavior:"smooth",block:"center"})}
else if(a==="master-card"&&r){const next={...r,payload:{...r.payload,known:!r.payload.known}};b.disabled=true;try{await upsert(next);flashIndex=get("card").findIndex(c=>c.id===id);render();toast(next.payload.known?"Card mastered!":"Card marked for review.")}catch(e){b.disabled=false;throw e}}
else if(a==="timer-mode")setTimer(b.dataset.mode);
else if(a==="timer-reset"){setTimer(timer.mode);toast("Timer reset.")}
else if(a==="timer-toggle"){if(timer.running){timer.remaining=Math.max(0,Math.ceil((timer.endAt-Date.now())/1000));timer.running=false}else{if(timer.remaining===0)timer.remaining=timer.total;timer.endAt=Date.now()+1000*timer.remaining;timer.running=true}render()}
else if(a==="suggest")await sendMessage(b.dataset.prompt);
else if(a==="clear-chat"){if(!chatBusy){messages=[];chatError="";render()}else toast("Wait for the current reply.")}
else if(a==="auth-login")changeAuth("login");
else if(a==="auth-signup")changeAuth("signup");
else if(a==="auth-forgot"){authEmail=document.querySelector('#auth-form input[name="email"]')?.value.trim()||authEmail;changeAuth("forgot")}
else if(a==="auth-otp"){authEmail=document.querySelector('#auth-form input[name="email"]')?.value.trim()||authEmail;changeAuth("otp")}
else if(a==="auth-google"){if(authBusy)return;setAuthBusy(true);try{await googleLogin()}catch(e){authStatus(e.message);setAuthBusy(false)}}
else if(a==="auth-resend"){
 if(authBusy)return;const email=authEmail||document.querySelector('#auth-form input[name="email"]')?.value.trim();
 if(!email||!/^\S+@\S+\.\S+$/.test(email)){authStatus("Enter your email address first.");return}
 if(Date.now()-lastResend<60000){authStatus("Please wait 60 seconds before requesting another email.");return}
 setAuthBusy(true);try{await resendSignupCode(email);lastResend=Date.now();authStatus("If your account is awaiting confirmation, check your inbox for a new code.")}catch(e){authStatus(e.message)}finally{setAuthBusy(false)}
}
else if(a==="logout"){await signOut();messages=[];rows=[];setTimer("focus");authMode="login";render()}
else if(a==="export"){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),records:rows.map(({id,kind,payload,created_at})=>({id,kind,payload,created_at}))},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="studynova-backup-"+today()+".json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast("Backup downloaded.")}
}catch(e){toast(e.message,true)}})
document.addEventListener("input",e=>{if(e.target.id==="search"){const position=e.target.selectionStart;search=e.target.value;render();const input=document.querySelector("#search");input?.focus();try{input?.setSelectionRange(position,position)}catch{}}})
document.addEventListener("submit",async e=>{const f=e.target;if(!["record-form","profile-form","chat-form","auth-form"].includes(f.id))return;e.preventDefault();const data=Object.fromEntries(new FormData(f));const submit=f.querySelector('[type="submit"]');if(submit)submit.disabled=true;
try{
if(f.id==="record-form"){const kind=f.dataset.kind,id=f.dataset.id;const existing=rows.find(r=>r.id===id);const value=k=>String(data[k]||"").trim();let payload;if(kind==="task"){if(!value("title"))throw new Error("Enter an assignment title.");payload={title:value("title"),subject:value("subject")||"General",due:value("due"),priority:value("priority"),done:existing?.payload.done||false}}else if(kind==="note"){if(!value("title")||!value("body"))throw new Error("Enter a title and notes.");payload={title:value("title"),subject:value("subject")||"General",body:value("body")}}else{if(!value("question")||!value("answer"))throw new Error("Enter both question and answer.");payload={subject:value("subject")||"General",question:value("question"),answer:value("answer"),known:existing?.payload.known||false}}
await upsert(record(kind,payload,id||undefined));if(kind==="card"&&!id){flashIndex=0;flashFlipped=false}editor.close();toast("Saved successfully.");render()}
else if(f.id==="profile-form"){const name=String(data.name||"").trim();if(!name)throw new Error("Enter a display name.");localStorage.setItem("studynova-name",name);student=name;render();toast("Profile updated.")}
else if(f.id==="chat-form")await sendMessage(String(data.question||""));
else if(f.id==="auth-form"){
 if(authBusy)return;
 setAuthBusy(true);
 try{
  const email=String(data.email||authEmail||"").trim(),password=String(data.password||"");
  if(email)authEmail=email;
  authNotice="";
  if(authMode==="login"){await signIn(email,password);authEmail="";await initialize()}
  else if(authMode==="signup"){const res=await signUp(email,password,String(data.name||"").trim());if(res.access_token){authMode="login";authEmail="";await initialize()}else{authMode="otp";lastResend=Date.now();render();}}
  else if(authMode==="otp"){await verifySignupCode(email,String(data.otp||"").trim());authMode="login";authEmail="";await initialize()}
  else if(authMode==="forgot"){await requestPasswordReset(email);authStatus("If an account exists, a reset link has been sent. Open it in this same browser.")}
  else if(authMode==="reset"){if(password!==String(data.confirm||""))throw new Error("Passwords do not match.");await updateRecoveredPassword(password);authMode="login";authNotice="Password updated. Sign in with your new password.";render()}
 }catch(e){authStatus(e.message)}finally{setAuthBusy(false)}
}
}catch(err){const msg=f.querySelector(".form-msg");if(msg)msg.textContent=err.message;else toast(err.message,true)}finally{if(submit)submit.disabled=false}})
document.addEventListener("keydown",e=>{if(e.target.id==="question"&&e.key==="Enter"&&!e.shiftKey){e.preventDefault();e.target.form.requestSubmit()}})
window.addEventListener("popstate",()=>{view=nav.some(n=>n[0]===location.hash.slice(1))?location.hash.slice(1):"dashboard";menuOpen=false;search="";render()});
initialize();
