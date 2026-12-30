import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const repo = "../";
await rm("dist", { recursive: true, force: true });
for (const folder of ["dist/runtime", "dist/engine", "dist/fonts"]) {
  await mkdir(folder, { recursive: true });
}
await cp("notices", "dist/notices", { recursive: true });
await cp("src", "dist", { recursive: true });
for (const asset of [
  "pyodide.mjs",
  "pyodide.asm.mjs",
  "pyodide.asm.wasm",
  "pyodide-lock.json",
  "python_stdlib.zip",
]) {
  await copyFile("node_modules/pyodide/" + asset, "dist/runtime/" + asset);
}
for (const [type, family, weight] of [
  ["-variable", "source-sans-3", "wght"],
  ["-variable", "literata", "wght"],
  ["", "ibm-plex-mono", "500"],
]) {
  const path = "node_modules/@fontsource" + type + "/" + family + "/";
  await copyFile(
    path + "files/" + family + "-latin-" + weight + "-normal.woff2",
    "dist/fonts/" + family + ".woff2",
  );
  await copyFile(path + "LICENSE", "dist/fonts/" + family + "-LICENSE.txt");
}
for (const file of ["__init__.py", "__main__.py", "core.py"]) {
  await copyFile(repo + "refundspec/" + file, "dist/engine/" + file);
}
await copyFile(repo + "LICENSE", "dist/engine/LICENSE.txt");
const examples = {};
for (const [key, path] of [
  ["medusa", "medusa/retries.json"],
  ["dj-stripe", "dj-stripe/cases.json"],
  ["solidus", "solidus/retry-cases.json"],
  ["prestashop", "prestashop/keep.json"],
  ["prestashopRestore", "prestashop/restore.json"],
  ["adyen", "adyen/retry-cases.json"],
  ["stripe", "stripe-connect/cases.json"],
]) {
  examples[key] = JSON.parse(await readFile(repo + "examples/" + path, "utf8"));
}
examples.stacksjs = JSON.parse(
  execFileSync("python3", ["-B", "-m", "playground.stack_sample"], { cwd: repo, encoding: "utf8" }),
);
await writeFile("dist/examples.json", JSON.stringify(examples, null, 2));
