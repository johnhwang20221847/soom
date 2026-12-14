/*
  rule.js — 심박 → 숨 모션 규칙 (08_심박연동_숨모션규칙)

  화면(app.js)·PC2 영상(pc2.js)·09 시뮬레이터와 시험(시험/rule_test.cjs, 시험/run_rule.cjs)이 이 파일 하나를 같이 씁니다.
  나중에 아두이노(07 폴더 breathing_umbrella.ino의 makeBreath)로 옮길 때 기준이 되는 식입니다.

  ① 심박 다듬기 (HeartFilter)
     heart_graph.py가 0.5초마다 내는 판정 중 "ok"의 BPM만 씀.
     최근 5개(2.5초)의 중앙값 → 지수 평활(시간상수 3초).
     모드: 연결(ok) · 유지(판정이 잠깐 끊김) · 귀 기울임(손가락은 있는데 박자를 찾는 중) · 대기(아무도 없음).
     - 깨어남: settling·moving·반복성 0.4 이상 irregular. 단 moving은 신호 크기 7 이상일 때만
       (손가락이 없을 때도 3~5짜리 약한 moving이 몇 분마다 나옴 — 12/07 54분 기록).
     - 귀 기울임은 맥을 잡을 때까지 계속 (예전 12초 포기 없앰: 실제 기록에서 맥을 잡기까지 중간 9~12초, 절반이 12초를 넘김).
       '손가락 없음' 판정(포화·약함·빛 잡음·데이터 없음)이 1.5초 이어져야 대기.
     - 연결 유지: 판정이 끊겨도 5초는 마지막 심박으로. 단 '손가락 없음' 판정이 1초 이어지면 손을 뗀 것 → 바로 끝
       (연결 중 잠깐 끊김 36번 중 35번은 '손가락 없음' 판정이 하나도 없었음). 5초가 지나도 손가락이 있으면 다시 귀 기울임.
     - 측정이 끝난 뒤 10초 안에는 손가락 증거(신호 크기 7 이상·반복성 0.4 이상·BPM)가 있어야 다시 깨어남
       (손을 뗀 직후 센서가 안정되며 내는 settling으로 다시 귀 기울이던 것을 막음). 신호 약함·빛 잡음·데이터 없음이 오면 바로 풀림.
  ② 심박 → 숨 (mapHeart) — 숨 하나가 시작될 때 그 순간의 다듬은 심박으로 정하고, 그 숨 동안은 바꾸지 않음
     각성도 a = (HR − 50) / (120 − 50)  (0 ~ 1로 자름)
     주기 T = 60 × N / HR  (N = 6: 박동 6번에 숨 한 번), 2.8 ~ 7.5초로 자름   → 심박이 빠를수록 빨리 숨 쉼
     깊이 D = 0.80 → 0.42 (a를 따라 직선)                                       → 빠를수록 얕게 (빠르고 얕은 숨 = 긴장)
     들숨·머묾·날숨·쉼 비율도 a를 따라: 차분 34·6·42·18% → 흥분 40·3·47·10% (빨라질수록 쉼부터 줄어듦)
     숨마다 주기 ±7%, 깊이 ±8% 흔들림. 쉼 길이만은 쉬는 동안에도 지금 심박으로 다시 계산(빨라지면 바로 다음 숨).
  ③ 단계별 움직임 (전시에서 단계가 한눈에 갈리도록, 2판 2026-12-13)
     대기        잠든 숨: 6.5초에 한 번, 깊이 0.35 (가끔 잠결 한숨도 0.45까지만)               — 느리고 얕게
     측정 시작   손가락이 닿으면 1초 만에 0.45까지 들이쉬며 깨어남 → 1.5초마다 작은 숨(0.10)을 쉬며
                 10초에 걸쳐 0.60까지 천천히 부풂 (맥을 찾는 동안 계속)                        — 부푼 채 빠르고 잘게
     측정 중     심박 숨 (②) · 맥을 잡은 순간 작은 숨이 멈추는 자리에서 첫 숨(인사): 0.20 더 깊고 들숨 1.2배 — 크고 느리게
     돌아감      손을 떼면 지금 움직임을 0.35초에 멈추고 길게 내쉬며 0으로 (부피 0.6에서 4초) → 2초 쉬고 잠든 숨
     어느 단계로 바뀌든 지금 속도를 0.35초에 걸쳐 줄인 뒤 옮김 (속도가 끊기지 않음)
  ③' 3판 (2026-12-14, 기본 — offUntilLive: true. 사용자: "측정이 시작되기 전까지는 로봇이 꺼진 채 있다가
     측정 중-실제 심박수 측정 단계로 넘어가면 불이 켜지면서 심박수-숨 규칙에 맞춰서 움직이도록")
     대기        꺼짐: 움직임 없음(부피 0)·불 꺼짐 (잠든 숨 없음)
     측정 시작   꺼짐 그대로 (신호 불안정 — 손가락은 있는데 맥을 찾는 중). 작은 숨·깨어남 없음
     측정 중     맥을 잡은 순간 바로 첫 숨(인사) + 불이 lightOnSec(1.2초)에 걸쳐 켜짐 → 심박 숨 (②)
     맥을 놓침   (측정 중 → 측정 시작) 돌아감과 같이 길게 내쉬며 불도 함께 꺼짐 → 꺼짐
     돌아감      손을 떼면 길게 내쉬며 불이 부피를 따라 어두워짐 → byeRestSec 쉼 → 꺼짐
     엔진의 light(0~1) = 불 세기 배율 (09 빛 규칙 밝기에 곱함). offUntilLive: false면 2판 그대로(light 늘 1)
  ④ 한숨: 9~15숨마다(a ≤ 0.5일 때만), 그리고 30초 안의 최고 심박보다 8 BPM 넘게 내려가면 "안도의 한숨"(60초에 한 번).
     어느 한숨이든 나오면 보통 한숨 세기를 처음부터 다시 함 (한숨이 몰리지 않게). 대기 중 한숨은 측정 시작 자리(0.45)까지만.
  ⑤ 기구 한계: 들숨·날숨의 서보 최고 속도가 150°/s를 넘으면 그 구간을 늘림(쉼에서 뺌)

  숨 곡선은 07 프로토타입과 같습니다: 들숨 반코사인, 머묾, 날숨 1 − I_u(2,3)(앞이 빠르고 꼬리가 긴 수동 반동), 쉼.
  e = 부피 비율 (0 날숨 끝 = 서보 30°, 1 들숨 끝 = 서보 150°, 털 포함 부피 +29%)
*/
(function (root) {
  "use strict";

  const DEFAULT_RULE = {
    version: 3,
    // ① 심박 다듬기
    medianN: 5,               // 0.5초 판정 몇 개의 중앙값을 쓸지 (5개 = 2.5초)
    smoothSec: 3.0,           // 지수 평활 시간상수 (초)
    holdSec: 5.0,             // 판정이 끊겨도 이 시간은 마지막 심박으로 계속 (손가락은 있는데 신호가 흔들릴 때)
    removeSec: 1.0,           // 연결 중 '손가락 없음' 판정이 이만큼 이어지면 손을 뗀 것 → 유지 없이 바로 끝
    wakeStrength: 7,          // moving 판정으로 깨어날 때 필요한 신호 크기 (heart_graph 기준 7, 손가락 없을 때 3~5)
    rewakeSec: 10,            // 측정이 끝난 뒤 이 시간 안에는 손가락 증거가 있어야 다시 깨어남
    // ② 심박 → 숨
    hrLow: 50, hrHigh: 120,   // 각성도 0 ~ 1 구간 (밖은 끝값)
    beatsPerBreath: 6.0,      // 숨 한 번 = 박동 N번 → 주기 T = 60·N/HR
    periodMin: 2.8, periodMax: 7.5,
    // ②' 숨 따라가기 (A1, 2026-12-14): 서버가 맥파에서 읽은 그 사람의 숨 빠르기(판정의 breath, 분당 횟수)가 있으면
    //     주기 T = 60 / 숨 빠르기 (periodMin ~ followPeriodMax로 자름). 없으면(못 읽음·모의 측정) 위 공식 그대로.
    //     깊이·들숨 날숨 비율·한숨은 그대로 심박을 따름. false = 예전 그대로 (전시 기본)
    breathFollow: false,
    followPeriodMax: 10.0,    // 숨 따라가기의 가장 긴 주기 (분당 6회, 느리게 쉬는 숨까지)
    depthCalm: 0.80, depthExcited: 0.42,
    inhaleCalm: 0.34, holdCalm: 0.06, exhaleCalm: 0.42,
    inhaleExcited: 0.40, holdExcited: 0.03, exhaleExcited: 0.47,
    varPeriod: 0.07, varDepth: 0.08,
    // ③ 단계별 움직임
    idlePeriod: 6.5, idleDepth: 0.35,
    sleepSighDepth: 0.45,     // 대기 중 한숨은 이만큼만 (측정 시작 자리를 넘지 않게: 대기와 측정이 높이로도 갈림)
    wakeSec: 1.0,             // 측정 시작: 깨어나며 들이쉬는 시간
    listenLevel: 0.45,        // 측정 시작: 깨어나 들이쉰 자리 (잠든 숨 꼭대기 0.35보다 위)
    listenTop: 0.60,          // 측정 시작: 맥을 찾는 동안 천천히 부풀어 닿는 자리
    listenRiseSec: 10,        // listenLevel → listenTop 시간
    listenFlutter: 0.10,      // 측정 시작: 작은 숨 깊이
    listenFlutterSec: 1.5,    // 측정 시작: 작은 숨 주기
    listenDropSec: 1.5,       // 귀 기울이는 중 '손가락 없음' 판정이 이만큼 이어져야 대기로 (잠깐의 포화·약한 신호는 넘김)
    greetBoost: 0.20,         // 측정 중 첫 숨(인사)을 이만큼 더 깊게
    byeSec: 4.0,              // 돌아감: 부피 0.6에서 0까지 내쉬는 시간 (높이에 비례, 2초 ~ 1.5배)
    byeRestSec: 2.0,          // 돌아감: 다 내쉰 뒤 쉬었다가 잠든 숨 (3판: 꺼짐)
    // ③' 3판: 맥을 잡을 때(측정 중)까지 로봇 꺼짐
    offUntilLive: true,       // 대기·측정 시작 동안 움직임 없음·불 꺼짐 → 측정 중에 불을 켜며 심박 숨. false = 2판
    lightOnSec: 1.2,          // 측정 중이 되어 불이 다 켜지기까지 (첫 숨 들숨과 함께)
    // ④ 한숨 (모양은 07 프로토타입 그대로)
    sighOn: true, sighMin: 9, sighMax: 15, sighCalmBelow: 0.5,
    reliefOn: true, reliefDrop: 8, reliefWindow: 30, reliefCooldown: 60,
    sighInhale: 2.5, sighHold: 0.45, sighExhale: 3.5, sighRest: 1.7, sighDepth: 1.0,
    // ⑤ 기구 한계
    servoLimit: 150,          // °/s
  };
  // 1판에서 뜻이 바뀐 값: 1판으로 저장한 규칙을 읽으면 새 기본값으로 (listenLevel은 '멈추는 자리 0.15' → '깨어나 들이쉰 자리')
  const V1_REPLACE = { listenLevel: null, greetBoost: 0.12 };   // null = 늘 바꿈, 숫자 = 1판 기본값 그대로일 때만 바꿈

  const PHASE_NAME = { inhale: "들숨", hold: "머묾", exhale: "날숨", rest: "쉼", wake: "깨어남", listen: "귀 기울임", bye: "잦아듦", off: "꺼짐" };
  const KIND_NAME = { idle: "잠든 숨", live: "심박 숨", greet: "첫 숨 (인사)", sigh: "한숨", relief: "안도의 한숨",
                      listen: "귀 기울이는 작은 숨", bye: "돌아가는 날숨", off: "꺼짐" };
  const MODE_NAME = { idle: "대기", listen: "귀 기울임", live: "연결", hold: "연결 유지" };
  // 전시에서 말하는 네 단계 (엔진의 status().stage)
  const STAGE_NAME = { idle: "대기", listen: "측정 시작 · 맥 찾는 중", live: "측정 중 · 심박 따라 숨", bye: "대기로 돌아가는 중" };
  const LISTEN_STATES = { settling: 1, moving: 1 };
  const IDLE_STATES = { nodata: 1, saturated: 1, flat: 1, noise: 1 };   // 손가락이 없을 때 나오는 판정
  const EMPTY_STATES = { nodata: 1, flat: 1, noise: 1 };               // 그중 센서가 비어 조용할 때 (포화는 손을 뗀 직후에도 나옴)
  const NOPULSE_CONFIDENCE = 0.4;   // heart_graph.py와 같은 값

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const inShape = (u) => 0.5 * (1 - Math.cos(Math.PI * u));
  const inSlope = (u) => 0.5 * Math.PI * Math.sin(Math.PI * u);
  const exShape = (u) => 1 - (6 * u * u - 8 * u * u * u + 3 * u * u * u * u);   // 1 − I_u(2,3)
  const exSlope = (u) => -(12 * u - 24 * u * u + 12 * u * u * u);

  function median(a) {
    const s = a.slice().sort((x, y) => x - y);
    const n = s.length;
    return n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2]);
  }

  // 07 프로토타입 스케치와 같은 작은 난수 (선형 합동). 시험에서 같은 결과가 나오게 씨앗을 줌
  class Rand {
    constructor(seed) { this.x = (seed | 0) & 0x7fffffff; }
    u() { this.x = (Math.imul(1103515245, this.x) + 12345) & 0x7fffffff; return this.x / 0x7fffffff; }
    g() { return (this.u() + this.u() + this.u() - 1.5) * 2.0; }   // 대략 표준정규 (±1.7 근처)
    int(a, b) { return a + Math.floor(this.u() * (b - a + 1)); }
  }

  // ───────────────────────────── 기구 표 (e → 서보 각·리프터·털 포함 크기) ─────────────────────────────
  class Kin {
    constructor(k) {
      this.k = k;
      this.n = k.e.length;
    }
    _at(arr, e) {
      const x = clamp(e, 0, 1) * (this.n - 1);
      const i = Math.min(this.n - 2, Math.floor(x));
      return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
    }
    _slope(arr, e) {
      const x = clamp(e, 0, 1) * (this.n - 1);
      const i = Math.min(this.n - 2, Math.floor(x));
      return (arr[i + 1] - arr[i]) * (this.n - 1);
    }
    servo(e) { return this._at(this.k.servo_deg, e); }
    servoUs(e) { return this._at(this.k.servo_us, e); }
    lift(e) { return this._at(this.k.lift_mm, e); }
    height(e) { return this._at(this.k.height_mm, e); }
    diameter(e) { return this._at(this.k.diameter_mm, e); }
    volume(e) { return this._at(this.k.volume_L, e); }
    dServo(e) { return this._slope(this.k.servo_deg, e); }   // °/(e 1만큼)
    dLift(e) { return this._slope(this.k.lift_mm, e); }      // mm/(e 1만큼)
  }

  // 한 구간(들숨: 반코사인, 날숨: 베타)의 서보·리프터 최고 속도
  function segPeak(kin, from, to, dur, kind) {
    let sv = 0, lv = 0;
    if (!(dur > 0) || Math.abs(to - from) < 1e-6) return { servo: 0, lift: 0 };
    for (let k = 1; k < 96; k++) {
      const u = k / 96;
      const s = kind === "in" ? inShape(u) : 1 - exShape(u);
      const ds = kind === "in" ? inSlope(u) : -exSlope(u);
      const e = from + (to - from) * s;
      const dedt = Math.abs((to - from) * ds) / dur;
      sv = Math.max(sv, dedt * Math.abs(kin.dServo(e)));
      lv = Math.max(lv, dedt * Math.abs(kin.dLift(e)));
    }
    return { servo: sv, lift: lv };
  }

  // ───────────────────────────── ② 심박 → 숨 ─────────────────────────────
  function arousal(hr, R) { return clamp((hr - R.hrLow) / (R.hrHigh - R.hrLow), 0, 1); }

  // 숨 주기: 숨 따라가기가 켜져 있고 읽은 숨 빠르기(br, 분당 횟수)가 있으면 그 숨, 아니면 박동 N번에 숨 한 번
  function breathPeriod(hr, R, br) {
    if (R.breathFollow && br > 0) return { T: clamp(60 / br, R.periodMin, Math.max(R.periodMin, R.followPeriodMax)), follow: true };
    return { T: clamp((60 * R.beatsPerBreath) / Math.max(hr, 20), R.periodMin, R.periodMax), follow: false };
  }

  function mapHeart(hr, R, br) {
    const a = arousal(hr, R);
    const { T, follow } = breathPeriod(hr, R, br);
    const depth = clamp(lerp(R.depthCalm, R.depthExcited, a), 0.05, 1);
    const fin = lerp(R.inhaleCalm, R.inhaleExcited, a);
    const fh = lerp(R.holdCalm, R.holdExcited, a);
    const fex = lerp(R.exhaleCalm, R.exhaleExcited, a);
    const frest = Math.max(0, 1 - fin - fh - fex);
    return { hr, a, T, perMin: 60 / T, depth, inhale: T * fin, hold: T * fh, exhale: T * fex, rest: T * frest,
             follow, br: follow ? br : null };
  }

  function idleParams(R) {
    const T = R.idlePeriod;
    const frest = Math.max(0, 1 - R.inhaleCalm - R.holdCalm - R.exhaleCalm);
    return { hr: null, a: 0, T, perMin: 60 / T, depth: R.idleDepth,
             inhale: T * R.inhaleCalm, hold: T * R.holdCalm, exhale: T * R.exhaleCalm, rest: T * frest };
  }

  // 측정 시작(귀 기울임) 움직임: 깨어난 뒤 el초. 바탕이 listenLevel → listenTop으로 천천히 오르고, 그 위에서 작은 숨
  function listenValue(el, R) {
    const P = Math.max(0.4, R.listenFlutterSec), rise = Math.max(0.1, R.listenRiseSec);
    const base = R.listenLevel + (R.listenTop - R.listenLevel) * inShape(clamp(el / rise, 0, 1));
    return base + R.listenFlutter * 0.5 * (1 - Math.cos((2 * Math.PI * el) / P));
  }
  function listenSlope(el, R) {
    const P = Math.max(0.4, R.listenFlutterSec), rise = Math.max(0.1, R.listenRiseSec);
    const sb = el < rise ? ((R.listenTop - R.listenLevel) * inSlope(clamp(el / rise, 0, 1))) / rise : 0;
    return sb + R.listenFlutter * 0.5 * ((2 * Math.PI) / P) * Math.sin((2 * Math.PI * el) / P);
  }

  // 한 숨을 표로 (규칙 표·그래프용, 흔들림 없이)
  function breathSummary(p, R, kin) {
    let tin = p.inhale, tex = p.exhale, rest = p.rest;
    const pin = segPeak(kin, 0, p.depth, tin, "in");
    const pex = segPeak(kin, p.depth, 0, tex, "ex");
    let limited = false;
    if (pin.servo > R.servoLimit) { const k = pin.servo / R.servoLimit; rest = Math.max(0.2, rest - tin * (k - 1)); tin *= k; limited = true; }
    if (pex.servo > R.servoLimit) { const k = pex.servo / R.servoLimit; rest = Math.max(0.2, rest - tex * (k - 1)); tex *= k; limited = true; }
    const T = tin + p.hold + tex + rest;
    const q1 = segPeak(kin, 0, p.depth, tin, "in"), q2 = segPeak(kin, p.depth, 0, tex, "ex");
    return {
      hr: p.hr, a: p.a, T, perMin: 60 / T, depth: p.depth, inhale: tin, hold: p.hold, exhale: tex, rest,
      dHeight: kin.height(p.depth) - kin.height(0), dDiameter: kin.diameter(p.depth) - kin.diameter(0),
      dVolumePct: 100 * (kin.volume(p.depth) / kin.volume(0) - 1),
      peakServo: Math.max(q1.servo, q2.servo), peakLift: Math.max(q1.lift, q2.lift), limited,
    };
  }

  function ruleTable(R, kin, hrs) {
    return (hrs || [50, 60, 70, 80, 90, 100, 110, 120, 130]).map((hr) => breathSummary(mapHeart(hr, R), R, kin));
  }

  // 네 단계를 한 표로 (화면·시험·보고용): 움직이는 범위(부피 비율), 빠르기, 높이 변화
  function stageTable(R, kin) {
    const idle = idleParams(R), P = Math.max(0.4, R.listenFlutterSec);
    const h = (e) => kin.height(e) - kin.height(0);
    const live = [50, 70, 90, 120].map((hr) => breathSummary(mapHeart(hr, R), R, kin));
    if (R.offUntilLive) {
      return [
        { stage: "idle", name: STAGE_NAME.idle, lo: 0, hi: 0, period: null, text: "꺼짐 · 움직임 없음 (부피 0) · 불 꺼짐" },
        { stage: "listen", name: STAGE_NAME.listen, lo: 0, hi: 0, period: null, text: "꺼짐 그대로 (신호 불안정 · 맥을 찾는 중)" },
        { stage: "live", name: STAGE_NAME.live, lo: 0, hi: live[0].depth, period: live[1].T,
          text: `맥을 잡으면 바로 첫 숨 +${R.greetBoost.toFixed(2)} · 불이 ${R.lightOnSec.toFixed(1)}초에 켜짐 → ` + live.map((s) => `${s.hr} BPM ${s.T.toFixed(1)}초·0~${s.depth.toFixed(2)}`).join(" · ") },
        { stage: "bye", name: STAGE_NAME.bye, lo: 0, hi: null, period: R.byeSec,
          text: `0.6에서 ${R.byeSec.toFixed(1)}초 동안 길게 내쉬며 불도 꺼짐 → ${R.byeRestSec.toFixed(1)}초 쉼 → 꺼짐 (맥을 놓쳐도 같음)` },
      ];
    }
    return [
      { stage: "idle", name: STAGE_NAME.idle, lo: 0, hi: R.idleDepth, period: idle.T, text: `잠든 숨 ${idle.T.toFixed(1)}초 · 0~${R.idleDepth.toFixed(2)} (+${h(R.idleDepth).toFixed(1)}mm)` },
      { stage: "listen", name: STAGE_NAME.listen, lo: R.listenLevel, hi: R.listenTop + R.listenFlutter, period: P,
        text: `${R.wakeSec.toFixed(1)}초 만에 ${R.listenLevel.toFixed(2)}까지 깨어남 → ${P.toFixed(1)}초마다 작은 숨 ${R.listenFlutter.toFixed(2)}, ${R.listenRiseSec}초에 걸쳐 ${R.listenTop.toFixed(2)}까지 (+${h(R.listenLevel).toFixed(1)}~${h(R.listenTop + R.listenFlutter).toFixed(1)}mm)` },
      { stage: "live", name: STAGE_NAME.live, lo: 0, hi: live[0].depth, period: live[1].T,
        text: live.map((s) => `${s.hr} BPM ${s.T.toFixed(1)}초·0~${s.depth.toFixed(2)}`).join(" · ") + ` · 첫 숨 +${R.greetBoost.toFixed(2)}` },
      { stage: "bye", name: STAGE_NAME.bye, lo: 0, hi: null, period: R.byeSec,
        text: `0.6에서 ${R.byeSec.toFixed(1)}초 동안 길게 내쉼 → ${R.byeRestSec.toFixed(1)}초 쉼 → 잠든 숨` },
    ];
  }

  // ───────────────────────────── ① 심박 다듬기 ─────────────────────────────
  function isListenState(r) {
    return !!LISTEN_STATES[r.state] || (r.state === "irregular" && (r.conf || 0) >= NOPULSE_CONFIDENCE);
  }
  // 손가락이 확실히 있다는 증거: BPM, 반복성 0.4 이상, 또는 신호 크기 기준 이상
  function hasFinger(r, R) {
    return r.state === "ok" || (r.state === "irregular" && (r.conf || 0) >= NOPULSE_CONFIDENCE) ||
      (r.strength != null && r.strength >= R.wakeStrength);
  }

  class HeartFilter {
    constructor(R) { this.R = R; this.reset(); }
    reset() {
      this.win = []; this.hr = null; this.raw = null; this.lastOk = -1e9; this.lastT = null;
      this.hist = []; this.mode = "idle"; this.state = "nodata"; this.since = 0; this.idleSince = null;
      this.endedAt = -1e9; this.needFinger = false; this.br = null;
    }
    _forget() { this.win = []; this.hr = null; this.raw = null; this.hist = []; this.br = null; }
    // 대기에서 깨어날 수 있는 판정인지
    _canWake(r) {
      if (!isListenState(r)) return false;
      if (r.state === "moving" && r.strength != null && r.strength < this.R.wakeStrength) return false;   // 손가락 없는 약한 출렁임
      if (this.needFinger && !hasFinger(r, this.R)) return false;                                        // 끝난 직후: 증거가 있어야
      return true;
    }
    push(r) {
      const R = this.R;
      if (r.state === "ok" && r.bpm) {
        this.win.push(r.bpm);
        while (this.win.length > Math.max(1, Math.round(R.medianN))) this.win.shift();
        const med = median(this.win);
        if (this.hr == null) this.hr = med;
        else {
          const dt = clamp(r.t - (this.lastT == null ? r.t : this.lastT), 0, 2);
          this.hr += (med - this.hr) * (1 - Math.exp(-dt / Math.max(0.05, R.smoothSec)));
        }
        this.lastOk = r.t;
        this.raw = r.bpm;
      }
      this.lastT = r.t;
      const idleish = !!IDLE_STATES[r.state];
      if (idleish) { if (this.idleSince == null) this.idleSince = r.t; } else this.idleSince = null;
      const quietFor = idleish ? r.t - this.idleSince : 0;
      if (this.needFinger && (EMPTY_STATES[r.state] || r.t - this.endedAt >= R.rewakeSec)) this.needFinger = false;
      let mode;
      if (r.state === "ok") mode = "live";
      else if (this.hr != null) {
        if (idleish && quietFor >= R.removeSec - 1e-9) { this._forget(); mode = "idle"; }       // 손을 뗌: 유지 없이 바로 끝
        else if (r.t - this.lastOk <= R.holdSec) mode = "hold";                                 // 잠깐 끊김: 마지막 심박으로
        else { this._forget(); mode = idleish ? "idle" : "listen"; }                            // 손가락은 있는데 맥을 놓침
      } else if (this.mode === "listen") {
        // 맥을 찾는 동안 반복성이 0.4 언저리를 오르내리거나 잠깐 포화돼도 흔들리지 않게
        mode = idleish && quietFor >= R.listenDropSec - 1e-9 ? "idle" : "listen";
      } else mode = this._canWake(r) ? "listen" : "idle";
      if (mode === "idle" && this.mode !== "idle") { this.endedAt = r.t; this.needFinger = true; }
      if (mode !== this.mode) this.since = r.t;
      this.mode = mode;
      this.state = r.state;
      if (this.hr != null) {
        this.hist.push([r.t, this.hr]);
        while (this.hist.length && r.t - this.hist[0][0] > R.reliefWindow) this.hist.shift();
      }
      // 숨 읽기 (A1): 서버가 맥파에서 읽은 숨 빠르기 — 가장 최근 판정의 값만 (못 읽으면 서버가 비워 보냄), 심박이 있을 때만
      this.br = this.hr != null && typeof r.breath === "number" && r.breath > 0 ? r.breath : null;
      return this.view();
    }
    // 엔진에 넘기는 값: 모드, 다듬은 심박, 최근 reliefWindow초 안의 최고 심박, 읽은 숨 빠르기
    view() {
      let peak = null;
      for (const h of this.hist) peak = peak == null ? h[1] : Math.max(peak, h[1]);
      return { mode: this.mode, hr: this.hr, raw: this.raw, hrPeak: peak, state: this.state, br: this.br == null ? null : this.br };
    }
  }

  // ───────────────────────────── ③④⑤ 숨 엔진 ─────────────────────────────
  class BreathEngine {
    constructor(R, kin, seed) {
      this.R = R; this.kin = kin; this.seed = seed == null ? 7 : seed;
      this.reset(0);
    }
    reset(t) {
      this.rng = new Rand(this.seed);
      this.phase = "rest"; this.t0 = t || 0; this.e = 0;
      this.b = this._idleBreath(0, false); this.b.trest = 1.0;
      this.count = 0; this.toSigh = this.rng.int(4, 8);
      this.lastRelief = -1e9; this.connected = false;
      this.stage = "idle";           // 엔진이 따르는 상태: idle · listen · live
      this.ramp = null; this.rampDur = 1;
      this.turnAt = null;            // 맥을 잡았을 때: 작은 숨이 멈추는(속도 0) 다음 시각 → 거기서 첫 숨
      this.log = [];
      // 3판: 불 세기 배율 light(0 꺼짐 ~ 1 켜짐), 켜지기 시작한 시각·그때 세기, 내쉬며 꺼지기 시작한 때 세기
      this.liveT0 = null; this.lightFrom = 0; this.byeLight = 0; this.wakeThen = null;
      this.light = this.R.offUntilLive ? 0 : 1;
      if (this.R.offUntilLive) this._enterOff(this.t0);
    }
    // 3판: 꺼짐 (부피 0에 멈춤, 불 꺼짐) — 맥을 잡을 때까지
    _enterOff(t) {
      this.phase = "off"; this.t0 = t; this.turnAt = null; this.wakeThen = null;
      this.b = { kind: "off", hr: null, a: 0, e0: 0, eEnd: 0, top: 0, tin: 0, thold: 0, tex: 0, trest: 0, vT: 1, vD: 1, T: 0,
                 peakServo: 0, peakLift: 0, limited: false };
    }
    // 3판: 내쉬며 꺼지던 중에 다시 맥을 잡음 → 지금 움직임을 0.35초에 멈춘 뒤 그 자리에서 첫 숨
    _startStop(t) {
      const s = this._stopPoint(t);
      this.ramp = Object.assign(s, { to: s.e1, D: 1e-3, shape: "in" });
      this.rampDur = s.tau + 1e-3;
      this.phase = "wake"; this.t0 = t; this.turnAt = null; this.wakeThen = "greet";
    }
    // 불 세기 배율 (3판). 측정 중: lightOnSec에 걸쳐 켜짐 · 내쉬며 꺼지는 중: 부피를 따라 어두워짐 · 그 밖: 꺼짐
    lightAt(t) {
      const R = this.R;
      if (!R.offUntilLive) return 1;
      if (this.stage === "live" && this.liveT0 != null) {
        const u = clamp((t - this.liveT0) / Math.max(0.05, R.lightOnSec), 0, 1);
        return this.lightFrom + (1 - this.lightFrom) * inShape(u);
      }
      if (this.phase === "bye" && this.ramp) return this.byeLight * clamp(this._value(t) / Math.max(this.ramp.e1, 0.02), 0, 1);
      return 0;
    }

    _idleBreath(e0, vary) {
      const p = idleParams(this.R);
      const vT = vary ? 1 + this.R.varPeriod * this.rng.g() : 1;
      const vD = vary ? 1 + this.R.varDepth * this.rng.g() : 1;
      return { kind: "idle", hr: null, a: 0, e0, eEnd: 0, top: clamp(p.depth * vD, 0.05, 0.98),
               tin: p.inhale * vT, thold: p.hold * vT, tex: p.exhale * vT, trest: p.rest * vT, vT, vD, T: p.T * vT };
    }

    // 쉼 길이: 쉬는 동안에도 지금 심박으로 다시 계산 (빨라지면 바로 다음 숨)
    _restNeed(inp) {
      const b = this.b, R = this.R;
      const live = (inp.mode === "live" || inp.mode === "hold") && inp.hr;
      if (b.kind === "bye") return live ? Math.min(b.trest, 0.3) : b.trest;   // (드묾) 돌아가다 바로 연결되면 곧 인사
      if (b.kind === "sigh" || b.kind === "relief") return b.trest;
      if (live) return Math.max(0.25, mapHeart(inp.hr, R, inp.br).rest * b.vT);
      if (inp.mode === "idle") return Math.max(0.25, idleParams(R).rest * b.vT);
      return b.trest;
    }

    // 단계가 바뀔 때: 지금 움직이던 속도를 0.35초 동안 줄여 멈추는 자리 (속도가 끊기지 않음)
    _stopPoint(t) {
      const e0 = this._value(t), v0 = this._slope(t);
      const tau = Math.abs(v0) > 1e-3 ? 0.35 : 0;
      return { e0, v0, tau, e1: clamp(e0 + (v0 * tau) / 2, 0, 1) };
    }
    _logBreath(t) {
      const b = this.b;
      b.start = t;
      b.n = ++this.count;
      this.log.push({ t, kind: b.kind, hr: b.hr, T: b.T, top: b.top, tin: b.tin, tex: b.tex, peakServo: b.peakServo });
      if (this.log.length > 400) this.log.shift();
    }
    // 측정 시작: 멈춘 자리에서 listenLevel까지 반코사인으로 들이쉼(깨어남) → 귀 기울이는 작은 숨
    _startWake(t) {
      const R = this.R, s = this._stopPoint(t);
      const pk = segPeak(this.kin, s.e1, R.listenLevel, 1, "in");          // 1초 반코사인일 때 서보 최고 속도
      const D = Math.max(0.3, R.wakeSec, pk.servo / (0.8 * R.servoLimit));
      this.ramp = Object.assign(s, { to: R.listenLevel, D, shape: "in" });
      this.rampDur = s.tau + D;
      this.phase = "wake"; this.t0 = t; this.turnAt = null;
      const P = Math.max(0.4, R.listenFlutterSec);
      const fl = segPeak(this.kin, R.listenTop, R.listenTop + R.listenFlutter, P / 2, "in");
      this.b = { kind: "listen", hr: null, a: 0, e0: s.e1, eEnd: R.listenLevel, top: R.listenTop + R.listenFlutter,
                 tin: P / 2, thold: 0, tex: P / 2, trest: 0, vT: 1, vD: 1, T: P,
                 peakServo: Math.max(pk.servo * 1 / D, fl.servo), peakLift: Math.max(pk.lift / D, fl.lift), limited: false };
      this._logBreath(t);
    }
    // 돌아감: 멈춘 자리에서 0까지 날숨 모양(앞이 빠르고 꼬리가 긺)으로 길게 → byeRestSec 쉼
    _startBye(t) {
      const R = this.R, s = this._stopPoint(t);
      let D = Math.max(2.0, R.byeSec * Math.min(1.5, s.e1 / 0.6));
      let pk = segPeak(this.kin, s.e1, 0, D, "ex");
      if (pk.servo > R.servoLimit) { D *= pk.servo / R.servoLimit; pk = segPeak(this.kin, s.e1, 0, D, "ex"); }
      this.ramp = Object.assign(s, { to: 0, D, shape: "ex" });
      this.rampDur = s.tau + D;
      this.phase = "bye"; this.t0 = t; this.turnAt = null;
      this.b = { kind: "bye", hr: null, a: 0, e0: s.e1, eEnd: 0, top: s.e1, tin: 0, thold: 0, tex: D, trest: R.byeRestSec,
                 vT: 1, vD: 1, T: s.tau + D + R.byeRestSec, peakServo: pk.servo, peakLift: pk.lift, limited: false };
      this._logBreath(t);
    }
    _rampValue(el) {
      const r = this.ramp;
      if (el < r.tau) return r.e0 + r.v0 * el - (r.v0 * el * el) / (2 * r.tau);
      const u = clamp((el - r.tau) / r.D, 0, 1);
      return r.shape === "ex" ? r.to + (r.e1 - r.to) * exShape(u) : r.e1 + (r.to - r.e1) * inShape(u);
    }
    _rampSlope(el) {
      const r = this.ramp;
      if (el < r.tau) return r.v0 * (1 - el / r.tau);
      const u = clamp((el - r.tau) / r.D, 0, 1);
      return r.shape === "ex" ? ((r.e1 - r.to) * exSlope(u)) / r.D : ((r.to - r.e1) * inSlope(u)) / r.D;
    }
    // 지금 움직이는 빠르기 de/dt
    _slope(t) {
      const b = this.b, el = t - this.t0;
      if (this.phase === "inhale") return ((b.top - b.e0) * inSlope(clamp(el / b.tin, 0, 1))) / b.tin;
      if (this.phase === "exhale") return ((b.top - b.eEnd) * exSlope(clamp(el / b.tex, 0, 1))) / b.tex;
      if (this.phase === "wake" || this.phase === "bye") return this._rampSlope(el);
      if (this.phase === "listen") return listenSlope(el, this.R);
      return 0;
    }

    _startBreath(t, inp) {
      const R = this.R, kin = this.kin;
      const live = (inp.mode === "live" || inp.mode === "hold") && inp.hr;
      const e0 = this._value(t);
      const first = live && !this.connected;
      let b;
      let kind = live ? "live" : "idle";
      // 한숨 고르기
      let sigh = null;
      if (live && R.reliefOn && inp.hrPeak != null && inp.hrPeak - inp.hr >= R.reliefDrop && t - this.lastRelief >= R.reliefCooldown) {
        sigh = "relief"; this.lastRelief = t;
        this.toSigh = this.rng.int(R.sighMin, R.sighMax);   // 한숨이 몰리지 않게 보통 한숨 세기를 다시 시작
      } else if (R.sighOn && !first) {
        this.toSigh -= 1;
        if (this.toSigh <= 0) {
          const a = live ? arousal(inp.hr, R) : 0;
          if (a <= R.sighCalmBelow) { sigh = "sigh"; this.toSigh = this.rng.int(R.sighMin, R.sighMax); }
          else this.toSigh = this.rng.int(2, 4);      // 흥분한 동안은 미룸
        }
      }
      if (sigh) {
        b = { kind: sigh, hr: live ? inp.hr : null, a: live ? arousal(inp.hr, R) : 0, e0, eEnd: 0,
              top: live ? R.sighDepth : Math.min(R.sighDepth, R.sleepSighDepth),   // 대기 중 한숨은 얕게 (측정 중과 갈리게)
              tin: R.sighInhale, thold: R.sighHold, tex: R.sighExhale, trest: R.sighRest, vT: 1, vD: 1 };
      } else if (live) {
        const p = mapHeart(inp.hr, R, inp.br);
        const vT = 1 + R.varPeriod * this.rng.g(), vD = 1 + R.varDepth * this.rng.g();
        b = { kind, hr: inp.hr, a: p.a, e0, eEnd: 0, top: clamp(p.depth * vD, 0.05, 0.98),
              tin: p.inhale * vT, thold: p.hold * vT, tex: p.exhale * vT, trest: p.rest * vT, vT, vD,
              follow: p.follow, br: p.br };
        if (first) {
          // 맥을 잡은 순간: 귀 기울이던 자리보다 확실히 크게 들이쉬는 첫 숨
          b.kind = "greet"; b.top = Math.min(0.98, Math.max(b.top + R.greetBoost, e0 + 0.15)); b.tin *= 1.2;
          this.toSigh = this.rng.int(R.sighMin, R.sighMax);   // 인사 바로 뒤에 한숨이 오지 않게
        }
      } else {
        b = this._idleBreath(e0, true);
      }
      b.top = Math.max(b.top, e0 + 0.05);
      // ⑤ 서보 속도 한계
      b.limited = false;
      let pin = segPeak(kin, b.e0, b.top, b.tin, "in");
      if (pin.servo > R.servoLimit) { const k = pin.servo / R.servoLimit; b.trest = Math.max(0.2, b.trest - b.tin * (k - 1)); b.tin *= k; b.limited = true; pin = segPeak(kin, b.e0, b.top, b.tin, "in"); }
      let pex = segPeak(kin, b.top, b.eEnd, b.tex, "ex");
      if (pex.servo > R.servoLimit) { const k = pex.servo / R.servoLimit; b.trest = Math.max(0.2, b.trest - b.tex * (k - 1)); b.tex *= k; b.limited = true; pex = segPeak(kin, b.top, b.eEnd, b.tex, "ex"); }
      b.peakServo = Math.max(pin.servo, pex.servo);
      b.peakLift = Math.max(pin.lift, pex.lift);
      b.T = b.tin + b.thold + b.tex + b.trest;
      this.b = b;
      this.phase = "inhale"; this.t0 = t;
      if (live) this.connected = true;
      this._logBreath(t);
    }

    _value(t) {
      const b = this.b, el = t - this.t0;
      switch (this.phase) {
        case "inhale": return b.e0 + (b.top - b.e0) * inShape(clamp(el / b.tin, 0, 1));
        case "hold": return b.top;
        case "exhale": return b.eEnd + (b.top - b.eEnd) * exShape(clamp(el / b.tex, 0, 1));
        case "rest": return b.eEnd;
        case "wake": case "bye": return this._rampValue(el);
        case "listen": return listenValue(el, this.R);
        case "off": return 0;
      }
      return 0;
    }

    // t: 초 (계속 늘어나는 시각), inp: HeartFilter.view()
    step(t, inp) {
      const R = this.R;
      const live = (inp.mode === "live" || inp.mode === "hold") && !!inp.hr;
      const stage = live ? "live" : inp.mode === "listen" ? "listen" : "idle";
      const off3 = !!R.offUntilLive;
      if (stage !== this.stage) {
        if (off3) {
          // 3판: 대기·측정 시작은 꺼짐. 측정 중이 되면 불을 켜며 바로 첫 숨, 측정 중에서 벗어나면 내쉬며 꺼짐
          if (stage === "live") {
            this.lightFrom = this.lightAt(t); this.liveT0 = t;
            if (this.phase === "bye" || this.phase === "wake") this._startStop(t);   // 내쉬던 중: 멈춘 뒤 첫 숨
            else { this.connected = false; this._startBreath(t, inp); }            // 꺼짐·쉼: 바로 첫 숨
          } else if (this.stage === "live" || stage === "idle") {
            // 손을 뗌·맥을 놓침 → 길게 내쉬며 꺼짐. 꺼진 채 손을 떼도(측정 시작 → 대기) 잠깐 '돌아감'을 거침 →
            // PC1 측정 화면이 '맥박을 찾지 못했어요 · 다시 올리면 처음부터'를 보임 (움직임·불은 0 그대로)
            this.byeLight = this.lightAt(t);
            this._startBye(t);
          }                                                       // 대기 → 측정 시작: 꺼진 채 그대로
        } else if (stage === "listen") this._startWake(t);      // 손가락이 닿음 · 맥을 놓침 → 깨어나 귀 기울임
        else if (stage === "idle") this._startBye(t);           // 손을 뗌 → 길게 내쉬며 잦아듦
        else if (this.phase === "bye") this._startWake(t);       // (드묾) 잦아들다 바로 연결 → 멈추고 들이쉰 뒤 인사
        if (stage !== "live") { this.connected = false; this.liveT0 = null; }   // 다시 맥을 잡으면 다시 인사
        if (stage !== "live" && this.wakeThen) this.wakeThen = null;
        this.stage = stage;
      }
      for (let guard = 0; guard < 12; guard++) {
        const el = t - this.t0, b = this.b;
        if (this.phase === "off" && !off3) { this._startBreath(t, inp); continue; }   // 규칙을 2판으로 바꿈 → 바로 숨
        if (this.phase === "inhale" && el >= b.tin) { this.phase = "hold"; this.t0 += b.tin; continue; }
        if (this.phase === "hold" && el >= b.thold) { this.phase = "exhale"; this.t0 += b.thold; continue; }
        if (this.phase === "exhale" && el >= b.tex) { this.phase = "rest"; this.t0 += b.tex; continue; }
        if (this.phase === "rest") {
          const need = this._restNeed(inp);
          if (el >= need) {
            if (off3 && !live) { this._enterOff(this.t0 + need); continue; }   // 3판: 다 내쉬고 쉰 뒤 꺼짐
            this._startBreath(this.t0 + need, inp); continue;
          }
        }
        if (this.phase === "wake" && el >= this.rampDur && this.wakeThen === "greet") {   // 3판: 멈춘 자리에서 첫 숨
          const t1 = this.t0 + this.rampDur;
          this.wakeThen = null;
          if (live) { this.connected = false; this._startBreath(t1, inp); } else this._enterOff(t1);
          continue;
        }
        if (this.phase === "wake" && el >= this.rampDur) { this.phase = "listen"; this.t0 += this.rampDur; this.turnAt = null; continue; }
        if (this.phase === "bye" && el >= this.rampDur) { this.phase = "rest"; this.t0 += this.rampDur; continue; }
        if (this.phase === "listen" && live) {
          // 맥을 잡음: 작은 숨이 멈추는 다음 자리(위나 아래 끝, 속도 0)에서 첫 숨 — 많아야 작은 숨 반 번 기다림
          const half = Math.max(0.4, R.listenFlutterSec) / 2;
          if (this.turnAt == null) this.turnAt = this.t0 + Math.ceil(el / half - 1e-9) * half;
          if (t >= this.turnAt) { this._startBreath(this.turnAt, inp); this.turnAt = null; continue; }
        }
        break;
      }
      this.e = clamp(this._value(t), 0, 1);
      this.light = this.lightAt(t);
      return this.e;
    }

    // 상태를 바꾸지 않고 시각 t의 값만 (그리기용: 마지막 계산 뒤 조금 지난 시각)
    peek(t) { return clamp(this._value(t), 0, 1); }
    peekLight(t) { return this.lightAt(t); }

    // 전시 네 단계: 대기 · 측정 시작 · 측정 중 · 대기로 돌아가는 중(돌아가는 날숨과 그 뒤 쉼)
    stageNow() {
      if (this.stage !== "idle") return this.stage;
      return this.b && this.b.kind === "bye" && (this.phase === "bye" || this.phase === "rest") ? "bye" : "idle";
    }

    // 화면에 보일 이름들
    status() {
      const stage = this.stageNow();
      return { e: this.e, phase: this.phase, phaseName: PHASE_NAME[this.phase] || this.phase,
               kind: this.b.kind, kindName: KIND_NAME[this.b.kind] || this.b.kind, breath: this.b, count: this.count,
               stage, stageName: STAGE_NAME[stage], light: this.light, off: this.phase === "off" };
    }
  }

  // ───────────────────────────── 내보내기 ─────────────────────────────
  function toArduino(R) {
    const f = (x, d) => Number(x).toFixed(d === undefined ? 2 : d);
    return [
      `// 심박 → 숨 규칙 ${R.offUntilLive ? 3 : 2}판 (08_심박연동_숨모션규칙 화면에서 내보냄)`,
      "// 07 폴더 breathing_umbrella.ino의 makeBreath()에서 T_NORMAL·DEPTH_NORMAL 대신 breathFromHeart(hr)를 쓰면 됩니다.",
      "// 단계(대기·측정 시작·측정 중·돌아감)와 바뀔 때의 0.35초 감속은 web/rule.js의 HeartFilter·BreathEngine을 그대로 옮깁니다.",
      `const float HR_LOW = ${f(R.hrLow, 0)}, HR_HIGH = ${f(R.hrHigh, 0)};      // 각성도 a = 0 ~ 1 구간`,
      `const float BEATS_PER_BREATH = ${f(R.beatsPerBreath, 2)};             // 숨 한 번 = 박동 N번`,
      `const float T_MIN = ${f(R.periodMin)}, T_MAX = ${f(R.periodMax)};        // 주기 한계 (초)`,
      `const bool BREATH_FOLLOW = ${R.breathFollow ? "true" : "false"};   // 숨 따라가기(A1): 'R,<분당 숨>' 줄이 오면 주기 = 60/숨 (T_MIN ~ FOLLOW_T_MAX)`,
      `const float FOLLOW_T_MAX = ${f(R.followPeriodMax)};          // 숨 따라가기의 가장 긴 주기 (초)`,
      `const float DEPTH_CALM = ${f(R.depthCalm)}, DEPTH_EXCITED = ${f(R.depthExcited)};`,
      `const float F_IN_CALM = ${f(R.inhaleCalm)}, F_HOLD_CALM = ${f(R.holdCalm)}, F_EX_CALM = ${f(R.exhaleCalm)};`,
      `const float F_IN_EXC = ${f(R.inhaleExcited)}, F_HOLD_EXC = ${f(R.holdExcited)}, F_EX_EXC = ${f(R.exhaleExcited)};`,
      `const float VAR_T = ${f(R.varPeriod)}, VAR_D = ${f(R.varDepth)};`,
      `const float IDLE_T = ${f(R.idlePeriod)}, IDLE_DEPTH = ${f(R.idleDepth)}, SLEEP_SIGH_DEPTH = ${f(R.sleepSighDepth)};   // 대기`,
      `const float WAKE_SEC = ${f(R.wakeSec)}, LISTEN_LEVEL = ${f(R.listenLevel)}, LISTEN_TOP = ${f(R.listenTop)}, LISTEN_RISE_SEC = ${f(R.listenRiseSec, 1)};   // 측정 시작`,
      `const float LISTEN_FLUTTER = ${f(R.listenFlutter)}, LISTEN_FLUTTER_SEC = ${f(R.listenFlutterSec)}, LISTEN_DROP_SEC = ${f(R.listenDropSec, 1)};`,
      `const float GREET_BOOST = ${f(R.greetBoost)};                       // 측정 중 첫 숨`,
      `const float BYE_SEC = ${f(R.byeSec, 1)}, BYE_REST_SEC = ${f(R.byeRestSec, 1)};             // 돌아감 (부피 0.6에서)`,
      `const bool OFF_UNTIL_LIVE = ${R.offUntilLive ? "true" : "false"};   // 3판: 대기·측정 시작 동안 서보 멈춤(부피 0)·LED 끔 → 측정 중에 켬`,
      `const float LIGHT_ON_SEC = ${f(R.lightOnSec, 1)};               // 3판: 측정 중이 되어 LED가 다 켜지기까지 (내쉴 때는 부피를 따라 꺼짐)`,
      `const float HR_SMOOTH_SEC = ${f(R.smoothSec, 1)}, HR_HOLD_SEC = ${f(R.holdSec, 1)}, HR_REMOVE_SEC = ${f(R.removeSec, 1)}, REWAKE_SEC = ${f(R.rewakeSec, 1)};   // 심박 다듬기·유지·손 뗌`,
      `const float WAKE_STRENGTH = ${f(R.wakeStrength, 1)};   // moving으로 깨어날 신호 크기 (판정 줄에 신호 크기가 없으면 따지지 않음)`,
      `const float RELIEF_DROP = ${f(R.reliefDrop, 1)}, SERVO_LIMIT_DPS = ${f(R.servoLimit, 0)};`,
      "",
      "Breath breathFromHeart(float hr) {",
      "  float a = constrain((hr - HR_LOW) / (HR_HIGH - HR_LOW), 0.0, 1.0);",
      "  float T = constrain(60.0f * BEATS_PER_BREATH / max(hr, 20.0f), T_MIN, T_MAX) * (1 + VAR_T * gauss1());",
      "  float fin = F_IN_CALM + (F_IN_EXC - F_IN_CALM) * a;",
      "  float fhold = F_HOLD_CALM + (F_HOLD_EXC - F_HOLD_CALM) * a;",
      "  float fex = F_EX_CALM + (F_EX_EXC - F_EX_CALM) * a;",
      "  Breath b;",
      "  b.tin = T * fin; b.thold = T * fhold; b.tex = T * fex; b.trest = T * (1 - fin - fhold - fex);",
      "  b.depth = constrain((DEPTH_CALM + (DEPTH_EXCITED - DEPTH_CALM) * a) * (1 + VAR_D * gauss1()), 0.05, 0.98);",
      "  return b;",
      "}",
      "",
      "// 측정 시작(귀 기울임): 깨어난 뒤 el초의 부피 비율 — 천천히 부푸는 바탕 위에 작은 숨",
      "float listenValue(float el) {",
      "  float u = constrain(el / LISTEN_RISE_SEC, 0.0, 1.0);",
      "  float base = LISTEN_LEVEL + (LISTEN_TOP - LISTEN_LEVEL) * 0.5f * (1 - cos(PI * u));",
      "  return base + LISTEN_FLUTTER * 0.5f * (1 - cos(2 * PI * el / LISTEN_FLUTTER_SEC));",
      "}",
    ].join("\n");
  }

  function sanitize(r) {
    const R = Object.assign({}, DEFAULT_RULE);
    if (r && typeof r === "object") {
      const old = !(r.version >= 2);
      for (const k of Object.keys(DEFAULT_RULE)) {
        if (k === "version") continue;
        if (old && k in V1_REPLACE && (V1_REPLACE[k] === null || r[k] === V1_REPLACE[k])) continue;
        if (k in r && typeof r[k] === typeof DEFAULT_RULE[k]) R[k] = r[k];
      }
    }
    R.version = DEFAULT_RULE.version;
    if (R.hrHigh <= R.hrLow + 5) R.hrHigh = R.hrLow + 5;
    if (R.periodMax < R.periodMin) R.periodMax = R.periodMin;
    if (R.followPeriodMax < R.periodMin) R.followPeriodMax = R.periodMin;
    if (R.listenTop < R.listenLevel) R.listenTop = R.listenLevel;
    if (R.listenTop + R.listenFlutter > 0.98) R.listenFlutter = Math.max(0, 0.98 - R.listenTop);
    return R;
  }

  root.HeartRule = {
    DEFAULT_RULE, PHASE_NAME, KIND_NAME, MODE_NAME, STAGE_NAME,
    defaultRule: () => Object.assign({}, DEFAULT_RULE), sanitize,
    Kin, Rand, HeartFilter, BreathEngine,
    mapHeart, breathPeriod, idleParams, arousal, breathSummary, ruleTable, stageTable, segPeak, isListenState, hasFinger,
    listenValue, toArduino,
    shapes: { inShape, exShape },
  };
})(typeof window !== "undefined" ? window : globalThis);
