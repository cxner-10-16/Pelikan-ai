const input = document.getElementById("messageInput");
const messagesEl = document.getElementById("messages");
const welcome = document.getElementById("welcome");
const sendBtn = document.getElementById("sendBtn");
const historyEl = document.getElementById("history");

const imageInput = document.getElementById("imageInput");
const cameraInput = document.getElementById("cameraInput");
const uploadBtn = document.getElementById("uploadBtn");
const toolsMenu = document.getElementById("toolsMenu");
const chooseImageBtn = document.getElementById("chooseImageBtn");
const cameraBtn = document.getElementById("cameraBtn");
const generateMenuBtn = document.getElementById("generateMenuBtn");

const preview = document.getElementById("imagePreview");
const previewImg = document.getElementById("previewImg");
const removeImage = document.getElementById("removeImage");
const generateBtn = document.getElementById("generateBtn");

const micBtn = document.getElementById("micBtn");
const micStatus = document.getElementById("micStatus");

let messages = [];
let chats = [];
let pendingImage = null;
let activeChatId = String(Date.now());

let recognition = null;
let isRecording = false;
let speechBaseValue = "";

/* MESAJ GÖSTERME */

function addMessage(role, content, imageUrl = null) {
  welcome.style.display = "none";

  const row = document.createElement("div");
  row.className = "message " + role;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = role === "user" ? "S" : "P";

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  if (content) {
    const text = document.createElement("div");
    text.textContent = content;
    bubble.appendChild(text);
  }

  if (imageUrl) {
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = role === "assistant"
      ? "Oluşturulan görsel"
      : "Gönderilen fotoğraf";
    image.className = "chat-image";
    image.loading = "lazy";
    bubble.appendChild(image);
  }

  row.append(avatar, bubble);
  messagesEl.appendChild(row);

  const conversation = document.getElementById("conversation");
  conversation.scrollTop = conversation.scrollHeight;

  return bubble;
}

/* SOHBET GEÇMİŞİ */

function renderHistory() {
  historyEl.replaceChildren();

  chats.forEach(chat => {
    const button = document.createElement("button");
    button.textContent = chat.title;

    button.onclick = () => {
      activeChatId = chat.id;
      messages = [...chat.messages];
      renderChat();
      document.getElementById("sidebar").classList.remove("open");
    };

    historyEl.appendChild(button);
  });
}

function saveChat() {
  if (!messages.length) return;

  const first = messages.find(m => m.role === "user");
  const title = (first?.content || "Yeni sohbet").slice(0, 34);

  const index = chats.findIndex(chat => chat.id === activeChatId);

  const item = {
    id: activeChatId,
    title,
    messages: [...messages]
  };

  if (index >= 0) {
    chats[index] = item;
  } else {
    chats.unshift(item);
  }

  chats = chats.slice(0, 20);
  renderHistory();
}

function renderChat() {
  messagesEl.replaceChildren();
  welcome.style.display = messages.length ? "none" : "block";

  messages.forEach(message => {
    addMessage(message.role, message.content, message.imageUrl || null);
  });
}

function resizeInput() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 150) + "px";
}

/* FOTOĞRAF ÖNİZLEME */

function showPreview(file) {
  if (!file) return;

  const allowed = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowed.includes(file.type)) {
    alert("Sadece JPG, PNG veya WEBP fotoğraf seçebilirsin.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert("Fotoğraf en fazla 5 MB olabilir.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    const dataUrl = reader.result;
    const base64 = dataUrl.split(",")[1];

    pendingImage = {
      mimeType: file.type,
      data: base64,
      previewUrl: dataUrl
    };

    previewImg.src = dataUrl;
    preview.hidden = false;
  };

  reader.readAsDataURL(file);
}

/* + MENÜSÜ */

function closeToolsMenu() {
  toolsMenu.hidden = true;
  uploadBtn.classList.remove("active");
  uploadBtn.setAttribute("aria-expanded", "false");
}

uploadBtn.onclick = event => {
  event.stopPropagation();

  toolsMenu.hidden = !toolsMenu.hidden;

  uploadBtn.classList.toggle("active", !toolsMenu.hidden);
  uploadBtn.setAttribute(
    "aria-expanded",
    String(!toolsMenu.hidden)
  );
};

chooseImageBtn.onclick = () => {
  closeToolsMenu();
  imageInput.click();
};

cameraBtn.onclick = () => {
  closeToolsMenu();
  cameraInput.click();
};

generateMenuBtn.onclick = () => {
  closeToolsMenu();
  generateBtn.click();
};

imageInput.onchange = () => {
  showPreview(imageInput.files[0]);
  imageInput.value = "";
};

cameraInput.onchange = () => {
  showPreview(cameraInput.files[0]);
  cameraInput.value = "";
};

document.addEventListener("click", event => {
  if (!event.target.closest(".tools-wrap")) {
    closeToolsMenu();
  }
});

removeImage.onclick = () => {
  pendingImage = null;
  preview.hidden = true;
  previewImg.removeAttribute("src");
};

/* MESAJ GÖNDERME */

