"use strict";
(() => {
  const root = document.documentElement;
  const layer = document.querySelector(".ambient");
  const canvas = document.getElementById("tide");
  const ctx = canvas.getContext("2d");
  const toggle = document.getElementById("backdrop");
  const controls = document.querySelector(".switches");
  const home = document.getElementById("overview");
  const picker=document.getElementById("highlight");
  const colors={violet:"194,162,255",gold:"255,218,133",ice:"140,238,255",pink:"255,173,207"};
  try {const saved=localStorage.getItem("guardian.highlight"); if(Object.hasOwn(colors,saved)) picker.value=saved;} catch {}
  const tint=()=>root.style.setProperty("--highlight","rgb("+colors[picker.value]+")");
  tint();
  picker.onchange=()=>{tint();resize();try{localStorage.setItem("guardian.highlight",picker.value);}catch{}};
  const key = "guardian.backdrop";
  let request = 0, last = 0, seconds = 0;
  let width = 1, height = 1, ink, shine;
  let news = false;
  const still = () => root.classList.contains("paused");
  const running = () => !still() && !document.hidden;
  const { sin, cos, PI } = Math;

  // A set of continuous strands folds into a ribbon where the signed spread changes sign.
  function draw(t) {
    if (!ctx || news) return;
    const compact = width <= 740;
    const h = compact ? Math.min(930, height) : Math.min(height, 920, Math.max(660, width * .65));
    const mid = compact ? h * .68 : h * .425;
    const amplitude = h * (compact ? .105 : .146);
    const count = compact ? 44 : 61;
    const steps = compact ? 64 : 116;
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = compact ? .8 : .92;
    ctx.globalCompositeOperation = "lighter";
    const tracks = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = u * 2 * PI;
      tracks.push({
        x: width * u,
        y: mid + amplitude * (sin(a * 1.13 - .56 + .44 * sin(t * .48)) + .27 * cos(a * 2.4 + t * .62)),
        spread: amplitude * (.88 * cos(a * 1.39 + .76 * sin(t * .55)) + .34 * sin(a * 2.3 - t * .45)),
        twist: amplitude * .31 * sin(a * 2.14 + t * .4),
        glint: a * 1.85 - t * .84
      });
    }
    for (let j = 0; j < count; j++) {
      const ratio = j / (count - 1);
      const v = ratio * 2 - 1;
      const arch = 1 - v * v;
      const offset = v * 2.1;
      ctx.globalAlpha = .29 + .33 * Math.pow(Math.abs(v), 3) + .11 * cos(v * 8 + t);
      ctx.strokeStyle = (j === 0 || j === count - 1 || j === Math.floor(count * .57)) ? shine : ink;
      ctx.beginPath();
      for (const p of tracks) {
        const y = p.y + p.spread * v + p.twist * arch + amplitude * .12 * sin(p.glint + offset);
        ctx.lineTo(p.x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function tick(now) {
    const fps = home.hidden ? 18 : 30;
    if (!last || now - last >= 1000 / fps - 1) {
      if (last) seconds += Math.min(now - last, 90) / (home.hidden ? 2000 : 1000);
      last = now;
      draw(seconds);
    }
    request = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(request);
    last = 0;
    layer.classList.toggle("idle", !running());
    if (ctx && !news && running()) request = requestAnimationFrame(tick);
    else draw(seconds);
  }
  function resize() {
    if (!ctx) return;
    width = Math.max(1, layer.clientWidth);
    height = Math.max(1, layer.clientHeight);
    const scale = Math.min(devicePixelRatio || 1, 1.6, Math.sqrt(2100000 / (width * height)));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ink = ctx.createLinearGradient(0, 0, width, 0);
    shine = ctx.createLinearGradient(0, 0, width, 0);
    const stops = width <= 740 ? [ .51, .25, .2, .38, .68 ] : [ .48, .04, .37, .67, .66 ];
    stops.forEach((opacity, i) => {
      ink.addColorStop(i / 4, "rgba("+(i>=3?colors[picker.value]:"241,27,101")+"," + opacity + ")");
      shine.addColorStop(i / 4, "rgba(255,142,178," + Math.min(.95, opacity * 1.85) + ")");
    });
    draw(seconds);
  }

  // Three identical sheets per roll keep the seam off screen even on a tall phone.
  function printEditions() {
    const press = layer.querySelector(".press");
    if (press.querySelector(".track")) return;
    const original = press.querySelector(".edition");
    const story = [
      "Every address on the web has a story. Behind the familiar name are records that point a visitor to a site, carry the mail and mark the boundaries of a digital home. Those records can change quietly while the pages still look the same.",
      "A point of reference makes it easier to tell what has moved. Keep a note of the day a name was registered, who looks after it and when it needs to be renewed. The next person to read those notes might be you.",
      "From the desk of the editor, a weekly review starts with the smallest changes. A new address might belong to a planned move. A missing entry is a reason to check the notes before accepting the next edition.",
      "A shared journal turns a handful of questions into a short list for the week ahead. Record the reason for a change, choose a date to revisit it and leave a clear trail for the next review."
    ].join(" ") + " ";
    for (const section of original.querySelectorAll(".columns")) {
      section.prepend(story.slice(0, story.indexOf("From the desk")));
      section.append(story.slice(story.indexOf("From the desk")) + story.repeat(2));
    }
    const features = ["Life online", "In the loop", "On record"];
    features.forEach((feature, n) => {
      const track = document.createElement("div");
      track.className = "track";
      const copy = original.cloneNode(true);
      copy.querySelector(".headline").textContent = feature;
      copy.querySelector(".small-type").textContent = ["Behind the domain", "The privacy pages", "The weekly review"][n];
      track.append(copy, copy.cloneNode(true), copy.cloneNode(true));
      press.append(track);
    });
    original.remove();
  }
  function select(useNews) {
    news = useNews;
    if (news) printEditions();
    layer.classList.toggle("newsprint", news);
    toggle.querySelector("use").setAttribute("href", news ? "#news" : "#waves");
    toggle.querySelector("span").textContent = news ? "Newsprint" : "Waves";
    const label = news ? "Switch to waves" : "Switch to newsprint";
    toggle.title = label;
    toggle.setAttribute("aria-label", (news ? "Newsprint" : "Waves") + " background. " + label);
    sync();
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  resize();
  select(saved === "newsprint" || !ctx);
  toggle.addEventListener("click", () => {
    select(!news);
    try { localStorage.setItem(key, news ? "newsprint" : "waves"); } catch {}
  });
  new ResizeObserver(resize).observe(layer);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["class"] });
  // Keep one set of controls and one motion state across the entire app.
  function positionControls() {
    if (home.hidden) document.querySelector("footer").lastElementChild.before(controls);
    else home.querySelector(".hero").append(controls);
  }
  positionControls();
  new MutationObserver(positionControls).observe(home, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("visibilitychange", sync);

  // Keep the specular highlight on the glass directly under the mouse.
  for (const tile of document.querySelectorAll(".poster")) {
    function reset() {
      for (const prop of ["--px", "--py", "--rx", "--ry"]) tile.style.removeProperty(prop);
    }
    tile.addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse" || still()) return;
      const r = tile.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      tile.style.setProperty("--px", (100 * x).toFixed(1) + "%");
      tile.style.setProperty("--py", (100 * y).toFixed(1) + "%");
      tile.style.setProperty("--rx", ((.5 - y) * 6).toFixed(2) + "deg");
      tile.style.setProperty("--ry", ((x - .5) * 7).toFixed(2) + "deg");
    });
    tile.addEventListener("pointerleave", reset);
    tile.addEventListener("pointercancel", reset);
  }
})();
