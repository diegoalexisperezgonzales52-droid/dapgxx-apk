(() => {
  const STORAGE_KEY = "dapg_session_v1";
  const origFetch = window.fetch.bind(window);

  function getSaved() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); }
    catch { return null; }
  }
  function setSaved(data) {
    try {
      if (data) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }

  window.addEventListener("DOMContentLoaded", () => {
    const saved = getSaved();
    if (saved?.username) {
      const u = document.querySelector("#username");
      const p = document.querySelector("#password");
      if (u && !u.value) u.value = saved.username;
      if (p && saved.password && !p.value) p.value = saved.password;
    }
  });

  window.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input?.url || "";
    const cur = getSaved();
    const headers = new Headers(init.headers || {});
    if (cur?.token && !headers.has("Authorization") && url.includes("/api/")) {
      headers.set("Authorization", "Bearer " + cur.token);
    }
    const res = await origFetch(input, { ...init, headers });

    if (url.includes("/api/login") && res.ok) {
      res.clone().json().then((d) => {
        if (d?.token) {
          let bodyObj = {};
          try { bodyObj = JSON.parse(init.body || "{}"); } catch {}
          setSaved({
            token: d.token,
            username: d.username || bodyObj.username || "",
            password: bodyObj.password || ""
          });
        }
      }).catch(() => {});
    }
    return res;
  };
})();


window.addEventListener("DOMContentLoaded", () => {
  const splash = document.getElementById("dapg-splash");
  const skip = document.getElementById("dapg-skip-splash");
  if (!splash) return;
  const closeSplash = () => {
    splash.classList.add("hide");
    splash.style.display = "none";
  };
  if (skip) skip.addEventListener("click", closeSplash);
  setTimeout(closeSplash, 1200);
});


window.addEventListener("DOMContentLoaded", () => {
  const badge = document.getElementById("dapg-session-badge");
  const audio = document.getElementById("dapg-bgm");
  const btn = document.getElementById("dapg-music-toggle");

  try {
    const raw = localStorage.getItem("dapg_session_v1");
    const parsed = raw ? JSON.parse(raw) : null;
    if (badge && parsed?.username) {
      badge.textContent = "User: " + parsed.username;
    }
  } catch {}

  if (audio && btn) {
    const syncLabel = () => {
      if (!audio.paused) {
        btn.textContent = "🔊 Música: ON";
        btn.classList.remove("muted");
      } else {
        btn.textContent = "🎵 Música: OFF";
        btn.classList.add("muted");
      }
    };

    btn.addEventListener("click", async () => {
      if (audio.paused) {
        try {
          await audio.play();
        } catch {}
      } else {
        audio.pause();
      }
      syncLabel();
    });

    audio.addEventListener("play", syncLabel);
    audio.addEventListener("pause", syncLabel);
    syncLabel();
  }
});


window.addEventListener("DOMContentLoaded", () => {
  const pingBadge = document.getElementById("dapg-ping-badge");
  const authBadge = document.getElementById("dapg-auth-badge");
  const btnPing = document.getElementById("dapg-btn-ping");
  const btnCopy = document.getElementById("dapg-btn-copy");
  const btnFs = document.getElementById("dapg-btn-fs");
  const btnLogout = document.getElementById("dapg-btn-logout");
  const toast = document.getElementById("dapg-toast");
  let toastTimer = null;

  const showToast = (msg) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
  };

  const syncAuthHud = () => {
    if (!authBadge) return;
    try {
      const raw = localStorage.getItem("dapg_session_v1");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.token) {
        authBadge.textContent = "SESIÓN: ACTIVA";
        authBadge.classList.add("ok");
        authBadge.classList.remove("warn");
      } else {
        authBadge.textContent = "SESIÓN: INVITADO";
        authBadge.classList.remove("ok");
        authBadge.classList.add("warn");
      }
    } catch {}
  };

  const checkApiStatus = async (notify = false) => {
    if (!pingBadge) return;
    const t0 = performance.now();
    try {
      const r = await fetch("/api/status", { cache: "no-store" });
      const ms = Math.round(performance.now() - t0);
      if (r.ok) {
        pingBadge.textContent = "API ONLINE · " + ms + "ms";
        pingBadge.classList.add("ok");
        pingBadge.classList.remove("warn");
        if (notify) showToast("Servidor activo en " + ms + " ms");
      } else {
        pingBadge.textContent = "API HTTP " + r.status;
        pingBadge.classList.add("warn");
        if (notify) showToast("Respuesta HTTP " + r.status);
      }
    } catch {
      pingBadge.textContent = "API DESPIERTA/OFF";
      pingBadge.classList.add("warn");
      if (notify) showToast("Sin respuesta inmediata del servidor");
    }
  };

  if (btnPing) btnPing.addEventListener("click", () => checkApiStatus(true));

  if (btnCopy) {
    btnCopy.addEventListener("click", async () => {
      const url = window.location.href;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
        } else {
          const ta = document.createElement("textarea");
          ta.value = url;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        showToast("Enlace copiado al portapapeles");
      } catch {
        showToast("No se pudo copiar automáticamente");
      }
    });
  }

  if (btnFs) {
    btnFs.addEventListener("click", async () => {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
          showToast("Pantalla completa activada");
        } else if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
          showToast("Pantalla completa desactivada");
        } else {
          showToast("Usa el menú del navegador para pantalla completa");
        }
      } catch {
        showToast("Pantalla completa no permitida aquí");
      }
    });
  }

  if (btnLogout) {
    btnLogout.addEventListener("click", () => {
      try { localStorage.removeItem("dapg_session_v1"); } catch {}
      syncAuthHud();
      showToast("Sesión local limpiada");
    });
  }

  syncAuthHud();
  checkApiStatus(false);
  setInterval(syncAuthHud, 700);
});


