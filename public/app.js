let token = "";
let demoUsers = [];

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "Authorization": `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function setTab(name) {
  document.querySelectorAll(".tab").forEach(el => {
    el.classList.toggle("active", el.dataset.tab === name);
  });
  document.querySelectorAll(".view").forEach(el => {
    el.classList.toggle("active", el.id === name);
  });
}

document.querySelectorAll(".tab").forEach(el => {
  el.addEventListener("click", () => setTab(el.dataset.tab));
});

function renderTable(rows, columns) {
  if (!rows || !rows.length) return "<p class='muted'>No data</p>";
  return `
    <table class="table">
      <thead>
        <tr>${columns.map(c => `<th>${c.label}</th>`).join("")}</tr>
      </thead>
      <tbody>
        ${rows.map(row => `
          <tr>
            ${columns.map(c => `<td>${row[c.key] ?? ""}</td>`).join("")}
          </tr>
        `).join("")}
      </tbody>
    </table>
  `;
}

async function loadQuickUsers() {
  const data = await api("/api/demo-users");
  demoUsers = data.users;
  const box = document.getElementById("quickUsers");
  box.innerHTML = demoUsers.slice(0, 16).map(u => `
    <div class="quick-user" data-email="${u.email}">
      <strong>${u.email}</strong><br/>
      <span class="muted">${u.linked_accounts_count} accounts · ${u.transactions_count} txns</span>
    </div>
  `).join("");

  document.querySelectorAll(".quick-user").forEach(el => {
    el.addEventListener("click", () => {
      document.getElementById("email").value = el.dataset.email;
      document.getElementById("password").value = "PassidDemo!2026";
    });
  });
}

async function login() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value.trim();
  const status = document.getElementById("loginStatus");
  status.textContent = "Logging in...";

  try {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    token = data.token;
    status.textContent = `Logged in as ${data.user.full_name}`;
    await loadBundle();
  } catch (err) {
    status.textContent = err.message;
  }
}

async function loadBundle() {
  const me = await api("/api/me");
  const profile = await api("/api/profile");
  const rawSummary = await api("/api/raw-summary");
  const linkedItems = await api("/api/linked-items");
  const accounts = await api("/api/accounts");
  const txns = await api("/api/transactions?limit=100&offset=0");
  const webhooks = await api("/api/webhooks?limit=50&offset=0");

  document.getElementById("mUser").textContent = me?.full_name || "-";
  document.getElementById("mScore").textContent = "Calculated in PASSID";
  document.getElementById("mLinked").textContent = linkedItems.length || 0;
  document.getElementById("mTxns").textContent = txns.total || 0;

  document.getElementById("profileBox").textContent = JSON.stringify(profile, null, 2);
  document.getElementById("scoreBox").textContent = JSON.stringify(rawSummary, null, 2);

  document.getElementById("accountsBox").innerHTML = renderTable(accounts, [
    { key: "account_nickname", label: "Nickname" },
    { key: "account_type", label: "Type" },
    { key: "status", label: "Status" },
    { key: "current_balance", label: "Current Balance" },
    { key: "available_balance", label: "Available" }
  ]);

  document.getElementById("txnsBox").innerHTML = renderTable(txns.rows, [
    { key: "posted_at", label: "Posted" },
    { key: "merchant_name", label: "Merchant" },
    { key: "category", label: "Category" },
    { key: "direction", label: "Direction" },
    { key: "amount", label: "Amount" },
    { key: "status", label: "Status" }
  ]);

  document.getElementById("webhooksBox").innerHTML = renderTable(webhooks.rows, [
    { key: "occurred_at", label: "Occurred" },
    { key: "event_type", label: "Event" },
    { key: "item_id", label: "Item" }
  ]);
}

document.getElementById("loginBtn").addEventListener("click", login);
loadQuickUsers().catch(err => {
  document.getElementById("loginStatus").textContent = err.message;
});
