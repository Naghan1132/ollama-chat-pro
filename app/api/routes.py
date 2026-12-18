"""REST and server-sent-event endpoints."""
import asyncio
import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse

from app.config import Settings, get_settings
from app.schemas import ChatRequest
from app.services.ollama_service import OllamaService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


def get_ollama(settings: Settings = Depends(get_settings)) -> OllamaService:
    return OllamaService(settings.ollama_host)


@router.get("/health")
async def health(ollama: OllamaService = Depends(get_ollama)) -> dict[str, bool]:
    available = await ollama.is_available()
    return {"ok": True, "ollama_connected": available}


@router.get("/models")
async def models(ollama: OllamaService = Depends(get_ollama)) -> dict[str, list[str]]:
    try:
        return {"models": await ollama.list_models()}
    except Exception as exc:
        logger.exception("Unable to retrieve Ollama models")
        raise HTTPException(status_code=503, detail="Ollama est indisponible. Vérifie que le service est démarré.") from exc


@router.post("/chat/stream")
async def chat_stream(
    payload: ChatRequest,
    request: Request,
    settings: Settings = Depends(get_settings),
    ollama: OllamaService = Depends(get_ollama),
) -> StreamingResponse:
    try:
        installed = await ollama.list_models()
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Impossible de joindre Ollama.") from exc

    if payload.model not in installed:
        raise HTTPException(status_code=400, detail="Le modèle demandé n'est pas installé.")

    history = payload.messages[-settings.max_history_messages :]
    messages: list[dict[str, str]] = []
    if payload.system_prompt.strip():
        messages.append({"role": "system", "content": payload.system_prompt.strip()})
    messages.extend(message.model_dump() for message in history)

    async def event_stream():
        try:
            async for token in ollama.stream_chat(
                model=payload.model,
                messages=messages,
                temperature=payload.temperature,
            ):
                if await request.is_disconnected():
                    break
                data = json.dumps({"type": "token", "content": token}, ensure_ascii=False)
                yield f"data: {data}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Ollama generation failed")
            data = json.dumps({"type": "error", "message": "La génération a échoué. Vérifie les logs Ollama et le modèle sélectionné."}, ensure_ascii=False)
            yield f"data: {data}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
