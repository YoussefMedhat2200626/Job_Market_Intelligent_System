import json
import os
import urllib.error
import urllib.request
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")


class ChatRequest(BaseModel):
    message: str


@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest):
    api_key = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="Missing GOOGLE_API_KEY environment variable (get a free key at aistudio.google.com/apikey)",
        )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={api_key}"
    )
    prompt = (
        "You are the AI Study Plan Agent for the Job Market Intelligent System, "
        "a big-data platform analyzing Wuzzuf and LinkedIn job postings to help students "
        "know what skills to study for each major and build career-ready portfolios.\n\n"
        f"Student request: {request.message}\n\n"
        "Provide a concise, actionable, encouraging study plan formatted in Markdown."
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
        return {"role": "assistant", "content": content}
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="ignore")
        raise HTTPException(status_code=e.code, detail=detail or str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
