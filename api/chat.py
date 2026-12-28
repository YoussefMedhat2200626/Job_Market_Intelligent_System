from http.server import BaseHTTPRequestHandler
import json
import os
import urllib.error
import urllib.request

HF_API_URL = "https://router.huggingface.co/v1/chat/completions"
DEFAULT_HF_MODEL = os.getenv("HF_MODEL", "meta-llama/Llama-3.1-8B-Instruct")


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        hf_token = os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACEHUB_API_TOKEN")
        if not hf_token:
            self._send_json(500, {"detail": "Missing HF_TOKEN environment variable"})
            return

        content_len = int(self.headers.get("Content-Length", 0))
        raw_body = self.rfile.read(content_len) if content_len else b"{}"
        try:
            body = json.loads(raw_body.decode("utf-8"))
        except Exception:
            self._send_json(400, {"detail": "Invalid JSON body"})
            return

        message = str(body.get("message", "")).strip()
        if not message:
            self._send_json(400, {"detail": "Message is required"})
            return

        payload = {
            "model": DEFAULT_HF_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are an expert career and study plan advisor for tech and data jobs. "
                        "Provide concise, actionable, encouraging answers formatted in Markdown."
                    ),
                },
                {"role": "user", "content": message},
            ],
            "max_tokens": 600,
            "temperature": 0.7,
        }

        req = urllib.request.Request(
            HF_API_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {hf_token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            content = data["choices"][0]["message"]["content"]
            self._send_json(200, {"role": "assistant", "content": content})
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="ignore")
            self._send_json(e.code, {"detail": detail or str(e)})
        except Exception as e:
            self._send_json(500, {"detail": str(e)})

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
