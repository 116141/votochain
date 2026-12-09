/**
 * Servidor HTTP Modular — VotoChain v2.0
 * Serve os ficheiros estáticos de public/ (HTML, CSS, JS ES6) e delega /api/* para src/routes/api.routes.js.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const { inicializarEleicao } = require("./services/blockchain.service");
const { handleApiRoute } = require("./routes/api.routes");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function serveStaticFile(res, pathname) {
  const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const safePath = path.normalize(path.join(PUBLIC_DIR, relPath));

  if (!safePath.startsWith(PUBLIC_DIR) || !fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Recurso não encontrado.");
    return;
  }

  const ext = path.extname(safePath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  fs.createReadStream(safePath).pipe(res);
}

async function startServer() {
  const info = await inicializarEleicao("legislativas");

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://localhost:${PORT}`);
    if (urlObj.pathname.startsWith("/api/")) {
      const handled = await handleApiRoute(req, res, urlObj);
      if (handled !== false) return;
    }
    serveStaticFile(res, urlObj.pathname);
  });

  server.listen(PORT, () => {
    console.log(`\n=====================================================================`);
    console.log(`  VotoChain v2.0 — Arquitetura Modular de 5 Camadas (Cabo Verde)`);
    console.log(`  URL:   http://localhost:${PORT}`);
    console.log(`  EVM:   ${info.contrato}`);
    console.log(`  CNE:   ${info.cne}`);
    console.log(`  DGAPE: ${info.dgape}`);
    console.log(`  Relay: ${info.relay}`);
    console.log(`=====================================================================\n`);
  });
}

if (require.main === module) {
  startServer().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { startServer };
