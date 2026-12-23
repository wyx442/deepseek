import { useEffect, useRef, useState } from "react";

export default function Composer({
  pending,
  webSearch,
  thinking,
  onToggleWebSearch,
  onToggleThinking,
  onSend,
  onStop
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 220)}px`;
  }, [value]);

  useEffect(() => {
    if (inputRef.current) inputRef.current.focus();
  }, [pending]);

  const submit = () => {
    const text = value.trim();
    if (!text || pending) return;
    onSend(text);
    setValue("");
  };

  return (
    <div className="composer-wrap">
      <div className={pending ? "composer disabled" : "composer"}>
        <textarea
          ref={inputRef}
          className="composer-input"
          rows={1}
          placeholder="给 DeepSeek 发送消息"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          disabled={pending}
        />
        <div className="composer-bar">
          <div className="composer-tools">
            <button
              type="button"
              className={thinking ? "tool-btn active" : "tool-btn"}
              onClick={onToggleThinking}
              title="深度思考"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3a5 5 0 0 1 5 5c0 2-1 3-2 4v2H9v-2c-1-1-2-2-2-4a5 5 0 0 1 5-5z" />
                <path d="M9 18h6M10 21h4" />
              </svg>
              <span>深度思考</span>
            </button>
            <button
              type="button"
              className={webSearch ? "tool-btn active" : "tool-btn"}
              onClick={onToggleWebSearch}
              title="联网搜索"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6" />
                <path d="M20 20l-4.5-4.5" />
              </svg>
              <span>联网搜索</span>
            </button>
            <button type="button" className="tool-btn" title="附件（暂未开放）" disabled>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>附件</span>
            </button>
          </div>
          {pending ? (
            <button type="button" className="send-btn stop" onClick={onStop} title="停止生成">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="7" y="7" width="10" height="10" rx="2" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              className="send-btn"
              onClick={submit}
              disabled={value.trim().length === 0}
              title="发送"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12l16-8-6 8 6 8-16-8z" />
              </svg>
            </button>
          )}
        </div>
      </div>
      <p className="composer-tip">内容由 AI 生成，请注意甄别</p>
    </div>
  );
}
