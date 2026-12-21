// Exercise the real browser vault code against the isolated Python test server.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const crypto = require("node:crypto").webcrypto;
const base = "http://127.0.0.1:" + process.argv[2];
const source = fs.readFileSync(require.resolve("../frontend/vault.js"), "utf8");
function tab() {
  const storage = new Map();
  const context = {crypto,location:new URL(base),document:new EventTarget(),navigator:{},
    TextEncoder,TextDecoder,Event,structuredClone,atob,btoa,setInterval(){},setTimeout,
    result:{},isDomainName:s=>s.includes("."),window:Object.assign(new EventTarget(),{isSecureContext:true}),
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    fetch:(path,opts)=>fetch(base+path,opts)};
  return vm.runInNewContext(source+"\nvault",context);
}
(async()=>{
  const a=tab(), b=tab(), email="test@example.com", password=crypto.randomUUID();
  await a.unlock(email,password,"Parvez");
  assert(a.remote);
  await a.write("site.example",()=>({}));
  await a.monitor("site.example","challenge");
  assert(a.domain("site.example").token.startsWith("guardian-"));
  await a.write(null,()=>[{title:"secret reminder",stage:0}]);
  a.demo();assert(a.sample);a.demo();
  await b.unlock(email,password,"");
  assert.equal(b.tasks()[0].title,"secret reminder");
  assert.equal(b.list()[0],"site.example");
  await b.write(null,()=>[]);
  await assert.rejects(a.write(null,()=>[]),/another tab/);
  assert(!a.signedIn);
  b.logout();
  assert(!b.signedIn);
  await b.unlock(email,password,"Browser",true);
  await b.write(null,()=>[{title:"browser only"}]);
  b.logout();
  await b.unlock(email,password,"",true);
  assert.equal(b.tasks()[0].title,"browser only");
  b.logout();
  await b.unlock(email,password,"");
  assert.equal(b.tasks().length,0);
  b.logout();
})().catch(e=>{console.error(e);process.exitCode=1;});
