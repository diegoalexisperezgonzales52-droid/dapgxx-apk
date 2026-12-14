
/* DAPGXX_READ_CACHE */
const __dapgReadCache = new Map();
const __DAPG_CACHE_TTL_MS = 12000;
async function cachedFetchJson(url, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  if (method !== "GET") {
    __dapgReadCache.clear();
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }
  const tokenKey = options.headers?.Authorization || options.headers?.authorization || "";
  const key = method + ":" + url + ":" + tokenKey;
  const hit = __dapgReadCache.get(key);
  if (hit && Date.now() - hit.ts < __DAPG_CACHE_TTL_MS) {
    return hit.payload;
  }
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  const payload = { ok: res.ok, status: res.status, data };
  if (res.ok) {
    __dapgReadCache.set(key, { ts: Date.now(), payload });
  }
  return payload;
}


let token="";
let currentRole="";

let soundEnabled = true;

function playConfirmSound() {
  if (!soundEnabled) return;
  try {
    const audio = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.frequency.value = 740;
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.18);
    oscillator.onended = () => audio.close();
  } catch {
    const existing = document.getElementById("dapg-announcement-banner");
    if (existing && existing.dataset.hasAlert === "1") {
      existing.classList.remove("hidden");
      existing.style.display = "block";
    }
  }
}

function msg(t) {
  const box = document.getElementById("message");
  if (!box) return;
  box.textContent = t;
  box.style.animation = "none";
  void box.offsetWidth;
  box.style.animation = "appear .3s ease";
  box.style.color = t.includes("❌") ? "#ff7777" :
    t.includes("✅") ? "#65ed91" : "#ffffff";
  if (t.includes("✅")) playConfirmSound();
}

