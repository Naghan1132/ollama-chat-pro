import pytest
from pydantic import ValidationError

from app.schemas import ChatRequest


def test_valid_chat_request():
    request = ChatRequest(
        model="llama3.2:3b",
        messages=[{"role": "user", "content": "Bonjour"}],
        temperature=0.7,
    )
    assert request.model == "llama3.2:3b"


def test_temperature_out_of_range_is_rejected():
    with pytest.raises(ValidationError):
        ChatRequest(
            model="llama3.2:3b",
            messages=[{"role": "user", "content": "Bonjour"}],
            temperature=2.0,
        )
