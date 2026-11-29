"""Download the pinned, distributable Qwen model once before transferring offline."""
import hashlib
import json
from pathlib import Path
import shutil
import urllib.request

ROOT = Path(__file__).resolve().parent
MANIFEST = ROOT / "qwen2.5-7b.json"
MODELS = ROOT / "ai-models"
BASE = "https://registry.ollama.ai/v2/library/qwen2.5/blobs/"

def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def fetch(layer, blobs):
    digest = layer["digest"]
    dest = blobs / digest.replace(":", "-")
    size = layer["size"]
    expected = digest.split(":",1)[1]
    if dest.is_file() and dest.stat().st_size == size and sha256(dest) == expected:
        return
    part = dest.with_suffix(".part")
    offset = part.stat().st_size if part.exists() else 0
    if offset >= size:
        offset = 0
    headers = {"Range":f"bytes={offset}-"} if offset else {}
    print(f"准备模型文件 {digest[7:19]}，大小 {size/1000000:.1f} MB。",flush=True)
    with urllib.request.urlopen(urllib.request.Request(BASE+digest,headers=headers),timeout=120) as response:
        append = offset and response.status == 206 and response.headers.get("Content-Range","").startswith(f"bytes {offset}-")
        with part.open("ab" if append else "wb") as f:
            shutil.copyfileobj(response, f, length=1024*1024)
    if part.stat().st_size != size or sha256(part) != expected:
        part.unlink()
        raise ValueError("下载文件校验未通过，请重新运行。")
    part.replace(dest)

def main():
    blobs = MODELS/"blobs"
    blobs.mkdir(parents=True,exist_ok=True)
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    for layer in [manifest["config"],*manifest["layers"]]:
        fetch(layer,blobs)
    dest = MODELS/"manifests/registry.ollama.ai/library/qwen2.5/7b-instruct"
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(MANIFEST.read_bytes())
    print("模型准备完毕。现在可以断网运行，或将整个“课脉工作台”文件夹复制到另一台 Windows x64 电脑。")

if __name__=="__main__":
    main()