function showRegister(){loginBox(false);document.getElementById("register").classList.remove("hidden");msg("")}
function showLogin(){document.getElementById("register").classList.add("hidden");loginBox(true);msg("")}
function loginBox(show){document.getElementById("login").classList.toggle("hidden",!show)}
async function login(){
try{
const r=await fetch("/api/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:document.getElementById("username").value,password:document.getElementById("password").value})});
const rawTxt=await r.text();let d={};try{d=rawTxt?JSON.parse(rawTxt):{}}catch{throw Error(rawTxt||"Respuesta inválida del servidor")}
if(!r.ok)throw Error(d.error||"No se pudo iniciar sesión");
token=d.token;
currentRole=d.role;
window.currentRole=d.role;
window.currentUser=d.username;
window.currentRole=d.role;
window.currentUser=d.username;
const adminButton=document.querySelector("#clan-menu [data-view=admin]");
if(adminButton) adminButton.hidden = !["owner","coleader","dean"].includes(currentRole);
document.getElementById("login").classList.add("hidden");
document.getElementById("register").classList.add("hidden");
document.getElementById("panel").classList.remove("hidden");
renderAnnouncementBanner();
document.getElementById("welcome").textContent="Hola, qué tal, bienvenido "+d.username;
try{await loadMembers()}catch{}
msg("");
}catch(e){msg(e.message)}
}
async function register(){
try{
const r=await fetch("/api/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:document.getElementById("newuser").value,password:document.getElementById("newpass").value})});
const d=await r.json();if(!r.ok)throw Error(d.error||"Error al registrarse");
showLogin();msg("Cuenta creada. Ya puedes iniciar sesión.");
}catch(e){msg(e.message)}
}
async function sendHonor(){
try{
const amount=Number(document.getElementById("amount").value);
const r=await fetch("/api/honor",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({amount})});
const d=await r.json();if(!r.ok)throw Error(d.error||"No se pudo guardar");if(typeof __dapgReadCache!=="undefined")__dapgReadCache.clear();
msg(d.message ? "✅ " + d.message : "¡Honor registrado correctamente!");
}catch(e){msg(e.message)}
}
function logout(){token="";document.getElementById("panel").classList.add("hidden");const mc=document.getElementById("menu-content");if(mc){mc.innerHTML="";mc.classList.add("hidden");}if(typeof syncApplicationsListButton==="function")syncApplicationsListButton();loginBox(true);msg("Sesión cerrada")}

document.querySelector('#login button').addEventListener('click', login);
document.querySelectorAll('#login button')[1].addEventListener('click', showRegister);
document.querySelector('#register button').addEventListener('click', register);
document.querySelectorAll('#register button')[1].addEventListener('click', showLogin);
document.querySelector('#panel button').addEventListener('click', sendHonor);
document.querySelectorAll('#panel button')[1].addEventListener('click', logout);

async function loadMembers(){
  /* Evitar duplicado Miembros del clan */
  const existingMenuCard = document.querySelector('#menu-content .card');
  if (existingMenuCard && existingMenuCard.textContent.includes('Miembros del clan')) return;
  try {
    const r = await cachedFetchJson("/api/members", {
      headers: {"Authorization": "Bearer " + token}
    });
    const members = r.data;
    if (!r.ok) throw Error(members.error || "Error al cargar miembros");

    let box = document.getElementById("members");
    if (!box) {
      box = document.createElement("section");
      box.id = "members";
      box.className = "card";
      document.getElementById("panel").appendChild(box);
    }

    box.innerHTML = "<h2>Miembros del clan</h2>";
    if (!members.length) {
      box.innerHTML += "<p>Todavía no hay miembros.</p>";
      return;
    }

    members.forEach(member => {
      const item = document.createElement("p");
      item.textContent = member.username + " — " + member.role;
      box.appendChild(item);
    });
  } catch (e) {
    msg(e.message);
  }
}

document.querySelectorAll('#clan-menu button').forEach(button => {
  button.addEventListener('click', async () => {
    const view = button.dataset.view;
    const content = document.getElementById('menu-content');

    content.classList.remove('hidden');
    content.textContent = 'Cargando...';

    if (view === 'ranking') {
      await loadRanking(content);
    } else if (view === 'history') {
      await loadHistory(content);
    } else if (view === 'admin') {
      content.replaceChildren();
      await renderAnnouncementEditor(content);
      await renderAdminDashboard(content);
      await loadHonorReviews(content);
    } else if (view === 'ratings') {
      content.replaceChildren();
      await renderRatingsSection(content);
    } else if (view === 'members') {
      const panelMembers = document.getElementById('members');
      if (panelMembers) panelMembers.remove();
      try {
        const r = await cachedFetchJson('/api/members', {
          headers: { Authorization: 'Bearer ' + token }
        });
        const members = r.data;
        if (!r.ok) throw Error(members.error || 'Error al cargar');

        content.replaceChildren();
        const heading = document.createElement('h2');
        heading.textContent = 'Miembros del clan';
        content.appendChild(heading);

        members.forEach(member => {
          const item = document.createElement('p');
          item.textContent = member.username + ' — ' + member.role;
          content.appendChild(item);
        });

        if (!members.length) content.append('Todavía no hay miembros.');
      } catch (e) {
        content.textContent = e.message;
      }
    }
  });
});


async function loadRanking(content) {
  try {
    const r = await cachedFetchJson('/api/ranking', {
      headers: { Authorization: 'Bearer ' + token }
    });
    const ranking = r.data;
    if (!r.ok) throw Error(ranking.error || 'Error al cargar ranking');

    content.replaceChildren();
    const title = document.createElement('h2');
    title.textContent = '🏆 Clasificación del clan';
    content.appendChild(title);

    ranking.forEach((player, index) => {
      const item = document.createElement('p');
      item.textContent = `${index + 1}. ${player.username} — ${player.totalHonor} honor`;
      content.appendChild(item);
    });

    if (!ranking.length) content.append('Todavía no hay jugadores.');
  } catch (e) {
    content.textContent = e.message;
  }
}

async function loadHistory(content) {
  content.innerHTML = '<h3>📅 Mi historial</h3><p>Cargando...</p>';

  try {
    const response = await cachedFetchJson('/api/history', {
      headers: { Authorization: `Bearer ${token}` }
    });

    const history = response.data;

    if (!response.ok) {
      content.innerHTML = '<p>No se pudo cargar el historial.</p>';
      return;
    }

    content.innerHTML = '<h3>📅 Mi historial</h3>';

    if (!history.length) {
      content.innerHTML += '<p>Aún no tienes registros de honor.</p>';
      return;
    }

    history.forEach(item => {
      const entry = document.createElement('p');
      const statusNames = {
        pending: '⏳ Pendiente de revisión',
        approved: '✅ Aprobado',
        rejected: '❌ Rechazado'
      };

      const status = item.status || 'approved';
      entry.textContent = `${item.date} — ${item.amount} de honor — ${statusNames[status] || status}`;

      if (status === 'pending' && ['owner', 'coleader', 'dean'].includes(currentRole)) {
        const quickApprove = document.createElement('button');
        quickApprove.textContent = '✅ Aprobar este honor';
        quickApprove.style.marginLeft = '8px';
        quickApprove.addEventListener('click', async () => {
          await reviewHonor(item.id, 'approved', '', content);
          await loadHistory(content);
        });
        entry.appendChild(quickApprove);
      }

      if (status === 'rejected' && item.reviewReason) {
        const reason = document.createElement('small');
        reason.textContent = 'Motivo: ' + item.reviewReason;
        entry.appendChild(document.createElement('br'));
        entry.appendChild(reason);
      }

      content.appendChild(entry);
    });
  } catch {
    content.innerHTML = '<p>Error de conexión.</p>';
  }
}




async function renderRatingsSection(content) {
  const box = document.createElement("section");
  box.className = "card";
  box.innerHTML = "<h2>⭐ Calificar integrantes</h2><p>Cargando miembros...</p>";
  content.appendChild(box);

  try {
    const [membersRes, ratingsRes] = await Promise.all([
      fetch("/api/members", { headers: { Authorization: "Bearer " + token } }),
      fetch("/api/ratings", { headers: { Authorization: "Bearer " + token } }).catch(() => null)
    ]);

    const memRaw = await membersRes.text();
    let members = [];
    try { members = memRaw ? JSON.parse(memRaw) : []; } catch { throw Error(memRaw || "Respuesta inválida en miembros"); }
    if (!membersRes.ok) throw Error(members.error || "No se pudieron cargar los miembros");

    let ratingsList = [];
    if (ratingsRes && ratingsRes.ok) {
      const rRaw = await ratingsRes.text();
      try { ratingsList = rRaw ? JSON.parse(rRaw) : []; } catch {}
    }

    box.innerHTML = "";
    const h2 = document.createElement("h2");
    h2.textContent = "⭐ Calificar integrantes";
    box.appendChild(h2);

    const form = document.createElement("div");
    form.style.cssText = "display:flex;flex-direction:column;gap:10px;margin-top:10px;";

    const selectUser = document.createElement("select");
    selectUser.style.cssText = "padding:8px;border-radius:8px;";
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "Selecciona un integrante...";
    selectUser.appendChild(defaultOpt);

    members.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.username + (m.role ? " (" + m.role + ")" : "");
      selectUser.appendChild(opt);
    });

    const selectStars = document.createElement("select");
    selectStars.style.cssText = "padding:8px;border-radius:8px;";
    [5, 4, 3, 2, 1].forEach(n => {
      const opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = "⭐".repeat(n) + " (" + n + " estrellas)";
      selectStars.appendChild(opt);
    });

    const submitBtn = document.createElement("button");
    submitBtn.type = "button";
    submitBtn.textContent = "✅ Guardar calificación";
    submitBtn.addEventListener("click", async () => {
      const userId = selectUser.value;
      const stars = Number(selectStars.value);
      if (!userId) {
        msg("❌ Selecciona un integrante primero");
        return;
      }
      submitBtn.disabled = true;
      try {
        const res = await fetch("/api/ratings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token
          },
          body: JSON.stringify({ userId, stars })
        });
        const raw = await res.text();
        let data = {};
        try { data = raw ? JSON.parse(raw) : {}; } catch { throw Error(raw || "Error al calificar"); }
        if (!res.ok) throw Error(data.error || "No se pudo guardar la calificación");
        if (typeof __dapgReadCache !== "undefined") __dapgReadCache.clear();
        msg("✅ Calificación guardada (" + stars + " ⭐)");
        content.innerHTML = "";
        await renderRatingsSection(content);
      } catch (err) {
        msg("❌ " + err.message);
      } finally {
        submitBtn.disabled = false;
      }
    });

    form.appendChild(selectUser);
    form.appendChild(selectStars);
    form.appendChild(submitBtn);
    box.appendChild(form);

    if (Array.isArray(ratingsList) && ratingsList.length) {
      const listTitle = document.createElement("h3");
      listTitle.textContent = "Historial de calificaciones";
      listTitle.style.marginTop = "16px";
      box.appendChild(listTitle);

      ratingsList.slice().reverse().forEach(item => {
        const row = document.createElement("p");
        row.style.margin = "6px 0";
        row.textContent = (item.username || "Jugador") + " — " + "⭐".repeat(Number(item.stars || 0)) + " (" + (item.stars || 0) + "/5)";
        box.appendChild(row);
      });
    }
  } catch (err) {
    box.innerHTML = "<h2>⭐ Calificar integrantes</h2><p>" + err.message + "</p>";
  }
}


async function editHonorRecord(id, currentAmount, content) {
  const nextVal = window.prompt("Nueva cantidad de honor:", String(currentAmount ?? 0));
  if (nextVal === null) return;
  const amount = Number(nextVal);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 100000) {
    msg("❌ Cantidad de honor inválida");
    return;
  }
  try {
    const r = await fetch("/api/honor/" + encodeURIComponent(id), {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token
      },
      body: JSON.stringify({ amount })
    });
    const raw = await r.text();
    let d = {};
    try { d = raw ? JSON.parse(raw) : {}; } catch { throw Error(raw || "Error al actualizar"); }
    if (!r.ok) throw Error(d.error || "No se pudo actualizar el registro");
    if (typeof __dapgReadCache !== "undefined") __dapgReadCache.clear();
    msg("✅ " + (d.message || "Honor actualizado"));
    if (content) {
      content.innerHTML = "";
      await renderAdminDashboard(content);
      await loadHonorReviews(content);
    }
  } catch (e) {
    msg("❌ " + e.message);
  }
}

async function deleteHonorRecord(id, content) {
  try {
    const r = await fetch("/api/honor/" + encodeURIComponent(id), {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token }
    });
    const raw = await r.text();
    let d = {};
    try { d = raw ? JSON.parse(raw) : {}; } catch { throw Error(raw || "Error al eliminar"); }
    if (!r.ok) throw Error(d.error || "No se pudo eliminar el registro");
    if (typeof __dapgReadCache !== "undefined") __dapgReadCache.clear();
    msg("✅ " + (d.message || "Registro eliminado"));
    if (content) {
      content.innerHTML = "";
      await renderAdminDashboard(content);
      await loadHonorReviews(content);
    }
  } catch (e) {
    msg("❌ " + e.message);
  }
}

