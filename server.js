import pg from "pg";

import express from "express";
import helmet from "helmet";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { Low } from "lowdb";
import { JSONFile } from "lowdb/node";
import dotenv from "dotenv";
import crypto from "node:crypto";

dotenv.config();

if (!process.env.JWT_SECRET || !process.env.OWNER_SETUP_KEY) {
  throw new Error("Faltan JWT_SECRET y OWNER_SETUP_KEY en .env");
}

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT || 3000);

const defaultData = {
  users: [],
  honor: [],
  ratings: [],
  applications: [],
  settings: { dailyGoal: 100 },
  announcement: { text: "", updatedAt: null, updatedBy: null },
  audit: []
};

let db = { data: structuredClone(defaultData) };
let save;

if (process.env.DATABASE_URL) {
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    keepAlive: true
  });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS dapg_store (
      id TEXT PRIMARY KEY,
      payload JSONB NOT NULL
    )
  `);
  const { rows } = await pool.query("SELECT payload FROM dapg_store WHERE id = 'main'");
  if (rows.length > 0 && rows[0].payload) {
    db.data = { ...structuredClone(defaultData), ...rows[0].payload };
  } else {
    await pool.query("INSERT INTO dapg_store (id, payload) VALUES ('main', $1)", [JSON.stringify(db.data)]);
  }
  save = async () => {
    await pool.query(
      "INSERT INTO dapg_store (id, payload) VALUES ('main', $1) ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload",
      [JSON.stringify(db.data)]
    );
  };
  console.log("Base de datos PostgreSQL conectada correctamente");
} else {
  const adapter = new JSONFile("dapgxx-db.json");
  db = new Low(adapter, structuredClone(defaultData));
  await db.read();
  save = async () => {
    await db.write();
  };
  console.log("Usando archivo local temporal (falta DATABASE_URL)");
}

async function ensureOwnerFromEnv() {
  const ownerUser = (process.env.OWNER_USER || "").trim();
  const ownerPass = (process.env.OWNER_PASS || "").trim();
  if (!ownerUser || !ownerPass) return;
  const existing = db.data.users.find((u) => u.role === "owner" || u.username.toLowerCase() === ownerUser.toLowerCase());
  if (existing && existing.password && existing.role === "owner" && existing.active && existing.username === ownerUser) {
    const samePass = await bcrypt.compare(ownerPass, existing.password).catch(() => false);
    if (samePass) return;
  }
  const hash = await bcrypt.hash(ownerPass, 10);
  if (existing) {
    existing.username = ownerUser;
    existing.password = hash;
    existing.role = "owner";
    existing.active = true;
    delete existing.passwordHash;
  } else {
    db.data.users.push({
      id: crypto.randomUUID(),
      username: ownerUser,
      password: hash,
      role: "owner",
      active: true
    });
  }
  await runSerialized(() => save());
}
await ensureOwnerFromEnv();


app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(express.static(new URL("./public", import.meta.url).pathname));
app.get("/", (req, res) => res.sendFile(new URL("./public/index.html", import.meta.url).pathname));
app.get("/", (req, res) => res.sendFile(new URL("./public/index.html", import.meta.url).pathname));

app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas peticiones. Espera un momento e intenta de nuevo." }
}));

function auth(req, res, next) {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ error: "Inicia sesión" });

    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Sesión inválida" });
  }
}

function admin(req, res, next) {
  if (!["owner", "coleader"].includes(req.user.role)) {
    return res.status(403).json({ error: "Sin permisos" });
  }
  next();
}

function reviewer(req, res, next) {
  if (!["owner", "coleader", "dean"].includes(req.user.role)) {
    return res.status(403).json({ error: "Sin permisos para revisar honor" });
  }
  next();
}

function audit(actor, action, target = null) {
  db.data.audit.push({
    id: crypto.randomUUID(),
    actor,
    action,
    target,
    date: new Date().toISOString()
  });
  if (db.data.audit.length > 500) {
    db.data.audit = db.data.audit.slice(-500);
  }
}

/* DAPGXX_SAFE_SAVE */
let __dapgWriteQueue = Promise.resolve();
function runSerialized(fn) {
  __dapgWriteQueue = __dapgWriteQueue.then(fn, fn);
  return __dapgWriteQueue;
}


app.get("/api/status", (req, res) => {
  res.json({ app: "DAPGXX", status: "online" });
});

// Crear la cuenta inicial del dueño.
app.post("/api/setup-owner", async (req, res) => {
  if (db.data.users.some(u => u.role === "owner")) {
    return res.status(403).json({ error: "Dueño ya configurado" });
  }

  if (req.body.setupKey !== process.env.OWNER_SETUP_KEY) {
    return res.status(403).json({ error: "Clave de configuración incorrecta" });
  }

  const { username, password } = req.body;

  if (typeof username !== "string" || username.length < 3 ||
      typeof password !== "string" || password.length < 8) {
    return res.status(400).json({
      error: "Usuario mínimo 3 caracteres y contraseña mínimo 12"
    });
  }

  const user = {
    id: crypto.randomUUID(),
    username,
    password: await bcrypt.hash(password, 12),
    role: "owner",
    active: true
  };

  db.data.users.push(user);
  audit(user.id, "OWNER_CREATED");
  await runSerialized(() => save());

  res.status(201).json({ message: "Dueño creado correctamente" });
});

// Registro de jugadores.
app.post("/api/register", async (req, res) => {
  const { username, password } = req.body;

  if (typeof username !== "string" || username.length < 3 ||
      typeof password !== "string" || password.length < 8) {
    return res.status(400).json({
      error: "Usuario mínimo 3 caracteres y contraseña mínimo 12"
    });
  }

  if (db.data.users.some(u =>
    u.username.toLowerCase() === username.toLowerCase()
  )) {
    return res.status(409).json({ error: "Usuario existente" });
  }

  const user = {
    id: crypto.randomUUID(),
    username,
    password: await bcrypt.hash(password, 12),
    role: "member",
    active: true
  };

  db.data.users.push(user);
  audit(user.id, "PLAYER_REGISTERED");
  await runSerialized(() => save());

  res.status(201).json({ message: "Cuenta creada" });
});

// Inicio de sesión.
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;

  const user = db.data.users.find(u =>
    u.username.toLowerCase() === String(username).toLowerCase()
  );

  if (!user || !user.active ||
      !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: "Credenciales incorrectas" });
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "12h" }
  );

  audit(user.id, "LOGIN");
  await runSerialized(() => save());

  res.json({
    token,
    username: user.username,
    role: user.role
  });
});

// Lista pública de miembros.
app.get("/api/members", auth, (req, res) => {
  const members = db.data.users
    .filter(u => u.active)
    .map(u => ({
      id: u.id,
      username: u.username,
      role: u.role
    }));

  res.json(members);
});

// Clasificación del clan.
app.get("/api/ranking", auth, (req, res) => {
  const ranking = db.data.users
    .filter(u => u.active)
    .map(u => ({
      username: u.username,
      totalHonor: db.data.honor
        .filter(h => h.userId === u.id && (!h.status || h.status === "approved"))
        .reduce((sum, h) => sum + h.amount, 0)
    }))
    .sort((a, b) => b.totalHonor - a.totalHonor);

  res.json(ranking);
});

// Perfil del jugador.
app.get("/api/profile/:id", auth, async (req, res) => {
  const target = db.data.users.find(u => u.id === req.params.id);

  if (!target) return res.status(404).json({ error: "No encontrado" });

  const own = target.id === req.user.id;
  const privileged = ["owner", "coleader", "dean"].includes(req.user.role);

  if (!own && !privileged) {
    return res.status(403).json({ error: "Sin permisos" });
  }

  res.json({
    id: target.id,
    username: target.username,
    role: target.role,
    honor: db.data.honor.filter(h => h.userId === target.id),
    ratings: db.data.ratings.filter(r => r.userId === target.id)
  });
});

// Registrar honor diario.
app.post("/api/honor", auth, async (req, res) => {
  const amount = req.body.amount;
  const today = new Date().toISOString().slice(0, 10);

  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 100000) {
    return res.status(400).json({ error: "Cantidad inválida" });
  }

  const pendingToday = db.data.honor.find(h =>
    h.userId === req.user.id &&
    h.date === today &&
    h.status === "pending"
  );

  if (pendingToday) {
    pendingToday.amount = amount;
    pendingToday.createdAt = new Date().toISOString();
    audit(req.user.id, "HONOR_UPDATED", pendingToday.id);
    await runSerialized(() => save());
    return res.json({
      message: "Honor de hoy actualizado",
      record: pendingToday,
      goal: db.data.settings.dailyGoal
    });
  }

  const record = {
    id: crypto.randomUUID(),
    userId: req.user.id,
    amount,
    date: today,
    status: "pending",
    createdAt: new Date().toISOString(),
    reviewedBy: null,
    reviewedAt: null,
    reviewReason: null
  };

  db.data.honor.push(record);
  audit(req.user.id, "HONOR_REGISTERED", record.id);
  await runSerialized(() => save());

  res.status(201).json({
    message: "Honor registrado",
    record,
    goal: db.data.settings.dailyGoal
  });
});

// Historial personal de honor.
app.get("/api/history", auth, (req, res) => {
  const history = db.data.honor
    .filter(h => h.userId === req.user.id)
    .sort((a, b) => b.date.localeCompare(a.date));

  res.json(history);
});

// Consultar honor de todos los jugadores.
app.get("/api/honor", auth, reviewer, (req, res) => {
  res.json(db.data.honor);
});

// Cola de honor pendiente de revisión.
app.get("/api/honor/pending", auth, reviewer, (req, res) => {
  const pending = db.data.honor
    .filter(h => h.status === "pending")
    .map(h => ({
      ...h,
      username: db.data.users.find(u => u.id === h.userId)?.username || "Usuario"
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  res.json(pending);
});

// Aprobar o rechazar un envío de honor.
app.patch("/api/honor/:id/review", auth, reviewer, async (req, res) => {
  const { decision, reason } = req.body;
  const record = db.data.honor.find(h => h.id === req.params.id);

  if (!record) {
    return res.status(404).json({ error: "Registro no encontrado" });
  }

  if (record.status !== "pending") {
    return res.status(409).json({ error: "Este honor ya fue revisado" });
  }

  if (!["approved", "rejected"].includes(decision)) {
    return res.status(400).json({ error: "Decisión inválida" });
  }

  if (decision === "rejected" &&
      (typeof reason !== "string" || !reason.trim())) {
    return res.status(400).json({ error: "Escribe el motivo del rechazo" });
  }

  record.status = decision;
  record.reviewedBy = req.user.id;
  record.reviewedAt = new Date().toISOString();
  record.reviewReason = decision === "rejected" ? reason.trim().slice(0, 300) : null;

  audit(
    req.user.id,
    decision === "approved" ? "HONOR_APPROVED" : "HONOR_REJECTED",
    record.id
  );

  await runSerialized(() => save());

  res.json({
    message: decision === "approved" ? "Honor aprobado" : "Honor rechazado",
    record
  });
});

// Eliminar un registro de honor (pendiente, aprobado o rechazado).
app.delete("/api/honor/:id", auth, reviewer, async (req, res) => {
  const idx = db.data.honor.findIndex(h => h.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: "Registro de honor no encontrado" });
  }
  const [removed] = db.data.honor.splice(idx, 1);
  audit(req.user.id, "HONOR_DELETED", removed.id);
  await runSerialized(() => save());
  res.json({ message: "Registro de honor eliminado", removed });
});

// Editar cantidad de honor (y opcionalmente estado) de un registro.
app.patch("/api/honor/:id", auth, reviewer, async (req, res) => {
  const record = db.data.honor.find(h => h.id === req.params.id);
  if (!record) {
    return res.status(404).json({ error: "Registro de honor no encontrado" });
  }
  const { amount, status } = req.body || {};
  if (amount !== undefined) {
    const num = Number(amount);
    if (!Number.isSafeInteger(num) || num < 0 || num > 100000) {
      return res.status(400).json({ error: "Cantidad de honor inválida" });
    }
    record.amount = num;
  }
  if (status !== undefined) {
    if (!["pending", "approved", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Estado inválido" });
    }
    record.status = status;
    record.reviewedBy = req.user.id;
    record.reviewedAt = new Date().toISOString();
  }
  audit(req.user.id, "HONOR_UPDATED", record.id);
  await runSerialized(() => save());
  res.json({ message: "Registro de honor actualizado", record });
});

// Cambiar meta diaria.
app.put("/api/settings/goal", auth, (req, res) => {
  if (req.user.role !== "owner") {
    return res.status(403).json({ error: "Solo el dueño" });
  }

  const goal = req.body.goal;

  if (!Number.isSafeInteger(goal) || goal < 1 || goal > 100000) {
    return res.status(400).json({ error: "Meta inválida" });
  }

  db.data.settings.dailyGoal = goal;
  audit(req.user.id, "GOAL_CHANGED");
  runSerialized(() => save());

  res.json({ dailyGoal: goal });
});

// Obtener aviso actualizable del clan.
app.get("/api/announcement", (req, res) => {
  const ann = db.data.announcement || { text: "", updatedAt: null, updatedBy: null };
  res.json(ann);
});

// Publicar o actualizar aviso del clan (staff).
app.put("/api/announcement", auth, reviewer, async (req, res) => {
  const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (rawText.length > 400) {
    return res.status(400).json({ error: "El aviso no puede superar 400 caracteres" });
  }
  const actor = db.data.users.find(u => u.id === req.user.id)?.username || "Staff";
  db.data.announcement = {
    text: rawText,
    updatedAt: new Date().toISOString(),
    updatedBy: actor
  };
  audit(req.user.id, "ANNOUNCEMENT_UPDATED", rawText ? rawText.slice(0, 80) : "CLEARED");
  await runSerialized(() => save());
  res.json({ message: rawText ? "Aviso actualizado" : "Aviso eliminado", announcement: db.data.announcement });
});

// Calificaciones: solo administradores.

// Registro público de postulantes (nombre, edad, país, ID Free Fire)
app.post("/api/applications", async (req, res) => {
  const name = String(req.body?.name || "").trim().slice(0, 60);
  const age = Number(req.body?.age);
  const country = String(req.body?.country || "").trim().slice(0, 60);
  const ffId = String(req.body?.ffId || "").trim().replace(/\D/g, "").slice(0, 15);

  if (name.length < 2) {
    return res.status(400).json({ error: "Ingresa un nombre válido (mínimo 2 caracteres)" });
  }
  if (!Number.isInteger(age) || age < 5 || age > 99) {
    return res.status(400).json({ error: "Ingresa una edad válida (5 a 99)" });
  }
  if (country.length < 2) {
    return res.status(400).json({ error: "Ingresa tu país" });
  }
  if (ffId.length < 5) {
    return res.status(400).json({ error: "Ingresa un ID de Free Fire válido (mínimo 5 dígitos)" });
  }

  db.data.applications ??= [];
  const application = {
    id: crypto.randomUUID(),
    name,
    age,
    country,
    ffId,
    createdAt: new Date().toISOString()
  };

  db.data.applications.push(application);
  audit("PUBLIC_FORM", "PLAYER_APPLICATION_SUBMITTED", ffId);
  await runSerialized(() => save());

  res.status(201).json({ ok: true, application });
});

// Ver registros de postulantes: líder, colíder y decanos
app.get("/api/applications", auth, reviewer, (req, res) => {
  const list = [...(db.data.applications || [])].reverse();
  res.json(list);
});

// Ver calificaciones de jugadores: líder, colíder y decanos
app.get("/api/ratings", auth, reviewer, (req, res) => {
  const ratings = (db.data.ratings || []).map(r => {
    const target = db.data.users.find(u => u.id === r.userId);
    const rater = db.data.users.find(u => u.id === r.adminId);
    return {
      ...r,
      username: target?.username || "Jugador",
      ratedBy: rater?.username || "Staff"
    };
  });
  res.json(ratings);
});

// Calificaciones: líder, colíder y decanos.
app.post("/api/ratings", auth, reviewer, async (req, res) => {
  const { userId, stars } = req.body;

  if (!Number.isInteger(stars) || stars < 1 || stars > 5 ||
      !db.data.users.some(u => u.id === userId)) {
    return res.status(400).json({ error: "Calificación inválida" });
  }

  const rating = {
    id: crypto.randomUUID(),
    userId,
    stars,
    adminId: req.user.id,
    date: new Date().toISOString()
  };

  db.data.ratings.push(rating);
  audit(req.user.id, "PLAYER_RATED", userId);
  await runSerialized(() => save());

  res.status(201).json(rating);
});

app.get("/", (req, res) => res.sendFile(new URL("./public/index.html", import.meta.url).pathname));

// PANEL DE PROPIETARIO DAPGXX.
function ownerOnly(req, res, next) {
  if (req.user.role !== "owner") {
    return res.status(403).json({ error: "Solo el propietario puede realizar esta acción" });
  }
  next();
}

// Consultar usuarios registrados.

app.post("/api/admin/users", auth, ownerOnly, async (req, res) => {
  const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
  const password = req.body.password;
  const role = req.body.role;

  if (username.length < 3 || typeof password !== "string" || password.length < 8) {
    return res.status(400).json({ error: "Usuario mínimo 3 caracteres y contraseña mínimo 12" });
  }
  if (!["member", "dean", "coleader"].includes(role)) {
    return res.status(400).json({ error: "Rango inválido" });
  }
  if (db.data.users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
    return res.status(409).json({ error: "Ese usuario ya existe" });
  }

  const limit = role === "coleader" ? 1 : role === "dean" ? 3 : Infinity;
  if (db.data.users.filter(u => u.role === role).length >= limit) {
    return res.status(409).json({ error: "Ya se alcanzó el límite de ese rango" });
  }

  const user = {
    id: crypto.randomUUID(),
    username,
    password: await bcrypt.hash(password, 12),
    role,
    active: true
  };
  db.data.users.push(user);
  audit(req.user.id, "USER_CREATED", user.id);
  await runSerialized(() => save());
  res.status(201).json({ message: "Cuenta creada", user: { id: user.id, username, role } });
});

app.get("/api/admin/users", auth, ownerOnly, (req, res) => {
  const users = db.data.users.map(u => ({
    id: u.id,
    username: u.username,
    role: u.role,
    active: u.active
  }));

  res.json(users);
});

// Suspender o reactivar una cuenta.
app.patch("/api/admin/users/:id", auth, ownerOnly, async (req, res) => {
  const user = db.data.users.find(u => u.id === req.params.id);

  if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
  if (user.role === "owner") return res.status(403).json({ error: "La cuenta del propietario está protegida" });
  if (user.id === req.user.id) return res.status(403).json({ error: "No puedes modificar tu propia cuenta" });
  if (typeof req.body.active !== "boolean") {
    return res.status(400).json({ error: "Estado inválido" });
  }

  user.active = req.body.active;
  audit(req.user.id, user.active ? "USER_REACTIVATED" : "USER_SUSPENDED", user.id);
  await runSerialized(() => save());

  res.json({ message: "Estado actualizado", active: user.active });
});

// Cambiar el rol de un miembro.
app.put("/api/admin/users/:id/role", auth, ownerOnly, async (req, res) => {
  const user = db.data.users.find(u => u.id === req.params.id);

  if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
  if (user.role === "owner") return res.status(403).json({ error: "El propietario está protegido" });
  if (!["member", "dean", "coleader"].includes(req.body.role)) {
    return res.status(400).json({
      error: "Rol inválido. Usa member, dean o coleader"
    });
  }

  const limit = req.body.role === "coleader" ? 1 :
                req.body.role === "dean" ? 3 : Infinity;

  const occupied = db.data.users.filter(
    u => u.id !== user.id && u.role === req.body.role
  ).length;

  if (occupied >= limit) {
    return res.status(400).json({
      error: req.body.role === "coleader"
        ? "Ya existe un colíder"
        : "Ya existen tres decanos"
    });
  }

  user.role = req.body.role;
  audit(req.user.id, "USER_ROLE_CHANGED", user.id);
  await runSerialized(() => save());

  res.json({ message: "Rol actualizado", role: user.role });
});

// Eliminar una cuenta de miembro.
app.delete("/api/admin/users/:id", auth, ownerOnly, async (req, res) => {
  const user = db.data.users.find(u => u.id === req.params.id);

  if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
  if (user.role === "owner" || user.id === req.user.id) {
    return res.status(403).json({ error: "Esta cuenta está protegida" });
  }

  audit(req.user.id, "USER_DELETED", user.id);
  db.data.users = db.data.users.filter(u => u.id !== user.id);
  db.data.honor = db.data.honor.filter(h => h.userId !== user.id);
  db.data.ratings = db.data.ratings.filter(r => r.userId !== user.id);
  await runSerialized(() => save());

  res.json({ message: "Cuenta eliminada" });
});


/* DAPGXX_ERROR_HANDLER */
app.use((err, req, res, next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON inválido en la petición" });
  }
  console.error("Error no controlado en DAPGXX:", err?.message || err);
  res.status(err?.status || 500).json({ error: "Error interno del servidor" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`DAPGXX funcionando en puerto ${PORT}`);
});
0