window.addEventListener("DOMContentLoaded", () => {
  const membersEl = document.getElementById("dapg-stat-members");
  const topEl = document.getElementById("dapg-stat-top");
  const volBtn = document.getElementById("dapg-vol-toggle");
  const focusBtn = document.getElementById("dapg-btn-focus");
  const showHudBtn = document.getElementById("dapg-show-hud");
  const audio = document.getElementById("dapg-bgm");

  const vols = [0.3, 0.7, 1.0];
  let volIdx = 1;
  if (audio) audio.volume = vols[volIdx];

  if (volBtn && audio) {
    volBtn.addEventListener("click", () => {
      volIdx = (volIdx + 1) % vols.length;
      audio.volume = vols[volIdx];
      volBtn.textContent = Math.round(vols[volIdx] * 100) + "%";
    });
  }

  const toggleFocus = (hide) => {
    document.body.classList.toggle("dapg-hud-hidden", hide);
  };
  if (focusBtn) focusBtn.addEventListener("click", () => toggleFocus(true));
  if (showHudBtn) showHudBtn.addEventListener("click", () => toggleFocus(false));

  const syncClanStats = async () => {
    if (!membersEl || !topEl) return;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("dapg_session_v1") || "null"); } catch {}
    if (!saved?.token) {
      membersEl.textContent = "Bloqueado";
      topEl.textContent = "Inicia sesión";
      return;
    }

    try {
      const headers = { Authorization: "Bearer " + saved.token };
      const [mRes, rRes] = await Promise.all([
        fetch("/api/members", { headers }),
        fetch("/api/ranking", { headers })
      ]);

      if (mRes.ok) {
        const mData = await mRes.json();
        const list = Array.isArray(mData) ? mData : (mData?.members || mData?.users || []);
        membersEl.textContent = Array.isArray(list) ? list.length + " activos" : "OK";
      } else {
        membersEl.textContent = "--";
      }

      if (rRes.ok) {
        const rData = await rRes.json();
        const rank = Array.isArray(rData) ? rData : (rData?.ranking || rData?.top || []);
        if (Array.isArray(rank) && rank.length > 0) {
          const first = rank[0];
          const name = first.username || first.name || first.user || "Jugador";
          const pts = first.honor ?? first.points ?? first.score ?? "";
          topEl.textContent = pts !== "" ? name + " (" + pts + ")" : name;
        } else {
          topEl.textContent = "Sin datos";
        }
      } else {
        topEl.textContent = "--";
      }
    } catch {
      membersEl.textContent = "--";
      topEl.textContent = "--";
    }
  };

  syncClanStats();
  setInterval(syncClanStats, 45000);
});


window.addEventListener("DOMContentLoaded", () => {
  const hideDuplicates = () => {
    document.querySelectorAll("button").forEach((b) => {
      if (b.id === "dapg-music-toggle" || b.id === "dapg-vol-toggle" || b.id === "dapg-btn-focus" || b.id === "dapg-show-hud") return;
      const txt = (b.textContent || "").toLowerCase();
      if (txt.includes("activar música") || txt.includes("activar musica") || (txt.includes("música") && b.closest(".dapg-audio-dock") === null && !b.classList.contains("dapg-music-btn"))) {
        b.style.display = "none";
      }
    });
    const oldAudio = document.getElementById("clanMusic");
    if (oldAudio && !oldAudio.paused) oldAudio.pause();
  };
  hideDuplicates();
  setInterval(hideDuplicates, 800);
});