async function renderAdminDashboard(content) {
  const board = document.createElement("section");
  board.className = "card";
  board.innerHTML = "<h2>📊 Tablero de Honor del Clan</h2><p>Cargando métricas...</p>";
  content.appendChild(board);

  try {
    const [honorRes, usersRes] = await Promise.all([
      fetch("/api/honor", { headers: { Authorization: "Bearer " + token } }),
      fetch("/api/members", { headers: { Authorization: "Bearer " + token } })
    ]);
    const honorRaw = await honorRes.text();
    const usersRaw = await usersRes.text();
    const honorList = honorRaw ? JSON.parse(honorRaw) : [];
    const usersList = usersRaw ? JSON.parse(usersRaw) : [];
    if (!honorRes.ok) throw Error(honorList.error || "No se pudo cargar el tablero");

    const nameById = new Map(usersList.map(u => [u.id, u.username]));
    const approvedTotal = honorList.filter(h => h.status === "approved").reduce((acc, h) => acc + Number(h.amount || 0), 0);
    const pendingTotal = honorList.filter(h => h.status === "pending").reduce((acc, h) => acc + Number(h.amount || 0), 0);

    const byUser = new Map();
    honorList.forEach(h => {
      if (h.status !== "approved") return;
      const uname = nameById.get(h.userId) || h.username || "Jugador";
      byUser.set(uname, (byUser.get(uname) || 0) + Number(h.amount || 0));
    });
    const chartRows = Array.from(byUser.entries()).sort((a, b) => b[1] - a[1]);
    const maxVal = Math.max(1, ...chartRows.map(r => r[1]), approvedTotal, pendingTotal);

    board.innerHTML = "";
    const heading = document.createElement("h2");
    heading.textContent = "📊 Tablero de Honor del Clan";
    board.appendChild(heading);

    const kpis = document.createElement("div");
    kpis.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:12px 0;";
    kpis.innerHTML = [
      '<div class="card" style="margin:0;padding:10px;"><strong>Aprobado</strong><div style="font-size:1.25rem;margin-top:4px;">' + approvedTotal + '</div></div>',
      '<div class="card" style="margin:0;padding:10px;"><strong>Pendiente</strong><div style="font-size:1.25rem;margin-top:4px;">' + pendingTotal + '</div></div>',
      '<div class="card" style="margin:0;padding:10px;"><strong>Registros</strong><div style="font-size:1.25rem;margin-top:4px;">' + honorList.length + '</div></div>'
    ].join("");
    board.appendChild(kpis);

    const chartBox = document.createElement("div");
    chartBox.style.cssText = "margin-top:14px;";
    const chartTitle = document.createElement("h3");
    chartTitle.textContent = "Gráfico de honor aprobado por jugador";
    chartTitle.style.marginBottom = "10px";
    chartBox.appendChild(chartTitle);

    if (!chartRows.length) {
      const p = document.createElement("p");
      p.textContent = "Aún no hay honor aprobado para graficar.";
      chartBox.appendChild(p);
    } else {
      chartRows.forEach(([uname, total]) => {
        const pct = Math.max(6, Math.round((total / maxVal) * 100));
        const row = document.createElement("div");
        row.style.marginBottom = "10px";
        row.innerHTML =
          '<div style="display:flex;justify-content:space-between;font-size:0.9rem;margin-bottom:4px;">' +
          '<span>' + uname + '</span><strong>' + total + ' honor</strong></div>' +
          '<div style="width:100%;height:12px;background:rgba(255,255,255,0.1);border-radius:999px;overflow:hidden;">' +
          '<div style="width:' + pct + '%;height:100%;background:linear-gradient(90deg,#38bdf8,#4ade80);border-radius:999px;"></div></div>';
        chartBox.appendChild(row);
      });
    }
    board.appendChild(chartBox);

    // Lista completa con botón para eliminar cualquier registro (incluso aprobado)
    const allBox = document.createElement("div");
    allBox.style.marginTop = "18px";
    const allTitle = document.createElement("h3");
    allTitle.textContent = "🗂️ Todos los registros (aprobar o eliminar)";
    allBox.appendChild(allTitle);

    if (!honorList.length) {
      const emptyAll = document.createElement("p");
      emptyAll.textContent = "No hay registros de honor.";
      allBox.appendChild(emptyAll);
    } else {
      honorList.slice().reverse().forEach(rec => {
        const item = document.createElement("div");
        item.className = "card";
        item.style.cssText = "margin-top:8px;padding:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;";
        const who = nameById.get(rec.userId) || rec.username || "Jugador";
        const info = document.createElement("div");
        info.innerHTML = "<strong>" + who + "</strong> — " + rec.amount + " honor — <span>" + (rec.date || "") + "</span> <em>(" + rec.status + ")</em>";

        const actionsWrap = document.createElement("div");
        actionsWrap.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "secondary";
        editBtn.textContent = "✏️ Editar";
        editBtn.addEventListener("click", async () => {
          editBtn.disabled = true;
          await editHonorRecord(rec.id, rec.amount, content);
          editBtn.disabled = false;
        });

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "secondary";
        delBtn.textContent = "🗑️ Eliminar";
        delBtn.addEventListener("click", async () => {
          delBtn.disabled = true;
          await deleteHonorRecord(rec.id, content);
          delBtn.disabled = false;
        });

        actionsWrap.appendChild(editBtn);
        actionsWrap.appendChild(delBtn);
        item.appendChild(actionsWrap);
        allBox.appendChild(item);
      });
    }
    board.appendChild(allBox);
  } catch (err) {
    board.innerHTML = "<h2>📊 Tablero de Honor del Clan</h2><p>" + err.message + "</p>";
  }
}

async function loadHonorReviews(content) {
  const section = document.createElement('section');
  section.className = 'card';
  const title = document.createElement('h2');
  title.textContent = '🛡️ Revisar honor pendiente';
  section.appendChild(title);
  content.appendChild(section);

  try {
    const response = await fetch('/api/honor/pending', {
      headers: { Authorization: 'Bearer ' + token }
    });
    const records = await response.json();
    if (!response.ok) throw Error(records.error || 'No se pudo cargar la revisión');

    if (!records.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No hay envíos pendientes.';
      section.appendChild(empty);
      return;
    }

    records.forEach(record => {
      const card = document.createElement('div');
      card.className = 'card';

      const info = document.createElement('p');
      info.textContent = record.username + ' — ' + record.amount +
        ' honor — ' + record.date;
      card.appendChild(info);

      const approve = document.createElement('button');
      approve.textContent = '✅ Aprobar honor';
      approve.addEventListener('click', async () => {
        if (!confirm('¿Confirmas aprobar ' + record.amount + ' de honor para ' + record.username + '?')) return;
        await reviewHonor(record.id, 'approved', '', content);
      });
      card.appendChild(approve);

      const reject = document.createElement('button');
      reject.textContent = '❌ Rechazar honor';
      reject.className = 'secondary';
      reject.addEventListener('click', async () => {
        const reason = prompt('Escribe el motivo del rechazo:');
        if (!reason || !reason.trim()) return;
        await reviewHonor(record.id, 'rejected', reason.trim(), content);
      });
      card.appendChild(reject);

      section.appendChild(card);
    });
  } catch (error) {
    const errorText = document.createElement('p');
    errorText.textContent = error.message;
    section.appendChild(errorText);
  }
}

