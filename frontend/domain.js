const form = document.querySelector("#domain-form");
const input = document.querySelector("#domain");
const result = document.querySelector("#result");
const formMessage = document.querySelector("#form-message");

function isDomainName(value) {
  const labels = value.split(".");
  const validLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  return value.length <= 253 && labels.length >= 2 &&
    labels.every(label => validLabel.test(label)) &&
    /[a-z]/.test(labels[labels.length - 1]);
}

input.addEventListener("input", () => {
  formMessage.textContent = "";
  submission++;
});

const inventory = document.querySelector("#inventory");
const summary = document.querySelector("#inventory-summary");
const pending = new Map();
const lastAttempt = new Map();
const exportButton = document.querySelector("#export");
const monitorInterval = 15 * 60 * 1000;

const savedDomains = vault.list;
exportButton.onclick = () => {
  try {
    const domains = savedDomains().map(domain => {
      const entry = loadDomain(domain);
      return {domain, verifiedAt: entry.verified || null, baseline: entry.baseline || null,
        snapshots: entry.history || []};
    });
    const report = {demo:vault.sample, exportedAt: new Date().toISOString(), domains};
    const file = new Blob([JSON.stringify(report, null, 2)], {type: "application/json"});
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = vault.sample ? "guardian-sample-domains.json" : "guardian-domain-report.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    result.textContent = "Could not export the inventory.";
  }
};

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function button(label, action) {
  const node = element("button", label);
  node.type = "button";
  node.onclick = action;
  return node;
}

const loadDomain = vault.domain;
function changeEntry(domain, edit) {
  return vault.write(domain, entry => {
    if (!entry) throw Error("Domain removed");
    edit(entry);
    return entry;
  });
}

document.addEventListener("workspace-changed", () => {
  pending.forEach(controller=>controller.abort());
  pending.clear();
  lastAttempt.clear();
  submission++;
});

async function lookup(name, type, signal) {
  const url = new URL(window.location.protocol === "file:"
    ? "https://cloudflare-dns.com/dns-query" : "/api/dns", window.location.href);
  url.search = new URLSearchParams({name, type});
  const response = await fetch(url, {
    headers: {Accept: "application/dns-json"}, signal, credentials: "omit",
    cache: "no-store", referrerPolicy: "no-referrer"
  });
  if (!response.ok) throw new Error("DNS service unavailable");
  const data = await response.json();
  if (data.TC || ![0, 3].includes(data.Status)) throw new Error("Incomplete DNS answer");
  return data;
}

const recordTypes = {A: 1, AAAA: 28, MX: 15, NS: 2};

async function serverCheck(domain, action) {
  if (pending.has(domain)) return;
  const workspace=vault.version;
  const controller=new AbortController();
  pending.set(domain,controller);
  renderInventory();
  try {
    await vault.monitor(domain,action);
    if (workspace!==vault.version) return;
    const entry=loadDomain(domain);
    if (!entry) return;
    result.textContent=entry.error || ({
      challenge:"Copy the TXT record into your DNS settings.",
      verify:domain+" ownership verified.",
      start:"Background checks enabled. The first result will appear shortly.",
      pause:"Background checks paused.",
      check:"Saved the latest DNS snapshot for "+domain+"."
    })[action];
  } catch(err) {
    if (workspace===vault.version) result.textContent=err.message;
  } finally {
    if (pending.get(domain)===controller) {
      pending.delete(domain);
      renderInventory();
      const panel=document.getElementById("verify-"+domain);
      if (panel && action==="challenge") panel.open=true;
    }
  }
}

async function snapshot(domain, signal) {
  const groups = await Promise.all(Object.entries(recordTypes).map(async ([type, code]) => {
    const answer = await lookup(domain, type, signal);
    const values = (answer.Answer || [])
      .filter(record => record.type === code || record.type === 5)
      .map(record => [record.name.toLowerCase(), record.type === 5 ? "CNAME" : type,
        record.data.toLowerCase()].join(" "));
    return {values, missing: answer.Status === 3};
  }));
  if (groups.some(group => group.missing) && !groups.every(group => group.missing)) {
    throw new Error("Inconsistent DNS answers");
  }
  const records = [...new Set(groups.flatMap(group => group.values))].sort();
  const state = groups[0].missing ? "Domain does not resolve" : "Domain resolves";
  return {records, state};
}

