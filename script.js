const socket = io();

let username = "";
let currentChat = "public";
let chats = { public: [] };

function join() {
  const name = document.getElementById("name").value.trim();
  if (!name) return alert("Digite um nome");

  username = name;
  socket.emit("join", { username });

  document.getElementById("login").style.display = "none";
  document.getElementById("app").style.display = "flex";
}

socket.on("users", (list) => {
  const ul = document.getElementById("users");
  ul.innerHTML = "";

  addUser("🌍 Público", "public");

  list.forEach(u => {
    if (u === username) return;
    addUser(u, u);
  });
});

function addUser(label, key) {
  const li = document.createElement("li");
  li.textContent = label;

  li.onclick = () => {
    currentChat = key;
    document.getElementById("header").textContent =
      key === "public" ? "🌍 Público" : "🔒 " + key;
    renderChat();
  };

  document.getElementById("users").appendChild(li);
}

socket.on("message", (data) => {
  chats.public.push({
    id: data.id,
    user: data.user,
    text: data.text,
    time: getTime(),
    status: "sent"
  });

  if (currentChat === "public") renderChat();
});

socket.on("private", (data) => {
  const chatKey = data.user === username ? data.target : data.user;

  if (!chats[chatKey]) chats[chatKey] = [];

  chats[chatKey].push({
    id: data.id,
    user: data.user,
    text: data.text,
    time: getTime(),
    status: "sent"
  });

  if (currentChat === chatKey) renderChat();
});

socket.on("file", (data) => addFileMessage(data));
socket.on("private_file", (data) => addFileMessage(data));

function addFileMessage(data) {
  const chatKey = data.self
    ? data.target
    : (data.target || "public");

  if (!chats[chatKey]) chats[chatKey] = [];

  chats[chatKey].push({
    id: data.id,
    user: data.self ? username : data.user,
    file: data.file,
    name: data.name,
    time: getTime(),
    status: "sent"
  });

  if (currentChat === chatKey) renderChat();
}

function send() {
  const input = document.getElementById("msg");
  const text = input.value.trim();
  if (!text) return;

  socket.emit("send", {
    text,
    target: currentChat === "public" ? null : currentChat
  });

  input.value = "";
}

document.getElementById("fileInput").addEventListener("change", function () {
  const file = this.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = function () {
    const bytes = new Uint8Array(reader.result);

    socket.emit("file", {
      name: file.name,
      data: Array.from(bytes),
      target: currentChat === "public" ? null : currentChat
    });
  };

  reader.readAsArrayBuffer(file);
});

document.addEventListener("DOMContentLoaded", () => {
  const input = document.getElementById("msg");

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      send();
    }
  });
});

socket.on("seen_update", (data) => {
  Object.values(chats).forEach(chat => {
    chat.forEach(m => {
      if (m.id === data.id) m.status = "seen";
    });
  });

  renderChat();
});

/* RENDER */
function renderChat() {
  const messages = document.getElementById("messages");
  messages.innerHTML = "";

  (chats[currentChat] || []).forEach(m => {
    const div = document.createElement("div");
    div.classList.add("msg");
    div.classList.add(m.user === username ? "me" : "other");

    if (m.user !== username && m.status !== "seen" && m.id) {
      socket.emit("seen", { id: m.id });
      m.status = "seen";
    }

    if (m.file) {
      if (m.name.match(/\.(jpg|png|jpeg|gif)$/i)) {
        div.innerHTML = `<img src="${m.file}"><span class="meta">${m.time}</span>`;
      } else {
        div.innerHTML = `<a href="${m.file}" target="_blank">📎 ${m.name}</a><span class="meta">${m.time}</span>`;
      }
    } else {
     div.innerHTML = `
    <div><b>${m.user}</b>: ${m.text}</div>
    <span class="meta">
      ${m.time} ${m.user === username ? getStatusIcon(m.status) : ""}
    </span>
`;
    }

    messages.appendChild(div);
  });

  messages.scrollTop = messages.scrollHeight;
}

function getStatusIcon(status) {
  if (status === "sent") return "✔";
  if (status === "seen") return "✔✔";
  return "";
}

function getTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}