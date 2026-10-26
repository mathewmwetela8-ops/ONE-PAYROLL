// Runs once when the server starts. The work lives in startup.ts, which only the Node.js runtime loads.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await (await import("./startup")).startup();
}
