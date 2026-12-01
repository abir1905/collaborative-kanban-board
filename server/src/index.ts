import { createApp } from "./app";

const port = Number(process.env.PORT) || 3001;
const { app, close } = createApp();

const server = app.listen(port, () => {
  console.log(`Kanban server listening on http://localhost:${port}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down...`);
  close();
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
