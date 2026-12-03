const $ = (id) => document.getElementById(id);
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

let conversation = [];
let selectedImage = null;
let isSending = false;
let isGenerating = false;
let recognition = null;
let isRecording = false;
let speechBaseValue = "";
let finalTranscript = "";

function showWelcome() {
    if (welcome) {
        welcome.style.display = conversation.length ? "none" : "";
    }
}

function scrollToBottom() {
    const conversationBox = $("conversation");
    if (conversationBox) {
        conversationBox.scrollTop = conversationBox.scrollHeight;
    }
}

function addMessage(role, content, imageUrl = null) {
    const wrapper = document.createElement("div");
    wrapper.className = `message ${role}`;

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = role === "user" ? "S" : "P";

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
        image.loading = "lazy";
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

    return wrapper;
}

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

function updateHistory() {
    if (!historyEl) return;

    historyEl.innerHTML = "";

    if (!conversation.length) return;

    const firstUserMessage = conversation.find(
        item => item.role === "user"
    );

    const title = firstUserMessage
        ? firstUserMessage.content.slice(0, 35)
        : "Yeni sohbet";

    const item = document.createElement("button");
    item.className = "history-item";
    item.textContent = title || "Yeni sohbet";
    item.type = "button";

    historyEl.appendChild(item);
}

function resetImage() {
    selectedImage = null;

    if (imagePreview) {
        imagePreview.hidden = true;
    }

    if (previewImg) {
        previewImg.src = "";
    }

    if (imageInput) imageInput.value = "";
    if (cameraInput) cameraInput.value = "";
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            const result = String(reader.result);
            resolve(result.split(",")[1]);
        };

        reader.onerror = () => reject(
            new Error("Fotoğraf okunamadı.")
        );

        reader.readAsDataURL(file);
    });
}

async function selectImage(file) {
    if (!file) return;

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
        alert("Lütfen JPG, PNG veya WEBP fotoğraf seç.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("Fotoğraf en fazla 5 MB olabilir.");
        return;
    }

    try {
        const base64 = await fileToBase64(file);

        selectedImage = {
            mimeType: file.type,
            data: base64,
            preview: URL.createObjectURL(file)
        };

        previewImg.src = selectedImage.preview;
        imagePreview.hidden = false;
        messageInput.focus();
    } catch (error) {
        alert(error.message);
    }
}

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

        addMessage(
            "assistant",
            "Bir hata oluştu: " + error.message
        );

        conversation.pop();
    } finally {
        isSending = false;
        sendBtn.disabled = false;
        messageInput.focus();
    }
}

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
            throw new Error(
                data.error || "Görsel oluşturulamadı."
            );
        }

        if (!data.image) {
            throw new Error("Sunucu görsel döndürmedi.");
        }

        const imageUrl = data.image.startsWith("data:")
            ? data.image
            : `data:${data.mimeType || "image/jpeg"};base64,${data.image}`;

        removeLoading();
        addMessage(
            "assistant",
            "Görselin hazır!",
            imageUrl
        );

    } catch (error) {
        removeLoading();
        addMessage(
            "assistant",
            "Görsel oluşturma hatası: " + error.message
        );
    } finally {
        isGenerating = false;
        generateBtn.disabled = false;
    }
}

// Gönderme
sendBtn.addEventListener("click", sendMessage);

messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
});

// Fotoğraf menüsü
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

// Yeni sohbet
const newChatBtn = $("newChat");

if (newChatBtn) {
    newChatBtn.addEventListener("click", () => {
        conversation = [];
        messagesEl.innerHTML = "";
        resetImage();
        showWelcome();
        updateHistory();

        if (messageInput) {
            messageInput.value = "";
            messageInput.focus();
        }
    });
}

// Öneri butonları
document.querySelectorAll("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
        messageInput.value = button.dataset.prompt;
        sendMessage();
    });
});

// Mobil menü
const menuBtn = $("menuBtn");
const sidebar = $("sidebar");

if (menuBtn && sidebar) {
    menuBtn.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });
}

// Mikrofon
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

        micBtn.classList.add("recording");
        micStatus.textContent = "Dinliyorum...";
    };

    recognition.onresult = (event) => {
        let interimTranscript = "";

        for (
            let i = event.resultIndex;
            i < event.results.length;
            i++
        ) {
            const transcript = event.results[i][0].transcript;

            if (event.results[i].isFinal) {
                finalTranscript += transcript + " ";
            } else {
                interimTranscript += transcript;
            }
        }

        const spokenText = (
            finalTranscript + interimTranscript
        ).trim();

        messageInput.value = [
            speechBaseValue,
            spokenText
        ].filter(Boolean).join(" ");

        messageInput.dispatchEvent(
            new Event("input", { bubbles: true })
        );
    };

    recognition.onerror = (event) => {
        const errors = {
            "not-allowed": "Mikrofon izni vermelisin.",
            "no-speech": "Ses algılanamadı. Tekrar dene.",
            "network": "Ses tanıma için internet bağlantısı gerekli."
        };

        micStatus.textContent =
            errors[event.error] || "Mikrofon hatası oluştu.";
    };

    recognition.onend = () => {
        isRecording = false;
        micBtn.classList.remove("recording");

        if (
            micStatus.textContent === "Dinliyorum..." ||
            micStatus.textContent === "Mikrofon hatası oluştu."
        ) {
            micStatus.textContent = "Konuşarak yaz";
        }

        messageInput.focus();
    };

    micBtn.addEventListener("click", () => {
        if (isRecording) {
            recognition.stop();
            return;
        }

        try {
            recognition.start();
        } catch (error) {
            micStatus.textContent = "Mikrofon başlatılamadı.";
        }
    });

} else {
    micBtn.disabled = true;
    micStatus.textContent = "Tarayıcın sesle yazmayı desteklemiyor.";
}

// Başlangıç
showWelcome();
updateHistory();