async function reviewHonor(id, decision, reason, content) {
  try {
    const response = await fetch('/api/honor/' + encodeURIComponent(id) + '/review', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token
      },
      body: JSON.stringify({ decision, reason })
    });
    const rawRes = await response.text(); let data = {}; try { data = rawRes ? JSON.parse(rawRes) : {}; } catch { throw Error(rawRes || "Respuesta no JSON del servidor"); }
    if (!response.ok) throw Error(data.error || 'No se pudo revisar');
    if (typeof __dapgReadCache !== 'undefined') __dapgReadCache.clear();
    msg('✅ ' + data.message);
    if (currentRole === "owner") {
      await loadAdminPanel(content);
    } else {
      content.replaceChildren();
      const heading = document.createElement("h2");
      heading.textContent = "🛡️ Revisión de honor";
      content.appendChild(heading);
      await loadHonorReviews(content);
    }
  } catch (error) {
    msg('❌ ' + error.message);
  }
}

async function loadAdminPanel(content) {
  content.replaceChildren();
  const title = document.createElement('h2');
  title.textContent = '⚙️ Administración DAPGXX';
  content.appendChild(title);

  // Los decanos solo acceden a la revisión de honor.
  if (currentRole === "dean") {
    await loadHonorReviews(content);
    return;
  }

  await loadHonorReviews(content);

  const createBox = document.createElement("section");
  createBox.className = "card";
  const createTitle = document.createElement("h3");
  createTitle.textContent = "➕ Crear cuenta del clan";
  const userInput = document.createElement("input");
  userInput.placeholder = "Nombre de usuario";
  userInput.autocomplete = "off";
  const passInput = document.createElement("input");
  passInput.type = "password";
  passInput.placeholder = "Contraseña (mínimo 12 caracteres)";
  const roleSelect = document.createElement("select");
  [["member","Miembro"],["coleader","Colíder"],["dean","Decano"]].forEach(([value,label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    roleSelect.appendChild(option);
  });
  const createButton = document.createElement("button");
  createButton.type = "button";
  createButton.textContent = "Crear cuenta";
  createButton.addEventListener("click", async () => {
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ username: userInput.value, password: passInput.value, role: roleSelect.value })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo crear la cuenta");
      msg("✅ Cuenta creada: " + data.user.username);
      userInput.value = "";
      passInput.value = "";
      await loadAdminPanel(content);
    } catch (error) {
      msg(error.message);
    }
  });
  createBox.append(createTitle, userInput, passInput, roleSelect, createButton);
  content.appendChild(createBox);


  try {
    const response = await fetch('/api/admin/users', {
      headers: { Authorization: 'Bearer ' + token }
    });
    const users = await response.json();

    if (!response.ok) throw Error(users.error || 'No se pudo cargar');

    const summary = document.createElement('p');
    summary.textContent = 'Usuarios registrados: ' + users.length;
    content.appendChild(summary);

    users.forEach(user => {
      const card = document.createElement('div');
      card.className = 'card';

      const info = document.createElement('p');
      const roleNames = {
        owner: 'Líder principal',
        coleader: 'Colíder',
        dean: 'Decano',
        member: 'Miembro'
      };

      info.textContent = user.username + ' — ' +
        (roleNames[user.role] || user.role) +
        ' — ' + (user.active ? 'Activo' : 'Suspendido');
      card.appendChild(info);

      if (user.role !== 'owner') {
        const roleButton = document.createElement('button');
        roleButton.textContent = 'Cambiar rango';
        roleButton.addEventListener('click', async () => {
          const role = prompt(
            'Escribe el nuevo rango:\nmember = Miembro\ndean = Decano\ncoleader = Colíder',
            user.role
          );
          if (!role) return;
          if (!['member', 'dean', 'coleader'].includes(role)) {
            alert('Rango inválido');
            return;
          }
          await adminAction('PUT', '/api/admin/users/' + encodeURIComponent(user.id) + '/role', { role }, content);
        });
        card.appendChild(roleButton);

        const activeButton = document.createElement('button');
        activeButton.textContent = user.active ? 'Suspender' : 'Reactivar';
        activeButton.addEventListener('click', async () => {
          await adminAction('PATCH', '/api/admin/users/' + encodeURIComponent(user.id), { active: !user.active }, content);
        });
        card.appendChild(activeButton);

        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Eliminar cuenta';
        deleteButton.addEventListener('click', async () => {
          if (confirm('¿Seguro que quieres eliminar esta cuenta y sus registros de honor?')) {
            await adminAction('DELETE', '/api/admin/users/' + encodeURIComponent(user.id), null, content);
          }
        });
        card.appendChild(deleteButton);
      }

      content.appendChild(card);
    });
  } catch (error) {
    content.textContent = error.message;
  }
}

async function adminAction(method, url, body, content) {
  const buttons = content.querySelectorAll('button');
  buttons.forEach(button => button.disabled = true);

  msg("⏳ Procesando acción...");

  try {
    const options = {
      method,
      headers: { Authorization: 'Bearer ' + token }
    };

    if (body) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
    const data = await response.json();

    if (!response.ok) throw Error(data.error || 'Acción no completada');

    await loadAdminPanel(content);
    msg('✅ ' + (data.message || 'Operación completada correctamente'));
  } catch (error) {
    buttons.forEach(button => button.disabled = false);
    msg('❌ ' + error.message);
  }
}

async function loadDeanPanel(content) {
  content.replaceChildren();

  const title = document.createElement("h2");
  title.textContent = "⚖️ Panel de Decanos";
  content.appendChild(title);

  const tools = document.createElement("section");
  tools.className = "card";

  const toolsTitle = document.createElement("h3");
  toolsTitle.textContent = "Invitar y reunir integrantes";

  const meetingInput = document.createElement("input");
  meetingInput.placeholder = "Aviso o reunión (ej. Sala hoy 9 PM)";

  const meetingBtn = document.createElement("button");
  meetingBtn.type = "button";
  meetingBtn.textContent = "Preparar convocatoria";
  meetingBtn.addEventListener("click", () => {
    const aviso = meetingInput.value.trim();
    if (!aviso) return msg("❌ Escribe el aviso de reunión");
    msg("✅ Convocatoria: " + aviso);
    meetingInput.value = "";
  });

  const inviteBtn = document.createElement("button");
  inviteBtn.type = "button";
  inviteBtn.className = "secondary";
  inviteBtn.textContent = "Generar código de invitación";
  inviteBtn.addEventListener("click", () => {
    const code = "DAPG-" + Math.random().toString(36).slice(2, 7).toUpperCase();
    msg("✅ Código de invitación: " + code);
  });

  tools.append(toolsTitle, meetingInput, meetingBtn, inviteBtn);
  content.appendChild(tools);

  await loadHonorReviews(content);

  const info = document.createElement("section");
  info.className = "card";

  const membersBtn = document.createElement("button");
  membersBtn.type = "button";
  membersBtn.textContent = "👥 Ver miembros";
  membersBtn.addEventListener("click", async () => {
    const r = await fetch("/api/members", { headers: { Authorization: "Bearer " + token } });
    const list = await r.json();
    if (!r.ok) return msg("❌ " + (list.error || "No se pudo cargar miembros"));
    msg("✅ Miembros (" + list.length + "): " + list.map(m => m.username + " [" + m.role + "]").join(", "));
  });

  const rankingBtn = document.createElement("button");
  rankingBtn.type = "button";
  rankingBtn.className = "secondary";
  rankingBtn.textContent = "🏆 Ver clasificación";
  rankingBtn.addEventListener("click", async () => {
    const r = await fetch("/api/ranking", { headers: { Authorization: "Bearer " + token } });
    const list = await r.json();
    if (!r.ok) return msg("❌ " + (list.error || "No se pudo cargar clasificación"));
    msg("✅ Top: " + list.slice(0, 5).map((u, i) => "#" + (i + 1) + " " + (u.username || u.name)).join(" | "));
  });

  info.append(membersBtn, rankingBtn);
  content.appendChild(info);
}

