import logging

import httpx

from .config import settings

logger = logging.getLogger(__name__)


def is_configured() -> bool:
    return settings.web_search_configured


def format_context(results: list[dict]) -> str:
    if not results:
        return ""
    lines = ["以下是联网检索到的参考资料，回答时请结合这些资料，并在引用处标注来源链接："]
    for index, item in enumerate(results, start=1):
        title = (item.get("title") or "").strip() or "未命名资料"
        url = (item.get("url") or "").strip()
        snippet = " ".join((item.get("snippet") or "").split())
        lines.append(f"{index}. {title} {url}\n{snippet}")
    return "\n".join(lines)


async def search(query: str, top_k: int | None = None) -> list[dict]:
    if not is_configured():
        return []

    limit = top_k or settings.web_search_top_k
    payload = {"query": query, "max_results": limit}
    headers = {
        "Authorization": f"Bearer {settings.web_search_api_key.strip()}",
        "Content-Type": "application/json"
    }
    timeout = httpx.Timeout(settings.web_search_timeout, connect=5.0)

    async with httpx.AsyncClient(timeout=timeout) as client:
        response = await client.post(settings.web_search_endpoint.strip(), headers=headers, json=payload)
        response.raise_for_status()
        data = response.json()

    raw_items = data.get("results")
    if not isinstance(raw_items, list):
        raw_items = data.get("data") if isinstance(data.get("data"), list) else []

    results: list[dict] = []
    for item in raw_items[:limit]:
        if not isinstance(item, dict):
            continue
        snippet = item.get("content") or item.get("snippet") or item.get("raw_content") or ""
        results.append(
            {
                "title": str(item.get("title") or ""),
                "url": str(item.get("url") or ""),
                "snippet": str(snippet)[:1200]
            }
        )
    return results


async def safe_search(query: str, top_k: int | None = None) -> tuple[list[dict], str | None]:
    if not is_configured():
        return [], "web_search_unconfigured"
    try:
        results = await search(query, top_k)
    except Exception as error:
        logger.warning("联网检索失败: %s", error)
        return [], "web_search_failed"
    if not results:
        return [], "web_search_empty"
    return results, None
