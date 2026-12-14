const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

function obtenerClaveSemana() {
  const hoy = new Date();
  const inicioAno = new Date(hoy.getFullYear(), 0, 1);
  const dias = Math.floor((hoy - inicioAno) / 86400000);
  const semana = Math.ceil((dias + inicioAno.getDay() + 1) / 7);
  return `${hoy.getFullYear()}-W${semana}`;
}

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS registros_dapgxx (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'Miembro normal',
      honor_hoy INTEGER NOT NULL DEFAULT 0,
      honor_total INTEGER NOT NULL DEFAULT 0,
      semana_id TEXT NOT NULL
    );
  `);
}

app.get("/api/registros", async (req, res) => {
  try {
    const semanaActual = obtenerClaveSemana();
    await pool.query(
      `
      UPDATE registros_dapgxx
      SET honor_hoy = 0, honor_total = 0, semana_id = $1
      WHERE semana_id <> $1
      `,
      [semanaActual]
    );

    const { rows } = await pool.query(
      "SELECT id, nombre, rol, honor_hoy AS \"honorHoy\", honor_total AS \"honorTotal\", semana_id AS \"semanaId\" FROM registros_dapgxx ORDER BY honor_total DESC, nombre ASC"
    );
    res.json({ semanaActual, registros: rows });
  } catch (err) {
    console.error("GET /api/registros error:", err);
    res.status(500).json({ error: "Error al leer registros" });
  }
});

app.post("/api/registros", async (req, res) => {
  try {
    const { nombre, honorHoy = 0, rol = "Miembro normal" } = req.body;
    const limpio = String(nombre || "").trim();
    if (!limpio) {
      return res.status(400).json({ error: "Nombre requerido" });
    }

    const hoyNum = Math.max(0, Number(honorHoy) || 0);
    const semanaActual = obtenerClaveSemana();

    const existenteRes = await pool.query(
      "SELECT * FROM registros_dapgxx WHERE LOWER(nombre) = LOWER($1) LIMIT 1",
      [limpio]
    );

    let registro;
    if (existenteRes.rows.length > 0) {
      const actual = existenteRes.rows[0];
      const baseTotal = actual.semana_id === semanaActual ? Number(actual.honor_total || 0) : 0;
      const nuevoTotal = baseTotal + hoyNum;

      const upd = await pool.query(
        `
        UPDATE registros_dapgxx
        SET nombre = $1, rol = $2, honor_hoy = $3, honor_total = $4, semana_id = $5
        WHERE id = $6
        RETURNING id, nombre, rol, honor_hoy AS "honorHoy", honor_total AS "honorTotal", semana_id AS "semanaId"
        `,
        [limpio, rol, hoyNum, nuevoTotal, semanaActual, actual.id]
      );
      registro = upd.rows[0];
    } else {
      const id = String(Date.now());
      const ins = await pool.query(
        `
        INSERT INTO registros_dapgxx (id, nombre, rol, honor_hoy, honor_total, semana_id)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, nombre, rol, honor_hoy AS "honorHoy", honor_total AS "honorTotal", semana_id AS "semanaId"
        `,
        [id, limpio, rol, hoyNum, hoyNum, semanaActual]
      );
      registro = ins.rows[0];
    }

    res.status(201).json(registro);
  } catch (err) {
    console.error("POST /api/registros error:", err);
    res.status(500).json({ error: "Error al guardar registro" });
  }
});

app.patch("/api/registros/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { rol, honorHoy } = req.body;

    const currentRes = await pool.query("SELECT * FROM registros_dapgxx WHERE id = $1", [id]);
    if (currentRes.rows.length === 0) {
      return res.status(404).json({ error: "Registro no encontrado" });
    }

    const actual = currentRes.rows[0];
    const semanaActual = obtenerClaveSemana();
    const baseTotal = actual.semana_id === semanaActual ? Number(actual.honor_total || 0) : 0;
    const baseHoy = actual.semana_id === semanaActual ? Number(actual.honor_hoy || 0) : 0;

    const nuevoRol = rol !== undefined ? String(rol) : actual.rol;
    const nuevoHoy = honorHoy !== undefined ? Math.max(0, Number(honorHoy) || 0) : baseHoy;
    const diferencia = nuevoHoy - baseHoy;
    const nuevoTotal = Math.max(0, baseTotal + diferencia);

    const upd = await pool.query(
      `
      UPDATE registros_dapgxx
      SET rol = $1, honor_hoy = $2, honor_total = $3, semana_id = $4
      WHERE id = $5
      RETURNING id, nombre, rol, honor_hoy AS "honorHoy", honor_total AS "honorTotal", semana_id AS "semanaId"
      `,
      [nuevoRol, nuevoHoy, nuevoTotal, semanaActual, id]
    );

    res.json(upd.rows[0]);
  } catch (err) {
    console.error("PATCH /api/registros/:id error:", err);
    res.status(500).json({ error: "Error al actualizar registro" });
  }
});

app.delete("/api/registros/:id", async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query("DELETE FROM registros_dapgxx WHERE id = $1", [id]);
    res.json({ ok: true, id });
  } catch (err) {
    console.error("DELETE /api/registros/:id error:", err);
    res.status(500).json({ error: "Error al eliminar registro" });
  }
});

initDB()
  .then(() => {
    
const path = require("path");
app.use(express.static(__dirname));
app.use(express.static(path.join(__dirname, "public")));


const staticDirs = [".", "public", "dist", "build", "www", "client"];
for (const dir of staticDirs) {
  const fullPath = path.join(__dirname, dir);
  if (fs.existsSync(fullPath)) {
    app.use(express.static(fullPath));
  }
}
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  for (const dir of staticDirs) {
    const indexPath = path.join(__dirname, dir, "index.html");
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
  }
  return res.status(200).send("DAPGXX API ONLINE");
});

app.listen(PORT, () => {
      console.log(`API DAPGXX corriendo en puerto ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Error inicializando BD:", err);
    process.exit(1);
  });

app.get('/api/db-check', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS now');
    res.json({
      ok: true,
      service: 'render',
      database: 'neon',
      serverTime: result.rows[0].now
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      service: 'render',
      database: 'neon',
      error: err.message
    });
  }
});
