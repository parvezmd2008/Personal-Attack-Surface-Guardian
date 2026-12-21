"use strict";
const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const icon = name => '<svg aria-hidden="true"><use href="#'+(["sound","send","download"].includes(name)?"icon-":"")+name+'"/></svg>';
const addDialog = $("#add-dialog"), guide=$("#guide"), searchField=$("#search-box");
const pages = $$("#overview,.workspace");
const state = {entries:[],tasks:[],events:[],alerts:[],timeline:"all"};
const stages = ["To do","In progress","Done"];
const colors = ["var(--rose)","var(--gold)","var(--mint)"];
const control = (title, description, action) => {
  const item = button("",action);
  item.className="choice";
  const text=element("span",title);
  if (description) text.append(element("small",description));
  item.append(text);
  item.insertAdjacentHTML("beforeend",icon("arrow"));
  return item;
};
function menu(open=false) {
  $("#nav").classList.toggle("open", open);
  $("#nav-toggle").setAttribute("aria-expanded", String(open));
  $("#nav-toggle").innerHTML=icon(open?"close":"menu");
}
function closeDialogs() { $$("dialog[open]").forEach(d=>d.close()); }
function showDialog(id) {
  menu();
  if ($(id).open) return;
  closeDialogs();
  $(id).showModal();
}
function showPage(event) {
  const page=pages.find(el=>"#"+el.id===location.hash) || $("#overview");
  const old=pages.find(el=>!el.hidden);
  menu();
  closeDialogs();
  pages.forEach(el=>el.hidden=el!==page);
  for (const link of $$("#nav a")) {
    if(link.hash==="#"+page.id) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  document.title="Guardian — "+$("nav [aria-current]").textContent;
  if(old!==page || !event) {
    window.scrollTo({top:0, behavior:"instant"});
    document.dispatchEvent(new CustomEvent("scene",{detail:{page,event}}));
  }
}
function navigate(id,event,filter="all") {
  if (id==="#domains") {
    $("#filter").value=filter;
    searchField.value="";
    filterDomains();
  }
  if (location.hash!==id) history.pushState(null,"",id);
  showPage(event);
}
document.addEventListener("click",event=>{
  const link=event.target.closest('a[href^="#"]');
  if(!event.target.closest("nav,#nav-toggle")) menu();
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.hash,event,link.dataset.filter);
});
window.addEventListener("hashchange",showPage);
window.addEventListener("pageshow",event=>{ if(event.persisted)showPage(); });
$("#nav-toggle").onclick=()=>menu(!$("#nav").classList.contains("open"));
showPage();
function addDomain() {
  form.reset();
  formMessage.textContent="";
  showDialog("#add-dialog");
}
$$("[data-add]").forEach(b=>b.onclick=addDomain);
addDialog.addEventListener("close",()=>submission++);
$$("[data-guide],#guide-open").forEach(b=>b.onclick=()=>showDialog("#guide"));
$$("[data-close]").forEach(b=>b.onclick=()=>b.closest("dialog").close());
$$("dialog").forEach(d=>d.addEventListener("click",event=>{
  if(event.target!==d || (d.id==="auth" && unlocking)) return;
  const r=d.getBoundingClientRect();
  if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) d.close();
}));
$$("[data-demo]").forEach(b=>b.onclick=()=>{
  if(vault.busy) {result.textContent="Wait for your save to finish.";return;}
  vault.demo();
  navigate("#dashboard");
});
$("#open-sample").onclick=()=>$("#demo-bar button").click();
function filterDomains(){
  const term=searchField.value.trim().toLowerCase();
  const filter=$("#filter").value;
  let count=0;
  for(const row of inventory.children){
    const match=filter==="all" || (filter==="unverified" ? !row.classList.contains("verified") : row.classList.contains(filter==="monitor"?"monitored":filter));
    row.hidden=!(match && row.dataset.domain.includes(term));
    if(!row.hidden) count++;
  }
  $("#no-match").hidden=!inventory.childElementCount || count>0;
}
searchField.oninput=filterDomains;
$("#filter").onchange=filterDomains;
function focusDomain(name,panel){
  navigate("#domains");
  searchField.value=name;
  filterDomains();
  const el=document.getElementById(panel+"-"+name);
  if(el) { el.open=true;el.querySelector("summary").focus({preventScroll:true}); }
}

