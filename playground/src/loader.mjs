// Retry static resources once. Never repeat an analysis or send case data to the server.
export async function retryOnce(start, pause = () => new Promise((resolve) => setTimeout(resolve, 850))) {
  try {
    return await start();
  } catch {
    await pause();
    return start();
  }
}

export function startWorker(create) {
  return new Promise((resolve, reject) => {
    const worker = create();
    const failed = () => {
      worker.terminate();
      reject(new Error("The browser runtime could not start."));
    };
    worker.onerror = failed;
    worker.onmessage = ({ data }) => {
      if (!data.ready) return failed();
      worker.onerror = null;
      worker.onmessage = null;
      resolve(worker);
    };
  });
}
