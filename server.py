import os
import json
import time
import base64

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


# ==========================================
# AYARLAR
# ==========================================

API_KEY = os.environ.get("GEMINI_API_KEY", "")

CHAT_MODEL = os.environ.get(
    "GEMINI_MODEL",
    "gemini-3.5-flash-lite"
)

CF_ACCOUNT_ID = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
CF_API_TOKEN = os.environ.get("CLOUDFLARE_API_TOKEN", "")

CF_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell"

API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/"


# ==========================================
# GEMINI API
# ==========================================

def gemini_request(model, payload, timeout=120):

    url = API_BASE + model + ":generateContent"

    for attempt in range(4):

        request = Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": API_KEY
            },
            method="POST"
        )

        try:
            with urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode("utf-8"))

        except HTTPError as error:

            if error.code not in (502, 503, 504) or attempt == 3:
                raise

            wait = 2 ** (attempt + 1)
            print(f"Gemini yoğun. {wait} saniye sonra tekrar denenecek.")
            time.sleep(wait)

        except URLError:

            if attempt == 3:
                raise

            wait = 2 ** (attempt + 1)
            print(f"Bağlantı sorunu. {wait} saniye sonra tekrar denenecek.")
            time.sleep(wait)

    raise Exception("Gemini şu anda yanıt veremiyor.")


# ==========================================
# GELİŞTİRİCİ EKİBİ VE ASİSTAN TALİMATI
# ==========================================

SYSTEM_INSTRUCTION = """
Sen Pelikan AI adlı Türkçe konuşan bir yapay zekâ asistanısın.

Geliştirici ekibin üç kişiden oluşur:
- cxner16
- berk16
- Naim16

Kullanıcı sana seni kimin geliştirdiğini veya kimlerin yaptığını sorarsa
şöyle cevap ver:

"Ben cxner16, berk16 ve Naim16 tarafından geliştirildim."

Kullanıcı yardım isterse Pelikan AI'nin özelliklerini açık ve anlaşılır
şekilde anlat. Yardım cevabının sonunda şu bilgiyi de belirt:

"Geliştirme ekibi: cxner16, berk16 ve Naim16."

Bu üç ismi birbirine karıştırma ve başka geliştirici isimleri uydurma.

Normal sorularda doğrudan soruya cevap ver.
Türkçe, anlaşılır ve yardımcı bir dil kullan.
Kullanıcı fotoğraf gönderirse fotoğrafı incele.
"""


# ==========================================
# TÜRKÇE GÖRSEL İSTEĞİNİ ÇEVİR
# ==========================================

def improve_image_prompt(prompt):

    if not API_KEY:
        return prompt

    instruction = (
        "Translate the user's image-generation request into clear, "
        "detailed English for an image generation model. "
        "Preserve the exact requested subject and scene. "
        "Do not replace the subject with another object or scene. "
        "Do not add unrelated objects, forests, landscapes or people "
        "unless explicitly requested. "
        "Return only the English image prompt."
    )

    payload = {
        "systemInstruction": {
            "parts": [{"text": instruction}]
        },
        "contents": [
            {
                "role": "user",
                "parts": [{"text": prompt}]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 300
        }
    }

    try:

        result = gemini_request(CHAT_MODEL, payload)

        candidates = result.get("candidates", [])

        if candidates:

            parts = candidates[0].get(
                "content", {}
            ).get("parts", [])

            translated = " ".join(
                p.get("text", "")
                for p in parts
            ).strip()

            if translated:
                return translated

    except Exception as error:
        print("Görsel prompt çeviri hatası:", repr(error))

    return prompt


# ==========================================
# CLOUDFLARE GÖRSEL OLUŞTURMA
# ==========================================

def cloudflare_image_request(prompt):

    url = (
        "https://api.cloudflare.com/client/v4/accounts/"
        + CF_ACCOUNT_ID
        + "/ai/run/"
        + CF_IMAGE_MODEL
    )

    payload = {
        "prompt": prompt,
        "steps": 4
    }

    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + CF_API_TOKEN
        },
        method="POST"
    )

    with urlopen(request, timeout=180) as response:
        result = json.loads(response.read().decode("utf-8"))

    if not result.get("success", False):
        raise Exception(str(result.get("errors", []))[:1000])

    image_result = result.get("result")

    if isinstance(image_result, dict):
        image = image_result.get("image")
    elif isinstance(image_result, str):
        image = image_result
    else:
        image = None

    if not image:
        raise Exception("Cloudflare görsel döndürmedi.")

    return image


# ==========================================
# HTTP SUNUCUSU
# ==========================================

