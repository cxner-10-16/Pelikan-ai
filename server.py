import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODEL = "gemini-3.5-flash-lite"

class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path != "/api/chat":
            self.send_error(404)
            return

        if not API_KEY:
            return self.reply(503, {"error": "Gemini API anahtarı ayarlanmamış."})

        try:
            length = int(self.headers.get("Content-Length", "0"))
            data = json.loads(self.rfile.read(length))
            messages = data.get("messages", [])[-12:]

            contents = []
            for m in messages:
                role = m.get("role")
                content = str(m.get("content", ""))[:4000]
                if role in ("user", "assistant") and content:
                    contents.append({
                        "role": "user" if role == "user" else "model",
                        "parts": [{"text": content}]
                    })

            payload = {
                "systemInstruction": {
                    "parts": [{"text": "Sen Pelikan AI adlı Türkçe konuşan yardımcı asistansın. Açık, doğru ve yararlı cevaplar ver."}]
                },
                "contents": contents,
                "generationConfig": {"temperature": 0.7}
            }

            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                + MODEL + ":generateContent?key=" + API_KEY
            )

            req = Request(
                url,
                data=json.dumps(payload).encode(),
                headers={"Content-Type": "application/json"},
                method="POST"
            )

            with urlopen(req, timeout=90) as response:
                result = json.loads(response.read().decode())

            answer = result["candidates"][0]["content"]["parts"][0]["text"]
            self.reply(200, {"reply": answer})

        except HTTPError as e:
            detail = e.read().decode(errors="replace")[:1000]
            self.reply(e.code, {"error": "Gemini API hatası: " + detail})
        except Exception as e:
            self.reply(500, {"error": str(e)})

    def reply(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "10000"))
    print("Pelikan AI başlatıldı!")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()

