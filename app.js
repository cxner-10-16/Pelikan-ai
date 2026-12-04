const $ = id => document.getElementById(id);
const messageInput = $("messageInput");
const messagesEl = $("messages");
const welcome = $("welcome");
const sendBtn = $("sendBtn");
const imageInput = $("imageInput");
const cameraInput = $("cameraInput");
const uploadBtn = $("uploadBtn");
const toolsMenu = $("toolsMenu");
const chooseImageBtn = $("chooseImageBtn");
const cameraBtn = $("cameraBtn");
const generateMenuBtn = $("generateMenuBtn");
const imagePreview = $("imagePreview");
const previewImg = $("previewImg");
const removeImage = $("removeImage");
const generateBtn = $("generateBtn");
const micBtn = $("micBtn");
const micStatus = $("micStatus");
const historyEl = $("history");

const PELIKAN_LOGO = "pelikan-logo.png";
const USER_LOGO = "user-logo.png";

let conversation = [];
let selectedImage = null;
let isSending = false;
let isGenerating = false;
let recognition = null;
let isRecording = false;
let speechBaseValue = "";
let finalTranscript = "";

/* KARŞILAMA */

function showWelcome() {
    welcome.style.display = conversation.length ? "none" : "";
}

function scrollToBottom() {
    const box = $("conversation");
    if (box) box.scrollTop = box.scrollHeight;
}

/* MESAJ EKLEME */

function addMessage(role, content, imageUrl = null) {
    const wrapper = document.createElement("div");
    wrapper.className = `message ${role}`;

    const avatar = document.createElement("div");
    avatar.className = "avatar";

    const avatarImage = document.createElement("img");

    avatarImage.src = role === "assistant"
        ? PELIKAN_LOGO
        : USER_LOGO;

    avatarImage.alt = role === "assistant"
        ? "Pelikan AI"
        : "Kullanıcı";

    avatarImage.onerror = () => {
        avatar.textContent = role === "assistant" ? "P" : "S";
    };

    avatar.appendChild(avatarImage);

    const bubble = document.createElement("div");
    bubble.className = "bubble";

    if (content) {
        const text = document.createElement("div");
        text.textContent = content;
        text.style.whiteSpace = "pre-wrap";
        bubble.appendChild(text);
    }

    if (imageUrl) {
        const image = document.createElement("img");
        image.src = imageUrl;
        image.alt = "Görsel";
        image.className = "chat-image";
        bubble.appendChild(image);

        if (role === "assistant") {
            const download = document.createElement("a");
            download.href = imageUrl;
            download.download = "pelikan-ai-gorsel.jpg";
            download.textContent = "Görseli indir";
            download.className = "download-image";
            bubble.appendChild(download);
        }
    }

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    messagesEl.appendChild(wrapper);

    showWelcome();
    scrollToBottom();
}

/* YÜKLENİYOR */

function addLoading() {
    const wrapper = document.createElement("div");
    wrapper.className = "message assistant";
    wrapper.id = "loadingMessage";

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = "P";

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = "Pelikan AI düşünüyor...";

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    messagesEl.appendChild(wrapper);

    scrollToBottom();
}

function removeLoading() {
    const loading = $("loadingMessage");
    if (loading) loading.remove();
}

/* SOHBET GEÇMİŞİ */

function updateHistory() {
    if (!historyEl) return;

    historyEl.innerHTML = "";

    const first = conversation.find(m => m.role === "user");
    if (!first) return;

    const item = document.createElement("button");
    item.className = "history-item";
    item.textContent = first.content.slice(0, 35);

    historyEl.appendChild(item);
}

/* FOTOĞRAF */

function resetImage() {
    if (selectedImage?.preview) {
        URL.revokeObjectURL(selectedImage.preview);
    }

    selectedImage = null;
    imagePreview.hidden = true;
    previewImg.src = "";
    imageInput.value = "";
    cameraInput.value = "";
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(
            String(reader.result).split(",")[1]
        );

        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

async function selectImage(file) {
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        alert("JPG, PNG veya WEBP fotoğraf seç.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("Fotoğraf en fazla 5 MB olabilir.");
        return;
    }

    try {
        const base64 = await fileToBase64(file);

        if (selectedImage?.preview) {
            URL.revokeObjectURL(selectedImage.preview);
        }

        selectedImage = {
            mimeType: file.type,
            data: base64,
            preview: URL.createObjectURL(file)
        };

        previewImg.src = selectedImage.preview;
        imagePreview.hidden = false;

    } catch {
        alert("Fotoğraf okunamadı.");
    }
}

/* MESAJ GÖNDERME */

async function sendMessage() {
    const text = messageInput.value.trim();

    if ((!text && !selectedImage) || isSending) return;

    const imageForRequest = selectedImage
        ? {
            mimeType: selectedImage.mimeType,
            data: selectedImage.data
        }
        : null;

    const displayImage = selectedImage
        ? selectedImage.preview
        : null;

    const userText = text || "Bu fotoğrafı incele.";

    conversation.push({
        role: "user",
        content: userText
    });

    addMessage("user", userText, displayImage);

    updateHistory();

    messageInput.value = "";
    resetImage();

    isSending = true;
    sendBtn.disabled = true;

    addLoading();

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                messages: conversation,
                image: imageForRequest
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Mesaj gönderilemedi.");
        }

        const reply = data.reply || "Cevap alınamadı.";

        conversation.push({
            role: "assistant",
            content: reply
        });

        removeLoading();
        addMessage("assistant", reply);
        updateHistory();

    } catch (error) {
        removeLoading();
        conversation.pop();

        addMessage("assistant", "Hata: " + error.message);

    } finally {
        isSending = false;
        sendBtn.disabled = false;
    }
}