window.addEventListener('DOMContentLoaded', () => {
  const music = document.getElementById('clanMusic');
  const toggle = document.getElementById('musicToggle');
  if (!music || !toggle) return;

  const syncMusic = () => {
    toggle.textContent = music.paused ? '🔊 Activar música' : '⏸️ Pausar música';
  };

  music.addEventListener('error', () => {
    toggle.textContent = '❌ Sin /musica.mp3';
  });
  music.addEventListener('play', syncMusic);
  music.addEventListener('pause', syncMusic);

  toggle.addEventListener('click', async () => {
    try {
      if (music.paused) {
        await music.play();
      } else {
        music.pause();
      }
      syncMusic();
    } catch {
      toggle.textContent = '⚠️ Toca de nuevo';
    }
  });
});

const WHATSAPP_GROUP_URL = "https://chat.whatsapp.com/E6FOj4zzq6C0BqYbVz6roy?s=cl&p=a&iam=2";
const STAFF_ROLES = ["owner", "coleader", "dean"];

function getCurrentToken() {
  if (typeof token === "string" && token) return token;
  if (window.__dapgToken) return String(window.__dapgToken);
  const direct = localStorage.getItem("token") || localStorage.getItem("dapg_token") || "";
  if (direct) return direct;
  try {
    const saved = JSON.parse(localStorage.getItem("dapg_session_v1") || "null");
    if (saved?.token) return String(saved.token);
  } catch {}
  return "";
}

function getCurrentRole() {
  const directRole = (window.currentRole || localStorage.getItem("role") || localStorage.getItem("dapg_role") || "").toString().toLowerCase().trim();
  if (directRole) return directRole;
  const tok = getCurrentToken();
  if (!tok || !tok.includes(".")) return "";
  try {
    const b64 = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return String(payload?.role || "").toLowerCase().trim();
  } catch {
    return "";
  }
}

function buildWhatsappMessage({ name, age, country, ffId }) {
  return `Hola soy ${name}, tengo ${age} años, soy de ${country} y mi ID de Free Fire es ${ffId}.`;
}

function openPostulacionView() {
  ["login", "register", "panel"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
  const sec = document.getElementById("postulacion-section");
  if (sec) sec.classList.remove("hidden");
}

function closePostulacionView() {
  const sec = document.getElementById("postulacion-section");
  if (sec) sec.classList.add("hidden");
  const token = getCurrentToken();
  const panel = document.getElementById("panel");
  const login = document.getElementById("login");
  if (token && panel) {
    panel.classList.remove("hidden");
  } else if (login) {
    login.classList.remove("hidden");
  }
}




async function requestAlertPermissionsIfNeeded(forceAsk = false) {
  try {
    if (!("Notification" in window)) return "unsupported";
    if (Notification.permission === "granted") return "granted";
    if (Notification.permission === "denied" && !forceAsk) return "denied";
    const status = await Notification.requestPermission();
    return status;
  } catch {
    return "error";
  }
}

function showSystemAlertNotification(title, body) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const n = new Notification(title, {
      body,
      tag: "dapg-clan-alert",
      renotify: true,
      requireInteraction: true
    });
    n.onclick = () => {
      try { window.focus(); } catch {}
      if (typeof triggerLoudAlertAlarm === "function") triggerLoudAlertAlarm();
      n.close();
    };
  } catch {}
}

if (!window.__dapgAlertPermInit) {
  window.__dapgAlertPermInit = true;
  window.addEventListener("appinstalled", () => {
    requestAlertPermissionsIfNeeded(true);
  });
  document.addEventListener("click", () => {
    if ("Notification" in window && Notification.permission === "default") {
      requestAlertPermissionsIfNeeded(false);
    }
  }, { once: true });
}

function triggerLoudAlertAlarm() {
  try {
    if (navigator.vibrate) {
      navigator.vibrate([260, 110, 260, 110, 420]);
    }
  } catch {}

  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66, 880, 1318.51, 1046.5];
    let t = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);

      const dur = idx === notes.length - 1 ? 0.34 : 0.16;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur + 0.05;
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1800);
  } catch {}
}

if (!document.getElementById("dapg-alarm-style")) {
  const st = document.createElement("style");
  st.id = "dapg-alarm-style";
  st.textContent = `
    @keyframes dapgAlertPulse {
      0%, 100% {
        box-shadow: 0 0 0 0 rgba(255, 56, 76, 0.75), 0 10px 24px rgba(0, 0, 0, 0.55);
        transform: scale(1);
      }
      50% {
        box-shadow: 0 0 0 10px rgba(255, 56, 76, 0), 0 12px 30px rgba(255, 56, 76, 0.45);
        transform: scale(1.012);
      }
    }
    .dapg-alert-loud {
      border: 2px solid #ff384c !important;
      background: linear-gradient(135deg, rgba(255, 56, 76, 0.24), rgba(245, 158, 11, 0.18)) !important;
      animation: dapgAlertPulse 1.1s ease-in-out 5;
    }
  `;
  document.head.appendChild(st);
}