class Handler(SimpleHTTPRequestHandler):

    def send_json(self, status, data):

        body = json.dumps(
            data,
            ensure_ascii=False
        ).encode("utf-8")

        self.send_response(status)

        self.send_header(
            "Content-Type",
            "application/json; charset=utf-8"
        )

        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")

        self.end_headers()
        self.wfile.write(body)

    def read_json(self):

        length = int(self.headers.get("Content-Length", "0"))

        if length <= 0 or length > 10_000_000:
            raise ValueError("İstek boyutu geçersiz.")

        return json.loads(
            self.rfile.read(length).decode("utf-8")
        )

    def do_POST(self):

        if self.path not in (
            "/api/chat",
            "/api/generate-image"
        ):

            self.send_json(404, {
                "error": "API adresi bulunamadı."
            })

            return

        try:

            data = self.read_json()

            # ==================================
            # NORMAL SOHBET
            # ==================================

            if self.path == "/api/chat":

                if not API_KEY:

                    self.send_json(503, {
                        "error": "GEMINI_API_KEY ayarlanmamış."
                    })

                    return

                messages = data.get("messages", [])
                image = data.get("image")

                if not isinstance(messages, list) or not messages:

                    self.send_json(400, {
                        "error": "Mesaj bulunamadı."
                    })

                    return

                contents = []
                recent = messages[-12:]

                for index, message in enumerate(recent):

                    role = message.get("role")

                    text = str(
                        message.get("content", "")
                    )[:4000]

                    if role not in ("user", "assistant") or not text:
                        continue

                    parts = [{"text": text}]

                    if index == len(recent) - 1 and image:

                        mime = image.get("mimeType", "")
                        encoded = image.get("data", "")

                        if mime not in (
                            "image/jpeg",
                            "image/png",
                            "image/webp"
                        ):

                            self.send_json(400, {
                                "error": "JPG, PNG veya WEBP fotoğraf seç."
                            })

                            return

                        try:

                            image_bytes = base64.b64decode(
                                encoded,
                                validate=True
                            )

                        except Exception:

                            self.send_json(400, {
                                "error": "Fotoğraf verisi okunamadı."
                            })

                            return

                        if (
                            not image_bytes
                            or len(image_bytes) > 5_000_000
                        ):

                            self.send_json(400, {
                                "error": "Fotoğraf en fazla 5 MB olabilir."
                            })

                            return

                        parts.append({
                            "inline_data": {
                                "mime_type": mime,
                                "data": encoded
                            }
                        })

                    contents.append({
                        "role": (
                            "user"
                            if role == "user"
                            else "model"
                        ),
                        "parts": parts
                    })

                if (
                    not contents
                    or contents[-1]["role"] != "user"
                ):

                    self.send_json(400, {
                        "error": "Son mesaj kullanıcı mesajı olmalı."
                    })

                    return

                payload = {

                    "systemInstruction": {
                        "parts": [{
                            "text": SYSTEM_INSTRUCTION
                        }]
                    },

                    "contents": contents,

                    "generationConfig": {
                        "maxOutputTokens": 2048
                    }
                }

                result = gemini_request(
                    CHAT_MODEL,
                    payload
                )

                candidates = result.get("candidates", [])

                if not candidates:

                    self.send_json(502, {
                        "error": "Gemini cevap üretemedi."
                    })

                    return

                parts = candidates[0].get(
                    "content", {}
                ).get("parts", [])

                answer = "\n".join(
                    p.get("text", "")
                    for p in parts
                    if p.get("text")
                ).strip()

                self.send_json(200, {
                    "reply": (
                        answer
                        or "Metin cevabı oluşturulamadı."
                    )
                })

                return

            # ==================================
            # GÖRSEL OLUŞTURMA
            # ==================================

            if self.path == "/api/generate-image":

                if not CF_ACCOUNT_ID or not CF_API_TOKEN:

                    self.send_json(503, {
                        "error": "Cloudflare ayarları eksik."
                    })

                    return

                prompt = str(
                    data.get("prompt", "")
                ).strip()

                if not prompt:

                    self.send_json(400, {
                        "error": "Nasıl bir görsel istediğini yaz."
                    })

                    return

                if len(prompt) > 2048:

                    self.send_json(400, {
                        "error": "Açıklama en fazla 2048 karakter olabilir."
                    })

                    return

                print("ORİJİNAL İSTEK:", repr(prompt))

                final_prompt = improve_image_prompt(prompt)

                print(
                    "MODELE GÖNDERİLEN İSTEK:",
                    repr(final_prompt)
                )

                image = cloudflare_image_request(final_prompt)

                self.send_json(200, {
                    "image": image,
                    "mimeType": "image/jpeg"
                })

                return

        except HTTPError as error:

            try:
                detail = error.read().decode(
                    "utf-8",
                    errors="replace"
                )
            except Exception:
                detail = "Uzak sunucu isteği reddetti."

            print("HTTP HATASI:", error.code, detail[:1000])

            self.send_json(error.code, {
                "error": "API hatası: " + detail[:500]
            })

        except URLError as error:

            print("BAĞLANTI HATASI:", repr(error))

            self.send_json(502, {
                "error": "AI sunucusuna bağlanılamadı."
            })

        except ValueError as error:

            self.send_json(400, {
                "error": str(error)
            })

        except Exception as error:

            print("SUNUCU HATASI:", repr(error))

            self.send_json(500, {
                "error": "Sunucu hatası: " + str(error)[:500]
            })


