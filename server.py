from flask import Flask, send_from_directory, request
from flask_socketio import SocketIO, emit
from datetime import datetime
import os
import time

app = Flask(__name__, static_folder="../frontend", static_url_path="")
socketio = SocketIO(app, cors_allowed_origins="*")

users = {}
UPLOAD_FOLDER = "uploads"

if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

def log(msg):
    with open("log.txt", "a", encoding="utf-8") as f:
        f.write(f"{datetime.now()} - {msg}\n")

@app.route("/")
def index():
    return send_from_directory("../frontend", "index.html")

@app.route("/uploads/<filename>")
def uploaded_file(filename):
    return send_from_directory(UPLOAD_FOLDER, filename)

@socketio.on("join")
def handle_join(data):
    username = data.get("username")
    users[request.sid] = username
    emit("users", list(users.values()), broadcast=True)
    log(f"{username} entrou")

@socketio.on("send")
def handle_message(data):
    sender = users.get(request.sid, "Desconhecido")
    text = data.get("text")
    target = data.get("target")

    msg_id = str(time.time())

    payload = {
        "id": msg_id,
        "user": sender,
        "text": text
    }

    # 🔥 PRIVADO
    if target:
        log(f"[PRIVADO] {sender} -> {target}: {text}")

        sent = False

        for sid, user in users.items():
            if user == target:
                emit("private", {**payload, "target": target}, to=sid)
                emit("private", {**payload, "target": target, "self": True}, to=request.sid)
                sent = True

        if not sent:
            log(f"ERRO: usuário {target} não encontrado online")

        return

    # 🔥 PÚBLICO
    log(f"[PÚBLICO] {sender}: {text}")
    emit("message", payload, broadcast=True, include_self=True)

@socketio.on("file")
def handle_file(data):
    sender = users.get(request.sid)
    file_name = data["name"]
    file_data = data["data"]
    target = data.get("target")

    path = os.path.join(UPLOAD_FOLDER, file_name)

    with open(path, "wb") as f:
        f.write(bytes(file_data))

    file_url = f"/uploads/{file_name}"

    payload = {
        "id": str(time.time()),
        "user": sender,
        "file": file_url,
        "name": file_name,
        "target": target
    }

    if target:
        for sid, user in users.items():
            if user == target:
                emit("private_file", payload, to=sid)
                emit("private_file", {**payload, "self": True}, to=request.sid)
                return

    emit("file", payload, broadcast=True)

@socketio.on("seen")
def handle_seen(data):
    emit("seen_update", {"id": data.get("id")}, broadcast=True)

@socketio.on("disconnect")
def handle_disconnect():
    users.pop(request.sid, None)
    emit("users", list(users.values()), broadcast=True)

if __name__ == "__main__":
    socketio.run(app, port=8000)