async function renderAnnouncementBanner() {
  const panel = document.getElementById("panel");
  if (!panel) return;

  let banner = document.getElementById("dapg-announcement-banner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "dapg-announcement-banner";
    banner.className = "card hidden";
    banner.style.cssText = "position:relative;z-index:30;margin:0 0 14px 0;padding:12px;border-radius:12px;border-left:4px solid #f59e0b;background:rgba(245,158,11,0.16);";
    const welcomeEl = document.getElementById("welcome");
    if (welcomeEl && welcomeEl.parentNode === panel) {
      panel.insertBefore(banner, welcomeEl.nextSibling);
    } else {
      panel.prepend(banner);
    }
  }

  try {
    const res = await fetch("/api/announcement");
    const raw = await res.text();
    const data = raw ? JSON.parse(raw) : {};
    if (!data || !data.text) {
      banner.classList.add("hidden");
      banner.style.display = "none";
      banner.dataset.hasAlert = "0";
      banner.innerHTML = "";
      return;
    }

    const fingerprint = String(data.text) + "::" + String(data.updatedAt || "");
    const prevSeen = localStorage.getItem("dapg_last_seen_announcement") || "";
    const isNewOrUpdated = fingerprint !== prevSeen;
    if (isNewOrUpdated) {
      localStorage.setItem("dapg_last_seen_announcement", fingerprint);
    }

    banner.classList.remove("hidden");
    banner.style.display = "block";
    banner.dataset.hasAlert = "1";
    banner.classList.toggle("dapg-alert-loud", isNewOrUpdated);
    banner.innerHTML =
      "<div style=\"display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;\">" +
      "<strong>" + (isNewOrUpdated ? "🚨 ALERTA ACTUALIZADA DEL CLAN" : "📢 AVISO DEL CLAN") + "</strong>" +
      (data.updatedBy ? "<small>(" + data.updatedBy + ")</small>" : "") +
      "</div>" +
      "<div style=\"margin-top:6px;font-size:1rem;font-weight:600;\">" +
      String(data.text).replace(/</g, "&lt;").replace(/>/g, "&gt;") +
      "</div>" +
      "<div style=\"margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;\"><button type=\"button\" class=\"secondary\" id=\"dapg-replay-alarm-btn\">🔊 Sonar alarma</button><button type=\"button\" class=\"secondary\" id=\"dapg-enable-notif-btn\">🔔 Permitir alertas</button></div><small style=\"display:block;margin-top:6px;opacity:0.85;\">Nota: en navegador o PWA, si el teléfono está en silencio o No molestar, Android puede silenciar el sonido; para sonar en silencio total se requiere canal de alarma nativo en el APK.</small>";

    const replayBtn = document.getElementById("dapg-replay-alarm-btn");
    if (replayBtn) {
      replayBtn.addEventListener("click", () => triggerLoudAlertAlarm());
    }
    const permBtn = document.getElementById("dapg-enable-notif-btn");
    if (permBtn) {
      permBtn.addEventListener("click", async () => {
        const st = await requestAlertPermissionsIfNeeded(true);
        if (st === "granted") {
          msg("✅ Permiso de notificaciones activado");
          showSystemAlertNotification("🚨 Alerta del Clan DAPGXX", "Alertas activadas correctamente.");
        } else {
          msg("⚠️ Revisa los permisos de notificación en los ajustes del navegador o del teléfono");
        }
      });
    }

    if (isNewOrUpdated) {
      requestAlertPermissionsIfNeeded(false);
      showSystemAlertNotification("🚨 Alerta del Clan DAPGXX", String(data.text));
      if (document.hidden) {
        window.__dapgPendingOutsideAlarm = true;
      } else {
        triggerLoudAlertAlarm();
      }
    }
  } catch {}
}

async function renderAnnouncementEditor(content) {
  const role = typeof getCurrentRole === "function" ? getCurrentRole() : "";
  const isStaff = typeof STAFF_ROLES !== "undefined" && Array.isArray(STAFF_ROLES) && STAFF_ROLES.includes(role);
  if (!isStaff || !content) return;

  const box = document.createElement("section");
  box.className = "card";
  box.innerHTML = "<h2>📢 Alerta / Aviso para jugadores</h2><p>Cargando aviso actual...</p>";
  content.appendChild(box);

  let currentText = "";
  try {
    const res = await fetch("/api/announcement");
    const raw = await res.text();
    const d = raw ? JSON.parse(raw) : {};
    currentText = d?.text || "";
  } catch {}

  box.innerHTML = "";
  const h2 = document.createElement("h2");
  h2.textContent = "📢 Alerta / Aviso para jugadores";
  box.appendChild(h2);

  const input = document.createElement("textarea");
  input.rows = 3;
  input.maxLength = 400;
  input.placeholder = "Escribe aquí el mensaje o alerta que verán los jugadores...";
  input.value = currentText;
  input.style.cssText = "width:100%;padding:8px;border-radius:8px;margin-top:8px;box-sizing:border-box;";

  const row = document.createElement("div");
  row.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;";

  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.textContent = "💾 Actualizar alerta";
  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    try {
      const r = await fetch("/api/announcement", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (typeof getCurrentToken === "function" ? getCurrentToken() : token)
        },
        body: JSON.stringify({ text: input.value })
      });
      const raw = await r.text();
      let d = {};
      try { d = raw ? JSON.parse(raw) : {}; } catch { throw Error(raw || "Error al guardar aviso"); }
      if (!r.ok) throw Error(d.error || "No se pudo actualizar el aviso");
      msg("✅ " + (d.message || "Alerta actualizada"));
      await renderAnnouncementBanner();
    } catch (e) {
      msg("❌ " + e.message);
    } finally {
      saveBtn.disabled = false;
    }
  });

  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "secondary";
  clearBtn.textContent = "🧹 Quitar alerta";
  clearBtn.addEventListener("click", async () => {
    input.value = "";
    saveBtn.click();
  });

  row.appendChild(saveBtn);
  row.appendChild(clearBtn);
  box.appendChild(input);
  box.appendChild(row);
}

async function openSavedApplicationsView() {
  const tok = getCurrentToken();
  const role = getCurrentRole();
  const isStaff = STAFF_ROLES.includes(role);

  if (!tok) {
    msg("❌ Inicia sesión primero para ver los registros guardados.");
    return;
  }
  if (!isStaff) {
    msg("❌ Esta sección es solo para staff del clan.");
    return;
  }

  const panel = document.getElementById("panel");
  const postSec = document.getElementById("postulacion-section");
  if (postSec) postSec.classList.add("hidden");
  if (panel) panel.classList.remove("hidden");

  const menuContent = document.getElementById("menu-content");
  if (!menuContent) return;

  menuContent.classList.remove("hidden");
  menuContent.innerHTML = "<h2>📋 Registros guardados</h2><p>Cargando registros...</p>";

  try {
    const res = await fetch("/api/applications", {
      headers: { Authorization: "Bearer " + tok }
    });
    const raw = await res.text();
    let list = [];
    try { list = raw ? JSON.parse(raw) : []; } catch { throw Error(raw || "Respuesta inválida"); }
    if (!res.ok) throw Error(list.error || "No se pudieron cargar los registros");

    menuContent.innerHTML = "";

    const header = document.createElement("div");
    header.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;";

    const title = document.createElement("h2");
    title.textContent = "📋 Registros guardados (" + list.length + ")";
    title.style.margin = "0";

    const newBtn = document.createElement("button");
    newBtn.type = "button";
    newBtn.className = "secondary";
    newBtn.textContent = "➕ Nuevo registro";
    newBtn.addEventListener("click", () => {
      if (typeof openPostulacionView === "function") openPostulacionView();
    });

    header.appendChild(title);
    header.appendChild(newBtn);
    menuContent.appendChild(header);

    if (!Array.isArray(list) || list.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "Aún no hay registros guardados.";
      menuContent.appendChild(empty);
      return;
    }

    const search = document.createElement("input");
    search.type = "search";
    search.placeholder = "Buscar por nombre, país, edad o ID...";
    search.style.cssText = "width:100%;padding:8px;border-radius:8px;margin-bottom:10px;box-sizing:border-box;";
    menuContent.appendChild(search);

    const container = document.createElement("div");
    container.style.cssText = "display:flex;flex-direction:column;gap:8px;";
    menuContent.appendChild(container);

    const drawList = (q = "") => {
      const term = q.trim().toLowerCase();
      container.innerHTML = "";
      const filtered = list.filter((a) => {
        if (!term) return true;
        return [a.name, a.country, a.age, a.ffId]
          .some((v) => String(v ?? "").toLowerCase().includes(term));
      });

      if (!filtered.length) {
        const none = document.createElement("p");
        none.textContent = "No hay resultados con esa búsqueda.";
        container.appendChild(none);
        return;
      }

      filtered.forEach((a) => {
        const card = document.createElement("div");
        card.className = "card";
        card.style.cssText = "margin:0;padding:10px;display:flex;flex-direction:column;gap:6px;";

        const info = document.createElement("div");
        info.innerHTML =
          "<strong>👤 " + (a.name || "Sin nombre") + "</strong> · " +
          "<span>🌎 " + (a.country || "Sin país") + "</span> · " +
          "<span>🎂 " + (a.age ?? "-") + " años</span> · " +
          "<strong>🆔 " + (a.ffId || "-") + "</strong>";

        const btns = document.createElement("div");
        btns.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

        const copyId = document.createElement("button");
        copyId.type = "button";
        copyId.className = "secondary";
        copyId.textContent = "📋 Copiar ID";
        copyId.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(String(a.ffId || ""));
            msg("✅ ID copiado: " + (a.ffId || ""));
          } catch {
            msg("❌ No se pudo copiar");
          }
        });

        const copyCard = document.createElement("button");
        copyCard.type = "button";
        copyCard.className = "secondary";
        copyCard.textContent = "💬 Copiar ficha";
        copyCard.addEventListener("click", async () => {
          const text = typeof buildWhatsappMessage === "function"
            ? buildWhatsappMessage({ name: a.name, age: a.age, country: a.country, ffId: a.ffId })
            : ("Nombre: " + (a.name || "") + " | País: " + (a.country || "") + " | Edad: " + (a.age || "") + " | ID: " + (a.ffId || ""));
          try {
            await navigator.clipboard.writeText(text);
            msg("✅ Ficha copiada");
          } catch {
            msg("❌ No se pudo copiar");
          }
        });

        btns.appendChild(copyId);
        btns.appendChild(copyCard);
        card.appendChild(info);
        card.appendChild(btns);
        container.appendChild(card);
      });
    };

    drawList("");
    search.addEventListener("input", () => drawList(search.value));
  } catch (err) {
    menuContent.innerHTML = "<h2>📋 Registros guardados</h2><p>❌ " + err.message + "</p>";
  }
}