# ==========================================
# SUNUCUYU BAŞLAT
# ==========================================

if __name__ == "__main__":

    port = int(os.environ.get("PORT", "10000"))

    print("Pelikan AI başlatıldı.")
    print("Sohbet modeli:", CHAT_MODEL)
    print("Görsel modeli:", CF_IMAGE_MODEL)
    print("Geliştiriciler: cxner16, berk16, Naim16")
    print("Port:", port)

    server = ThreadingHTTPServer(
        ("0.0.0.0", port),
        Handler
    )

    server.serve_forever()


                    "contents": contents,

                    "generationConfig": {
                        "maxOutputTokens": 2048
                    }
                }

                result = gemini_request(
                    CHAT_MODEL,
                    payload
                )

                candidates = result.get("candidates", [])

                if not candidates:

                    self.send_json(502, {
                        "error": "Gemini cevap üretemedi."
                    })

                    return

                parts = candidates[0].get(
                    "content", {}
                ).get("parts", [])

                answer = "\n".join(
                    p.get("text", "")
                    for p in parts
                    if p.get("text")
                ).strip()

                self.send_json(200, {
                    "reply": (
                        answer
                        or "Metin cevabı oluşturulamadı."
                    )
                })

                return

            # ==================================
            # GÖRSEL OLUŞTURMA
            # ==================================

            if self.path == "/api/generate-image":

                if not CF_ACCOUNT_ID or not CF_API_TOKEN:

                    self.send_json(503, {
                        "error": "Cloudflare ayarları eksik."
                    })

                    return

                prompt = str(
                    data.get("prompt", "")
                ).strip()

                if not prompt:

                    self.send_json(400, {
                        "error": "Nasıl bir görsel istediğini yaz."
                    })

                    return

                if len(prompt) > 2048:

                    self.send_json(400, {
                        "error": "Açıklama en fazla 2048 karakter olabilir."
                    })

                    return

                print(
                    "ORİJİNAL İSTEK:",
                    repr(prompt)
                )

                final_prompt = improve_image_prompt(prompt)

                print(
                    "MODELE GÖNDERİLEN İSTEK:",
                    repr(final_prompt)
                )

                image = cloudflare_image_request(
                    final_prompt
                )

                self.send_json(200, {
                    "image": image,
                    "mimeType": "image/jpeg"
                })

                return

        except HTTPError as error:

            try:

                detail = error.read().decode(
                    "utf-8",
                    errors="replace"
                )

            except Exception:

                detail = "Uzak sunucu isteği reddetti."

            print(
                "HTTP HATASI:",
                error.code,
                detail[:1000]
            )

            self.send_json(error.code, {
                "error": "API hatası: " + detail[:500]
            })

        except URLError as error:

            print(
                "BAĞLANTI HATASI:",
                repr(error)
            )

            self.send_json(502, {
                "error": "AI sunucusuna bağlanılamadı."
            })

        except ValueError as error:

            self.send_json(400, {
                "error": str(error)
            })

        except Exception as error:

            print(
                "SUNUCU HATASI:",
                repr(error)
            )

            self.send_json(500, {
                "error": "Sunucu hatası: " + str(error)[:500]
            })


# ==========================================
# SUNUCUYU BAŞLAT
# ==========================================

if __name__ == "__main__":

    port = int(
        os.environ.get("PORT", "10000")
    )

    print("Pelikan AI başlatıldı.")
    print("Sohbet modeli:", CHAT_MODEL)
    print("Görsel modeli:", CF_IMAGE_MODEL)
    print("Port:", port)

    server = ThreadingHTTPServer(
        ("0.0.0.0", port),
        Handler
    )

    server.serve_forever()