window.addEventListener("DOMContentLoaded", () => {
  const purgeDuplicateMusic = () => {
    const dock = document.getElementById("dapg-audio-dock");
    document.querySelectorAll("button, [role='button'], a").forEach((el) => {
      if (dock && dock.contains(el)) return;
      if (el.id === "dapg-music-toggle" || el.id === "dapg-vol-toggle" || el.id === "dapg-btn-focus" || el.id === "dapg-show-hud") return;
      const cleanTxt = (el.textContent || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      if (cleanTxt.includes("activar musica") || cleanTxt.includes("pausar musica") || cleanTxt === "musica" || cleanTxt === "música") {
        el.remove();
      }
    });
    const legacyAudio = document.getElementById("clanMusic");
    if (legacyAudio) {
      try { legacyAudio.pause(); } catch {}
      legacyAudio.remove();
    }
  };

  purgeDuplicateMusic();
  const obs = new MutationObserver(purgeDuplicateMusic);
  obs.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => obs.disconnect(), 15000);
});


window.addEventListener("DOMContentLoaded", () => {
  const pulseText = document.getElementById("dapg-pulse-text");
  const syncBtn = document.getElementById("dapg-btn-sync");
  const toast = document.getElementById("dapg-toast");
  let toastTimer = null;

  const notify = (msg) => {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2000);
  };

  const syncPulse = async (manual = false) => {
    if (!pulseText) return;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("dapg_session_v1") || "null"); } catch {}
    if (!saved?.token) {
      pulseText.textContent = "Actividad: inicia sesión para ver el pulso";
      if (manual) notify("Inicia sesión para sincronizar datos del clan");
      return;
    }

    const headers = { Authorization: "Bearer " + saved.token };
    try {
      const [hRes, aRes] = await Promise.allSettled([
        fetch("/api/history", { headers }),
        fetch("/api/applications", { headers })
      ]);

      const parts = [];

      if (hRes.status === "fulfilled" && hRes.value.ok) {
        const hData = await hRes.value.json();
        const hist = Array.isArray(hData) ? hData : (hData?.history || hData?.items || []);
        if (Array.isArray(hist)) parts.push("Movimientos: " + hist.length);
      }

      if (aRes.status === "fulfilled" && aRes.value.ok) {
        const aData = await aRes.value.json();
        const apps = Array.isArray(aData) ? aData : (aData?.applications || aData?.items || []);
        if (Array.isArray(apps)) parts.push("Postulaciones: " + apps.length);
      }

      pulseText.textContent = parts.length > 0
        ? "Pulso · " + parts.join(" · ")
        : "Pulso · Clan conectado y listo";

      if (manual) notify("Datos del clan sincronizados");
    } catch {
      pulseText.textContent = "Pulso · Sin respuesta de actividad";
      if (manual) notify("No se pudo sincronizar ahora");
    }
  };

  if (syncBtn) syncBtn.addEventListener("click", () => syncPulse(true));
  syncPulse(false);
  setInterval(() => syncPulse(false), 60000);
});


window.addEventListener("DOMContentLoaded", () => {
  const dedupeMembersCards = () => {
    const seen = new Set();
    document.querySelectorAll(".card, #members, [id*='member' i]").forEach((el) => {
      const heading = el.querySelector("h2, h3, strong")?.textContent?.trim().toLowerCase() || "";
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (heading.includes("miembros del clan") || txt.startsWith("Miembros del clan")) {
        if (seen.has(txt)) {
          el.remove();
        } else {
          seen.add(txt);
        }
      }
    });
  };

  dedupeMembersCards();
  const obs = new MutationObserver(dedupeMembersCards);
  obs.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => obs.disconnect(), 20000);
});


window.addEventListener("DOMContentLoaded", () => {
  const cleanRepeatedBlocks = () => {
    const seenTexts = new Set();
    const candidates = Array.from(document.querySelectorAll("#panel > *, #menu-content > *, .card, section"));
    for (const el of candidates) {
      if (!el || !el.isConnected) continue;
      if (el.id === "dapg-hud" || el.id === "login" || el.id === "register") continue;
      const heading = (el.querySelector("h2, h3")?.textContent || "").trim().toLowerCase();
      if (!heading.includes("miembros")) continue;
      const norm = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (!norm) continue;
      if (seenTexts.has(norm)) {
        el.remove();
      } else {
        seenTexts.add(norm);
      }
    }
  };

  cleanRepeatedBlocks();
  setInterval(cleanRepeatedBlocks, 400);
});