/* GÖRSEL OLUŞTURMA */

async function generateImage() {
    if (isGenerating) return;

    const prompt = window.prompt(
        "Nasıl bir görsel oluşturmak istiyorsun?"
    );

    if (!prompt || !prompt.trim()) return;

    isGenerating = true;
    generateBtn.disabled = true;

    addMessage("user", "🎨 Görsel oluştur: " + prompt);
    addLoading();

    try {
        const response = await fetch("/api/generate-image", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                prompt: prompt.trim()
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Görsel oluşturulamadı.");
        }

        if (!data.image) {
            throw new Error("Görsel döndürülmedi.");
        }

        const imageUrl = data.image.startsWith("data:")
            ? data.image
            : `data:${data.mimeType || "image/jpeg"};base64,${data.image}`;

        removeLoading();

        addMessage("assistant", "Görselin hazır!", imageUrl);

    } catch (error) {
        removeLoading();

        addMessage(
            "assistant",
            "Görsel hatası: " + error.message
        );

    } finally {
        isGenerating = false;
        generateBtn.disabled = false;
    }
}

/* BUTONLAR */

sendBtn.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

uploadBtn.addEventListener("click", () => {
    toolsMenu.hidden = !toolsMenu.hidden;
});

chooseImageBtn.addEventListener("click", () => {
    toolsMenu.hidden = true;
    imageInput.click();
});

cameraBtn.addEventListener("click", () => {
    toolsMenu.hidden = true;
    cameraInput.click();
});

generateMenuBtn.addEventListener("click", () => {
    toolsMenu.hidden = true;
    generateImage();
});

generateBtn.addEventListener("click", generateImage);

imageInput.addEventListener("change", () => {
    selectImage(imageInput.files[0]);
});

cameraInput.addEventListener("change", () => {
    selectImage(cameraInput.files[0]);
});

removeImage.addEventListener("click", resetImage);

/* YENİ SOHBET */

$("newChat").addEventListener("click", () => {
    conversation = [];
    messagesEl.innerHTML = "";

    resetImage();
    showWelcome();
    updateHistory();

    messageInput.value = "";
});

/* ÖNERİ BUTONLARI */

document.querySelectorAll("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
        messageInput.value = button.dataset.prompt;
        sendMessage();
    });
});

/* MOBİL MENÜ */

const menuBtn = $("menuBtn");
const sidebar = $("sidebar");

if (menuBtn && sidebar) {
    menuBtn.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });
}

/* MİKROFON */

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

if (SpeechRecognition) {
    recognition = new SpeechRecognition();

    recognition.lang = "tr-TR";
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onstart = () => {
        isRecording = true;
        finalTranscript = "";
        speechBaseValue = messageInput.value.trim();

        micStatus.textContent = "Dinliyorum...";
        micBtn.classList.add("recording");
    };

    recognition.onresult = event => {
        let interim = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];

            if (result.isFinal) {
                finalTranscript += result[0].transcript + " ";
            } else {
                interim += result[0].transcript;
            }
        }

        messageInput.value = [
            speechBaseValue,
            (finalTranscript + interim).trim()
        ].filter(Boolean).join(" ");
    };

    recognition.onerror = event => {
        micStatus.textContent =
            event.error === "not-allowed"
                ? "Mikrofon izni gerekli."
                : "Ses tanıma hatası.";
    };

    recognition.onend = () => {
        isRecording = false;
        micBtn.classList.remove("recording");
        micStatus.textContent = "Konuşarak yaz";
    };

    micBtn.addEventListener("click", () => {
        if (isRecording) {
            recognition.stop();
        } else {
            try {
                recognition.start();
            } catch {
                micStatus.textContent = "Mikrofon başlatılamadı.";
            }
        }
    });

} else {
    micBtn.disabled = true;
    micStatus.textContent = "Sesle yazma desteklenmiyor.";
}

/* KLAVYE AÇILINCA MAVİ IŞIK */

(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const input = $("messageInput");

    if (!input) return;

    function updateKeyboardGlow() {
        const mobile = window.matchMedia(
            "(max-width: 700px)"
        ).matches;

        const height = viewport
            ? viewport.height
            : window.innerHeight;

        const keyboardVisible =
            mobile &&
            document.activeElement === input &&
            window.innerHeight - height > 110;

        root.classList.toggle(
            "keyboard-open",
            Boolean(keyboardVisible)
        );
    }

    input.addEventListener("focus", () => {
        setTimeout(updateKeyboardGlow, 80);
        setTimeout(updateKeyboardGlow, 250);
    });

    input.addEventListener("blur", () => {
        setTimeout(() => {
            root.classList.remove("keyboard-open");
        }, 140);
    });

    if (viewport) {
        viewport.addEventListener("resize", updateKeyboardGlow);
    }

    window.addEventListener("resize", updateKeyboardGlow);
})();

/* BAŞLAT */

showWelcome();
updateHistory();
