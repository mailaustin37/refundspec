// Keep the checker and Python test generator identical to the command line.
export function connect(py, files) {
  py.FS.mkdirTree("/work/refundspec");
  for (const [name, content] of Object.entries(files)) py.FS.writeFile("/work/refundspec/" + name, content);
  py.runPython(`
import json, sys
sys.path.insert(0, "/work")
from refundspec import analyse
from refundspec.__main__ import LIMIT, unique, test_source
from refundspec.core import canonical

# Use the same typed comparison as the engine. JavaScript would round
# large integer IDs, and a string such as "true" is not a Boolean.
def contrast(left, right, observed):
    a, b = left["facts"], right["facts"]
    key = next((k for k in a if k not in observed and canonical(a[k]) != canonical(b[k])), None)
    labels = [canonical(item["outcome"]) for item in (left, right)]
    if key is None:
        return dict(key=None, labels=labels, values=labels)
    pair = [a[key], b[key]]
    values = ["Yes" if v else "No" for v in pair] if all(type(v) is bool for v in pair) else [canonical(v) for v in pair]
    return dict(key=key, labels=labels, values=values)

def check(raw):
    try:
        if len(raw.encode("utf-8")) > LIMIT:
            raise ValueError("Input exceeds 2 MiB")
        data = json.loads(raw, object_pairs_hook=unique)
        canonical(data)
        report = analyse(data)
        pairs = [contrast(a, b, report["observed"]) for a, b in report["witnesses"][:6]]
        return json.dumps(dict(report=report, test=test_source(data, report), raw=raw, contrasts=pairs))
    except json.JSONDecodeError as exc:
        return json.dumps(dict(error=f"Line {exc.lineno}, column {exc.colno}. {exc.msg}"))
    except (RecursionError, ValueError, TypeError) as exc:
        return json.dumps(dict(error=str(exc)))
`);
  const check = py.globals.get("check");
  return (raw) => JSON.parse(check(raw));
}
