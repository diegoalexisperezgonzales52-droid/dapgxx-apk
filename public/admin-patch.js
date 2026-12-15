(() => {
  const ROLE_LABELS = {
    owner: "Dueño",
    coleader: "Colíder",
    dean: "Decano",
    member: "Miembro"
  };

  function getToken() {
    return (
      window.token ||
      localStorage.getItem("token") ||
      localStorage.getItem("dapg_token") ||
      sessionStorage.getItem("token") ||
      ""
    );
  }

  function showStatus(msgEl, text, isError = false) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.style.color = isError ? "#ff6b6b" : "#7ee787";
  }

  async function sendAdminRequest(method, url, body = null) {
    const token = getToken();
    const headers = {};
    if (token) headers.Authorization = "Bearer " + token;
    if (body !== null) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    });
    const raw = await res.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { error: raw || "Respuesta inválida del servidor" };
    }
    if (!res.ok) {
      throw new Error(data.error || data.message || `Error HTTP ${res.status}`);
    }
    return data;
  }

  function bindAuthButtons() {
    const loginSection = document.getElementById("login");
    if (loginSection && !loginSection.dataset.dapgBound) {
      loginSection.dataset.dapgBound = "1";
      const btns = loginSection.querySelectorAll("button");
      if (btns[0] && typeof window.login === "function") {
        btns[0].type = "button";
        btns[0].addEventListener("click", () => window.login());
      }
      if (btns[1] && typeof window.showRegister === "function") {
        btns[1].type = "button";
        btns[1].addEventListener("click", () => window.showRegister());
      }
      const passInput = document.getElementById("password");
      if (passInput && typeof window.login === "function") {
        passInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            window.login();
          }
        });
      }
    }

    const regSection = document.getElementById("register");
    if (regSection && !regSection.dataset.dapgBound) {
      regSection.dataset.dapgBound = "1";
      const btns = regSection.querySelectorAll("button");
      if (btns[0] && typeof window.register === "function") {
        btns[0].type = "button";
        btns[0].addEventListener("click", () => window.register());
      }
      if (btns[1] && typeof window.showLogin === "function") {
        btns[1].type = "button";
        btns[1].addEventListener("click", () => window.showLogin());
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindAuthButtons);
  } else {
    bindAuthButtons();
  }

  window.dapgAdmin = {
    async setRole(userId, role, msgEl, onSuccess) {
      if (!["member", "dean", "coleader"].includes(role)) {
        showStatus(msgEl, "Rol no válido (usa member, dean o coleader)", true);
        return false;
      }
      try {
        showStatus(msgEl, `Actualizando rol a ${ROLE_LABELS[role] || role}...`);
        await sendAdminRequest(
          "PUT",
          `/api/admin/users/${encodeURIComponent(userId)}/role`,
          { role }
        );
        showStatus(msgEl, `Rol cambiado a ${ROLE_LABELS[role] || role}`);
        if (typeof onSuccess === "function") await onSuccess();
        return true;
      } catch (err) {
        showStatus(msgEl, err.message, true);
        return false;
      }
    },

    async toggleActive(userId, nextActive, msgEl, onSuccess) {
      try {
        showStatus(msgEl, nextActive ? "Reactivando cuenta..." : "Suspendiendo cuenta...");
        await sendAdminRequest(
          "PATCH",
          `/api/admin/users/${encodeURIComponent(userId)}`,
          { active: Boolean(nextActive) }
        );
        showStatus(msgEl, nextActive ? "Cuenta reactivada" : "Cuenta suspendida");
        if (typeof onSuccess === "function") await onSuccess();
        return true;
      } catch (err) {
        showStatus(msgEl, err.message, true);
        return false;
      }
    },

    async deleteUser(userId, msgEl, onSuccess) {
      try {
        showStatus(msgEl, "Eliminando integrante y registros...");
        await sendAdminRequest(
          "DELETE",
          `/api/admin/users/${encodeURIComponent(userId)}`
        );
        showStatus(msgEl, "Integrante eliminado de forma permanente");
        if (typeof onSuccess === "function") await onSuccess();
        return true;
      } catch (err) {
        showStatus(msgEl, err.message, true);
        return false;
      }
    }
  };
})();
