import { useEffect, useRef, useState } from "react";

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (num) => String(num).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ReasoningBlock({ text, active }) {
  const [open, setOpen] = useState(Boolean(active));

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  if (!text) return null;
  return (
    <div className={active ? "reasoning active" : "reasoning"}>
      <button type="button" className="reasoning-toggle" onClick={() => setOpen((prev) => !prev)}>
        <span className="reasoning-title">{active ? "正在深度思考…" : "已深度思考"}</span>
        <span className="reasoning-arrow">{open ? "收起" : "展开"}</span>
      </button>
      {open ? <div className="reasoning-body">{text}</div> : null}
    </div>
  );
}

function MessageBubble({ message }) {
  const isUser = message.role === "user";
  return (
    <div className={isUser ? "message user" : "message assistant"}>
      <div className={isUser ? "msg-avatar user-avatar" : "msg-avatar ai-avatar"}>
        {isUser ? "我" : "DS"}
      </div>
      <div className="msg-body">
        <div className="msg-meta">
          <span className="msg-role">{isUser ? "你" : "DeepSeek"}</span>
          <span className="msg-time">{formatTime(message.created_at)}</span>
        </div>
        {isUser ? null : <ReasoningBlock text={message.reasoning} active={false} />}
        <div className="msg-content">{message.content}</div>
      </div>
    </div>
  );
}

function StreamingBubble({ stream }) {
  const showReasoning = stream.reasoning.length > 0;
  const showTyping = !stream.content && !showReasoning;
  return (
    <div className="message assistant">
      <div className="msg-avatar ai-avatar">DS</div>
      <div className="msg-body">
        <div className="msg-meta">
          <span className="msg-role">DeepSeek</span>
          <span className="msg-time">生成中</span>
        </div>
        {showReasoning ? <ReasoningBlock text={stream.reasoning} active /> : null}
        {showTyping ? (
          <div className="typing">
            <span></span>
            <span></span>
            <span></span>
          </div>
        ) : (
          <div className="msg-content">
            {stream.content}
            <span className="stream-cursor" />
          </div>
        )}
      </div>
    </div>
  );
}

export default function MessageList({ messages, pending, stream }) {
  const bottomRef = useRef(null);
  const contentLength = stream ? stream.content.length : 0;

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, pending, contentLength]);

  return (
    <div className="message-area">
      <div className="message-inner">
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
        {pending ? <StreamingBubble stream={stream || { content: "", reasoning: "" }} /> : null}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
