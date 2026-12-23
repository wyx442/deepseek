const SUGGESTIONS = [
  { icon: "写", title: "帮我写一段产品介绍", desc: "生成一段 200 字左右的产品介绍文案" },
  { icon: "码", title: "解释一段代码", desc: "帮我解释下面这段代码的执行流程" },
  { icon: "译", title: "中英文互译", desc: "把下面这段话翻译成地道的英文" },
  { icon: "省", title: "整理会议纪要", desc: "把下面的会议记录整理成条理清晰的纪要" }
];

export default function Welcome({ onPick }) {
  return (
    <section className="welcome">
      <div className="welcome-mark">DS</div>
      <h2 className="welcome-title">我是 DeepSeek，很高兴见到你！</h2>
      <p className="welcome-sub">我可以帮你写作、翻译、编程、整理资料，随时向我提问吧。</p>
      <div className="suggestion-grid">
        {SUGGESTIONS.map((item) => (
          <button
            type="button"
            className="suggestion-card"
            key={item.title}
            onClick={() => onPick(item.desc)}
          >
            <span className="suggestion-icon">{item.icon}</span>
            <span className="suggestion-text">
              <strong>{item.title}</strong>
              <small>{item.desc}</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
