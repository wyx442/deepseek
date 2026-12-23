import { useEffect, useRef, useState } from "react";

const FALLBACK_MODELS = [
  { id: "flash", label: "flash" },
  { id: "pro", label: "v4 pro" }
];

export default function ChatHeader({ title, model, models, onSelectModel, onToggleSidebar }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const options = models && models.length ? models : FALLBACK_MODELS;
  const current = options.find((item) => item.id === model) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const handler = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <header className="topbar">
      <button type="button" className="menu-btn" title="展开侧边栏" onClick={onToggleSidebar}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
      <h1 className="topbar-title">{title}</h1>
      <div className="model-picker" ref={wrapRef}>
        <button
          type="button"
          className="model-selector"
          title="切换模型"
          onClick={() => setOpen((prev) => !prev)}
        >
          <span className="model-name">{current.label}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {open ? (
          <div className="model-menu">
            {options.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === current.id ? "model-option active" : "model-option"}
                onClick={() => {
                  onSelectModel(item.id);
                  setOpen(false);
                }}
              >
                <span className="model-option-label">{item.label}</span>
                <span className="model-option-desc">{item.id === "pro" ? "深度推理，回答更详细" : "响应更快，适合日常问答"}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </header>
  );
}
