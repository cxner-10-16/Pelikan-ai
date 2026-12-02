
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

API_KEY = os.environ.get("GEMINI_API_KEY", "")

MODEL = os.environ.get(
    "GEMINI_MODEL",
    "gemini-3.5-flash-lite"
)


class Handler(SimpleHTTPRequestHandler):

    def do_POST(self):

        if self.path != "/api/chat":
            self.reply(404, {
                "error": "API adresi bulunamadı."
            })
            return

        if not API_KEY:
            self.reply(503, {
                "error": "GEMINI_API_KEY ayarlanmamış."
            })
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))

            if length <= 0 or length > 100000:
                self.reply(400, {
                    "error": "Geçersiz mesaj boyutu."
                })
                return

            data = json.loads(
                self.rfile.read(length).decode("utf-8")
            )

            messages = data.get("messages", [])

            if not isinstance(messages, list):
                self.reply(400, {
                    "error": "Mesaj formatı hatalı."
                })
                return

            contents = []

            for message in messages[-12:]:

                role = message.get("role")
                content = str(
                    message.get("content", "")
                )[:4000]

                if role in ("user", "assistant") and content:
                    contents.append({
                        "role": "user" if role == "user" else "model",
                        "parts": [
                            {"text": content}
                        ]
                    })

            if not contents or contents[-1]["role"] != "user":
                self.reply(400, {
                    "error": "Mesaj bulunamadı."
                })
                return

            payload = {
                "systemInstruction": {
                    "parts": [{
                        "text": (
                            "Sen Pelikan AI adlı Türkçe konuşan "
                            "yardımcı asistansın. "
                            "Kullanıcılara açık, doğru, anlaşılır "
                            "ve yararlı cevaplar ver."
                        )
                    }]
                },

                "contents": contents,

                "generationConfig": {
                    "maxOutputTokens": 2048
                }
            }

            url = (
                "https://generativelanguage.googleapis.com/"
                "v1beta/models/"
                + MODEL
                + ":generateContent"
            )

            req = Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": API_KEY
                },
                method="POST"
            )

            with urlopen(req, timeout=90) as response:
                result = json.loads(
                    response.read().decode("utf-8")
                )

            candidates = result.get("candidates", [])

            if not candidates:
                raise Exception(
                    "Gemini herhangi bir cevap döndürmedi."
                )

            answer = candidates[0]["content"]["parts"][0]["text"]

            self.reply(200, {
                "reply": answer
            })

        except HTTPError as error:

            detail = error.read().decode(
                errors="replace"
            )[:1500]

            print("Gemini HTTP hatası:", error.code, detail)

            self.reply(error.code, {
                "error": "Gemini API hatası: " + detail
            })

        except URLError as error:

            print("Bağlantı hatası:", error)

            self.reply(502, {
                "error": "Gemini sunucusuna bağlanılamadı."
            })

        except Exception as error:

            print("Sunucu hatası:", repr(error))

            self.reply(500, {
                "error": "Sunucu hatası: " + str(error)
            })

    def reply(self, status, obj):

        body = json.dumps(
            obj,
            ensure_ascii=False
        ).encode("utf-8")

        self.send_response(status)

        self.send_header(
            "Content-Type",
            "application/json; charset=utf-8"
        )

        self.send_header(
            "Content-Length",
            str(len(body))
        )

        self.send_header(
            "Cache-Control",
            "no-store"
        )

        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":

    port = int(os.environ.get("PORT", "10000"))

    print("================================")
    print("       PELIKAN AI BASLATILDI")
    print("================================")
    print("Model:", MODEL)
    print("Port:", port)

    server = ThreadingHTTPServer(
        ("0.0.0.0", port),
        Handler
    )

    server.serve_forever()
