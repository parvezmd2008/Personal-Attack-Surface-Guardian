"use strict";

// Keep guest and legacy browser storage separate from server accounts.
const hosted = location.protocol === "http:" && ["127.0.0.1","localhost"].includes(location.hostname);
async function callGuardian(path, data, token, options={}) {
  const headers = {"Content-Type":"application/json"};
  if (token) headers.Authorization = "Bearer " + token;
  let response;
  try {
    response = await fetch("/api/"+path, {method:path==="workspace"?"PUT":"POST",
      headers, body:JSON.stringify(data), cache:"no-store", credentials:"omit", ...options});
  } catch {
    throw Error("Guardian is offline. Start the local server and try again.");
  }
  const info = await response.json().catch(()=>null);
  if (!response.ok || !info) {
    const err = Error(info?.error || "Guardian couldn't complete the request. Check the server version.");
    err.status = response.status;
    throw err;
  }
  return info;
}
const vault = (() => {
  const prefix = "guardian.inventory.domain.";
  const tasksKey = "guardian.tasks";
  const utf8 = new TextEncoder();
  const b64 = bytes => {
    let out = "";
    for (let i=0; i<bytes.length; i+=8192) out += String.fromCharCode(...bytes.subarray(i, i+8192));
    return btoa(out);
  };
  const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const random = size => crypto.getRandomValues(new Uint8Array(size));
  let active = null, previous = null, queue = Promise.resolve(), busy = 0;
  let version = 0;
  const lock = (id, run) => navigator.locks ? navigator.locks.request(id, run) : run();
  async function derive(password, salt) {
    const raw = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({name:"PBKDF2", salt, iterations:600000, hash:"SHA-256"},
      raw, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
  }
  async function seal(account, data) {
    const iv = random(12);
    const cipher = await crypto.subtle.encrypt({name:"AES-GCM", iv, additionalData:utf8.encode(account.id)},
      account.key, utf8.encode(JSON.stringify(data)));
    return {v:1, salt:b64(account.salt), iv:b64(iv), value:b64(new Uint8Array(cipher))};
  }
  function revoke(account) {
    if (account?.token) {
      callGuardian("logout",{},account.token,{keepalive:true}).catch(()=>{});
      account.token = null;
    }
  }
  async function persist(account, data, remove) {
    if (account.demo) { account.data = data; return; }
    const sealed = await seal(account, data);
    if (account.token) {
      const next = await callGuardian("workspace",{vault:sealed, revision:account.revision,
        remove:remove || undefined},account.token);
      account.revision = next.revision;
      if (remove) delete account.watches[remove];
      account.data = data;
      return;
    }
    const payload = JSON.stringify(sealed);
    await lock(account.id, () => {
      if (localStorage.getItem(account.id) !== account.payload)
        throw Error("Account changed in another tab. Sign in again.");
      localStorage.setItem(account.id, payload);
      account.payload = payload;
      account.data = data;
    });
  }
  function switchTo(next) {
    if (busy) throw Error("Finish the current save first.");
    active = next;
    version++;
    document.dispatchEvent(new Event("workspace-changed"));
  }
  async function unlock(email, password, name, browserOnly=false) {
    if (!window.isSecureContext || !crypto.subtle) throw Error("Use the local Guardian server for private accounts.");
    const hash = await crypto.subtle.digest("SHA-256", utf8.encode(email));
    const id = "guardian.vault." + b64(new Uint8Array(hash));
    if (hosted && !browserOnly) {
      const data = {name,email,domains:{},tasks:[]};
      const salt = random(16);
      const fresh = name ? {id,salt,key:await derive(password,salt)} : null;
      const response = await callGuardian(name?"register":"login", {
        email,password,vault:fresh ? await seal(fresh,data) : undefined
      });
      const remote = {id,token:response.token,revision:response.revision,watches:response.watches};
      try {
        remote.salt = decode(response.vault.salt);
        remote.key = fresh?.key || await derive(password,remote.salt);
        const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(response.vault.iv),
          additionalData:utf8.encode(id)},remote.key,decode(response.vault.value));
        remote.data = JSON.parse(new TextDecoder().decode(plain));
        if (remote.data.email!==email) throw Error("Workspace mismatch.");
        switchTo(remote);
      } catch {
        revoke(remote);
        throw Error("Could not decrypt this workspace. Your saved data is unchanged.");
      }
      return;
    }
    const payload = localStorage.getItem(id);
    let account;
    if (name) {
      if (payload) throw Error("This account already exists here. Sign in instead.");
      const salt = random(16);
      account = {id, salt, payload, key:await derive(password, salt)};
      await persist(account, {name, email, domains:{}, tasks:[]});
    } else {
      try {
        const saved = JSON.parse(payload);
        const salt = decode(saved.salt);
        const key = await derive(password, salt);
        const plain = await crypto.subtle.decrypt({name:"AES-GCM", iv:decode(saved.iv), additionalData:utf8.encode(id)},
          key, decode(saved.value));
        account = {id, salt, key, payload, data:JSON.parse(new TextDecoder().decode(plain))};
      } catch { throw Error("Couldn’t unlock this account. Check your email and password on this device."); }
    }
    switchTo(account);
  }
  function domain(name) {
    if (active) {
      const entry = structuredClone(active.data.domains[name] ?? null);
      const watch = active.watches?.[name];
      if (entry && watch) Object.assign(entry,structuredClone(watch));
      return entry;
    }
    const value = localStorage.getItem(prefix+name);
    return value === "1" ? {} : JSON.parse(value);
  }
  function list() {
    const names = active ? Object.keys(active.data.domains) :
      Object.keys(localStorage).filter(key=>key.startsWith(prefix)).map(key=>key.slice(prefix.length));
    return names.filter(isDomainName).sort();
  }
  function tasks() {
    return active ? structuredClone(active.data.tasks) : JSON.parse(localStorage.getItem(tasksKey) || "[]");
  }
  function enqueue(run) {
    const account = active;
    busy++;
    const operation = queue.then(async () => {
      if (account !== active) throw Error("Workspace changed.");
      return run(account);
    }).catch(err=>{
      if (account?.token && (err.status===401 || err.status===409 && /another tab/.test(err.message))) {
        revoke(account);
        if (account===active) {
          active=null;
          version++;
          document.dispatchEvent(new Event("workspace-changed"));
          setTimeout(()=>{result.textContent=err.message;},0);
        }
      }
      throw err;
    }).finally(()=>busy--);
    queue = operation.catch(()=>{});
    return operation;
  }
  function write(name, change) {
    return enqueue(async account=>{
      if (!account) {
        const key = name ? prefix+name : tasksKey;
        return lock(key, () => {
          const update = change(name ? domain(name) : tasks());
          if (update === null) localStorage.removeItem(key);
          else localStorage.setItem(key, JSON.stringify(update));
        });
      }
      const data = structuredClone(account.data);
      if (name) {
        const update = change(data.domains[name] ?? null);
        if (update === null) delete data.domains[name];
        else data.domains[name] = update;
      } else data.tasks = change(data.tasks);
      await persist(account, data, name && !data.domains[name] ? name : null);
    });
  }
  function monitor(domain, action) {
    return enqueue(async account=>{
      if (!account?.token || domain && !account.data.domains[domain]) throw Error("Reopen this account.");
      const response = await callGuardian(domain?"monitor":"status",{domain,action,revision:account.revision},account.token);
      if (response.revision !== account.revision) {
        throw Object.assign(Error("Workspace changed in another tab. Sign in again."),{status:409});
      }
      const changed = JSON.stringify(response.watches)!==JSON.stringify(account.watches);
      account.watches=response.watches;
      return changed;
    });
  }
  async function syncWatches() {
    if (!active?.token || busy || document.hidden) return;
    try { if (await monitor()) renderInventory(); }
    catch (err) {result.textContent=err.message;}
  }
  setInterval(syncWatches,60000);
  document.addEventListener("visibilitychange",syncWatches);
  function demo() {
    if (busy) return;
    if (active?.demo) {
      const restore = previous;
      previous = null;
      switchTo(restore);
      return;
    }
    const before = h => new Date(Date.now()-3600000*h).toISOString();
    const domains = {};
    ["studio.example","journal.example","lab.example","store.example"].forEach((name,i)=>{
      const snap = j => ({checked:before(j*(12+i*5)+i+.1), state:"Domain resolves",
        records:[name+". A 192.0.2."+ (1+i+(i===1 && j===0 ? 5:0))]});
      domains[name] = {history:Array.from({length:9-i},(_,j)=>snap(j)), baseline:i!==2?snap(5):null,
        verified:i!==2?before(195):null, verificationChecked:before(7+i), monitor:i<2};
    });
    const samples = ["Review the new DNS record","Confirm ownership","Save the first baseline"];
    previous = active;
    switchTo({demo:true,data:{name:"Demo",domains,tasks:samples.map((title,i)=>({
      id:"demo"+i, title, domain:["journal.example","lab.example","store.example"][i],
      stage:i, priority:["High","Normal","Low"][i], due:""
    }))}});
  }
  window.addEventListener("storage", e => {
    const changed = a => a?.id && !a.token && (!e.key || e.key===a.id) && localStorage.getItem(a.id)!==a.payload;
    if (changed(previous)) previous = null;
    if (changed(active)) queue.then(()=>{
      if (changed(active)) { switchTo(null); result.textContent="Account updated elsewhere. Sign in again."; }
    });
    if (!active) renderInventory();
  });
  window.addEventListener("pagehide", () => {
    revoke(active);revoke(previous);
    if (active || previous) { active = previous = null; version++; document.dispatchEvent(new Event("workspace-changed")); }
  });
  window.addEventListener("beforeunload", e=>{ if (busy) {e.preventDefault();e.returnValue=true;} });
  return {list,domain,tasks,write,unlock,demo,monitor,logout:()=>{revoke(active);switchTo(null);},
    get remote(){return !!active?.token;},
    get version(){return version;},get busy(){return busy;},
    get sample(){return !!active?.demo;},get signedIn(){return !!active?.id;},
    get name(){return active?.data.name || "Guest";}, get email(){return active?.data.email || "";}};
})();
