const express = require("express");
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

const candidates = [
  path.join(__dirname, "www", "index.html"),
  path.join(__dirname, "public", "index.html"),
  path.join(__dirname, "dist", "index.html"),
  path.join(__dirname, "build", "index.html"),
  path.join(__dirname, "index.html")
];

const indexPath = candidates.find((p) => fs.existsSync(p));
const staticDir = indexPath ? path.dirname(indexPath) : path.join(__dirname, "www");

if (fs.existsSync(staticDir)) {
  app.use(express.static(staticDir));
}

app.get("/api/db-check", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS now");
    res.json({ ok: true, service: "render", database: "neon", serverTime: result.rows[0].now });
  } catch (err) {
    res.status(500).json({ ok: false, service: "render", database: "neon", error: err.message });
  }
});

app.get("*", (req, res) => {
  if (req.path.startsWith("/api")) {
    return res.status(404).json({ error: "Not found" });
  }
  if (indexPath) {
    return res.sendFile(indexPath);
  }
  res.status(404).send("Not Found: index.html no encontrado en el servidor");
});

app.listen(PORT, () => {
  console.log(`Servidor iniciado en puerto ${PORT} | staticDir=${staticDir} | indexPath=${indexPath || "NONE"}`);
});
