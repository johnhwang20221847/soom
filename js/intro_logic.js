/*
  intro_logic.js — 숨 인형 소개 화면(intro.html)의 순서·장면 옮김 계산 (그리기 없음 → 시험: node 시험/intro_test.cjs)

  화면 순서 (피그마 'HTML 서비스 화면 전개 방식', node 205-162):
    첫 화면(루프 영상, 누르면) → 던지기(힉스필드 영상) → 흰 화면에서 바로 서비스 소개 ×2 · 사용방법 ×2 · 깨워볼까요
    (누를 때마다 다음 장면) → (깨우기에서 누르면) PC1 측정 화면
  12/13 저녁 사용자 요청: 스크롤 대신 클릭으로 넘김, 던진 뒤 인형이 내려앉는 도착 장면은 뺌.
  이야기 자리 u (장면 단위, START ~ END): 장면마다 [a, b) 구간. 누르면 Stepper가 u를 다음 장면의 쉬는 자리로 옮김
    (화면이 그대로인 구간은 건너뛰고, 바뀌는 구간만 O.stepSec 동안).
  글 등장·전환은 마실(masil.yeonseohwang.xyz) 방식:
    · 들어올 때: 장면 시작 ENTER_LEAD 전에 '.in' → 줄마다 흐림 16px·아래 140px에서 제자리로 (CSS 시간 전환, 0.13초 간격)
    · 나갈 때: 다음 글이 올라오는 만큼 지금 글이 1 → 0.8로 작아지며 사라짐 (u에 붙어 움직임, 마실 고정 문장과 같은 0.55)
    · 앞 장면으로 되돌아가 장면 시작보다 앞으로 가면 '.in'을 풀어 다음에 다시 등장
  인형 숨: 08 rule.js BreathEngine을 그대로 — 대기 장면은 잠든 숨(측정 대기 모션), 사용방법 1은 '측정 시작', 사용방법 2는 72 BPM '측정 중'.
  화면 배치 (12/13 2판): 서비스 소개 1·2·사용방법 1 = 마실 02처럼 왼쪽 글 · 오른쪽 그림(intro/art_*.webp, 없으면 인형이 그 자리에),
    사용방법 2·깨우기 = 글은 화면 정중앙, 뒤에는 가운데에 숨 쉬는 빛 인형.
*/
(function (root) {
  "use strict";

  // 던진 뒤 바로 서비스 소개 1 (1판의 '도착' 장면 — 인형이 위에서 내려앉음 — 은 12/13 저녁 사용자 요청으로 뺌)
  const SCENES = [
    { id: "s1", a: 1.0, b: 2.5, mode: "idle" },          // 서비스 소개 1
    { id: "s2", a: 2.5, b: 4.0, mode: "idle" },          // 서비스 소개 2
    { id: "s3", a: 4.0, b: 5.5, mode: "listen" },        // 사용방법 1 — 센서에 손가락
    { id: "s4", a: 5.5, b: 7.0, mode: "live" },          // 사용방법 2 — 심박 따라 숨
    { id: "wake", a: 7.0, b: 8.0, mode: "idle" },        // 그럼 이제 숨 인형을 깨워볼까요?
  ];
  const START = 0.4;         // 이야기 시작 자리: 서비스 소개 1이 나타나기 바로 앞 (흰 바탕만)
  const END = 8.0;           // 마지막 자리
  const O = {
    enterLead: 0.2,          // 장면 시작보다 이만큼 앞에서 글 등장 시작
    resetGap: 0.12,          // 되돌아갈 때: 등장 지점보다 이만큼 더 앞으로 가야 다시 숨김 (경계 떨림 방지)
    exitLen: 0.55,           // 글이 작아지며 사라지는 길이 (마실 0.55화면)
    exitScale: 0.8,          // 사라질 때 크기
    stepSec: 1.3,            // 한 번 누르면 다음 장면으로 바뀌는 시간 (초)
    stepLead: 0.6,           // 장면 경계보다 이만큼 앞 ~ stepTail 뒤만 화면이 바뀜 (그 밖은 그대로라 건너뜀)
    stepTail: 0.1,
    smooth: 0.2,             // 목표 따라가기: 60fps 한 칸마다 남은 거리의 20% (마실 cur += Δ·0.2)
    demoHr: 72,              // 사용방법 2에서 보여 줄 심박
    measureIdleSec: 60,      // 측정 화면: 대기만 이만큼 이어지면 첫 화면으로 (다음 관람객)
    storyIdleSec: 150,       // 소개 화면: 아무 조작이 없으면 첫 화면으로
    // 스크롤(휠·트랙패드)로 한 장면씩 (12/14) — WheelStep
    wheelStepPx: 40,         // 한 손짓을 같은 방향으로 이만큼(px) 밀면 한 장면
    wheelNotchPx: 3,         // 손짓의 첫 이벤트가 이만큼 넘으면 바로 한 장면 (맥 마우스 휠 한 칸 = 4px 이벤트 하나)
    wheelQuietSec: 0.25,     // 휠이 이만큼 멈추면 손짓이 끝난 것 → 다음 이벤트는 새 손짓
    wheelRearmPx: 10,        // 관성이 잦아든 뒤, 이만큼 넘고 바로 앞 5개 중 가장 큰 값의 wheelRise배를 넘으면 새로 민 것
    wheelRise: 1.2,
    wheelDecay: 0.35,        // 관성이 손짓 최고값의 이 비율 아래로 잦아들었는지
  };

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  function sceneIndex(u) {
    for (let i = SCENES.length - 1; i >= 0; i--) if (u >= SCENES[i].a) return i;
    return 0;
  }
  // 글이 가장 잘 보이는 자리 (눌러서 다음 장면으로 갈 때 여기로)
  function restU(i) {
    const s = SCENES[clamp(i, 0, SCENES.length - 1)];
    return Math.min(s.a + 0.3, END);
  }
  // 지금 글이 얼마나 나갔나 (0 = 그대로, 1 = 다 사라짐). 마지막 장면은 나가지 않음
  function exitAmount(u, i) {
    if (i >= SCENES.length - 1) return 0;
    const b = SCENES[i].b;
    return smoothstep(b - O.exitLen, b, u);
  }

  // 장면마다 '.in' 상태 (등장은 한 번, 위로 많이 되돌아가면 풀림)
  class Reveal {
    constructor() { this.on = SCENES.map(() => false); }
    update(u) {
      const changed = [];
      SCENES.forEach((s, i) => {
        const at = s.a - O.enterLead;
        if (!this.on[i] && u >= at) { this.on[i] = true; changed.push([i, true]); }
        else if (this.on[i] && u < at - O.resetGap) { this.on[i] = false; changed.push([i, false]); }
      });
      return changed;
    }
    reset() { this.on = SCENES.map(() => false); }
  }

  // 인형 자리: 화면 높이에 대한 비율 — y = 바닥선, h = 인형 키 (숨을 내쉰 e = 0 기준), x = 가운데
  const CENTER = { x: 0.5, y: 0.715, h: 0.47 };   // 정중앙에 크게 (피그마 메모), 아래는 바닥 반사
  const RIGHT = { x: 0.72, y: 0.76, h: 0.46 };    // 오른쪽 그림 자리 (intro.css #art figure 가운데 72vw · 53vh와 맞춤)
  const PLACE = {
    s1: RIGHT, s2: RIGHT, s3: RIGHT,               // 장면 그림이 없을 때만 인형이 이 자리에 대신 섬
    s4: CENTER, wake: CENTER,                      // 가운데 숨 쉬는 인형 위에 글 (사용자 지정 12/13)
  };
  const ART = ["s1", "s2", "s3"];                 // 오른쪽 그림이 들어가는 장면
  const hasArt = (id, ready) => ART.includes(id) && !!ready && ready.has(id);
  // 그림이 있는 장면에서는 인형이 숨어 있으므로 가운데에 둠 → 사용방법 2에서 옆으로 미끄러져 오지 않고 제자리에서 나타남
  const placeOf = (id, ready) => (hasArt(id, ready) ? CENTER : PLACE[id]);
  // ready = 그림이 있는 장면 id 모음 (Set). 없으면 그림이 하나도 없는 것으로 봄
  function dollPlace(u, ready) {
    let p = Object.assign({}, placeOf(SCENES[0].id, ready));
    for (let i = 0; i < SCENES.length - 1; i++) {
      const t = smoothstep(SCENES[i].b - 0.45, SCENES[i].b + 0.1, u);
      if (t <= 0) break;
      const q = placeOf(SCENES[i + 1].id, ready);
      p = { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), h: lerp(p.h, q.h, t) };
    }
    return p;
  }
  // 장면마다 세기 (0~1): 장면에 들어오며 켜지고 나가며 꺼짐. 첫 장면도 흰 화면(START)에서 켜지며 들어옴
  function sceneWeight(u, i) {
    const s = SCENES[i];
    const inW = smoothstep(s.a - 0.45, s.a + 0.1, u);
    const outW = i === SCENES.length - 1 ? 1 : 1 - smoothstep(s.b - 0.45, s.b + 0.1, u);
    return clamp(inW * outW, 0, 1);
  }

  // 인형이 보이는 정도 (0~1): 인형이 서는 장면(그림이 없는 장면)의 세기 합. 그림이 있는 장면과 이야기 시작 전에는 숨음
  function dollVisible(u, ready) {
    let w = 0;
    SCENES.forEach((s, i) => { if (!hasArt(s.id, ready)) w += sceneWeight(u, i); });
    return clamp(w, 0, 1);
  }

  // ───────── 눌러서 장면 옮기기 (12/13 저녁: 스크롤 대신) ─────────
  // 경계 b 둘레 [b − stepLead, b + stepTail]에서만 화면이 바뀜 (글 나감 b − 0.55 ~ b, 다음 글 등장 b − 0.2, 그림·인형 b − 0.45 ~ b + 0.1).
  // 그 밖(쉬는 자리 ~ 바뀌기 시작하는 자리)은 화면이 그대로이므로 순간 건너뛰고, 바뀌는 구간만 stepSec 동안 움직임.
  // 처음이 빠르고 끝이 느린 곡선 → 누르자마자(0.1초 안) 바뀌기 시작해 천천히 자리를 잡음
  const stepEase = (p) => 1 - Math.pow(1 - clamp(p, 0, 1), 2.2);
  class Stepper {
    constructor() { this.reset(); }
    reset() { this.i = -1; this.from = this.to = this.end = START; this.t0 = 0; this.dur = 0; }
    busy(t) { return t < this.t0 + this.dur; }
    at(t) {
      if (!(t < this.t0 + this.dur)) return this.end;
      return lerp(this.from, this.to, stepEase((t - this.t0) / this.dur));
    }
    // 장면 j로 (지금 자리에서). 돌려줌: 움직이기 시작했는지
    go(j, t) {
      j = clamp(j, 0, SCENES.length - 1);
      if (j === this.i) return false;
      const cur = this.at(t), n = Math.abs(j - this.i), moving = this.busy(t);   // 바뀌는 중이면 그 자리에서 바로 이어 감
      if (j > this.i) {                    // 앞으로: 바뀌기 시작하는 자리부터 → 다음 장면이 다 들어온 자리 → 쉬는 자리
        this.from = moving ? cur : Math.max(cur, SCENES[Math.max(this.i + 1, 0)].a - O.stepLead);
        this.to = Math.max(this.from, SCENES[j].a + O.stepTail);
      } else {                             // 뒤로: 지금 장면이 들어오기 전 자리까지 되감고 → 앞 장면의 쉬는 자리
        this.from = moving ? cur : Math.min(cur, SCENES[this.i].a + O.stepTail);
        this.to = Math.min(this.from, SCENES[j + 1].a - O.stepLead);
      }
      this.end = restU(j);
      this.i = j; this.t0 = t;
      this.dur = O.stepSec * (1 + 0.35 * (n - 1));     // 여러 장면을 건너뛸 때(위 메뉴)는 조금 더 길게
      return true;
    }
  }

  // 스크롤(휠·트랙패드) → 한 장면씩 (12/14, 사용자: "PC1 화면에서 보이는 사이트를 다시 스크롤로 넘어갈 수 있게").
  // feed(t 초, dy px(아래로 +), busy 장면이 바뀌는 중·다른 화면) → +1 다음 · −1 앞 · 0 그대로.
  // 한 손짓 = 한 장면. 손짓의 시작: ① 휠이 wheelQuietSec 멈췄다가 다시 옴  ② (맥 트랙패드) 관성이 잦아들다가 다시 세게 밂.
  // 넘기는 때: 같은 방향으로 wheelStepPx 밀었을 때, 또는 손짓의 첫 이벤트가 wheelNotchPx 이상일 때
  //   (맥 Chrome에서 마우스 휠 한 칸은 4.0002px(0.1줄 × 40) 이벤트 하나뿐 · 트랙패드에 손가락이 닿아 1~2px씩 흔들린 것은 넘기지 않음).
  // 장면이 바뀌는 중(busy)에 민 손짓은 관성까지 통째로 무시 — 누르기와 같음(두 번 밀어도 한 장면씩)
  class WheelStep {
    constructor() { this.reset(); }
    reset() { this.at = -1e9; this.armed = false; this.fresh = false; this.acc = 0; this.recent = []; this.peak = 0; this.decayed = true; }
    _spend(a) { this.armed = false; this.fresh = false; this.acc = 0; this.peak = a; this.decayed = false; }
    feed(t, dy, busy) {
      const a = Math.abs(dy), before = this.recent.length ? Math.max(...this.recent) : 0;
      this.recent.push(a);
      if (this.recent.length > 5) this.recent.shift();
      if (t - this.at > O.wheelQuietSec) { this.armed = true; this.fresh = true; this.acc = 0; }        // 새 손짓
      else if (!this.armed && this.decayed && a >= O.wheelRearmPx && a > O.wheelRise * before) {           // 관성 중 다시 밂
        this.armed = true; this.fresh = false; this.acc = 0;
      }
      this.at = t;
      if (this.armed && busy) this._spend(a);
      if (!this.armed) {                    // 넘긴(또는 무시한) 손짓의 나머지: 잦아드는지만 봄
        this.peak = Math.max(this.peak, a);
        if (a < O.wheelDecay * this.peak) this.decayed = true;
        return 0;
      }
      if (!dy) return 0;                    // 손짓 시작의 0 이벤트
      const first = this.fresh;
      this.fresh = false;
      if (Math.sign(dy) !== Math.sign(this.acc)) this.acc = 0;   // 방향이 바뀌면 새로 셈
      this.acc += dy;
      if (Math.abs(this.acc) < O.wheelStepPx && !(first && a >= O.wheelNotchPx)) return 0;
      const dir = Math.sign(dy);
      this._spend(a);
      return dir;
    }
  }

  // 숨 엔진에 넣을 값 (HeartFilter.view()와 같은 모양)
  function engineInput(mode) {
    if (mode === "live") return { mode: "live", hr: O.demoHr, raw: O.demoHr, hrPeak: O.demoHr, state: "ok" };
    if (mode === "listen") return { mode: "listen", hr: null, raw: null, hrPeak: null, state: "settling" };
    return { mode: "idle", hr: null, raw: null, hrPeak: null, state: "nodata" };
  }
  // 인형 빛 세기 0~1 (PC2 밝기 대기 40 · 측정 시작 52~71 · 측정 중 71~120의 비율을 따름)
  function glowTarget(stage, e) {
    e = clamp(e || 0, 0, 1);
    if (stage === "live") return clamp(0.58 + 0.42 * e, 0, 1);
    if (stage === "listen") return clamp(0.42 + 0.3 * e, 0, 1);
    return clamp(0.3 + 0.38 * e, 0, 1);        // idle · bye: 잠든 숨 e 0~0.35 → 0.30~0.43
  }

  // 인형 윤곽 (intro/doll_outline.js, 흰 타이츠 61자세): e로 두 자세 사이를 섞음
  function dollShape(OL, e) {
    const P = OL.poses;
    e = clamp(e, P[0].e, P[P.length - 1].e);
    let j = 0;
    while (j < P.length - 2 && P[j + 1].e < e) j++;
    const A = P[j], B = P[j + 1];
    const t = B.e > A.e ? clamp((e - A.e) / (B.e - A.e), 0, 1) : 0;
    return { cx: lerp(A.cx, B.cx, t), cy: lerp(A.cy, B.cy, t), top: lerp(A.top, B.top, t),
             r: A.r.map((v, k) => lerp(v, B.r[k], t)) };
  }
  // 화면 좌표의 점들: k = 화면 px / 그림 px, (x0, y0) = 바닥선 가운데의 화면 자리
  function dollPoints(OL, S, k, x0, y0) {
    const n = S.r.length, pts = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = (i * 2 * Math.PI) / n;
      const x = S.cx + S.r[i] * Math.cos(t), y = S.cy - S.r[i] * Math.sin(t);
      pts[i] = [x0 + (x - OL.w / 2) * k, y0 + (Math.min(y, OL.base) - OL.base) * k];
    }
    return pts;
  }
  // 닫힌 매끈한 곡선 (Catmull-Rom → 3차 베지어)
  function smoothPath(pts) {
    const n = pts.length, f = (v) => v.toFixed(1);
    let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)},${f(p1[1] + (p2[1] - p0[1]) / 6)} ` +
           `${f(p2[0] - (p3[0] - p1[0]) / 6)},${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])},${f(p2[1])}`;
    }
    return d + "Z";
  }

  // 전시용: 다음 관람객을 위해 첫 화면으로 돌아갈 때
  class Kiosk {
    constructor() { this.reset(0); }
    reset(t) { this.view = "entry"; this.since = t; this.lastInput = t; this.idleSince = null; this.measured = false; }
    // 측정 화면은 열린 때부터 대기 시간을 셈 (손가락을 한 번도 안 올리고 떠난 경우도)
    setView(view, t) { this.view = view; this.since = t; this.lastInput = t; this.idleSince = view === "measure" ? t : null; this.measured = false; }
    input(t) { this.lastInput = t; }
    // stage: PC1 엔진 단계 (측정 화면일 때만). 돌려줌: true = 첫 화면으로
    update(t, stage) {
      if (this.view === "story") return t - this.lastInput >= O.storyIdleSec;
      if (this.view !== "measure") return false;
      if (stage && stage !== "idle") { this.idleSince = null; if (stage !== "bye") this.measured = true; return false; }
      if (this.idleSince == null) this.idleSince = t;
      return t - this.idleSince >= O.measureIdleSec;
    }
  }

  root.IntroLogic = { SCENES, START, END, O, PLACE, CENTER, RIGHT, ART, clamp, lerp, smoothstep, sceneIndex, restU, exitAmount, Reveal,
                      dollPlace, sceneWeight, dollVisible, stepEase, Stepper, WheelStep, engineInput, glowTarget, dollShape, dollPoints, smoothPath, Kiosk };
})(typeof window !== "undefined" ? window : globalThis);
