from http.server import BaseHTTPRequestHandler
import json
import os
import urllib.error
import urllib.request

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
        if not api_key:
            self._send_json(500, {"detail": "Missing GOOGLE_API_KEY environment variable"})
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

        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{GEMINI_MODEL}:generateContent?key={api_key}"
        )
        prompt = (
            "You are the AI Study Plan Agent for the Job Market Intelligent System, "
            "a big-data platform analyzing Wuzzuf and LinkedIn job postings to help university students "
            "and graduates choose what skills to study in each major, understand related skill stacks, "
            "and prepare for high-demand careers.\n\n"
            f"Student request: {message}\n\n"
            "Provide a concise, practical, week-by-week study plan formatted in Markdown with clear headings and bullet points."
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.7, "maxOutputTokens": 700},
        }

        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            content = data["candidates"][0]["content"]["parts"][0]["text"]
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
