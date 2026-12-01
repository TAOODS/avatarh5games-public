/**
 * 玩法模板的占位首页。
 */
export function App() {
  return (
    <main
      style={{
        minHeight: "100vh",
        margin: 0,
        padding: "24px 20px",
        fontFamily: "system-ui, sans-serif",
        background: "#0f1419",
        color: "#e8eef5",
        boxSizing: "border-box",
      }}
    >
      <h1 style={{ fontSize: "1.25rem", margin: "0 0 8px" }}>avatarH5Games</h1>
      <p style={{ margin: 0, opacity: 0.75, lineHeight: 1.5 }}>
        打开 <code>src/App.tsx</code>，从这里开始制作你的游戏。
      </p>
      <p style={{ margin: "16px 0 0", opacity: 0.55, fontSize: "0.85rem" }}>
        {typeof __APP_VERSION__ !== "undefined" ? `v${__APP_VERSION__}` : ""}{" "}
        {typeof __BUILD_ID__ !== "undefined" ? __BUILD_ID__ : ""}
      </p>
    </main>
  );
}
