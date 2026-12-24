// Bundles the extension into extension/dist, ready for "Load unpacked".
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const folder = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const dist = folder("dist");

rmSync(dist, { recursive: true, force: true });
await build({
  entryPoints: ["background", "popup", "options"].map((name) => folder(`src/${name}.ts`)),
  bundle: true,
  format: "iife",
  target: "chrome120",
  outdir: dist,
});
cpSync(folder("static"), dist, { recursive: true });
console.log(`Built ${dist}`);
