"""Turn the trained model into the file the website uses (web/public/model/nawras_v3_fp16.onnx).
The weights are stored as 16-bit numbers (half the download) and turned back into 32-bit when the model loads.
Usage: pip install onnx onnxslim onnxruntime   then   python scripts/export_browser_model.py"""
import shutil
import tempfile
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "public" / "model" / "nawras_v3_fp16.onnx"


def half_weights(src, dst):
    m = onnx.load(str(src)); g = m.graph; casts = []
    for i, t in enumerate(g.initializer):
        if t.data_type != TensorProto.FLOAT or np.prod(t.dims) < 256:
            continue
        name = t.name
        g.initializer[i].CopyFrom(numpy_helper.from_array(numpy_helper.to_array(t).astype(np.float16), name + "_fp16"))
        casts.append(helper.make_node("Cast", [name + "_fp16"], [name], to=TensorProto.FLOAT, name=name + "_cast"))
    nodes = casts + list(g.node)
    del g.node[:]; g.node.extend(nodes)
    onnx.checker.check_model(m); onnx.save(m, str(dst))


if __name__ == "__main__":
    from ultralytics import YOLO
    with tempfile.TemporaryDirectory() as t:
        pt = Path(t) / "m.pt"; shutil.copy(ROOT / "models" / "best_litter_v3_types.pt", pt)
        full = YOLO(str(pt)).export(format="onnx", imgsz=640, opset=17, simplify=True)
        OUT.parent.mkdir(parents=True, exist_ok=True); half_weights(full, OUT)
    print(f"{OUT.name}: {OUT.stat().st_size / 1e6:.1f} MB")
