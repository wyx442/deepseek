import json
from collections.abc import AsyncGenerator
from datetime import datetime

import httpx

from .config import settings

try:
    from zoneinfo import ZoneInfo

    _TZ = ZoneInfo("Asia/Shanghai")
except Exception:
    _TZ = None


def current_time_text() -> str:
    now = datetime.now(_TZ) if _TZ else datetime.now()
    weekday = "一二三四五六日"[now.weekday()]
    return (
        f"当前时间：{now.strftime('%Y-%m-%d %H:%M')}（星期{weekday}，时区 Asia/Shanghai）。"
        "回答涉及今天日期、星期、具体时间的问题时，以此为准，不要回答无法获取当前时间。"
    )


class UpstreamError(RuntimeError):
    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.message = message
        self.status = status


def build_system_prompt(search_context: str, extra_system: str = "") -> str:
    parts = [settings.deepseek_system_prompt.strip(), current_time_text()]
    if search_context.strip():
        parts.append(search_context.strip())
    if extra_system.strip():
        parts.append(extra_system.strip())
    return "\n\n".join(part for part in parts if part)


def build_messages(history: list[dict], search_context: str = "", extra_system: str = "") -> list[dict]:
    messages = [{"role": "system", "content": build_system_prompt(search_context, extra_system)}]
    messages.extend(history)
    return messages


def parse_thinking_value(raw: str):
    text = (raw or "").strip()
    if not text:
        return None
    if text[0] in "{[":
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            return text
    return text


def build_payload(messages: list[dict], model: str, thinking: bool, stream: bool) -> dict:
    payload = {
        "model": model,
        "messages": messages,
        "stream": stream,
        "temperature": settings.deepseek_temperature
    }
    field = settings.deepseek_thinking_field.strip()
    if thinking and field:
        value = parse_thinking_value(settings.deepseek_thinking_value)
        if value is not None:
            payload[field] = value
    return payload


def _headers() -> dict:
    return {
        "Authorization": f"Bearer {settings.deepseek_api_key.strip()}",
        "Content-Type": "application/json",
        "Accept": "text/event-stream"
    }


def _extract_delta(chunk: dict) -> tuple[str, str]:
    choices = chunk.get("choices") or []
    if not choices:
        return "", ""
    delta = choices[0].get("delta") or {}
    content = delta.get("content") or ""
    reasoning = delta.get("reasoning_content") or delta.get("reasoning") or ""
    if not isinstance(content, str):
        content = ""
    if not isinstance(reasoning, str):
        reasoning = ""
    return reasoning, content


async def stream_chat_completion(
    messages: list[dict],
    *,
    model: str,
    thinking: bool,
    extra_system: str = ""
) -> AsyncGenerator[tuple[str, str], None]:
    if not settings.api_key_configured:
        raise UpstreamError("未配置 DEEPSEEK_API_KEY，无法调用模型，请在项目根目录的 .env 中填写", status=401)

    payload = build_payload(messages, model, thinking, True)
    url = settings.deepseek_base_url.rstrip("/") + "/chat/completions"
    timeout = httpx.Timeout(settings.deepseek_timeout, connect=10.0)

    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream("POST", url, headers=_headers(), json=payload) as response:
            if response.status_code >= 400:
                text = (await response.aread()).decode("utf-8", errors="ignore")
                raise UpstreamError(f"上游返回错误（HTTP {response.status_code}）：{text[:300]}", status=response.status_code)
            async for raw_line in response.aiter_lines():
                if not raw_line:
                    continue
                line = raw_line.strip()
                if not line.startswith("data:"):
                    continue
                data = line[5:].strip()
                if not data or data == "[DONE]":
                    if data == "[DONE]":
                        break
                    continue
                try:
                    chunk = json.loads(data)
                except json.JSONDecodeError:
                    continue
                reasoning, content = _extract_delta(chunk)
                if reasoning:
                    yield ("reasoning", reasoning)
                if content:
                    yield ("delta", content)


async def chat_completion(messages: list[dict], *, model: str, thinking: bool) -> tuple[str, str]:
    if not settings.api_key_configured:
        raise UpstreamError("未配置 DEEPSEEK_API_KEY，无法调用模型，请在项目根目录的 .env 中填写", status=401)

    payload = build_payload(messages, model, thinking, False)
    url = settings.deepseek_base_url.rstrip("/") + "/chat/completions"
    timeout = httpx.Timeout(settings.deepseek_timeout, connect=10.0)
    headers = {
        "Authorization": f"Bearer {settings.deepseek_api_key.strip()}",
        "Content-Type": "application/json"
    }
    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.post(url, headers=headers, json=payload)
        if response.status_code >= 400:
            text = response.text
            raise UpstreamError(f"上游返回错误（HTTP {response.status_code}）：{text[:300]}", status=response.status_code)
        data = response.json()

    choices = data.get("choices") or []
    if not choices:
        return "", ""
    message = choices[0].get("message") or {}
    content = message.get("content") or ""
    reasoning = message.get("reasoning_content") or message.get("reasoning") or ""
    return (content if isinstance(content, str) else ""), (reasoning if isinstance(reasoning, str) else "")
