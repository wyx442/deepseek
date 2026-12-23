import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import ChatHeader from "./components/ChatHeader.jsx";
import Welcome from "./components/Welcome.jsx";
import MessageList from "./components/MessageList.jsx";
import Composer from "./components/Composer.jsx";
import AuthPage from "./components/AuthPage.jsx";
import {
  clearToken,
  fetchConversations,
  fetchCurrentUser,
  fetchHealth,
  fetchMessages,
  getToken,
  login,
  onAuthExpired,
  register,
  removeConversation,
  renameConversation,
  setToken,
  streamChat
} from "./api.js";

const EMPTY_STREAM = { content: "", reasoning: "" };

export default function App() {
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pending, setPending] = useState(false);
  const [stream, setStream] = useState(EMPTY_STREAM);
  const [notice, setNotice] = useState("");
  const [webSearch, setWebSearch] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [model, setModel] = useState("flash");
  const [modelOptions, setModelOptions] = useState([]);
  const [webSearchConfigured, setWebSearchConfigured] = useState(null);
  const [thinkingEnabled, setThinkingEnabled] = useState(false);
  const [toast, setToast] = useState(null);
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authPending, setAuthPending] = useState(false);
  const [authError, setAuthError] = useState("");
  const abortRef = useRef(null);

  const showToast = useCallback((text, type = "error") => {
    setToast({ text, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (window.innerWidth <= 860) setCollapsed(true);
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const list = await fetchConversations();
      const items = Array.isArray(list) ? list : [];
      setConversations(items);
      return items;
    } catch (error) {
      showToast(error.message);
      return [];
    }
  }, [showToast]);

  const loadWorkspace = useCallback(async () => {
    try {
      const health = await fetchHealth();
      if (health) {
        if (Array.isArray(health.models) && health.models.length) setModelOptions(health.models);
        if (health.default_model) setModel(health.default_model);
        setWebSearchConfigured(health.web_search_configured !== false);
        setThinkingEnabled(Boolean(health.thinking_enabled));
        if (health.database && health.database !== "ok") {
          showToast("后端已连接，但 MySQL 连接异常，请检查 backend/.env 数据库配置");
        }
        if (health.api_key_configured === false) {
          showToast("未配置 DEEPSEEK_API_KEY，对话接口会返回错误，请在 backend/.env 中填写");
        }
      }
    } catch (error) {
      showToast(error.message);
    }
    await loadConversations();
  }, [loadConversations, showToast]);

  const resetWorkspace = useCallback(() => {
    setUser(null);
    setConversations([]);
    setActiveId(null);
    setMessages([]);
    setStream(EMPTY_STREAM);
    setNotice("");
    setPending(false);
    setCollapsed(window.innerWidth <= 860);
  }, []);

  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      if (!getToken()) {
        setBooting(false);
        return;
      }
      try {
        const current = await fetchCurrentUser();
        if (!mounted) return;
        setUser(current);
        setBooting(false);
        await loadWorkspace();
      } catch (error) {
        void error;
        if (!mounted) return;
        clearToken();
        setUser(null);
        setBooting(false);
      }
    };
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [loadWorkspace]);

  useEffect(
    () =>
      onAuthExpired(() => {
        resetWorkspace();
        setAuthMode("login");
        setAuthError("登录状态已失效，请重新登录");
      }),
    [resetWorkspace]
  );

  const handleAuthSubmit = useCallback(
    async ({ mode, username, password }) => {
      setAuthPending(true);
      setAuthError("");
      try {
        const data = mode === "register" ? await register(username, password) : await login(username, password);
        setToken(data.access_token);
        let current = data.user;
        if (!current) current = await fetchCurrentUser();
        setUser(current);
        setActiveId(null);
        setMessages([]);
        setStream(EMPTY_STREAM);
        setNotice("");
        await loadWorkspace();
      } catch (error) {
        setAuthError(error.message);
      } finally {
        setAuthPending(false);
      }
    },
    [loadWorkspace]
  );

  const handleLogout = useCallback(() => {
    clearToken();
    resetWorkspace();
    setAuthMode("login");
    setAuthError("");
  }, [resetWorkspace]);

  const openConversation = useCallback(
    async (id) => {
      if (pending) return;
      setActiveId(id);
      setNotice("");
      try {
        const list = await fetchMessages(id);
        setMessages(Array.isArray(list) ? list : []);
      } catch (error) {
        setMessages([]);
        showToast(error.message);
      }
    },
    [pending, showToast]
  );

  const startNewChat = useCallback(() => {
    if (pending) return;
    setActiveId(null);
    setMessages([]);
    setStream(EMPTY_STREAM);
    setNotice("");
  }, [pending]);

  const handleDelete = useCallback(
    async (id) => {
      if (pending) return;
      try {
        await removeConversation(id);
        await loadConversations();
        if (id === activeId) {
          setActiveId(null);
          setMessages([]);
          setNotice("");
        }
      } catch (error) {
        showToast(error.message);
      }
    },
    [activeId, loadConversations, pending, showToast]
  );

  const handleRename = useCallback(
    async (id, title) => {
      const next = title.trim();
      if (!next) return;
      try {
        const updated = await renameConversation(id, next);
        setConversations((prev) =>
          prev.map((item) => (item.id === id ? { ...item, title: updated && updated.title ? updated.title : next } : item))
        );
      } catch (error) {
        showToast(error.message);
        await loadConversations();
      }
    },
    [loadConversations, showToast]
  );

  const handleSend = useCallback(
    async (text) => {
      const content = text.trim();
      if (!content || pending) return;

      setNotice("");
      setStream(EMPTY_STREAM);
      setMessages((prev) => [
        ...prev,
        { id: `temp-${Date.now()}`, role: "user", content, created_at: new Date().toISOString() }
      ]);
      setPending(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let conversationId = activeId;
      let answer = "";
      let reasoning = "";
      let stopped = false;
      let failure = "";

      try {
        await streamChat({
          conversationId: activeId,
          content,
          webSearch,
          thinking,
          model,
          signal: controller.signal,
          onEvent: (event) => {
            if (!event || !event.type) return;
            if (event.type === "meta") {
              if (event.conversation_id) {
                conversationId = event.conversation_id;
                setActiveId(event.conversation_id);
              }
            } else if (event.type === "notice") {
              setNotice(event.message || "");
            } else if (event.type === "reasoning") {
              reasoning += event.delta || "";
              setStream({ content: answer, reasoning });
            } else if (event.type === "delta") {
              answer += event.delta || "";
              setStream({ content: answer, reasoning });
            } else if (event.type === "error") {
              failure = event.message || "生成失败，请稍后重试";
            } else if (event.type === "done" && event.conversation_id) {
              conversationId = event.conversation_id;
            }
          }
        });
      } catch (error) {
        if (error.name === "AbortError") stopped = true;
        else failure = error.message;
      }

      abortRef.current = null;

      if (conversationId) {
        try {
          const list = await fetchMessages(conversationId);
          setMessages(Array.isArray(list) ? list : []);
        } catch (error) {
          void error;
          if (answer.trim()) {
            setMessages((prev) => [
              ...prev,
              {
                id: `local-${Date.now()}`,
                role: "assistant",
                content: answer,
                reasoning: reasoning || null,
                created_at: new Date().toISOString()
              }
            ]);
          }
        }
        await loadConversations();
      }

      setStream(EMPTY_STREAM);
      setPending(false);

      if (stopped) showToast("已停止生成", "info");
      if (failure) showToast(failure);
    },
    [activeId, loadConversations, model, pending, showToast, thinking, webSearch]
  );

  const handleStop = useCallback(() => {
    if (abortRef.current) abortRef.current.abort();
  }, []);

  const toggleWebSearch = useCallback(() => {
    if (pending) return;
    if (!webSearch && webSearchConfigured === false) {
      showToast(
        "联网搜索未配置检索凭据，开启后仍按普通回答处理，可在 backend/.env 中补充 WEB_SEARCH_ENDPOINT 与 WEB_SEARCH_API_KEY",
        "info"
      );
    }
    setWebSearch((prev) => !prev);
  }, [pending, showToast, webSearch, webSearchConfigured]);

  const toggleThinking = useCallback(() => {
    if (pending) return;
    if (!thinking && !thinkingEnabled) {
      showToast(
        "当前未配置深度思考参数，开启后不会返回思考过程，可在 backend/.env 中设置 DEEPSEEK_THINKING_FIELD",
        "info"
      );
    }
    setThinking((prev) => !prev);
  }, [pending, showToast, thinking, thinkingEnabled]);

  const activeConversation = useMemo(
    () => conversations.find((item) => item.id === activeId) || null,
    [conversations, activeId]
  );

  const noticeBar = useMemo(() => {
    if (notice) return notice;
    if (webSearch && webSearchConfigured === false) {
      return "联网搜索未配置检索凭据，本次回答不使用联网检索，可在 backend/.env 中补充 WEB_SEARCH_ENDPOINT 与 WEB_SEARCH_API_KEY";
    }
    if (thinking && !thinkingEnabled) {
      return "当前未配置深度思考参数，本次回答不会返回思考过程，可在 backend/.env 中设置 DEEPSEEK_THINKING_FIELD";
    }
    return "";
  }, [notice, thinking, thinkingEnabled, webSearch, webSearchConfigured]);

  const showWelcome = messages.length === 0 && !pending;

  if (booting) {
    return (
      <div className="auth-page">
        <p className="auth-loading">正在校验登录状态...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPage
          mode={authMode}
          pending={authPending}
          error={authError}
          onSwitch={setAuthMode}
          onSubmit={handleAuthSubmit}
        />
        {toast ? <div className={`toast show ${toast.type}`}>{toast.text}</div> : null}
      </>
    );
  }

  return (
    <div className="app">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        collapsed={collapsed}
        user={user}
        onCollapse={() => setCollapsed(true)}
        onNewChat={startNewChat}
        onSelect={openConversation}
        onDelete={handleDelete}
        onRename={handleRename}
        onLogout={handleLogout}
      />
      <main className="main">
        <ChatHeader
          title={activeConversation ? activeConversation.title : "新的对话"}
          model={model}
          models={modelOptions}
          onSelectModel={setModel}
          onToggleSidebar={() => setCollapsed(false)}
        />
        {showWelcome ? (
          <Welcome onPick={handleSend} />
        ) : (
          <MessageList messages={messages} pending={pending} stream={stream} />
        )}
        {noticeBar ? (
          <div className="notice-bar">
            <span>{noticeBar}</span>
            <button
              type="button"
              className="notice-close"
              onClick={() => {
                setNotice("");
                setWebSearch(false);
              }}
            >
              知道了
            </button>
          </div>
        ) : null}
        <Composer
          pending={pending}
          webSearch={webSearch}
          thinking={thinking}
          onToggleWebSearch={toggleWebSearch}
          onToggleThinking={toggleThinking}
          onSend={handleSend}
          onStop={handleStop}
        />
      </main>
      {toast ? <div className={`toast show ${toast.type}`}>{toast.text}</div> : null}
    </div>
  );
}
