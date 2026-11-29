"""Serve the workshop on this computer, or share a classroom with --lan."""
import argparse
import functools
import hashlib
import json
import os
import secrets
import socket
import sqlite3
import sys
import threading
import urllib.error
import urllib.request
import webbrowser
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent
APPDATA = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "KemaiCurriculum"
OLLAMA = os.environ.get("KEMAI_OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
MODEL = os.environ.get("KEMAI_MODEL", "qwen2.5:7b-instruct")
TEACHER, STUDENT = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
PROMPT = (ROOT / "dist" / "workflow.txt").read_text(encoding="utf-8")

POINT_SCHEMA = {"type":"object","properties":{"name":{"type":"string","minLength":1,"maxLength":28},
                "level":{"type":"integer","enum":[1,2,3]}},"required":["name","level"],"additionalProperties":False}
LESSON_SCHEMA = {
    "type":"object","properties":{
        "title":{"type":"string"},"teach":{"type":"array","minItems":1,"items":POINT_SCHEMA},
        "needs":{"type":"array","items":POINT_SCHEMA},"source":{"type":"string"},
        "activity":{"type":"string"},"assessment":{"type":"string"},
        "week":{"type":"integer","minimum":1,"maximum":52},"hours":{"type":"number","exclusiveMinimum":0}},
    "required":["title","teach","needs","source","activity","assessment"],"additionalProperties":False}
RESULT_SCHEMA = {"type":"object","properties":{"lessons":{"type":"array","minItems":1,"maxItems":8,"items":LESSON_SCHEMA}},
                 "required":["lessons"],"additionalProperties":False}

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def db():
    con = sqlite3.connect(APPDATA / "classroom.sqlite3", timeout=8)
    con.row_factory = sqlite3.Row
    return con

def initialize():
    APPDATA.mkdir(parents=True, exist_ok=True)
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS shared(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER,body TEXT);
        CREATE TABLE IF NOT EXISTS people(token TEXT PRIMARY KEY,role TEXT NOT NULL,progress TEXT NOT NULL DEFAULT '{}', rev INTEGER DEFAULT 0);
        """)

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.0"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs":"text/javascript", ".js":"text/javascript"}
    def log_message(self, format, *args):
        pass

    def reply(self, status, payload, extra=()):
        raw = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(raw)))
        for k,v in extra: self.send_header(k,v)
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def cookie(self, name):
        jar = SimpleCookie()
        jar.load(self.headers.get("Cookie",""))
        cookie = jar.get(name)
        return cookie.value if cookie else None

    def person(self, con, token=None):
        role = self.headers.get("X-Kemai-Role") if token is None else None
        if role not in ("teacher","student"):
            role = None
        if role:
            token = self.cookie("kemai_"+role)
        token = token or self.cookie("kemai_session")
        person = con.execute("SELECT * FROM people WHERE token=?", (digest(token),)).fetchone() if token else None
        return person if not role or (person and person["role"] == role) else None

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/join":
            code = parse_qs(url.query).get("code",[""])[0]
            if code not in (TEACHER, STUDENT):
                return self.reply(403,{"error":"课堂入口已更新，请使用启动器显示的新链接。"})
            role = "teacher" if code == TEACHER else "student"
            with db() as con:
                token = self.cookie("kemai_"+role) or self.cookie("kemai_session")
                person = self.person(con, token)
                if not person or person["role"] != role:
                    token=secrets.token_urlsafe(32)
                    con.execute("INSERT INTO people(token,role) VALUES(?,?)",(digest(token), role))
            self.send_response(303)
            for name in ("kemai_session","kemai_"+role):
                self.send_header("Set-Cookie",name+"="+token+"; Max-Age=31536000; Path=/; HttpOnly; SameSite=Strict")
            self.send_header("Referrer-Policy","no-referrer")
            self.send_header("Location","/?class="+role)
            self.end_headers()
            return
        if url.path == "/api/session":
            with db() as con:
                person=self.person(con)
                if not person: return self.reply(200,{"mode":"preview"})
                row=con.execute("SELECT revision FROM shared WHERE id=1").fetchone()
                rev=row["revision"] if row else 0
                query=parse_qs(url.query)
                data={"mode":"classroom","role":person["role"],"rev":rev,"progressRev":person["rev"]}
                if query.get("rev") != [str(rev)]:
                    data["workspace"]=json.loads(con.execute("SELECT body FROM shared WHERE id=1").fetchone()["body"]) if row else None
                if query.get("progressRev") != [str(person["rev"])]:
                    data["progress"]=json.loads(person["progress"])
                if person["role"] == "teacher":
                    data.update(studentLink=student_url, model=MODEL)
                return self.reply(200,data)
        if url.path == "/api/class-summary":
            with db() as con:
                person=self.person(con)
                if not person or person["role"]!="teacher": return self.reply(403,{"error":"请使用教师入口。"})
                learners=con.execute("SELECT progress FROM people WHERE role='student'").fetchall()
                course=parse_qs(url.query).get("course",[""])[0]
                grouped={}
                for learner in learners:
                    for key,record in json.loads(learner["progress"]).get("学习者 A",{}).items():
                        if not key.startswith(course+"/"): continue
                        fields={k:record.get(k) for k in ("status","points","levels")}
                        signature=json.dumps(fields,ensure_ascii=False,sort_keys=True)
                        group=grouped.setdefault(key,{})
                        group[signature]=group.get(signature,0)+1
                variants={k:[{"record":json.loads(s),"count":n} for s,n in groups.items()] for k,groups in grouped.items()}
                return self.reply(200,{"total":len(learners),"variants":variants})
        if url.path.startswith("/api/"): return self.reply(404,{"error":"未知操作"})
        super().do_GET()

    def do_POST(self):
        origin=self.headers.get("Origin","")
        if origin and urlsplit(origin).netloc != self.headers.get("Host"): return self.reply(403,{"error":"请在课堂页面内操作。"})
        endpoint=urlsplit(self.path).path
        try:
            with db() as con:
                person=self.person(con)
                if not person: return self.reply(403,{"error":"请通过启动器的课堂链接进入。"})
                data=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if endpoint=="/api/progress":
                    cur=con.execute("UPDATE people SET progress=?,rev=rev+1 WHERE token=? AND rev=?",(json.dumps(data["body"],ensure_ascii=False),person["token"],data["rev"]))
                    if not cur.rowcount: return self.reply(409,{"error":"学习记录已在另一窗口更新，请刷新后重试。"})
                    con.commit()
                    return self.reply(200,{"rev":data["rev"]+1})
                if person["role"]!="teacher": return self.reply(403,{"error":"教师入口可以修改课程。"})
                if endpoint=="/api/workspace":
                    con.execute("BEGIN IMMEDIATE")
                    current=con.execute("SELECT revision FROM shared WHERE id=1").fetchone()
                    rev=current["revision"] if current else 0
                    if rev!=data["rev"]: return self.reply(409,{"error":"另一位教师已更新方案，请刷新页面后重新应用修改。"})
                    con.execute("INSERT OR REPLACE INTO shared(id,revision,body) VALUES(1,?,?)",(rev+1,json.dumps(data["body"],ensure_ascii=False)))
                    con.commit()
                    return self.reply(200,{"rev":rev+1})
            if endpoint=="/api/extract":
                text=data["text"]
                if not text.strip() or len(text)>9000: return self.reply(400,{"error":"每批教材请提供 1 至 9000 字。"})
                request_data={"course":data["name"] or "自定义课程","purpose":data.get("purpose","material"),
                    "goal":data.get("goal",""),"hours":data.get("hours"),"batch":data.get("batch",1),
                    "total":data.get("total",1),"priorTitles":data.get("priorTitles",[])[-16:],
                    "vocabulary":data.get("vocabulary",[])[:120],"material":text}
                payload={"model":MODEL,"stream":False,"format":RESULT_SCHEMA,"options":{"temperature":0,"num_ctx":8192,"num_predict":3200},"messages":[
                  {"role":"system","content":PROMPT},
                  {"role":"user","content":json.dumps(request_data,ensure_ascii=False)}]}
                cpu_mode = os.environ.get("KEMAI_BUNDLED_CPU") == "1"
                if cpu_mode:
                    payload["format"] = "json"
                    payload["options"].update(num_gpu=0, num_ctx=8192 if len(payload["messages"][1]["content"])>1800 else 4096)
                    payload["messages"][0]["content"] += (
                        ' 返回形如 {"lessons":[{"title":"课次","teach":[{"name":"知识点","level":1}],'
                        '"needs":[],"source":"原句","activity":"活动","assessment":"评价"}]} 的对象。'
                    )
                req=urllib.request.Request(OLLAMA+"/api/chat",json.dumps(payload).encode(),{"Content-Type":"application/json"})
                with urllib.request.urlopen(req, timeout=900 if cpu_mode else 300) as resp: answer=json.load(resp)
                result=json.loads(answer["message"]["content"])
                return self.reply(200,result)
            return self.reply(404,{"error":"未知操作"})
        except (urllib.error.URLError, TimeoutError) as error:
            return self.reply(503,{"error":f"本机模型 {MODEL} 暂不可用。请启动 Ollama 或使用教材提取、智能体回填。"})
        except (ValueError, KeyError, TypeError):
            return self.reply(422,{"error":"返回的内容未符合课次结构，请调整材料后重试。"})
    def list_directory(self,path):
        return self.send_error(HTTPStatus.NOT_FOUND)

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--lan", action="store_true")
    parser.add_argument("--port",type=int,default=8765)
    parser.add_argument("--no-browser",action="store_true")
    args=parser.parse_args()
    initialize()
    host="0.0.0.0" if args.lan else "127.0.0.1"
    try:
        server=ThreadingHTTPServer((host,args.port),functools.partial(Handler,directory=str(ROOT/"dist")))
    except OSError:
        server=ThreadingHTTPServer((host,0),functools.partial(Handler,directory=str(ROOT/"dist")))
    port=server.server_port
    lan_ip=socket.gethostbyname(socket.gethostname()) if args.lan else "127.0.0.1"
    student_url=f"http://{lan_ip}:{port}/join?code={STUDENT}"
    teacher_url=f"http://127.0.0.1:{port}/join?code={TEACHER}"
    print("课脉已启动。关闭此窗口可结束课堂。\n教师入口 "+teacher_url+"\n学生入口 "+student_url,flush=True)
    if not args.no_browser: threading.Timer(.35,lambda:webbrowser.open(teacher_url)).start()
    server.serve_forever()

