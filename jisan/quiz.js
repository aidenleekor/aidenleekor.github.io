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

// 입력하는 동안 허용하지 않는 글자를 지우고 글자 수를 자릅니다. 한글 조합 중에는 손대지 않습니다(키보드 오작동 방지).
// sep를 주면 그 문자로 나눈 조각마다 max 글자까지 허용합니다(진행자 정답칸의 쉼표 구분).
window.quizLimit = function (el, { strip, upper, max, sep }) {
  let composing = false;
  const fix = () => {
    if (composing) return;
    let v = el.value;
    if (upper) v = v.toUpperCase();
    v = v.replace(strip, "");
    if (max) {
      const cut = (t) => Array.from(t).slice(0, max).join("");
      v = sep ? v.split(sep).map(cut).join(sep) : cut(v);
    }
    if (v !== el.value) el.value = v;
  };
  el.addEventListener("compositionstart", () => (composing = true));
  el.addEventListener("compositionend", () => { composing = false; fix(); });
  el.addEventListener("input", (e) => { if (!e.isComposing) fix(); });
  el.addEventListener("blur", () => { composing = false; fix(); });
};

window.quizStore = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};

window.quizEsc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