window.addEventListener("DOMContentLoaded", () => {
  const styleMenuRows = () => {
    const mc = document.getElementById("menu-content");
    if (!mc) return;
    mc.querySelectorAll("p").forEach((p) => {
      if (p.dataset.dapgStyled) return;
      const t = (p.textContent || "").toLowerCase();
      if (t.includes("— owner") || t.endsWith("owner")) {
        p.style.borderColor = "rgba(255,56,76,.45)";
        p.style.background = "rgba(255,46,68,.12)";
        p.dataset.dapgStyled = "1";
      } else if (t.includes("— coleader") || t.endsWith("coleader")) {
        p.style.borderColor = "rgba(255,170,60,.35)";
        p.style.background = "rgba(255,170,60,.08)";
        p.dataset.dapgStyled = "1";
      } else if (t.includes("— dean") || t.endsWith("dean")) {
        p.style.borderColor = "rgba(120,180,255,.32)";
        p.style.background = "rgba(120,180,255,.08)";
        p.dataset.dapgStyled = "1";
      }
    });
  };

  styleMenuRows();
  setInterval(styleMenuRows, 600);
});


window.addEventListener("DOMContentLoaded", () => {
  const inviteBtn = document.getElementById("dapg-btn-invite");
  const toast = document.getElementById("dapg-toast");
  let inviteTimer = null;

  const showNotice = (msg) => {
    if (toast) {
      toast.textContent = msg;
      toast.classList.add("show");
      clearTimeout(inviteTimer);
      inviteTimer = setTimeout(() => toast.classList.remove("show"), 2200);
    }
  };

  if (inviteBtn && !inviteBtn.dataset.boundInvite) {
    inviteBtn.dataset.boundInvite = "1";
    inviteBtn.addEventListener("click", async () => {
      const inviteText = "🔥 Únete al clan DAPGXX 🔥\nPanel oficial y postulaciones: https://dapg.onrender.com";
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(inviteText);
          showNotice("Invitación de DAPGXX copiada");
          return;
        }
      } catch {}

      try {
        const area = document.createElement("textarea");
        area.value = inviteText;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
        showNotice("Invitación de DAPGXX copiada");
      } catch {
        showNotice("No se pudo copiar automáticamente");
      }
    });
  }
});


window.addEventListener("DOMContentLoaded", () => {
  ["login", "register"].forEach((id) => {
    const box = document.getElementById(id);
    if (!box || box.querySelector(".dapg-auth-tag")) return;
    const tag = document.createElement("div");
    tag.className = "dapg-auth-tag";
    tag.textContent = id === "login" ? "DAPGXX · ACCESO AL PANEL" : "DAPGXX · NUEVA CUENTA";
    tag.style.cssText = "font-size:10px;letter-spacing:1.4px;text-transform:uppercase;color:#ff6b7b;text-align:center;margin-bottom:8px;font-weight:700;";
    box.prepend(tag);
  });
});


window.addEventListener("DOMContentLoaded", () => {
  const mountPasswordToggles = () => {
    document.querySelectorAll('input[type="password"]').forEach((input) => {
      if (input.dataset.dapgPwBound) return;
      input.dataset.dapgPwBound = "1";

      const wrap = document.createElement("div");
      wrap.className = "dapg-pw-wrap";
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dapg-pw-toggle";
      btn.textContent = "VER";
      btn.addEventListener("click", () => {
        const isHidden = input.type === "password";
        input.type = isHidden ? "text" : "password";
        btn.textContent = isHidden ? "OCULTAR" : "VER";
      });

      wrap.appendChild(btn);
    });
  };

  const applyMemberFilter = (container, query) => {
    const q = (query || "").trim().toLowerCase();
    const rows = Array.from(container.querySelectorAll("p")).filter(
      (p) => !p.classList.contains("dapg-member-empty")
    );
    let visibleCount = 0;

    rows.forEach((p) => {
      const text = (p.textContent || "").toLowerCase();
      const match = !q || text.includes(q);
      p.style.display = match ? "" : "none";
      if (match) visibleCount++;
    });

    let emptyMsg = container.querySelector(".dapg-member-empty");
    if (!visibleCount && rows.length > 0) {
      if (!emptyMsg) {
        emptyMsg = document.createElement("p");
        emptyMsg.className = "dapg-member-empty";
        container.appendChild(emptyMsg);
      }
      emptyMsg.textContent = "No hay miembros que coincidan con la búsqueda.";
    } else if (emptyMsg) {
      emptyMsg.remove();
    }
  };

  const mountMemberSearch = () => {
    const containers = Array.from(document.querySelectorAll("#members, #menu-content"));
    containers.forEach((container) => {
      if (!container || !container.isConnected) return;
      const heading = (container.querySelector("h2, h3")?.textContent || "").toLowerCase();
      const hasMemberRows = Array.from(container.querySelectorAll("p")).some((p) =>
        (p.textContent || "").includes("—")
      );
      if (!heading.includes("miembros") && !hasMemberRows) return;

      let searchInput = container.querySelector(".dapg-member-search");
      if (!searchInput) {
        searchInput = document.createElement("input");
        searchInput.type = "search";
        searchInput.className = "dapg-member-search";
        searchInput.placeholder = "Buscar miembro por nombre o rol...";
        const h = container.querySelector("h2, h3");
        if (h && h.nextSibling) {
          container.insertBefore(searchInput, h.nextSibling);
        } else {
          container.prepend(searchInput);
        }
        searchInput.addEventListener("input", () => {
          applyMemberFilter(container, searchInput.value);
        });
      }

      applyMemberFilter(container, searchInput.value);
    });
  };

  mountPasswordToggles();
  mountMemberSearch();
  setInterval(() => {
    mountPasswordToggles();
    mountMemberSearch();
  }, 600);
});


