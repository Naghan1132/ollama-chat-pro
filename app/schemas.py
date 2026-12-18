"""Validated API request and response models."""
from typing import Literal

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=30_000)


class ChatRequest(BaseModel):
    model: str = Field(min_length=1, max_length=200)
    messages: list[ChatMessage] = Field(min_length=1, max_length=100)
    system_prompt: str = Field(default="", max_length=10_000)
    temperature: float = Field(default=0.7, ge=0.0, le=1.5)