async function checkDomain(domain, verify) {
  if (vault.sample) { result.textContent="Leave the demo to run a live check."; return; }
  if (vault.remote) return serverCheck(domain,verify?"verify":"check");
  if (pending.has(domain)) return;
  const workspace = vault.version;
  const original = loadDomain(domain);
  if (!original) return;
  const controller = new AbortController();
  pending.set(domain, controller);
  if (!verify) lastAttempt.set(domain, Date.now());
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    renderInventory();
    let commit;
    let message;
    if (verify) {
      const answer = await lookup("_guardian." + domain, "TXT", controller.signal);
      const found = (answer.Answer || []).some(record => record.type === 16 &&
        record.name.toLowerCase().replace(/\.$/, "") === "_guardian." + domain &&
        record.data.replace(/^"|"$/g, "") === original.token);
      const checked = new Date().toISOString();
      commit = entry => {
        if (entry.token !== original.token) return;
        entry.verified = found ? checked : null;
        entry.verificationChecked = checked;
      };
      message = found ? domain + " ownership verified." : "TXT record for " + domain + " was not found.";
    } else {
      const observed = await snapshot(domain, controller.signal);
      const checked = new Date().toISOString();
      commit = entry => {
        const history = entry.history || [];
        entry.history = [{...observed, checked}, ...history].slice(0, 10);
      };
      message = domain + " DNS snapshot saved.";
    }
    if (workspace===vault.version && !controller.signal.aborted) {
      await changeEntry(domain, commit);
      result.textContent = message;
    }
  } catch {
    if (workspace===vault.version && loadDomain(domain)) {
      result.textContent = "Could not complete the check for " + domain +
        ". Previous results are still available. Check your connection and try again.";
    }
  } finally {
    clearTimeout(timeout);
    controller.abort();
    if (pending.get(domain)===controller) {
      pending.delete(domain);
      renderInventory();
    }
  }
}

function addOwnershipControls(item, domain, entry) {
  const panel = document.createElement("details");
  panel.append(element("summary", "Verify domain control"));
  if (entry.token) {
    panel.append(element("p", "Add this TXT record in your DNS settings, then check it here."),
      element("small", "Full record name"), element("code", "_guardian." + domain),
      element("small", "TXT value"), element("code", entry.token));
    const check = button("Check TXT record", () => checkDomain(domain, true));
    check.disabled = vault.sample || pending.has(domain);
    panel.append(check);
    if (entry.verificationChecked && !entry.verified) {
      panel.append(element("p", "Token not found at the last check. DNS updates can take time."));
    }
  } else {
    panel.append(button("Generate TXT record", async () => {
      if (vault.remote) return serverCheck(domain,"challenge");
      try {
        await changeEntry(domain, current => { current.token ||= "guardian-" + crypto.randomUUID(); });
        renderInventory();
        document.getElementById("verify-" + domain).open = true;
      } catch {
        result.textContent = "Could not save a verification token in this browser.";
      }
    }));
  }
  panel.id = "verify-" + domain;
  item.append(panel);
}

function compareSnapshots(previous, latest) {
  return {
    added: latest.records.filter(value => !previous.records.includes(value)),
    removed: previous.records.filter(value => !latest.records.includes(value)),
    stateChanged: previous.state !== latest.state
  };
}

function showDifferences(panel, difference, previous, latest) {
  if (difference.stateChanged) {
    panel.append(element("p", previous.state + " → " + latest.state));
  }
  for (const [label, records] of [["Added", difference.added], ["Removed", difference.removed]]) {
    if (records.length) panel.append(element("strong", label));
    for (const record of records) panel.append(element("code", record));
  }
}