window.addEventListener("DOMContentLoaded", () => {
  const STAFF_ROLES = new Set(["owner", "coleader", "dean"]);
  const sessionStartedAt = Date.now();

  const detectRole = () => {
    const direct = (window.currentRole || localStorage.getItem("role") || localStorage.getItem("dapg_role") || "").toString().toLowerCase().trim();
    if (direct) return direct;
    try {
      const saved = JSON.parse(localStorage.getItem("dapg_session_v1") || "null");
      const rawToken = saved?.token || "";
      const parts = rawToken.split(".");
      if (parts.length === 3) {
        const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
        const payload = JSON.parse(atob(padded));
        if (payload?.role) return String(payload.role).toLowerCase().trim();
      }
    } catch {}
    return "member";
  };

  const detectUser = () => {
    const raw = (window.currentUser || localStorage.getItem("username") || localStorage.getItem("dapg_user") || "").toString().trim();
    if (raw) return raw;
    const h = document.querySelector("#panel h1, #panel h2")?.textContent || "";
    const m = h.match(/bienvenido\s+([a-zA-Z0-9_.-]+)/i);
    return m ? m[1] : "Usuario";
  };

  const formatElapsed = () => {
    const secs = Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000));
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return String(mins).padStart(2, "0") + ":" + String(rem).padStart(2, "0");
  };

  const enforceStaffGuard = (role) => {
    const isStaff = STAFF_ROLES.has(role);
    if (isStaff) return;

    const mc = document.getElementById("menu-content");
    if (mc && !mc.classList.contains("hidden")) {
      const headingText = (mc.querySelector("h2, h3")?.textContent || "").toLowerCase();
      if (headingText.includes("admin") || headingText.includes("revisión de honor") || headingText.includes("revision de honor")) {
        mc.innerHTML = "<p>Esta sección está reservada para líderes, colíderes y decanos.</p>";
      }
    }
  };

  const renderSessionBar = () => {
    const panel = document.getElementById("panel");
    if (!panel || panel.classList.contains("hidden")) return;

    const role = detectRole();
    const user = detectUser();
    enforceStaffGuard(role);

    let bar = document.getElementById("dapg-session-chip");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "dapg-session-chip";
      bar.className = "dapg-session-chip";
      bar.innerHTML = '<div class="dapg-session-meta"><span id="dapg-chip-user"></span><span class="dapg-role-tag" id="dapg-chip-role"></span></div><span class="dapg-session-timer" id="dapg-chip-timer">00:00</span>';
      const firstH = panel.querySelector("h1, h2");
      if (firstH && firstH.nextSibling) {
        panel.insertBefore(bar, firstH.nextSibling);
      } else {
        panel.prepend(bar);
      }
    }

    const uEl = document.getElementById("dapg-chip-user");
    const rEl = document.getElementById("dapg-chip-role");
    const tEl = document.getElementById("dapg-chip-timer");
    if (uEl) uEl.textContent = user;
    if (rEl) rEl.textContent = role;
    if (tEl) tEl.textContent = "Sesión " + formatElapsed();
  };

  renderSessionBar();
  setInterval(renderSessionBar, 1000);
});
