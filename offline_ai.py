"""Run the bundled model service and the workshop together on Windows."""
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent
MODEL = "qwen2.5:7b-instruct"

def main():
    model_dir = ROOT / "ai-models"
    if not (model_dir / "manifests/registry.ollama.ai/library/qwen2.5/7b-instruct").is_file():
        sys.exit("请先在联网的电脑上双击“准备模型.cmd”。完成后可复制整个文件夹到离线电脑。")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    address = f"127.0.0.1:{port}"
    url = "http://" + address
    runtime = ROOT / "ai-runtime"
    env = dict(os.environ, OLLAMA_HOST=address, OLLAMA_MODELS=str(model_dir),
               OLLAMA_NOPRUNE="1", OLLAMA_NUM_PARALLEL="1")
    logs = Path(os.environ["LOCALAPPDATA"]) / "KemaiCurriculum"
    logs.mkdir(parents=True, exist_ok=True)
    with (logs/"model-service.log").open("a", encoding="utf-8") as log:
        model = subprocess.Popen([str(runtime/"ollama.exe"), "serve"], cwd=runtime, env=env,
                                 stdout=log, stderr=subprocess.STDOUT)
        try:
            for _ in range(150):
                if model.poll() is not None:
                    sys.exit(f"模型服务启动失败。请查看 {log.name}")
                try:
                    with urllib.request.urlopen(url+"/api/tags",timeout=1) as response:
                        available = json.load(response)["models"]
                    if not any(entry["name"] == MODEL for entry in available):
                        sys.exit("当前模型目录中缺少 Qwen2.5。请重新运行“准备模型.cmd”。")
                    break
                except urllib.error.URLError:
                    time.sleep(.2)
            else:
                sys.exit(f"等待模型服务启动超时。请查看 {log.name}")
            print("内置 Qwen2.5 已就绪。首次处理教材时会从磁盘载入模型。", flush=True)
            workshop_env = dict(os.environ, KEMAI_OLLAMA_URL=url, KEMAI_MODEL=MODEL, KEMAI_BUNDLED_CPU="1")
            return subprocess.call([sys.executable, "-X", "utf8", str(ROOT/"server.py"), *sys.argv[1:]],env=workshop_env)
        finally:
            model.terminate()
            model.wait()

if __name__ == "__main__":
    raise SystemExit(main())
