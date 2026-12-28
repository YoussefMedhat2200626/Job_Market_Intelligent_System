import json
import os
import urllib.error
import urllib.request
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()

HF_API_URL = "https://router.huggingface.co/v1/chat/completions"
DEFAULT_HF_MODEL = os.getenv("HF_MODEL", "meta-llama/Llama-3.1-8B-Instruct")


class ChatRequest(BaseModel):
    message: str


@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest):
    hf_token = os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACEHUB_API_TOKEN")
    if not hf_token:
        raise HTTPException(
            status_code=500,
            detail="Missing HF_TOKEN environment variable (create a free token at huggingface.co/settings/tokens)",
        )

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
            {"role": "user", "content": request.message},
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
        return {"role": "assistant", "content": content}
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="ignore")
        raise HTTPException(status_code=e.code, detail=detail or str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
