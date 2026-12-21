"use strict";
(() => {
  const chat=$("#chat"), log=$("#conversation"), field=$("#message"), send=$("#send");
  const badge=$("#chat-mode");
  let session, mode="checking", controller, lastSubject="", conversationId=0;
  const options={expectedInputs:[{type:"text", languages:["en"]}],expectedOutputs:[{type:"text",languages:["en"]}]};
  async function detect() {
    try {
      // Use an already installed browser model only. Never start a model download.
      if (await window.LanguageModel?.availability(options)==="available") mode="device";
      else mode="guide";
    }catch { mode="guide"; }
    badge.textContent=mode==="device"?"On-device AI · English":"Local guide · Browser AI unavailable";
  }
  detect();
  const scroll=()=>{log.scrollTop=log.scrollHeight;};
  function bubble(text,mine=false) {
    const node=element("div",text);
    node.className="bubble"+(mine?" mine":"");
    log.append(node);scroll();return node;
  }
  function reset(){
    conversationId++;
    controller?.abort();session?.destroy();session=null;
    lastSubject="";field.value="";log.replaceChildren();
    controller=null;send.innerHTML=icon("send");send.setAttribute("aria-label","Send message");
    const first=vault.signedIn?"Hi "+vault.name+"!":"Hey!";
    bubble(first+" I’m Nova. I can walk you through Guardian, explain a DNS change or help you plan your next task.");
  }
  $("#clear-chat").onclick=reset;
  document.addEventListener("workspace-changed",reset);
  reset();
  function start(){ showDialog("#chat");field.focus();scroll(); }
  $$("[data-chat]").forEach(b=>b.onclick=start);
  const suggestions=["What needs attention?","What changed?","My tasks"];
  for (const suggestion of suggestions) $("#prompts").append(button(suggestion,()=>{
    if(!controller){field.value=suggestion;$("#chat-form").requestSubmit();}
  }));

  // These answers are deterministic. They also work on browsers without
  // LanguageModel and never represent guesses as actual workspace data.
  // Small, offline nearest-neighbour index for paraphrased help requests.
  // IDF weighting keeps rare terms more informative than common ones.
  const examples={
    "summary":["what should i do now","where do i begin","anything i should worry about","aaj kya karu","ab kya karna hai","any outstanding problems","what is left"],
    "compare":["show me the differences","has anything moved","what is new since last time","kya badla","anything unusual"],
    "verification":["prove my site belongs to me","how to prove control","establish ownership","text token missing","my token was not found"],
    "monitoring":["keep watching my site","how often will it run","how frequently do you refresh","turn on scheduled checks","background watching","does it run overnight"],
    "tasks":["my work list","whats pending","things left to do","to do list","due soon","kaam baki hai"],
    "report":["give me a copy of my data","share results with my client","save my results","how to get my data out"],
    "account":["where is my data stored","unlock workspace","where is this saved","forgot my passphrase","can i sync between devices"],
    "activity":["show the latest checks","when did i last check","past results","recent checks"],
    "demo":["test drive","can i try it first","show me around with fake data","practice mode"],
    "tour":["how does this work","show me around","teach me the basics","quick introduction","what is guardian"],
    "dns":["what is a nameserver","how do websites find their address","explain domain name system","what is a mail exchanger"],
    "hello":["kaise ho","whats up","nice to meet you","whats your name","kya haal hai"]
  };
  function buildIndex(set) {
    const rows=[],freq=new Map();
    const terms=s=>[...new Set((s.match(/[a-z0-9]+/g)||[]).filter(w=>
      !/^(a|an|and|what|me|i|do|to|the|can|my|in|of|is|you|this|with|how|are|it|please|for|your|there)$/.test(w)))];
    for (const [intent,phrases] of Object.entries(set)) {
      for(const phrase of phrases){
        const words=terms(phrase);
        rows.push({words,intent});
        for(const word of words)freq.set(word,(freq.get(word)||0)+1);
      }
    }
    const weight=w=>Math.log((rows.length+1)/((freq.get(w)||0)+1))**2;
    const magnitude=words=>Math.sqrt(words.reduce((n,w)=>n+weight(w),0))||1;
    return query=>{
      const input=terms(query),size=magnitude(input);
      let best=.56,label="";
      for(const {words,intent} of rows){
        const common=words.filter(w=>input.includes(w));
        if(common.length<2 && (words.length>1 || input.length>1))continue;
        const score=common.reduce((v,w)=>v+weight(w),0)/(size*magnitude(words));
        if(score>best){best=score;label=intent;}
      }
      return label;
    };
  }
  const predict=buildIndex(examples);
  function answer(raw, classify=true){
    const q=raw.toLowerCase();
    const {entries,tasks,alerts,events}=state;
    const unverified=entries.filter(x=>!x.entry.verified);
    const updates=entries.filter(x=>x.entry.baseline && x.entry.history?.[0] && changed(x.entry.baseline,x.entry.history[0]));
    const monitoring=entries.filter(x=>x.entry.monitor);
    const open=tasks.filter(t=>t.stage!==2);
    const names=items=>items.slice(0,5).map(e=>e.domain).join(", ")+(items.length>5?" and "+(items.length-5)+" more":"");
    const nav=id=>()=>navigate("#"+id);
    const add=["Add domain",addDomain];
    const guide=["Quick guide",()=>showDialog("#guide")];
    const hint=label=>["Open "+label,nav(label)];
    const target=entries.slice().sort((a,b)=>b.domain.length-a.domain.length).find(e=>q.includes(e.domain)) || (/\b(it|that one|this domain|what about)\b/.test(q)&&entries.find(e=>e.domain===lastSubject));
    if(target) lastSubject=target.domain;
    const draft=raw.match(/^(?:remind me to|(?:make|add|create|new)\s+(?:a\s+)?(?:task|reminder)(?:\s+to)?)[\s:]+(.+)/i);
    if(draft){
      const title=draft[1].replace(/\s+(today|tomorrow)[.!]?$/i,"").slice(0,100);
      const day=q.match(/\b(today|tomorrow)\b/)?.[0];
      return ["I’ve drafted “"+title+"”"+(day?" for "+day:"")+". Review it before saving.","Review draft",()=>{
        editTask(null,target?.domain);
        $("#task-title").value=title;
        if(day){
          const date=new Date();
          if(day==="tomorrow")date.setDate(date.getDate()+1);
          $("#due").value=[date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,"0")).join("-");
        }
      }];
    }
    if(/\b(demo|sample)\b/.test(q))
      return [vault.sample?"This is a temporary example. You can edit tasks here without touching your saved workspace.":"The demo has four example domains, one DNS change and three tasks. You can explore it without entering personal details.",vault.sample?"Exit demo":"Explore demo",()=>$("#demo-bar button").click()];
    if(/\b(percent|progress|score|coverage)\b/.test(q))
      return [$("#ring b").textContent+" setup complete. "+$("#coverage-info").textContent+" This measures setup, not vulnerability risk.",...hint("dashboard")];
    if(target && /\b(compare|different|changed|changes|diff|difference)\b/.test(q)){
      const {domain,entry}=target;
      const latest=entry.history?.[0];
      if(!entry.baseline || !latest)return ["I need a DNS snapshot and a baseline to compare "+domain+".","View domain",()=>focusDomain(domain,"baseline")];
      const diff=compareSnapshots(entry.baseline,latest);
      return [domain+" compared with its saved baseline.\n"+
        (changed(entry.baseline,latest)?[...diff.added.map(v=>"Added "+v),...diff.removed.map(v=>"Removed "+v),diff.stateChanged?latest.state:""].filter(Boolean).slice(0,5).join("\n"):"No difference."),"View comparison",()=>focusDomain(domain,"baseline")];
    }
    if(/\b(hi|hello|hey|yo|hola|namaste|salaam|sal[a]+m)\b[!\s,.?]*(nova)?[!.?\s]*$/.test(q))
      return ["Hey, "+(vault.signedIn?vault.name:"good to see you")+"! Want me to check your workspace or draft a reminder? Try “Remind me to review my domains tomorrow”."];
    if(/\b(who am i|my name)\b/.test(q))return [vault.signedIn?"You’re signed in as "+vault.name+".":vault.sample?"You’re exploring the demo.":"You’re using the guest workspace."];
    if(/\b(clear chat|forget|reset chat)\b/.test(q))return ["I can remove this conversation from the open tab.","Clear chat",reset];
    if(/\b(tour|walkthrough|tutorial)\b/.test(q))return ["The 20-second tour shows the main workflow. You can pause or skip between scenes.","Play tour",()=>$("#tour-open").click()];
    if(/\b(password|log in|sign in|signup|sign up|account|privacy|encrypted)\b/.test(q))
      return [hosted?"Server accounts store an encrypted workspace on this computer. DNS challenges and public snapshots are stored separately. Refresh locks your account. Guest and browser accounts stay in browser storage.":"Guest data stays in this browser. An account encrypts a separate workspace with a password. It locks on refresh. Use a unique password and keep it safe. There’s no recovery or cloud sync.",$("#account span").textContent,()=>$("#account").click()];
    if(/\b(create|add|make|new)\b.*\b(task|reminder)\b/.test(q))
      return ["I can open a task draft. Choose a priority, set a due date and save it when you’re ready.","Draft a task",()=>editTask(null,target?.domain)];
    if(/\b(task|tasks|todo|to-do|overdue|reminders)\b/.test(q)){
      const items=/overdue/.test(q)?open.filter(overdue):open;
      return [items.length?"You have "+items.length+" matching open tasks.\n"+items.slice(0,5).map(t=>"• "+t.title+(t.due?" · "+t.due:"")).join("\n"):"No matching open tasks. You can create a reminder for your next review.",...hint("tasks")];
    }
    if(/\b(report|export|print|download|pdf|json)\b/.test(q))return ["Export your domains and tasks together as JSON, or use Print / PDF for a summary. Keep exported files private.","Preview report",report];
    if(/\b(verify|verification|ownership|txt|unverified|verified)\b/.test(q))
      return [(target?target.domain+(target.entry.verified?" was verified.":" is unverified."):unverified.length+" domains awaiting verification."+(unverified.length?" "+names(unverified)+".":""))+" Open Verify domain control, generate the TXT value, publish it in your DNS settings and use Check TXT record after propagation.",...(entries.length?["Review verification",()=>focusDomain((target||unverified[0]||entries[0]).domain,"verify")]:add)];
    if(/\b(monitor|monitoring|automatic|auto|timed|frequency)\b/.test(q))
      return [monitoring.length+" of "+entries.length+" domains have monitoring enabled. "+(vault.sample?"Live checks are disabled in the demo." :vault.remote?"Checks run about every 15 minutes while the server runs, even if this tab is closed. Verify ownership first.":"Auto-check runs about every 15 minutes while this tab is visible. Closing the browser stops checks."),...hint("domains")];
    if(/\b(baseline|compare|change|changes|changed|different)\b/.test(q))
      return [(updates.length?"Changes from baseline on "+names(updates)+". Check with your DNS provider before accepting any new baseline.":"I see no differences against saved baselines. Only domains with a baseline and a snapshot can be compared.")+" A baseline is a snapshot you choose as a reference.",...(updates.length?["Compare records",()=>focusDomain(updates[0].domain,"baseline")]:hint("domains"))];
    if(target){
      const entry=target.entry;
      return [target.domain+" · "+(entry.verified?"Verified":"Unverified")+" · "+(entry.monitor?"Monitoring on":"Manual checks")+". "+(entry.history?.length?entry.history[0].state+" at the last check on "+new Date(entry.history[0].checked).toLocaleString()+".":"No saved DNS checks yet."),"View domain",()=>focusDomain(target.domain,"history")];
    }
    if(/\b(attention|alert|alerts|next|first|summary|overview|safe|status|security|risk|risks|issues|dashboard|how am i doing)\b/.test(q)){
      if(!entries.length && !alerts.length)return ["You haven’t added any domains. Save a domain you control, verify ownership and set a baseline. I can’t assess security from an empty workspace.",...add];
      return [alerts.length?"Here’s what needs attention.\n"+alerts.slice(0,4).map(a=>"• "+a.title+" — "+a.detail).join("\n"):"There are no pending alerts. You have "+entries.length+" saved domains. This is a DNS summary, not a complete security assessment.",...(alerts.length?["View alerts",()=>showDialog("#alerts-dialog")]:hint("dashboard"))];
    }
    if(/\b(activity|events|timeline|history|recent)\b/.test(q))return [events.length?events.slice(0,4).map(e=>e.title+" · "+e.domain).join("\n"):"No events yet. Your saved DNS checks and verification results appear in Activity.",...hint("activity")];
    if(/\b(add|save|register|start)\b/.test(q) && !/\b(data|report|copy|results)\b/.test(q))return ["Save a domain you control, like example.com. Leave off the protocol and any path. Preview only checks the name’s format.",...add];
    if(/\b(dns|records|mx|aaaa|ns|cname|snapshot)\b/.test(q))return ["DNS tells browsers where to find a domain. A and AAAA point to addresses, MX handles mail, and NS lists nameservers. A snapshot records what Guardian saw at a particular time. Use Check public DNS to save one.",...hint("domains")];
    if(/\b(domain|domains|assets|inventory)\b/.test(q))return [entries.length?"You’re tracking "+names(entries)+". Ask me about a specific one by name.":"Your domain list is empty.",...(entries.length?hint("domains"):add)];
    if(/\b(hello|hey|hi|sup|yo|help|nova|what can you do|who are you|how are you)\b/.test(q))
      return ["Hey! I can help with your workspace. Try “What changed?”, “How do I verify ownership?” or “Show overdue tasks”.",...guide];
    if(/\b(thanks|thank you|bye)\b/.test(q))return ["Anytime! I’ll be here for your next check."];
    const match=classify && predict(q);
    return match ? answer(match,false) : null;
  }
  async function reply(text){
    const turn=conversationId;
    bubble(text,true);field.value="";
    const output=bubble("Thinking…");
    const local=answer(text);
    const current=new AbortController();
    controller=current;
    send.innerHTML=icon("close");send.setAttribute("aria-label","Stop reply");
    const stop=setTimeout(()=>current.abort(),30000);
    try {
      if(!local && mode==="device"){
        const model=session || await window.LanguageModel.create({...options,signal:current.signal,
          initialPrompts:[{role:"system",content:"You are Nova, Guardian’s concise security education assistant. Explain personal domain hygiene in simple English. You cannot access accounts, inspect live systems or change data. Never ask for secrets. Keep answers under 90 words."}]});
        if(turn!==conversationId || current.signal.aborted){model.destroy();return;}
        session=model;
        const stream=model.promptStreaming(text,{signal:current.signal});
        output.textContent="";
        for await (const part of stream) {if(turn!==conversationId)return;output.textContent+=part;scroll();}
      }else {
        const [message,label,action]=local||["I’m in local guide mode. I can explain DNS, verification, alerts, accounts and tasks. Try one of the prompts below.","See quick guide",()=>showDialog("#guide")];
        output.textContent="";
        for(const part of message.match(/\S+\s*/g)||[]){
          if(turn!==conversationId || current.signal.aborted)return;
          output.textContent+=part;
          if(!document.documentElement.classList.contains("paused") && !document.hidden)await new Promise(r=>setTimeout(r,18));
          scroll();
        }
        if(label) output.append(button(label+" →",()=>{chat.close();action();}));
      }
    }catch{
      if(turn!==conversationId)return;
      session?.destroy();session=null;
      output.textContent=current.signal.aborted?"Reply stopped.":"The browser model is unavailable. Try one of the quick prompts below.";
      if(!current.signal.aborted){mode="guide";badge.textContent="Local guide";}
    }finally{
      clearTimeout(stop);
      if(turn===conversationId){
        if(current.signal.aborted) output.textContent="Reply stopped.";
        controller=null;send.innerHTML=icon("send");send.setAttribute("aria-label","Send message");scroll();
      }
    }
  }
  send.onclick=e=>{if(controller){e.preventDefault();controller.abort();}};
  $("#chat-form").onsubmit=e=>{
    e.preventDefault();
    if(!controller && field.value.trim())reply(field.value.trim());
  };
})();
