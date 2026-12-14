const express = require("express");
const path = require("path");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

// Servir archivos desde www
app.use(express.static(path.join(__dirname, "www")));

// Rutas de API
app.get("/api/db-check", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS now");
    res.json({ ok: true, service: "render", database: "neon", serverTime: result.rows[0].now });
  } catch (err) {
    res.status(500).json({ ok: false, service: "render", database: "neon", error: err.message });
  }
});

// Forzar que todo lo demás cargue el index.html de www
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "www", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Servidor iniciado en puerto ${PORT}`);
});
