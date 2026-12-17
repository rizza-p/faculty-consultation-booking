// Starts the web server. The PORT comes from the host (process.env.PORT).
require("dotenv").config();
const app = require("./app");
const pool = require("./config/db");
const { applySchema } = require("./scripts/init-db");

const explicitPort = process.env.PORT !== undefined;
const PORT = Number(process.env.PORT || 3000);

async function main() {
  await applySchema({ quiet: true });   // safe: only creates missing tables, never deletes data

  const listen = (port) => {
    const server = app.listen(port, () => console.log(`Server running on http://localhost:${port}`));
    server.on("error", (err) => {
      // On a laptop, if port 3000 is busy, try the next one. On a host the port is fixed.
      if (err.code === "EADDRINUSE" && !explicitPort) {
        console.warn(`Port ${port} is busy. Trying ${port + 1}.`);
        return listen(port + 1);
      }
      throw err;
    });
    const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  };
  listen(PORT);
}

main().catch((err) => {
  console.error("Could not start the application:", err.message);
  process.exit(1);
});
