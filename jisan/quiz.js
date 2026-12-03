// 서버 연결 도우미: 끊기면 자동으로 다시 붙고, 20초마다 신호를 보내 연결을 유지합니다.
window.quizConnect = function (role, { key, onOpen, onMessage, onStatus } = {}) {
  const C = window.QUIZ_CONFIG;
  let ws, timer, retry = 0, stopped = false;
  const url = () => {
    const p = new URLSearchParams({ room: C.room, role });
    if (key) p.set("key", key);
    return `${C.ws}?${p}`;
  };
  function open() {
    ws = new WebSocket(url());
    ws.onopen = () => {
      retry = 0;
      onStatus && onStatus(true);
      clearInterval(timer);
      timer = setInterval(() => ws.readyState === 1 && ws.send("ping"), 20000);
      onOpen && onOpen();
    };
    ws.onmessage = (e) => {
      if (e.data === "pong") return;
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      onMessage && onMessage(m);
    };
    ws.onclose = (e) => {
      clearInterval(timer);
      onStatus && onStatus(false);
      if (stopped || e.code === 4003 || e.code === 4001) return;
      setTimeout(open, Math.min(5000, 600 * 2 ** retry++) + Math.random() * 400);
    };
  }
  open();
  return {
    send: (obj) => ws && ws.readyState === 1 && (ws.send(JSON.stringify(obj)), true),
    stop: () => { stopped = true; ws && ws.close(); },
  };
};

window.quizStore = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

window.quizEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