async function sendMessage() {
  const text = input.value.trim();

  if ((!text && !pendingImage) || sendBtn.disabled) return;

  const messageText = text || "Bu fotoğrafı incele ve açıkla.";
  const imageToSend = pendingImage;

  messages.push({
    role: "user",
    content: messageText
  });

  addMessage("user", messageText, imageToSend?.previewUrl);

  input.value = "";
  resizeInput();

  pendingImage = null;
  preview.hidden = true;
  previewImg.removeAttribute("src");

  sendBtn.disabled = true;
  generateBtn.disabled = true;

  const bubble = addMessage("assistant", "Yanıt hazırlanıyor…");
  bubble.classList.add("typing");

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages,
        image: imageToSend
          ? {
              mimeType: imageToSend.mimeType,
              data: imageToSend.data
            }
          : null
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Sunucu hatası: " + response.status);
    }

    if (!data.reply) {
      throw new Error("Boş yanıt geldi.");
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
    console.error(error);
    messages.pop();
  } finally {
    sendBtn.disabled = false;
    generateBtn.disabled = false;
    input.focus();
  }
}

sendBtn.onclick = sendMessage;

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

input.addEventListener("input", resizeInput);

/* GÖRSEL OLUŞTURMA */

generateBtn.onclick = async () => {
  const prompt = input.value.trim();

  if (!prompt) {
    alert("Önce nasıl bir görsel istediğini yaz.");
    input.focus();
    return;
  }

  if (generateBtn.disabled) return;

  generateBtn.disabled = true;
  sendBtn.disabled = true;

  input.value = "";
  resizeInput();

  const bubble = addMessage("assistant", "Görselin hazırlanıyor…");
  bubble.classList.add("typing");

  try {
    const response = await fetch("/api/generate-image", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ prompt })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Görsel oluşturulamadı.");
    }

    if (!data.image) {
      throw new Error("Görsel verisi alınamadı.");
    }

    bubble.classList.remove("typing");
    bubble.textContent = "İstediğin görsel hazır!";

    const image = document.createElement("img");
    image.className = "chat-image generated-image";
    image.alt = "Pelikan AI tarafından oluşturulan görsel";
    image.src = `data:${data.mimeType || "image/png"};base64,${data.image}`;

    bubble.appendChild(image);

    const download = document.createElement("a");
    download.textContent = "Görseli kaydet";
    download.className = "download-image";
    download.href = image.src;
    download.download = "pelikan-ai-gorsel.png";

    bubble.appendChild(download);

  } catch (error) {
    bubble.classList.remove("typing");
    bubble.textContent = "Görsel oluşturma hatası: " + error.message;
    console.error(error);
  } finally {
    generateBtn.disabled = false;
    sendBtn.disabled = false;
    input.focus();
  }
};

/* HAZIR ÖNERİLER */

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.onclick = () => {
    input.value = button.dataset.prompt;
    resizeInput();
    sendMessage();
  };
});

/* YENİ SOHBET */

document.getElementById("newChat").onclick = () => {
  if (messages.length) saveChat();

  messages = [];
  activeChatId = String(Date.now());

  renderChat();

  document.getElementById("sidebar").classList.remove("open");
  input.focus();
};

/* MOBİL MENÜ */

document.getElementById("menuBtn").onclick = () => {
  document.getElementById("sidebar").classList.toggle("open");
};

/* TÜRKÇE MİKROFON - DÜZELTİLMİŞ */

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

function updateMicStatus(message) {
  if (micStatus) {
    micStatus.textContent = message;
  }
}

function resetMic() {
  isRecording = false;

  micBtn.classList.remove("recording");
  micBtn.textContent = "🎤";

  updateMicStatus("Konuşarak yaz");
}

if (SpeechRecognition) {
  recognition = new SpeechRecognition();

  recognition.lang = "tr-TR";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    isRecording = true;

    micBtn.classList.add("recording");
    micBtn.textContent = "⏹";

    updateMicStatus("Dinliyorum... Durdurmak için bas");
  };

  recognition.onresult = event => {
    let spokenText = "";

    for (let i = 0; i < event.results.length; i++) {
      spokenText += event.results[i][0].transcript + " ";
    }

    input.value = [
      speechBaseValue,
      spokenText.trim()
    ].filter(Boolean).join(" ");

    resizeInput();
  };

  recognition.onerror = event => {
    console.error("Mikrofon hatası:", event.error);

    if (event.error === "not-allowed") {
      updateMicStatus("Mikrofon izni verilmedi.");
    } else if (event.error === "no-speech") {
      updateMicStatus("Ses algılanmadı.");
    } else {
      updateMicStatus("Ses tanıma hatası: " + event.error);
    }
  };

  recognition.onend = () => {
    resetMic();
  };

  micBtn.onclick = () => {
    if (isRecording) {
      updateMicStatus("Durduruluyor...");

      try {
        recognition.stop();
      } catch (error) {
        console.error(error);
        resetMic();
      }

      return;
    }

    speechBaseValue = input.value.trim();
    isRecording = true;

    try {
      recognition.start();

      micBtn.classList.add("recording");
      micBtn.textContent = "⏹";

      updateMicStatus("Mikrofon açılıyor...");
    } catch (error) {
      console.error(error);
      resetMic();
      updateMicStatus("Mikrofon başlatılamadı. Tekrar dene.");
    }
  };

} else {
  micBtn.disabled = true;
  updateMicStatus("Tarayıcın sesle yazmayı desteklemiyor.");
}

/* İLK AÇILIŞ */

renderHistory();
resizeInput();
