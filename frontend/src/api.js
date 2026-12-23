const BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");
const TIMEOUT = Number(import.meta.env.VITE_API_TIMEOUT || 90000);
const TOKEN_KEY = "deepseek_token";
const AUTH_EXPIRED_EVENT = "deepseek:auth-expired";

export function getToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || "";
  } catch (error) {
    void error;
    return "";
  }
}

export function setToken(token) {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch (error) {
    void error;
  }
}

export function clearToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch (error) {
    void error;
  }
}

export function onAuthExpired(handler) {
  window.addEventListener(AUTH_EXPIRED_EVENT, handler);
  return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handler);
}

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  const token = getToken();
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const response = await fetch(BASE + path, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) },
      signal: controller.signal
    });

    if (response.status === 401) {
      clearToken();
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }

    if (!response.ok) {
      let message = `请求失败（HTTP ${response.status}）`;
      if (response.status === 401) message = "登录状态已失效，请重新登录";
      try {
        const data = await response.json();
        if (data && data.detail) {
          message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
        }
      } catch (error) {
        void error;
      }
      throw new Error(message);
    }

    if (response.status === 204) return null;
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("请求超时，请稍后重试");
    }
    if (error instanceof TypeError) {
      throw new Error("无法连接后端服务，请确认 FastAPI 已启动");
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export function register(username, password) {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, password })
  });
}

export function login(username, password) {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password })
  });
}

export function fetchCurrentUser() {
  return request("/api/auth/me");
}

export function fetchHealth() {
  return request("/api/health");
}

export function fetchConversations(limit = 200) {
  return request(`/api/conversations?limit=${limit}`);
}

export function createConversation(title = "新的对话") {
  return request("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ title })
  });
}

export function fetchMessages(conversationId) {
  return request(`/api/conversations/${conversationId}/messages`);
}

export function removeConversation(conversationId) {
  return request(`/api/conversations/${conversationId}`, { method: "DELETE" });
}

export function renameConversation(conversationId, title) {
  return request(`/api/conversations/${conversationId}`, {
    method: "PATCH",
    body: JSON.stringify({ title })
  });
}

function authHeaders(extra) {
  const token = getToken();
  const headers = { "Content-Type": "application/json", ...(extra || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function parseEventChunk(raw) {
  const lines = raw.split("\n");
  const dataLines = [];
  for (const line of lines) {
    if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (!dataLines.length) return null;
  const payload = dataLines.join("\n").trim();
  if (!payload) return null;
  try {
    return JSON.parse(payload);
  } catch (error) {
    void error;
    return null;
  }
}

export async function streamChat({ conversationId, content, webSearch, thinking, model, signal, onEvent }) {
  let response;
  try {
    response = await fetch(`${BASE}/api/chat/stream`, {
      method: "POST",
      headers: authHeaders({ Accept: "text/event-stream" }),
      body: JSON.stringify({
        conversation_id: conversationId ?? null,
        content,
        web_search: Boolean(webSearch),
        thinking: Boolean(thinking),
        model: model || "flash"
      }),
      signal
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("无法连接后端服务，请确认 FastAPI 已启动");
  }

  if (response.status === 401) {
    clearToken();
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }

  if (!response.ok) {
    let message = `请求失败（HTTP ${response.status}）`;
    if (response.status === 401) message = "登录状态已失效，请重新登录";
    try {
      const data = await response.json();
      if (data && data.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch (error) {
      void error;
    }
    throw new Error(message);
  }

  if (!response.body) throw new Error("当前浏览器不支持流式响应");

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const raw = buffer.slice(0, boundary).replace(/\r/g, "");
        buffer = buffer.slice(boundary + 2);
        const event = parseEventChunk(raw);
        if (event) onEvent(event);
        boundary = buffer.indexOf("\n\n");
      }
    }
    buffer += decoder.decode();
    buffer = buffer.replace(/\r/g, "").trim();
    if (buffer) {
      const event = parseEventChunk(buffer);
      if (event) onEvent(event);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch (error) {
      void error;
    }
  }
}

export function sendChat({ conversationId, content, webSearch, thinking, model }) {
  return request("/api/chat", {
    method: "POST",
    body: JSON.stringify({
      conversation_id: conversationId ?? null,
      content,
      web_search: Boolean(webSearch),
      thinking: Boolean(thinking),
      model: model || "flash"
    })
  });
}
