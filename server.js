/**
 * Entry point raiz compatível com `npx hardhat run server.js`.
 * Delega toda a inicialização para a arquitetura modular em `src/server.js`.
 */
const { startServer } = require("./src/server");

startServer().catch(err => {
  console.error(err);
  process.exit(1);
});
