import { loadPyodide } from "./runtime/pyodide.mjs";
import { connect } from "./engine.mjs";

async function initialise() {
  const sources = ["__init__.py", "core.py", "__main__.py"].map(async (name) => {
    const response = await fetch(new URL("./engine/" + name, import.meta.url));
    if (!response.ok) throw Error("Could not load the RefundSpec engine.");
    return [name, await response.text()];
  });
  const [py, files] = await Promise.all([
    loadPyodide({ indexURL: new URL("./runtime/", import.meta.url).href }),
    Promise.all(sources),
  ]);
  return connect(py, Object.fromEntries(files));
}

const engine = initialise();
engine.then(
  () => postMessage({ ready: true }),
  () => postMessage({ failed: true }),
);
self.onmessage = async ({ data: { id, raw } }) => {
  try {
    const check = await engine;
    postMessage({ id, ...check(raw) });
  } catch {
    postMessage({ id, error: "Could not analyse these cases. Reset the example or check the JSON." });
  }
};
