import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const pnpmCmd = isWin ? "pnpm.cmd" : "pnpm";

function run(name, args) {
  const child = spawn(pnpmCmd, args, {
    stdio: "inherit",
    shell: isWin,
  });
  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

const backend = run("backend", ["dev"]);
const frontend = run("frontend", ["--dir", "web", "dev"]);

function shutdown() {
  backend.kill("SIGINT");
  frontend.kill("SIGINT");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
