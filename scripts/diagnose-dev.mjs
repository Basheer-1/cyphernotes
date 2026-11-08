import { spawn } from "node:child_process";
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3191",
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);
let logs = "";
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("dev start timeout")),
      20000,
    );
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (b) => {
        logs += b;
        if (logs.includes("Ready in")) {
          clearTimeout(timer);
          resolve();
        }
      });
  });
  for (const path of ["/", "/login", "/staff", "/admin/catalogue"]) {
    const response = await fetch("http://127.0.0.1:3191" + path);
    await response.text();
    console.log(path, response.status);
  }
  console.log(logs);
} finally {
  child.kill("SIGTERM");
}