function changed(a,b){
  const diff=compareSnapshots(a,b);
  return !!(diff.stateChanged||diff.added.length||diff.removed.length);
}
function drawActivity(){
  $("#events").replaceChildren();
  const events=state.events.filter(e=>state.timeline==="all" || e.kind===state.timeline);
  $("#empty-activity").hidden=state.events.length>0;
  $("#timeline-options").hidden=!state.events.length;
  if(!events.length && state.events.length) $("#events").append(element("li","No events in this category."));
  for(const e of events) {
    const li=element("li","");
    li.dataset.kind=e.kind;
    const link=button(e.domain,()=>focusDomain(e.domain,e.kind==="verify"?"verify":"history"));
    link.style.cssText="padding:0;justify-content:start;text-align:left;overflow-wrap:anywhere;min-height:27px";
    li.append(link,element("span",e.title),element("small",new Date(e.time).toLocaleString()));
    $("#events").append(li);
  }
  $$("[data-timeline]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.timeline===state.timeline)));
}
$$("[data-timeline]").forEach(b=>b.onclick=()=>{state.timeline=b.dataset.timeline;drawActivity();});
function chart(){
  const days=Number($("#period").value);
  const today=new Date();
  const dates=Array.from({length:days},(_,i)=>new Date(today.getFullYear(),today.getMonth(),today.getDate()-days+1+i));
  const counts=dates.map(date=>state.events.filter(e=>e.kind!=="verify" && new Date(e.time).toDateString()===date.toDateString()).length);
  const total=counts.reduce((a,b)=>a+b,0);
  const max=Math.max(...counts,1);
  const info=$("#chart-info");
  info.textContent=total+" saved check"+(total===1?"":"s")+" in this period · Latest 10 per domain";
  $("#chart").replaceChildren();
  dates.forEach((day,i)=>{
    const n=counts[i];
    const date=day.toLocaleDateString(undefined,{day:"numeric",month:"short",weekday:"short"});
    const label=date+" · "+n+" DNS check"+(n===1?"":"s");
    const col=button("",()=>info.textContent=label);
    col.title=label;col.setAttribute("aria-label",label);
    const bar=element("i","");
    bar.style.height=n?(n/max*65)+"%":"3px";
    bar.style.opacity=n?"1":".4";
    bar.style.animationDelay=i*36+"ms";
    col.append(element("span",n||""),bar,element("span",days>7?day.getDate():day.toLocaleDateString("en",{weekday:"short"})));
    $("#chart").append(col);
  });
}
$("#period").onchange=chart;
function refresh(){
  const entries=state.entries;
  state.tasks=vault.tasks();
  state.events=[];
  state.alerts=[];
  let verified=0,monitored=0,modified=0,ready=0;
  for(const {entry,domain} of entries) {
    if(entry.verified) verified++;
    if(entry.monitor) monitored++;
    if(entry.verified && entry.monitor && entry.baseline) ready++;
    const history=entry.history||[];
    const alert=(title,detail,panel)=>state.alerts.push({title:domain,detail:title+" · "+detail,run:()=>focusDomain(domain,panel)});
    if(entry.baseline && history.length && changed(entry.baseline,history[0])){
      modified++;
      alert("DNS changed","Compare with baseline","baseline");
    }
    if(entry.error && entry.verified) alert("Monitoring",entry.error,"history");
    if(!entry.verified) alert("Unverified",vault.sample?"Sample domain":"Review TXT verification","verify");
    if(!entry.baseline) alert("No baseline",history.length?"Set a reference snapshot":"Save a DNS snapshot","baseline");
    if(entry.verificationChecked) state.events.push({title:entry.verified?"Ownership verified":"TXT record missing",domain,kind:"verify",time:entry.verificationChecked});
    history.forEach((snap,i)=>{
      const older=history[i+1];
      const different=older && changed(older,snap);
      state.events.push({time:snap.checked,domain,kind:different?"changed":"snapshot",
        title:!older?"DNS snapshot saved":different?"DNS records changed":"DNS unchanged"});
    });
  }
  state.events.sort((a,b)=>b.time.localeCompare(a.time));
  state.tasks.filter(overdue).forEach(t=>state.alerts.unshift({title:t.title,detail:"Task overdue · "+t.due,run:()=>editTask(t)}));
  const size=entries.length;
  const percentage=size?Math.round(ready/size*100):0;
  $("#ring").style.setProperty("--value",percentage+"%");
  $("#ring b").textContent=percentage+"%";
  $("#coverage-info").textContent=size?ready+" of "+size+" domains verified with a baseline and monitoring enabled.":"Add a domain, verify it, set a baseline and enable monitoring.";
  $("#workspace-name").textContent=vault.sample?"Sample workspace":vault.name+" workspace";
  Object.entries({total:size,verified,monitored,changes:modified}).forEach(([id,n])=>$("#"+id).textContent=n);
  $("#notifications").classList.toggle("has-alerts",!!state.alerts.length);
  $("#notifications").setAttribute("aria-label","Notifications, "+state.alerts.length+" items");
  for(const list of [$("#alerts"),$("#inbox")]){
    list.replaceChildren();
    for(const a of state.alerts.slice(0,list.id==="inbox"?undefined:3)) list.append(control(a.title,a.detail,a.run));
    if (!size) list.append(control("Add your first domain","Save a domain you control",addDomain));
    if (size && !state.alerts.length) list.append(element("p","No pending DNS changes, setup alerts or overdue tasks."));
    if(list.id==="alerts" && state.alerts.length>3)list.append(button("View all "+state.alerts.length+" alerts",()=>showDialog("#alerts-dialog")));
  }
  $("#start-panel").hidden=!!size || vault.sample;
  $("#dashboard .below [data-demo]").hidden=!size || vault.sample;
  $("#empty-domains").hidden=!!size;
  $(".search-box").hidden=$("#filter").hidden=!size;
  filterDomains();
  drawActivity();
  chart();
  drawTasks();
}
$("#notifications").onclick=()=>showDialog("#alerts-dialog");
document.addEventListener("inventory-rendered", e=>{ state.entries=e.detail; refresh(); });
document.addEventListener("workspace-changed",()=>{
  closeDialogs();
  result.textContent="";
  state.timeline="all";searchField.value="";$("#filter").value="all";
  $("#demo-bar").hidden=!vault.sample;
  $$("[data-demo]").slice(1).forEach(el=>el.hidden=vault.sample);
  $("#account span").textContent=vault.sample?"Exit demo":vault.signedIn?vault.name:"Sign in";
  $("#privacy").textContent=vault.sample?"Sample data · Temporary workspace":vault.remote?"Encrypted workspace · Local server":vault.signedIn?"Encrypted on this device":"Guest · Saved in this browser";
  ["#report-body","#profile-info","#matches","#remove-message"].forEach(id=>$(id).replaceChildren());
  $("#task-form").reset(); $("#task-domain").replaceChildren(); editing=null;
  form.reset();$("#form-message").textContent="";
  $("#query").value="";
  $("#remove-domain").onclick=null;
  inventory.replaceChildren();state.entries=[];state.tasks=[];state.events=[];state.alerts=[];
  renderInventory();
  monitorSavedDomains();
});

let editing=null;
function overdue(t){
  return !!t.due && t.stage!==2 && new Date(t.due+"T23:59:59") < new Date();
}
function editTask(t=null,name=""){
  editing=t?.id || null;
  $("#task-editor-title").textContent=t?"Edit task":"New task";
  $("#task-title").value=t?.title||"";
  $("#task-domain").replaceChildren(new Option("No domain",""));
  const selected=t?.domain||name;
  for(const domain of new Set([...state.entries.map(e=>e.domain),selected])) {
    if(domain) $("#task-domain").append(new Option(domain,domain));
  }
  $("#task-domain").value=selected;
  $("#priority").value=t?.priority||"Normal";
  $("#due").value=t?.due||"";
  $("#task-stage").value=t?.stage||0;
  $("#delete-task").hidden=!t;
  $("#delete-task").textContent="Delete";
  $("#task-form .error").textContent="";
  showDialog("#task-editor");
}
$$("[data-new]").forEach(b=>b.onclick=()=>editTask());
async function changeTasks(update,message) {
  try {
    await vault.write(null,update);
    $("#task-editor").close();
    refresh();
    result.textContent=message;
  } catch {
    const target=$("#task-editor").open?$("#task-form .error"):result;
    target.textContent="Couldn’t save that change. Check storage or reopen your workspace.";
  }
}
$("#task-form").onsubmit=async e=>{
  e.preventDefault();
  const title=$("#task-title").value.trim();
  if(!title){$("#task-form .error").textContent="Give the task a name.";return;}
  const task={id:editing||crypto.randomUUID(),title,domain:$("#task-domain").value,stage:Number($("#task-stage").value),priority:$("#priority").value,due:$("#due").value};
  const updating=!!editing;
  const submit=$("#task-form .primary");
  submit.disabled=true;
  await changeTasks(items=>updating?items.map(t=>t.id===task.id?task:t):[task,...items],updating?"Task updated.":"Task created.");
  submit.disabled=false;
};
$("#delete-task").onclick=e=>{
  if(e.currentTarget.textContent!=="Confirm delete"){e.currentTarget.textContent="Confirm delete";return;}
  const id=editing;
  changeTasks(items=>items.filter(t=>t.id!==id),"Task deleted.");
};
function drawTasks(){
  const active=state.tasks.filter(t=>t.stage!==2);
  const list=$("#next-tasks");
  list.replaceChildren();
  if(!active.length)list.append(control("Create a task",state.tasks.length?"All current tasks are done":"Track a fix or add a reminder",()=>editTask()));
  for(const t of active.slice(0,3)) list.append(control(t.title,[stages[t.stage],t.priority,t.due].filter(Boolean).join(" · "),()=>editTask(t)));
  $("#task-board").replaceChildren();
  stages.forEach((stage,i)=>{
    const lane=element("section","");
    lane.style.setProperty("--tone",colors[i]);
    const tasks=state.tasks.filter(t=>t.stage===i);
    const title=element("h3",stage);
    title.append(element("small",tasks.length));
    lane.append(title);
    for(const t of tasks) {
      const card=element("article","");
      card.className="task";
      const heading=button(t.title,()=>editTask(t));
      heading.className="task-label";
      const desc=element("small",[t.priority+" priority",t.domain,overdue(t)?"Overdue "+t.due:t.due].filter(Boolean).join(" · "));
      desc.classList.toggle("late",overdue(t));
      const actions=element("div","");
      actions.className="section-head";
      const move=n=>changeTasks(items=>items.map(task=>task.id===t.id?{...task,stage:n}:task),"Moved to "+stages[n]+".");
      actions.append(button("Edit",()=>editTask(t)),button(["Start →","Complete ✓","Reopen ↺"][i],()=>move((i+1)%3)));
      card.append(heading,desc,actions);lane.append(card);
    }
    const add=button("+ Add task",()=>{editTask();$("#task-stage").value=i;});
    add.className="empty";lane.append(add);$("#task-board").append(lane);
  });
}

function explainAccount(){
  const remote=hosted && $("#account-location").value==="server";
  $("#account-note").textContent=remote?
    "Your email and encrypted workspace are saved on this computer’s server. Use a unique password. There’s no password recovery.":
    "This account stays in this browser. Clearing site data removes it. There’s no password recovery.";
}
$("#account-location").onchange=explainAccount;
let registering=false, unlocking=false;
function authMode(create){
  registering=create;
  $("#location-field").hidden=!hosted || create;
  if (create) $("#account-location").value="server";
  explainAccount();
  $("#name-field").hidden=$("#confirm-field").hidden=$("#length-hint").hidden=!create;
  $("#display-name").required=$("#password-again").required=create;
  $("#password").minLength=create?12:1;
  $("#password").autocomplete=create?"new-password":"current-password";
  $("#auth-title").textContent=$("#submit-auth").textContent=create?"Create account":"Sign in";
  $("#auth-toggle").textContent=create?"I already have an account":"Create an account";
  $("#auth-status").textContent="";
  $("#password").value=$("#password-again").value="";
}
$("#account").onclick=()=>{
  if(vault.sample){vault.demo();navigate("#dashboard");return;}
  if(vault.signedIn){
    $("#profile-info").replaceChildren(element("h3",vault.name),element("p",vault.email));
    $("#profile .note").textContent=vault.remote?
      "Your encrypted workspace is stored on this computer’s server. Refresh locks it. Background checks continue while the server runs.":"Your encrypted workspace is saved in this browser. Refresh locks it. Clearing browser data removes it.";
    showDialog("#profile");return;
  }
  authMode(false);showDialog("#auth");
};
$("#auth-toggle").onclick=()=>authMode(!registering);
$("#auth").onclose=()=>$("#auth-form").reset();
$("#auth").addEventListener("cancel",e=>{if(unlocking)e.preventDefault();});
$("#auth-form").onsubmit=async e=>{
  e.preventDefault();
  if(unlocking)return;
  const email=$("#email").value.trim().toLowerCase();
  const password=$("#password").value;
  const name=registering?$("#display-name").value.trim():"";
  const message=$("#auth-status");
  if(registering && !name){message.textContent="Enter a display name.";return;}
  if(password.length<12){message.textContent="Use at least 12 characters.";return;}
  if(registering && password!==$("#password-again").value){message.textContent="Passwords don’t match.";return;}
  unlocking=true;
  $("#auth-form").classList.add("busy");
  $("#account-location").disabled=$("#auth-toggle").disabled=true;
  $("#auth [data-close]").disabled=$("#submit-auth").disabled=true;
  message.textContent=registering?"Securing your workspace…":"Unlocking…";
  try{
    await vault.unlock(email,password,name,$("#account-location").value==="browser");
    navigate("#dashboard");
    result.textContent="Welcome, "+vault.name+".";
  }catch(err){
    message.textContent=err instanceof DOMException?"Account storage isn’t available here.":err.message;
  }finally{
    unlocking=false;
    $("#auth-form").classList.remove("busy");
    $("#account-location").disabled=$("#auth-toggle").disabled=false;
    $("#auth [data-close]").disabled=$("#submit-auth").disabled=false;
  }
};
$("#logout").onclick=()=>{if(vault.busy){$("#profile-info").append(element("p","Saving changes. Please try again in a moment."));return;}vault.logout();navigate("#overview");result.textContent="Account locked. You’re browsing as a guest.";};

function report(){
  const body=$("#report-body");
  body.replaceChildren(element("h3",vault.name+" · "+new Date().toLocaleDateString()),
    element("p",state.entries.length+" domains · "+state.events.length+" events · "+state.tasks.filter(t=>t.stage!==2).length+" open tasks"));
  for(const {domain,entry} of state.entries){
    const group=element("div","");
    const recent=entry.history?.[0];
    group.append(element("strong",domain),element("p",[
      entry.verified?"Verified":"Unverified",entry.monitor?"Monitoring":"Manual checks",
      entry.baseline && recent?(changed(entry.baseline,recent)?"DNS changed":"Baseline matches"):"No baseline",
      recent?new Date(recent.checked).toLocaleString():"No checks yet"
    ].join(" · ")));
    body.append(group);
  }
  for(const t of state.tasks)body.append(element("p",[stages[t.stage],t.title,t.priority,t.due].filter(Boolean).join(" · ")));
  showDialog("#reports");
}
$("#report").onclick=report;
$("#print").onclick=()=>window.print();
$("#download").onclick=()=>{
  const data={generated:new Date().toISOString(),demo:vault.sample,domains:state.entries.map(({entry,domain})=>{
    const {verified,monitor,baseline,history}=entry;
    return {domain,verified,monitor,baseline,history};
  }),tasks:state.tasks};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=url;link.download=vault.sample?"guardian-sample.json":"guardian-workspace.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};

function commands(){
  const term=$("#query").value.toLowerCase().trim();
  const actions=[["Add domain",addDomain],["New task",()=>editTask()],["Ask Nova",()=>showDialog("#chat")],
    ...$$("#nav a").map(a=>[a.textContent,()=>navigate(a.hash)]),
    ["Reports",report],["Notifications",()=>showDialog("#alerts-dialog")],
    ["Quick guide",()=>showDialog("#guide")],["Play tour",()=>$("#tour-open").click()],
    [vault.sample?"Exit demo":"Explore demo",()=>$("#demo-bar button").click()],
    ...state.entries.map(e=>[e.domain,()=>focusDomain(e.domain)]),
    ...state.tasks.map(t=>[t.title,()=>editTask(t)])];
  const found=actions.filter(([name])=>name.toLowerCase().includes(term));
  $("#matches").replaceChildren(...found.map(([name,run])=>control(name,"",()=>{$("#palette").close();run();})));
  if(!found.length) $("#matches").append(element("p","Nothing matches this search."));
}
$("#command").onclick=()=>{ $("#query").value=""; commands();showDialog("#palette"); };
$("#query").oninput=commands;
$("#query").onkeydown=e=>{ if(e.key==="Enter")$("#matches button")?.click(); };
document.addEventListener("keydown", e=>{
  if(e.key==="Escape")menu();
  if((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==="k" && !$("dialog[open]")){
    e.preventDefault();$("#command").click();
  }
});
let dismissTimer;
new MutationObserver(() => {
  clearTimeout(dismissTimer);
  if (result.textContent) dismissTimer = setTimeout(() => result.textContent = "", 5500);
}).observe(result, {childList: true});

const listen = document.querySelector("#listen");
const player = document.querySelector("#audio-player");
const recording = player.querySelector("audio");
function reflectPlayback() {
  listen.classList.toggle("playing", !recording.paused);
  listen.lastElementChild.textContent = recording.paused ? "Play walkthrough" : "Pause walkthrough";
}
recording.onplay = recording.onpause = reflectPlayback;
listen.onclick = async () => {
  if (!recording.paused) {
    recording.pause();
    return;
  }
  guide.close();
  player.hidden = false;
  try {
    await recording.play();
  } catch (error) {
    if (error.name === "AbortError") return;
    result.textContent = "The recording could not play. Open Quick guide for written instructions.";
    player.hidden = true;
  }
};
document.querySelector("#stop-audio").onclick = () => {
  recording.pause();
  recording.currentTime = 0;
  player.hidden = true;
  const target = listen.offsetWidth ? listen : document.querySelector("nav [aria-current]");
  target?.focus({preventScroll: true});
};
