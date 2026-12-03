
import json
import os
import base64
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

API_KEY = os.environ.get("GEMINI_API_KEY", "")
CHAT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
IMAGE_MODEL = os.environ.get("GEMINI_IMAGE_MODEL", "gemini-nano-banana-2.1")

API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/"


def gemini_request(model, payload, timeout=120):
    url = API_BASE + model + ":generateContent"

    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": API_KEY
        },
        method="POST"
    )

    with urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def get_error_message(error):
    try:
        detail = error.read().decode("utf-8", errors="replace")
        data = json.loads(detail)
        return data.get("error", {}).get("message", detail)[:1000]
    except Exception:
        return "Gemini API isteği başarısız oldu."


class Handler(SimpleHTTPRequestHandler):

    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))

        if length <= 0 or length > 10_000_000:
            raise ValueError("İstek boyutu geçersiz veya çok büyük.")

        return json.loads(self.rfile.read(length).decode("utf-8"))

    def do_POST(self):
        if self.path not in ("/api/chat", "/api/generate-image"):
            self.send_json(404, {"error": "API adresi bulunamadı."})
            return

        if not API_KEY:
            self.send_json(503, {"error": "GEMINI_API_KEY ayarlanmamış."})
            return

        try:
            data = self.read_json()

            # NORMAL SOHBET + FOTOĞRAF ANALİZİ
            if self.path == "/api/chat":
                messages = data.get("messages", [])
                image = data.get("image")

                if not isinstance(messages, list) or not messages:
                    self.send_json(400, {"error": "Mesaj bulunamadı."})
                    return

                contents = []

                for index, message in enumerate(messages[-12:]):
                    role = message.get("role")
                    text = str(message.get("content", ""))[:4000]

                    if role not in ("user", "assistant") or not text:
                        continue

                    parts = [{"text": text}]

                    # Fotoğraf sadece son kullanıcı mesajına eklenir.
                    if index == len(messages[-12:]) - 1 and image:
                        mime = image.get("mimeType", "")
                        encoded = image.get("data", "")

                        if mime not in ("image/jpeg", "image/png", "image/webp"):
                            self.send_json(400, {"error": "JPG, PNG veya WEBP fotoğraf seç."})
                            return

                        try:
                            image_bytes = base64.b64decode(encoded, validate=True)
                        except Exception:
                            self.send_json(400, {"error": "Fotoğraf verisi okunamadı."})
                            return

                        if not image_bytes or len(image_bytes) > 5_000_000:
                            self.send_json(400, {"error": "Fotoğraf en fazla 5 MB olabilir."})
                            return

                        parts.append({
                            "inline_data": {
                                "mime_type": mime,
                                "data": encoded
                            }
                        })

                    contents.append({
                        "role": "user" if role == "user" else "model",
                        "parts": parts
                    })

                if not contents or contents[-1]["role"] != "user":
                    self.send_json(400, {"error": "Son mesaj kullanıcı mesajı olmalı."})
                    return

                payload = {
                    "systemInstruction": {
                        "parts": [{
                            "text": (
                                "Sen Pelikan AI adlı Türkçe konuşan bir asistansın. "
                                "Açık, doğru ve anlaşılır cevaplar ver. "
                                "Kullanıcı fotoğraf gönderirse fotoğrafı incele "
                                "ve sorusunu fotoğrafa göre cevapla."
                            )
                        }]
                    },
                    "contents": contents,
                    "generationConfig": {
                        "maxOutputTokens": 2048
                    }
                }

                result = gemini_request(CHAT_MODEL, payload)

                candidates = result.get("candidates", [])
                if not candidates:
                    self.send_json(502, {"error": "Gemini cevap üretemedi."})
                    return

                parts = candidates[0].get("content", {}).get("parts", [])
                answer = "\n".join(
                    part.get("text", "")
                    for part in parts
                    if part.get("text")
                ).strip()

                if not answer:
                    answer = "Bu mesaja metin cevabı oluşturulamadı."

                self.send_json(200, {"reply": answer})
                return

            # GÖRSEL OLUŞTURMA
            if self.path == "/api/generate-image":
                prompt = str(data.get("prompt", "")).strip()

                if not prompt:
                    self.send_json(400, {"error": "Nasıl bir görsel istediğini yaz."})
                    return

                if len(prompt) > 1500:
                    self.send_json(400, {"error": "Görsel açıklaması en fazla 1500 karakter olabilir."})
                    return

                payload = {
                    "contents": [{
                        "parts": [{
                            "text": (
                                "Create one image based on this description: "
                                + prompt
                            )
                        }]
                    }],
                    "generationConfig": {
                        "responseModalities": ["TEXT", "IMAGE"]
                    }
                }

                result = gemini_request(IMAGE_MODEL, payload, timeout=180)
                candidates = result.get("candidates", [])

                if not candidates:
                    self.send_json(502, {"error": "Görsel oluşturulamadı."})
                    return

                for part in candidates[0].get("content", {}).get("parts", []):
                    image_data = part.get("inlineData") or part.get("inline_data")

                    if image_data and image_data.get("data"):
                        self.send_json(200, {
                            "image": image_data["data"],
                            "mimeType": image_data.get("mimeType") or image_data.get("mime_type") or "image/png"
                        })
                        return

                self.send_json(502, {
                    "error": "Model görsel döndürmedi. Model erişimini ve API ayarlarını kontrol et."
                })

        except HTTPError as error:
            detail = get_error_message(error)
            print("Gemini HTTP hatası:", error.code, detail)
            self.send_json(error.code, {"error": "Gemini API hatası: " + detail})

        except URLError as error:
            print("Bağlantı hatası:", error)
            self.send_json(502, {"error": "Gemini sunucusuna bağlanılamadı."})

        except ValueError as error:
            self.send_json(400, {"error": str(error)})

        except Exception as error:
            print("Sunucu hatası:", repr(error))
            self.send_json(500, {"error": "Sunucu hatası: " + str(error)})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "10000"))
    print("Pelikan AI başlatıldı.")
    print("Sohbet modeli:", CHAT_MODEL)
    print("Görsel modeli:", IMAGE_MODEL)
    print("Port:", port)

    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    server.serve_forever()
