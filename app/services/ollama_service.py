"""Small adapter around the asynchronous Ollama client."""
from collections.abc import AsyncIterator

from ollama import AsyncClient


class OllamaService:
    def __init__(self, host: str) -> None:
        self._client = AsyncClient(host=host)

    async def list_models(self) -> list[str]:
        response = await self._client.list()
        names = [getattr(model, "model", None) or model.get("model") for model in response.models]
        return sorted(name for name in names if name)

    async def is_available(self) -> bool:
        try:
            await self._client.list()
            return True
        except Exception:
            return False

    async def stream_chat(
        self,
        *,
        model: str,
        messages: list[dict[str, str]],
        temperature: float,
    ) -> AsyncIterator[str]:
        stream = await self._client.chat(
            model=model,
            messages=messages,
            stream=True,
            options={"temperature": temperature},
        )
        async for chunk in stream:
            content = chunk.get("message", {}).get("content", "")
            if content:
                yield content
