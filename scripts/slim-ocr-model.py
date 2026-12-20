"""Rebuilds public/models/text-recognition.onnx from PaddleOCR's PP-OCRv6_small_rec.

The original recognizes 18,708 characters, mostly CJK and emoji. Keeping only the
Latin ones shrinks the file by 40% and speeds it up. You only need this script to
move to a newer model:  python slim-ocr-model.py <folder with inference.onnx/.yml>
Needs: pip install onnx numpy
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper

source = Path(sys.argv[1])
out = Path(__file__).parent.parent
EXTRA = "àâäáãçèéêëíîïñóôöúûüœ°¼½¾⅓⅔⅛–—‘’“”•×"


def unquote(item: str) -> str:
    if re.fullmatch(r"'.*'", item):
        return item[1:-1].replace("''", "'")
    return json.loads(item) if re.fullmatch(r'".*"', item) else item


lines = (source / "inference.yml").read_text(encoding="utf8").split("character_dict:")[1].split("\n")
chars = [unquote(l.strip()[2:]) for l in lines if re.match(r"\s*- ", l)]
# Index 0 is the CTC "blank"; the space is appended after the dictionary.
labels = ["", *chars, " "]

model = onnx.load(source / "inference.onnx")
weights = {i.name: i for i in model.graph.initializer}
assert weights["linear_8.w_0"].dims[1] == len(labels), "dictionary does not match the model"

keep = [0] + [i for i, c in enumerate(labels) if i and len(c) == 1 and ("!" <= c <= "~" or c in EXTRA)] + [len(labels) - 1]
for name in ("linear_8.w_0", "linear_8.b_0"):
    sliced = numpy_helper.to_array(weights[name])[..., keep]
    weights[name].CopyFrom(numpy_helper.from_array(np.ascontiguousarray(sliced), name))
model.graph.output[0].type.tensor_type.shape.dim[2].dim_value = len(keep)
del model.graph.value_info[:]
onnx.checker.check_model(model)
onnx.save(model, out / "public/models/text-recognition.onnx")
(out / "src/lib/ocr/characters.json").write_text(json.dumps([labels[i] for i in keep], ensure_ascii=False) + "\n", encoding="utf8")
print(len(keep), "characters kept")