async function renderRatingsAndApplications(container) {
  const role = getCurrentRole();
  const isStaff = STAFF_ROLES.includes(role);
  const token = getCurrentToken();

  container.innerHTML = "<h3>⭐ Calificaciones de jugadores</h3><p>Cargando...</p>";

  let members = [];
  try {
    const res = await fetch("/api/members", {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (res.ok) {
      const data = await res.json();
      members = Array.isArray(data) ? data : (data.members || data.users || []);
    }
  } catch {}

  let ratings = [];
  if (isStaff) {
    try {
      const res = await fetch("/api/ratings", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        ratings = Array.isArray(data) ? data : [];
      }
    } catch {}
  }

  container.innerHTML = "";

  const ratingsBox = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = "⭐ Calificar jugadores";
  ratingsBox.appendChild(title);

  if (!isStaff) {
    const infoP = document.createElement("p");
    infoP.textContent = "Solo líder, colíder y decanos pueden asignar o revisar el detalle de calificaciones y registros.";
    ratingsBox.appendChild(infoP);
  } else {
    const form = document.createElement("div");
    form.style.display = "grid";
    form.style.gap = "8px";
    form.style.marginBottom = "12px";

    const select = document.createElement("select");
    members.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = `${m.username || m.name || "Jugador"} (${m.role || "member"})`;
      select.appendChild(opt);
    });

    const starsInput = document.createElement("select");
    [5, 4, 3, 2, 1].forEach((n) => {
      const opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = `${"★".repeat(n)} (${n} estrellas)`;
      starsInput.appendChild(opt);
    });

    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "GUARDAR CALIFICACIÓN";

    const statusMsg = document.createElement("p");

    btn.addEventListener("click", async () => {
      const userId = select.value;
      const stars = Number(starsInput.value);
      if (!userId) {
        statusMsg.textContent = "No hay jugadores registrados para calificar.";
        return;
      }
      try {
        const res = await fetch("/api/ratings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ userId, stars })
        });
        const data = await res.json();
        if (!res.ok) {
          statusMsg.textContent = "❌ " + (data.error || "No se pudo calificar");
          return;
        }
        statusMsg.textContent = `✅ Calificación de ${stars}★ guardada.`;
        await renderRatingsAndApplications(container);
      } catch {
        statusMsg.textContent = "❌ Error de conexión al calificar.";
      }
    });

    form.append(select, starsInput, btn, statusMsg);
    ratingsBox.appendChild(form);

    const listTitle = document.createElement("h4");
    listTitle.textContent = "📊 Promedios y calificaciones recientes";
    ratingsBox.appendChild(listTitle);

    if (ratings.length === 0) {
      const emptyR = document.createElement("p");
      emptyR.textContent = "Aún no hay calificaciones registradas.";
      ratingsBox.appendChild(emptyR);
    } else {
      const byUser = new Map();
      for (const r of ratings) {
        if (!byUser.has(r.userId)) {
          byUser.set(r.userId, { username: r.username || "Jugador", list: [] });
        }
        byUser.get(r.userId).list.push(r);
      }

      const ul = document.createElement("ul");
      for (const [, entry] of byUser.entries()) {
        const avg = (entry.list.reduce((acc, x) => acc + Number(x.stars || 0), 0) / entry.list.length).toFixed(1);
        const last = entry.list[entry.list.length - 1];
        const li = document.createElement("li");
        li.textContent = `${entry.username}: ${avg}★ (${entry.list.length} votos) — última: ${last.stars}★ por ${last.ratedBy || "Staff"}`;
        ul.appendChild(li);
      }
      ratingsBox.appendChild(ul);
    }


    const appsBox = document.createElement("div");
    appsBox.id = "dapg-applications-box";
    appsBox.style.marginTop = "18px";
    appsBox.style.borderTop = "1px solid rgba(255,255,255,0.15)";
    appsBox.style.paddingTop = "12px";

    const appsHeader = document.createElement("div");
    appsHeader.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;";

    const appsTitle = document.createElement("h3");
    appsTitle.textContent = "📋 Registros guardados (Nombre, País, Edad, ID)";
    appsTitle.style.margin = "0";

    const openRegBtn = document.createElement("button");
    openRegBtn.type = "button";
    openRegBtn.className = "secondary";
    openRegBtn.textContent = "➕ Nuevo registro";
    openRegBtn.addEventListener("click", () => {
      if (typeof openPostulacionView === "function") {
        openPostulacionView();
      } else {
        const sec = document.getElementById("postulacion-section");
        if (sec) sec.classList.remove("hidden");
      }
    });

    appsHeader.appendChild(appsTitle);
    appsHeader.appendChild(openRegBtn);
    appsBox.appendChild(appsHeader);

    let applications = [];
    try {
      const resApps = await fetch("/api/applications", {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (resApps.ok) {
        const dApps = await resApps.json();
        applications = Array.isArray(dApps) ? dApps : [];
      }
    } catch {}

    if (applications.length === 0) {
      const pEmpty = document.createElement("p");
      pEmpty.textContent = "No hay registros guardados todavía.";
      appsBox.appendChild(pEmpty);
    } else {
      const searchBox = document.createElement("input");
      searchBox.type = "search";
      searchBox.placeholder = "Buscar por nombre, país, edad o ID...";
      searchBox.style.cssText = "width:100%;padding:8px;border-radius:8px;margin-bottom:10px;box-sizing:border-box;";
      appsBox.appendChild(searchBox);

      const listWrap = document.createElement("div");
      listWrap.style.cssText = "display:flex;flex-direction:column;gap:8px;";

      const renderFilteredApps = (query = "") => {
        const q = query.trim().toLowerCase();
        listWrap.innerHTML = "";
        const filtered = applications.filter((a) => {
          if (!q) return true;
          return [a.name, a.country, a.age, a.ffId]
            .map((v) => String(v ?? "").toLowerCase())
            .some((txt) => txt.includes(q));
        });

        if (!filtered.length) {
          const noMatch = document.createElement("p");
          noMatch.textContent = "No se encontraron registros con ese filtro.";
          listWrap.appendChild(noMatch);
          return;
        }

        filtered.forEach((a) => {
          const card = document.createElement("div");
          card.className = "card";
          card.style.cssText = "margin:0;padding:10px;display:flex;flex-direction:column;gap:6px;";

          const topLine = document.createElement("div");
          topLine.innerHTML =
            "<strong>👤 " + (a.name || "Sin nombre") + "</strong> · " +
            "<span>🌎 " + (a.country || "Sin país") + "</span> · " +
            "<span>🎂 " + (a.age ?? "-") + " años</span> · " +
            "<strong>🆔 " + (a.ffId || "-") + "</strong>";

          const actions = document.createElement("div");
          actions.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";

          const copyIdBtn = document.createElement("button");
          copyIdBtn.type = "button";
          copyIdBtn.className = "secondary";
          copyIdBtn.textContent = "📋 Copiar ID";
          copyIdBtn.addEventListener("click", async () => {
            try {
              await navigator.clipboard.writeText(String(a.ffId || ""));
              msg("✅ ID copiado: " + (a.ffId || ""));
            } catch {
              msg("❌ No se pudo copiar el ID");
            }
          });

          const copyWaBtn = document.createElement("button");
          copyWaBtn.type = "button";
          copyWaBtn.className = "secondary";
          copyWaBtn.textContent = "💬 Copiar ficha";
          copyWaBtn.addEventListener("click", async () => {
            const ficha = typeof buildWhatsappMessage === "function"
              ? buildWhatsappMessage({ name: a.name, age: a.age, country: a.country, ffId: a.ffId })
              : ("Nombre: " + (a.name || "") + " | País: " + (a.country || "") + " | Edad: " + (a.age || "") + " | ID: " + (a.ffId || ""));
            try {
              await navigator.clipboard.writeText(ficha);
              msg("✅ Ficha copiada");
            } catch {
              msg("❌ No se pudo copiar la ficha");
            }
          });

          actions.appendChild(copyIdBtn);
          actions.appendChild(copyWaBtn);
          card.appendChild(topLine);
          card.appendChild(actions);
          listWrap.appendChild(card);
        });
      };

      renderFilteredApps("");
      searchBox.addEventListener("input", () => renderFilteredApps(searchBox.value));
      appsBox.appendChild(listWrap);
    }

    ratingsBox.appendChild(appsBox);
  }

  container.appendChild(ratingsBox);
}

window.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);
  if (params.get("registro") === "1" || window.location.hash === "#registro") {
    openPostulacionView();
  }

  const openBtn = document.getElementById("open-application-btn");
  if (openBtn) {
    openBtn.addEventListener("click", () => {
      openPostulacionView();
    });
  }

  const copyBtn = document.getElementById("copy-register-link");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const link = `${window.location.origin}/?registro=1`;
      try {
        await navigator.clipboard.writeText(link);
      } catch {}
      const msgEl = document.getElementById("message");
      if (msgEl) msgEl.textContent = `🔗 Link de registro: ${link}`;
    });
  }

  const closeBtn = document.getElementById("close-application");
  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      closePostulacionView();
    });
  }

  const submitBtn = document.getElementById("submit-application");
  if (submitBtn) {
    submitBtn.addEventListener("click", async () => {
      const name = (document.getElementById("reg-name")?.value || "").trim();
      const age = Number(document.getElementById("reg-age")?.value || 0);
      const country = (document.getElementById("reg-country")?.value || "").trim();
      const ffId = (document.getElementById("reg-ffid")?.value || "").trim().replace(/\D/g, "");
      const resBox = document.getElementById("application-result");

      if (!resBox) return;
      resBox.classList.remove("hidden");
      resBox.innerHTML = "<p>Guardando registro...</p>";

      try {
        const res = await fetch("/api/applications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, age, country, ffId })
        });
        const data = await res.json();
        if (!res.ok) {
          resBox.innerHTML = `<p>❌ ${data.error || "Revisa tus datos"}</p>`;
          return;
        }

        const waMsg = buildWhatsappMessage({ name, age, country, ffId });
        try {
          await navigator.clipboard.writeText(waMsg);
        } catch {}

        resBox.innerHTML = `
          <p>✅ Registro guardado para Líder, Colíder y Decanos.</p>
          <p><strong>Mensaje para el grupo:</strong> ${waMsg}</p>
          <p><a href="${WHATSAPP_GROUP_URL}" target="_blank" rel="noopener noreferrer">👉 Abrir grupo de WhatsApp</a></p>
        `;

        window.open(WHATSAPP_GROUP_URL, "_blank", "noopener,noreferrer");
      } catch {
        resBox.innerHTML = "<p>❌ Error de red al enviar el registro.</p>";
      }
    });
  }

  const openAppsListBtn = document.getElementById("open-applications-list-btn");
  if (openAppsListBtn) {
    openAppsListBtn.addEventListener("click", () => {
      openSavedApplicationsView();
    });
  }

  const ratingsNavBtn = document.querySelector('#clan-menu button[data-view="ratings"]');
  if (ratingsNavBtn) {
    ratingsNavBtn.addEventListener("click", () => {
      setTimeout(() => {
        const menuContent = document.getElementById("menu-content");
        if (menuContent) {
          menuContent.classList.remove("hidden");
          renderRatingsAndApplications(menuContent);
        }
      }, 60);
    });
  }
});


