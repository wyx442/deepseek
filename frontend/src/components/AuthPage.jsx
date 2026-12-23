import { useState } from "react";

export default function AuthPage({ mode, pending, error, onSwitch, onSubmit }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [localError, setLocalError] = useState("");

  const isRegister = mode === "register";

  const handleSubmit = (event) => {
    event.preventDefault();
    const name = username.trim();
    if (!name) {
      setLocalError("请输入用户名");
      return;
    }
    if (!password) {
      setLocalError("请输入密码");
      return;
    }
    if (isRegister) {
      if (!/^[A-Za-z0-9_]{3,32}$/.test(name)) {
        setLocalError("用户名需为 3-32 位字母、数字或下划线");
        return;
      }
      if (password.length < 6) {
        setLocalError("密码至少 6 位");
        return;
      }
      if (password !== confirm) {
        setLocalError("两次输入的密码不一致");
        return;
      }
    }
    setLocalError("");
    onSubmit({ mode, username: name, password });
  };

  const switchMode = () => {
    setLocalError("");
    setPassword("");
    setConfirm("");
    onSwitch(isRegister ? "login" : "register");
  };

  const message = localError || error;

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">DS</span>
          <span className="brand-name">DeepSeek</span>
        </div>
        <h1 className="auth-title">{isRegister ? "创建账号" : "登录账号"}</h1>
        <p className="auth-subtitle">
          {isRegister ? "注册后即可保存你的对话记录" : "登录后继续你的对话记录"}
        </p>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="auth-field">
            <span>用户名</span>
            <input
              type="text"
              value={username}
              autoComplete="username"
              placeholder={isRegister ? "3-32 位字母、数字或下划线" : "请输入用户名"}
              onChange={(event) => setUsername(event.target.value)}
              disabled={pending}
            />
          </label>
          <label className="auth-field">
            <span>密码</span>
            <input
              type="password"
              value={password}
              autoComplete={isRegister ? "new-password" : "current-password"}
              placeholder={isRegister ? "至少 6 位" : "请输入密码"}
              onChange={(event) => setPassword(event.target.value)}
              disabled={pending}
            />
          </label>
          {isRegister ? (
            <label className="auth-field">
              <span>确认密码</span>
              <input
                type="password"
                value={confirm}
                autoComplete="new-password"
                placeholder="再次输入密码"
                onChange={(event) => setConfirm(event.target.value)}
                disabled={pending}
              />
            </label>
          ) : null}

          {message ? <p className="auth-error">{message}</p> : null}

          <button type="submit" className="auth-submit" disabled={pending}>
            {pending ? "处理中..." : isRegister ? "注册并登录" : "登录"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister ? "已有账号？" : "还没有账号？"}
          <button type="button" className="auth-link" onClick={switchMode} disabled={pending}>
            {isRegister ? "去登录" : "去注册"}
          </button>
        </p>
      </div>
    </div>
  );
}
