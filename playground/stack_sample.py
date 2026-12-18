"""Reuse the four published helper requests with reversal already observed."""
import contextlib
import io
import json
from pathlib import Path
import runpy

path = Path(__file__).resolve().parents[1] / "examples/stacksjs/check_fee.py"
with contextlib.redirect_stdout(io.StringIO()):
    sample = runpy.run_path(str(path))["sample"]
sample["candidates"].remove("reverse_transfer")
sample["observe"].append("reverse_transfer")
print(json.dumps(sample))