function addBaseline(item, domain, entry) {
  const latest = entry.history?.[0];
  if (!latest) return;
  const panel = document.createElement("details");
  panel.id = "baseline-" + domain;
  const baseline = entry.baseline;
  let label = "Set a DNS baseline";
  if (baseline) {
    const diff = compareSnapshots(baseline, latest);
    const changed = diff.added.length || diff.removed.length || diff.stateChanged;
    label = changed ? "Changes since your baseline" : "Current DNS matches your baseline";
    if (changed) item.classList.add("changed");
    panel.append(element("summary", label),
      element("p", "Baseline snapshot from " + new Date(baseline.checked).toLocaleString()));
    showDifferences(panel, diff, baseline, latest);
    if (!changed) {
      item.append(panel);
      return;
    }
  } else {
    panel.append(element("summary", label),
      element("p", "Keep the current records as a reference for future checks."));
  }
  panel.append(button(baseline ? "Accept current DNS as baseline" : "Use this snapshot", async () => {
    try {
      await changeEntry(domain, current => { current.baseline = latest; });
      renderInventory();
      result.textContent = "DNS baseline saved for " + domain + ".";
    } catch {
      result.textContent = "This browser could not save the baseline.";
    }
  }));
  item.append(panel);
}

function addHistory(item, history) {
  if (!history.length) return;
  const panel = document.createElement("details");
  panel.id = "history-" + item.dataset.domain;
  panel.append(element("summary", "DNS history (" + history.length + ")"));
  history.forEach((observation, index) => {
    const older = history[index + 1];
    const diff = older && compareSnapshots(older, observation);
    const title = !older ? "Earliest saved snapshot" :
      diff.added.length || diff.removed.length || diff.stateChanged ? "DNS changed" : "No change";
    if (index === 0) {
      const headline = older ? title : "First snapshot saved";
      item.append(element("p", headline + " · " + new Date(observation.checked).toLocaleString()));
    }
    panel.append(element("h4", title + " · " + new Date(observation.checked).toLocaleString()),
      element("small", observation.state));
    if (older) showDifferences(panel, diff, older, observation);
    else for (const record of observation.records) panel.append(element("code", record));
  });
  item.append(panel);
}

function monitorSavedDomains() {
  if (vault.remote || vault.sample || document.visibilityState === "hidden") return;
  try {
    for (const domain of savedDomains()) {
      const entry = loadDomain(domain);
      if (!entry?.monitor || pending.has(domain)) continue;
      const lastCheck = Math.max(
        Date.parse(entry.history?.[0]?.checked || "") || 0,
        lastAttempt.get(domain) || 0
      );
      if (Date.now() - lastCheck >= monitorInterval) checkDomain(domain, false);
    }
  } catch {
    result.textContent = "Could not read saved domains for monitoring.";
  }
}

setInterval(monitorSavedDomains, 60 * 1000);
document.addEventListener("visibilitychange", monitorSavedDomains);

