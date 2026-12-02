const input = document.getElementById("messageInput");
const messagesEl = document.getElementById("messages");
const welcome = document.getElementById("welcome");
const sendBtn = document.getElementById("sendBtn");
const historyEl = document.getElementById("history");
const menuBtn = document.getElementById("menuBtn");

let messages = [];
let chats = [];

function addMessage(role, content) {
  welcome.style.display = "none";

  const row = document.createElement("div");
  row.className = "message " + role;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "S" : "P";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = content;

  row.append(avatar, bubble);
  messagesEl.appendChild(row);

  document.getElementById("conversation").scrollTop =
    document.getElementById("conversation").scrollHeight;

  return bubble;
}

function saveChat() {
  if (!messages.length) return;

  const title = (
    messages.find(m => m.role === "user")?.content || "Yeni sohbet"
  ).slice(0, 34);

  chats.unshift({
    title,
    messages: [...messages]
  });

  chats = chats.slice(0, 15);

  historyEl.replaceChildren();

  chats.forEach((chat, index) => {
    const button = document.createElement("button");
    button.textContent = chat.title;

    button.onclick = () => {
      messages = [...chat.messages];
      renderChat();
    };

    historyEl.appendChild(button);
  });
}

function renderChat() {
  messagesEl.replaceChildren();
  welcome.style.display = messages.length ? "none" : "block";

  messages.forEach(message => {
    addMessage(message.role, message.content);
  });
}

async function send(text) {
  text = text.trim();

  if (!text || sendBtn.disabled) return;

  messages.push({
    role: "user",
    content: text
  });

  addMessage("user", text);

  input.value = "";
  input.style.height = "auto";
  sendBtn.disabled = true;

  const bubble = addMessage("assistant", "Yanıt hazırlanıyor…");
  bubble.classList.add("typing");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ messages })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Sunucu hatası: " + response.status);
    }

    if (!data.reply) {
      throw new Error("Sunucudan boş yanıt geldi.");
    }

    bubble.classList.remove("typing");
    bubble.textContent = data.reply;

    messages.push({
      role: "assistant",
      content: data.reply
    });

    saveChat();

  } catch (error) {
    bubble.classList.remove("typing");
    bubble.textContent = "Hata: " + error.message;

    console.error("Pelikan AI hatası:", error);

    messages.pop();

  } finally {
    sendBtn.disabled = false;
    input.focus();
  }
}

// Gönder butonu
sendBtn.addEventListener("click", () => {
  send(input.value);
});

// Enter ile gönder
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    send(input.value);
  }
});

// Yazı alanı yüksekliği
input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height =
    Math.min(input.scrollHeight, 160) + "px";
});

// Hazır öneriler
document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => {
    send(button.dataset.prompt);
  });
});

// Yeni sohbet
document.getElementById("newChat").onclick = () => {
  saveChat();
  messages = [];
  renderChat();

  document.querySelector(".sidebar").classList.remove("open");
  input.focus();
};

// Mobil menü
menuBtn.onclick = () => {
  document.querySelector(".sidebar").classList.toggle("open");
};
