"use strict";
(() => {
  const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join("");
  const media=matchMedia("(prefers-reduced-motion: reduce)");
  const root=document.documentElement;
  const paused=()=>root.classList.contains("paused");
  let audio=null, sound=false;
  function tone(from,to,duration,volume=.033){
    if(!sound || !audio)return;
    const now=audio.currentTime;
    const oscillator=audio.createOscillator(),gain=audio.createGain();
    oscillator.type="sine";
    oscillator.frequency.setValueAtTime(from,now);
    oscillator.frequency.exponentialRampToValueAtTime(to,now+duration);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(volume,now+.012);
    gain.gain.exponentialRampToValueAtTime(.0001, now+duration);
    oscillator.connect(gain);gain.connect(audio.destination);
    oscillator.start();oscillator.stop(now+duration+.01);
  }
  function switchLabel(id,name,symbol){
    const b=$(id);
    b.title=name;
    b.setAttribute("aria-label",name);
    b.innerHTML=icon(symbol);
  }
  $("#sound").onclick=()=>{
    try{
      audio ||= new AudioContext();
      audio.resume();
      sound=!sound;
      switchLabel("#sound",sound?"Mute sounds":"Enable sounds",sound?"sound":"mute");
      tone(530,940,.18);
    }catch {result.textContent="Sound is unavailable in this browser.";}
  };
  function motion(off){
    root.classList.toggle("paused",off);
    root.classList.toggle("allow-motion",media.matches && !off);
    switchLabel("#motion",off?"Play motion":"Pause motion",off?"play":"pause");
    if(off) {
      document.getAnimations().forEach(a=>{
        if (!a.effect?.target?.classList?.contains("track")) a.cancel();
      });
      $("#wipe").style.clipPath="circle(0%)";
      $(".pixel").style.transform="";
      $(".paper").style.translate="";
    }
  }
  motion(media.matches);
  media.onchange=e=>motion(e.matches);
  $("#motion").onclick=()=>motion(!paused());
  const ease="cubic-bezier(.18,.84,.19,1)";
  const bounce="cubic-bezier(.2,1.5,.42,1)";
  function animate(node,frames,duration,delay=0,easing=ease) {
    if(paused() || !node || !node.animate)return;
    return node.animate(frames,{duration,delay,easing,fill:"backwards"});
  }
  function rise(node,delay=0,duration=600){
    animate(node,[{opacity:0,translate:"0 30px",filter:"blur(5px)"},{opacity:1,translate:"0 0",filter:"blur(0)"}],duration,delay);
  }
  function type(node,delay){
    if(!node.querySelector(".letter")){
      const line=node.firstChild;
      const text=line.textContent;
      node.setAttribute("aria-label",text);
      const bits=Array.from(text,char=>{
        const s=element("span",char===" "?"\u00a0":char);s.setAttribute("aria-hidden","true");s.className="letter";s.style.display="inline-block";return s;
      });
      line.replaceWith(...bits);
    }
    node.querySelectorAll(".letter").forEach((s,i)=>animate(s,
      [{opacity:0,transform:"translate(0,.55em) rotate(7deg)"},{opacity:1,transform:"none"}],600,delay+i*32));
  }
  function enter(page,event){
    if(paused())return;
    if(event){
      const wipe=$("#wipe");
      wipe.getAnimations().forEach(a=>a.cancel());
      const x=event.clientX||innerWidth/2,y=event.clientY||innerHeight/2;
      const base=" at "+x+"px "+y+"px)";
      animate(wipe,[{clipPath:"circle(0%"+base,opacity:.92},{clipPath:"circle(105%"+base,opacity:0}],500);
    }
    if(page.id==="overview"){
      rise($(".intro .kicker"),30);
      type($("#title > span"),90);type($("#title > em"),320);
      rise($(".intro p"),520);
      rise($(".intro .actions"),620);
      animate($(".machine"),[{opacity:0,scale:".76",rotate:"12deg"},{opacity:1,scale:"1",rotate:"0deg"}],850,80);
      animate($(".say"),[{opacity:0,scale:".7"},{opacity:1,scale:"1"}],510,550,bounce);
      $$(".poster").forEach((p,i)=>rise(p,690+i*75));
    }else{
      rise(page.querySelector("h2"));
      if(page.id==="dashboard"){
        const ring=$("#ring");
        animate(ring,[{rotate:"-90deg",scale:".65"},{rotate:"0deg",scale:"1"}],720,160,bounce);
      }
      page.querySelectorAll(".panel,.stats a,#inventory li,#events li,#task-board section,.empty").forEach((el,i)=>rise(el,Math.min(i*55,480),480));
    }
  }
  document.addEventListener("scene",e=>enter(e.detail.page,e.detail.event));
  enter(pages.find(p=>!p.hidden));
  $(".hero").onpointermove=e=>{
    if(paused() || e.pointerType!=="mouse")return;
    const r=$(".screen").getBoundingClientRect();
    const dx=(e.clientX-r.left-r.width/2)/innerWidth,dy=(e.clientY-r.top-r.height/2)/innerHeight;
    $(".pixel").style.transform="translate("+dx*9+"%,"+dy*12+"%)";
    $(".paper").style.translate=dx*14+"px "+dy*20+"px";
  };
  $(".hero").onpointerleave=()=>{$(".pixel").style.transform="";$(".paper").style.translate="";};
  document.addEventListener("click",e=>{
    const target=e.target.closest("button,a,summary");
    if(!target)return;
    if(target.id!=="sound")tone(640,320,.095,.019);
    if(paused() || target.closest("#transport"))return;
    animate(target,[{scale:".95"},{scale:"1"}],290,0,bounce);
    if(!e.detail || e.clientX===0)return;
    const host=target.closest("dialog")||document.body;
    if(host!==document.body)return;
    if (!target.animate) return;
    for(let i=0;i<6;i++){
      const dot=element("i","");
      const theta=i*1.047;
      const x=Math.cos(theta)*31,y=Math.sin(theta)*31;
      dot.style.cssText="pointer-events:none;position:fixed;z-index:15;left:"+e.clientX+"px;top:"+e.clientY+"px;width:5px;height:5px;border-radius:50%;background:"+["#ff4d85","#ffbcd5","#fff4fb"][i%3];
      host.append(dot);
      const effect=animate(dot,[{transform:"scale(1)"},{transform:"translate("+x+"px,"+y+"px) scale(0)",opacity:0}],450);
      effect.onfinish=effect.oncancel=()=>dot.remove();
    }
  },true);

  const slides=[
    ["pink","Save a","domain.","Add a name you control. Keep your inventory together in one browser.","globe"],
    ["apricot","Prove it’s","yours.","Generate a TXT record, publish it with your DNS provider and check it here.","shield"],
    ["violet","Spot the","changes.","Save a DNS baseline. Compare later checks to see what moved.","pulse"],
    ["mint","Plan the","fix.","Turn a change into a task. Pick a priority and mark it done when you’re ready.","task"],
    ["pink","Talk to","Nova.","Ask about your domains, tasks or recent changes. Try “What needs attention?”","nova"]
  ];
  const reel=$("#reel"),tour=$("#tour");
  let index=0,elapsed=0,last=0,playing=false,request=0;
  $("#beats").innerHTML=repeat(slides.length,()=>"<i><b></b></i>");
  const bars=$$("#beats b");
  function progress(){
    bars.forEach((bar,i)=>bar.style.transform="scaleX("+(i<index?1:i===index?elapsed/4000:0)+")");
  }
  function scene(n) {
    index=(n+slides.length)%slides.length;
    elapsed=0;
    progress();
    tone(290,590,.24);
    const [tint,title,accent,copy,graphic]=slides[index];
    const next=element("div","");
    next.className="scene "+tint;
    next.innerHTML='<div class="copy"><span class="eyeline">Guardian / 0'+(index+1)+'</span><h3>'+title+'<em>'+accent+'</em></h3><p>'+copy+'</p></div><div class="cel">'+(graphic==="nova"?'<img src="'+$(".machine img").src+'" alt="">':icon(graphic))+'</div>';
    if(paused())reel.replaceChildren();
    while(reel.children.length>=2)reel.firstChild.remove();
    if(reel.lastChild)reel.lastChild.setAttribute("aria-hidden","true");
    reel.append(next);
    rise(next.querySelector("h3"),130);rise(next.querySelector("em"),260);rise(next.querySelector("p"),360);
    animate(next.querySelector(".cel"),[{rotate:"-22deg",scale:".55"},{rotate:"0deg",scale:"1"}],820,50,bounce);
  }
  function frame(time){
    if(!playing)return;
    if(!document.hidden)elapsed+=Math.min(time-last,120);
    last=time;
    if(elapsed>=4000){
      if(index===slides.length-1){elapsed=4000;progress();play(false);return;}
      scene(index+1);
    }
    progress();
    request=requestAnimationFrame(frame);
  }
  function play(on){
    cancelAnimationFrame(request);
    playing=on;
    if(on){
      if(elapsed>=4000)scene(0);
      last=performance.now();
      request=requestAnimationFrame(frame);
    }
    switchLabel("#play-tour",on?"Pause tour":"Play tour",on?"pause":"play");
  }
  $("#tour-open").onclick=()=>{recording.pause();showDialog("#tour");scene(0);play(!paused());};
  $("#play-tour").onclick=()=>play(!playing);
  $("#previous").onclick=()=>scene(index-1);
  $("#next").onclick=()=>scene(index+1);
  tour.onkeydown=e=>{if(e.key==="ArrowRight")scene(index+1);if(e.key==="ArrowLeft")scene(index-1);};
  tour.onclose=()=>play(false);
})();