function renderInventory() {
  const open = new Set(Array.from(inventory.querySelectorAll("details[open]"), node => node.id));
  const focused = document.activeElement;
  const focusedCard = focused.closest("#inventory li");
  const focusedPanel = focused.closest("details")?.id;
  inventory.replaceChildren();
  try {
    const domains = savedDomains();
    exportButton.hidden = domains.length === 0;
    summary.textContent = "";
    const entries = [];
    for (const domain of domains) {
      let entry;
      try { entry=loadDomain(domain); }
      catch { summary.textContent="One or more saved domains could not be read."; continue; }
      if (!entry) continue;
      entries.push({domain, entry});
      const item = document.createElement("li");
      item.dataset.domain = domain;
      const remove = document.createElement("button");
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove " + domain);
      remove.onclick = () => {
        const dialog = document.querySelector("#confirm");
        document.querySelector("#remove-message").textContent = "Remove "+domain+" and its DNS history? Related tasks will remain.";
        document.querySelector("#remove-domain").onclick = async () => {
          try {
            pending.get(domain)?.abort();
            lastAttempt.delete(domain);
            await vault.write(domain, () => null);
            dialog.close();
            renderInventory();
            result.textContent = domain + " removed.";
          } catch { dialog.close(); result.textContent = "Could not remove the domain."; }
        };
        dialog.showModal();
      };
      const status = document.createElement("small");
      status.textContent = entry.verified ? "TXT verified on " + new Date(entry.verified).toLocaleDateString() : "Ownership unverified";
      const check = button(pending.has(domain) ? "Checking…" : "Check public DNS", () => checkDomain(domain, false));
      check.disabled = vault.sample || pending.has(domain) || vault.remote && !entry.verified;
      if (vault.sample) check.textContent = "Sample DNS only";
      if (pending.has(domain)) item.classList.add("checking");
      if (entry.monitor) item.classList.add("monitored");
      if (entry.verified) item.classList.add("verified");
      remove.className = "remove";
      item.append(remove, element("h3", domain), status, check);
      const monitor = button(entry.monitor ? "Pause checks" : vault.remote ? "Enable background checks" : "Auto-check while open", async () => {
        if (vault.remote) return serverCheck(domain, entry.monitor?"pause":"start");
        try {
          await changeEntry(domain, current => { current.monitor = !current.monitor; });
          const current = loadDomain(domain);
          renderInventory();
          result.textContent = current.monitor
            ? "Guardian will check " + domain + " about every 15 minutes while this tab is open."
            : "Timed checks paused for " + domain + ".";
          if (current.monitor) monitorSavedDomains();
        } catch {
          result.textContent = "Could not change timed checks for " + domain + ".";
        }
      });
      monitor.disabled = vault.sample || vault.remote && (!entry.verified || pending.has(domain));
      monitor.className = "secondary monitor";
      item.append(monitor);
      if (vault.remote && !entry.verified) item.append(element("small","Verify domain control below to unlock DNS checks."));
      if (vault.remote && entry.token) item.append(element("small","The local server stores this domain, TXT challenge and public DNS history separately from your encrypted workspace."));
      if (entry.error) item.append(element("p",entry.error));
      if (entry.monitor && !vault.sample) item.append(element("small", vault.remote ?
        "Checks run about every 15 minutes while the server is running, even with this tab closed." :
        "Automatic checks active while this tab is open"));
      if (!vault.sample) addOwnershipControls(item, domain, entry);
      item.append(button("Create task", () => editTask(null, domain)));
      addBaseline(item, domain, entry);
      addHistory(item, entry.history || []);
      for (const panel of item.querySelectorAll("details")) panel.open = open.has(panel.id);
      inventory.append(item);
    }
    document.dispatchEvent(new CustomEvent("inventory-rendered", {detail: entries}));
    if (focusedCard) {
      const card = Array.from(inventory.children).find(node =>
        node.dataset.domain === focusedCard.dataset.domain);
      const panel = focusedPanel ? document.getElementById(focusedPanel) : null;
      const target = card && Array.from(card.querySelectorAll("button, summary")).find(node =>
        !node.disabled && node.tagName === focused.tagName && node.textContent === focused.textContent);
      (target || panel?.querySelector("summary") || card?.querySelector("summary") || input).focus();
    }
  } catch {
    summary.textContent = "Browser storage is unavailable. Open Guardian in a browser with local storage enabled.";
  }
}

let submission = 0;
document.addEventListener("DOMContentLoaded", () => {
  renderInventory();
  monitorSavedDomains();
});


form.addEventListener("submit", async event => {
  event.preventDefault();
  const current = ++submission;
  const domain = input.value.trim().toLowerCase();
  if (event.submitter?.id === "save") {
    if (vault.remote && domain.length>243) {
      formMessage.textContent="Leave room for the _guardian prefix. Use up to 243 characters.";
      return;
    }
    if (!isDomainName(domain)) {
      formMessage.textContent = "Enter a domain such as example.com.";
      return;
    }
    try {
      if (loadDomain(domain)) {
        formMessage.textContent = domain + " is already in your inventory.";
        return;
      }
      await vault.write(domain, existing => {
        if (existing) throw Error("Already saved");
        return {};
      });
      document.querySelector("#filter").value = "all";
      document.querySelector("#search-box").value = "";
      renderInventory();
      document.querySelector("#add-dialog").close();
      result.textContent = domain + " saved.";
      document.querySelector('nav a[href="#domains"]').click();
    } catch (err) {
      formMessage.textContent = vault.remote ? err.message : "Could not save the domain.";
    }
    return;
  }
  if (!vault.sample && window.location.protocol !== "file:") {
    formMessage.textContent = "Checking domain format...";
    try {
      const response = await fetch("/api/preview?" + new URLSearchParams({domain}));
      const preview = await response.json();
      if (current === submission && input.value.trim().toLowerCase() === domain) {
        formMessage.textContent = preview.message;
      }
    } catch {
      if (current === submission && input.value.trim().toLowerCase() === domain) {
        formMessage.textContent = "Could not reach Guardian. Check that the local server is running.";
      }
    }
    return;
  }
  formMessage.textContent = isDomainName(domain)
    ? domain + " — ownership has not been verified."
    : "Enter a domain such as example.com.";
});
