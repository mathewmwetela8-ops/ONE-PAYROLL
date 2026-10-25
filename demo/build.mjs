// Builds the browser-only test drive into one HTML file.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const svg = (f) => "data:image/svg+xml;base64," + readFileSync(here(`../public/${f}`)).toString("base64");

mkdirSync(here("dist"), { recursive: true });
execFileSync(here("../node_modules/.bin/tailwindcss"), ["-i", here("styles.css"), "-o", here("dist/app.css"), "--minify"], { stdio: "inherit", cwd: here(".") });

const js = await build({
  entryPoints: [here("src/main.tsx")],
  bundle: true,
  minify: true,
  write: false,
  format: "iife",
  target: "es2020",
  jsx: "transform",
  alias: { react: here("src/react.ts") },
  define: { __LOGO_WHITE__: JSON.stringify(svg("onepayroll-logo-horizontal-white.svg")), __MARK__: JSON.stringify(svg("onepayroll-mark.svg")) },
});

const css = readFileSync(here("dist/app.css"), "utf8");
const html = `<title>OnePayroll Test Drive</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap">
<style>${css}</style>
<div id="root"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script>${js.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>
`;
writeFileSync(here("dist/onepayroll-test-drive.html"), html);
console.log("Built", (html.length / 1024).toFixed(0) + "KB");
