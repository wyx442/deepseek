import { useMemo, useState } from "react";

const DAY = 24 * 60 * 60 * 1000;

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.getTime();
}

function groupConversations(conversations) {
  const today = startOfDay(new Date());
  const groups = [
    { label: "今天", items: [] },
    { label: "昨天", items: [] },
    { label: "最近 7 天", items: [] },
    { label: "更早", items: [] }
  ];

  conversations.forEach((item) => {
    const time = item.updated_at ? new Date(item.updated_at) : new Date();
    const dayTime = startOfDay(Number.isNaN(time.getTime()) ? new Date() : time);
    if (dayTime >= today) groups[0].items.push(item);
    else if (dayTime >= today - DAY) groups[1].items.push(item);
    else if (dayTime >= today - 7 * DAY) groups[2].items.push(item);
    else groups[3].items.push(item);
  });

  return groups.filter((group) => group.items.length > 0);
}

export default function Sidebar({
  conversations,
  activeId,
  collapsed,
  user,
  onCollapse,
  onNewChat,
  onSelect,
  onDelete,
  onRename,
  onLogout
}) {
  const groups = useMemo(() => groupConversations(conversations), [conversations]);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");

  const startEdit = (item) => {
    setEditingId(item.id);
    setDraft(item.title || "新的对话");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
  };

  const commitEdit = (item) => {
    const next = draft.trim();
    if (!next || next === (item.title || "")) {
      cancelEdit();
      return;
    }
    onRename(item.id, next);
    cancelEdit();
  };

  return (
    <aside className={collapsed ? "sidebar collapsed" : "sidebar"}>
      <div className="sidebar-top">
        <div className="brand">
          <span className="brand-mark">DS</span>
          <span className="brand-name">DeepSeek</span>
        </div>
        <button type="button" className="icon-btn" title="收起侧边栏" onClick={onCollapse}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
      </div>

      <button type="button" className="new-chat" onClick={onNewChat}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span>开启新对话</span>
      </button>

      <nav className="conversation-list">
        {groups.length === 0 ? (
          <p className="empty-tip">暂无历史对话</p>
        ) : (
          groups.map((group) => (
            <div className="conversation-group" key={group.label}>
              <p className="group-label">{group.label}</p>
              {group.items.map((item) => (
                <div
                  key={item.id}
                  className={item.id === activeId ? "conversation-item active" : "conversation-item"}
                  onClick={() => {
                    if (editingId !== item.id) onSelect(item.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") onSelect(item.id);
                  }}
                >
                  {editingId === item.id ? (
                    <input
                      className="rename-input"
                      value={draft}
                      maxLength={128}
                      autoFocus
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          commitEdit(item);
                        }
                        if (event.key === "Escape") {
                          event.preventDefault();
                          cancelEdit();
                        }
                      }}
                      onBlur={() => {
                        if (editingId === item.id) commitEdit(item);
                      }}
                    />
                  ) : (
                    <span
                      className="conversation-title"
                      title="双击可重命名"
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        startEdit(item);
                      }}
                    >
                      {item.title || "新的对话"}
                    </span>
                  )}
                  <div className="conversation-actions">
                    <button
                      type="button"
                      className="rename-btn"
                      title="重命名对话"
                      onClick={(event) => {
                        event.stopPropagation();
                        startEdit(item);
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 20h4l10-10-4-4L4 16v4zM14 6l4 4" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="delete-btn"
                      title="删除对话"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDelete(item.id);
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="avatar">{user && user.username ? user.username.slice(0, 1).toUpperCase() : "我"}</div>
        <div className="user-meta">
          <span className="user-name">{user && user.username ? user.username : "未登录"}</span>
          <span className="user-plan">对话记录已按账号隔离</span>
        </div>
        <button type="button" className="logout-btn" title="退出登录" onClick={onLogout}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h9" />
          </svg>
        </button>
      </div>
    </aside>
  );
}
