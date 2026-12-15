// 서버 연결 도우미: 끊기면 자동으로 다시 붙고, 20초마다 신호를 보내 반쪽 단절(좀비 연결)을 감지합니다.
window.quizConnect = function (role, { key, onOpen, onMessage, onStatus } = {}) {
  const C = window.QUIZ_CONFIG;
  let ws, timer, pongTimer, retryTimer, retry = 0, stopped = false;
  const url = () => {
    const p = new URLSearchParams({ room: C.room, role });
    if (key) p.set("key", key);
    return `${C.ws}?${p}`;
  };
  // 응답 없는 연결은 버리고 바로 새로 붙습니다. close()만 하면 죽은 연결에서는 종료 알림이 늦게(수십 초) 올 수 있습니다.
  function abandon(sock) {
    if (ws !== sock || stopped) return;
    ws = null;
    clearInterval(timer);
    clearTimeout(pongTimer);
    try { sock.close(); } catch {}
    onStatus && onStatus(false);
    clearTimeout(retryTimer);
    retryTimer = setTimeout(open, 300 + Math.random() * 400);
  }
  function probe() {
    if (!ws || ws.readyState !== 1) return;
    const sock = ws;
    try { sock.send("ping"); } catch { return abandon(sock); }
    clearTimeout(pongTimer);
    pongTimer = setTimeout(() => abandon(sock), 4500);
  }
  function reconnectNow() {
    if (stopped) return;
    if (ws && ws.readyState === 1) { probe(); return; }
    if (ws && ws.readyState === 0) return;
    clearTimeout(retryTimer);
    retry = 0;
    open();
  }
  function open() {
    clearTimeout(retryTimer);
    const sock = (ws = new WebSocket(url()));
    // 연결 시도가 8초 넘게 안 끝나면(망 전환 중 등) 버리고 다시 시도합니다.
    const connectTimer = setTimeout(() => { if (sock.readyState === 0) abandon(sock); }, 8000);
    sock.onopen = () => {
      clearTimeout(connectTimer);
      if (ws !== sock) return;
      retry = 0;
      onStatus && onStatus(true);
      clearInterval(timer);
      timer = setInterval(probe, 20000);
      onOpen && onOpen();
    };
    sock.onmessage = (e) => {
      if (ws !== sock) return;
      clearTimeout(pongTimer);
      if (e.data === "pong") return;
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      onMessage && onMessage(m);
    };
    sock.onclose = (e) => {
      clearTimeout(connectTimer);
      if (ws !== sock) return;
      clearInterval(timer);
      clearTimeout(pongTimer);
      onStatus && onStatus(false);
      if (stopped || e.code === 4003 || e.code === 4001) return;
      retryTimer = setTimeout(open, Math.min(5000, 600 * 2 ** retry++) + Math.random() * 400);
    };
  }
  const onVis = () => { if (document.visibilityState === "visible") reconnectNow(); };
  const onPageShow = (e) => { if (e.persisted) reconnectNow(); };
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("online", reconnectNow);
  window.addEventListener("pageshow", onPageShow);
  open();
  return {
    send: (obj) => {
      if (!ws || ws.readyState !== 1) return false;
      try { ws.send(JSON.stringify(obj)); return true; } catch { return false; }
    },
    stop: () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(pongTimer);
      clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", reconnectNow);
      window.removeEventListener("pageshow", onPageShow);
      ws && ws.close();
    },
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