/* === ANTI-DOBLE-ENVIO GLOBAL EN FORMULARIOS === */
if (typeof document !== "undefined" && !window.__dapgSubmitGuardAttached) {
  window.__dapgSubmitGuardAttached = true;
  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.dataset.submitting === "1") {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    form.dataset.submitting = "1";
    const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    setTimeout(() => {
      delete form.dataset.submitting;
      if (submitBtn) submitBtn.disabled = false;
    }, 1800);
  }, true);
}


if (!window.__dapgAnnouncementPoller) {
  window.__dapgAnnouncementPoller = true;
  document.addEventListener("click", (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest("#clan-menu button")) {
      setTimeout(() => {
        if (typeof renderAnnouncementBanner === "function") renderAnnouncementBanner();
      }, 120);
    }
  });
  setInterval(() => {
    const panel = document.getElementById("panel");
    if (panel && !panel.classList.contains("hidden") && typeof renderAnnouncementBanner === "function") {
      renderAnnouncementBanner();
    }
  }, 20000);
}

if (!window.__dapgVisibilityAlarmListener) {
  window.__dapgVisibilityAlarmListener = true;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && window.__dapgPendingOutsideAlarm) {
      window.__dapgPendingOutsideAlarm = false;
      if (typeof triggerLoudAlertAlarm === "function") triggerLoudAlertAlarm();
    }
  });
}
