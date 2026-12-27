import { useCallback, useEffect, useRef, useState } from "react";
import { Fighter, type FighterState } from "./Fighter";
import { GroundShadow } from "./juice";
import type { CharacterId } from "./spriteConfig";
import { generateFlagQuestion, flagSrc } from "./flags";
import { clampGrade, generateGradeQuestion, GRADES, type Grade } from "./grades";

export type OnlineSubject = "math" | "flags";

/**
 * OnlineBattle (Dec 15 2026) — quick 1v1 online race for Dad (hotel,
 * smartphone host) vs Alan (home). Two browsers connect directly over
 * WebRTC (PeerJS public broker only introduces them; no game server,
 * no accounts). Host is authoritative: it generates each player's own
 * question (handicap levels differ), judges answers, broadcasts a full
 * state snapshot after every change. Guest only renders + sends taps.
 *
 * Race rules: one round = both see their own question with 4 choices.
 * First correct answer strikes. Wrong answer locks that player 2s.
 * 20s round timer, then a fresh question. Streak of 3 = heavy strike.
 * Bot mode (?bot or the lobby button) lets one screen test the whole
 * loop and gives Alan a solo opponent.
 */

type Phase = "lobby" | "waiting" | "countdown" | "question" | "strike" | "ko";
type Role = "none" | "host" | "guest" | "bot";

interface Question {
  id: number;
  text: string;
  answer: number | string;
  choices: (number | string)[];
  /** Flags mode: ISO code of the shown flag. */
  flagIso?: string;
}

interface PlayerSnap {
  name: string;
  character: CharacterId;
  hp: number;
  streak: number;
  /** ms of answer-lock remaining at snapshot send time */
  lockMs: number;
  question: Question | null;
}

interface Snapshot {
  phase: Phase;
  round: number;
  players: [PlayerSnap, PlayerSnap];
  /** who is striking during phase=strike / winner during ko */
  actor: number | null;
  heavy: boolean;
  message: string;
  /** ms left in the round at send time */
  roundMs: number;
  /** host answer delay handicap, ms from round start */
  hostDelayMs: number;
  sentAt: number;
  wins: [number, number];
  guestReady: boolean;
  count: number | null;
  /** Subject + each player's own grade (Dec 24 2026: Flags online +
   * per-player difficulty; shown on both screens, no silent handicap). */
  subject: OnlineSubject;
  grades: [Grade, Grade];
}

const MAX_HP = 100;
const ROUND_MS = 20_000;
const LOCK_MS = 2_000;
const STRIKE_MS = 2_400;
const CHARACTERS: { id: CharacterId; label: string }[] = [
  { id: "alan", label: "Alan" },
  { id: "bayan", label: "Bayan" },
  { id: "kai", label: "Kai 🐉" },
  { id: "rex", label: "Rex 🦖" },
  { id: "zara", label: "Zara ⚡" },
  { id: "yuki", label: "Yuki ❄️" },
  { id: "bolt", label: "Bolt 🤖" },
  { id: "nolan", label: "Nolan 🎯" },
  { id: "mateo", label: "Mateo" },
  { id: "kash", label: "Kash" },
  { id: "luca", label: "Luca" },
];

/** Dev hook: ?peerlocal=1 points PeerJS at a local PeerServer (port 9000)
 * so host+guest can be tested without the public broker. Production
 * always uses the public PeerJS cloud. */
function mqttUrl(): string {
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("mqttlocal")) {
    return "ws://localhost:8883/mqtt";
  }
  return "wss://broker.emqx.io:8084/mqtt";
}

function peerOptions(): Record<string, unknown> | undefined {
  if (typeof window === "undefined") return undefined;
  const q = new URLSearchParams(window.location.search);
  if (q.has("peerlocal")) return { host: "localhost", port: 9000, path: "/peerjs" };
  return undefined;
}

const rnd = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

/** Difficulty ladder. L1-2 = Alan (grade 2), L3+ = Dad handicap. */
export function makeQuestion(level: number, id: number): Question {
  let text = "";
  let answer = 0;
  const kind = rnd(0, 2);
  if (level <= 1) {
    // within 20, no negatives
    if (kind === 0) { const a = rnd(2, 12), b = rnd(2, 20 - a); text = `${a} + ${b}`; answer = a + b; }
    else if (kind === 1) { const a = rnd(5, 20), b = rnd(1, a - 1); text = `${a} − ${b}`; answer = a - b; }
    else { const a = rnd(2, 5), b = rnd(2, 5); text = `${a} × ${b}`; answer = a * b; }
  } else if (level === 2) {
    if (kind === 0) { const a = rnd(15, 80), b = rnd(9, 99 - a); text = `${a} + ${b}`; answer = a + b; }
    else if (kind === 1) { const a = rnd(25, 99), b = rnd(9, a - 5); text = `${a} − ${b}`; answer = a - b; }
    else { const a = rnd(2, 9), b = rnd(2, 5); text = `${a} × ${b}`; answer = a * b; }
  } else if (level === 3) {
    if (kind === 0) { const a = rnd(6, 9), b = rnd(6, 9); text = `${a} × ${b}`; answer = a * b; }
    else if (kind === 1) { const b = rnd(3, 9), q = rnd(3, 12); text = `${b * q} ÷ ${b}`; answer = q; }
    else { const a = rnd(120, 480), b = rnd(60, a - 20); text = `${a} − ${b}`; answer = a - b; } // b < a: answer never negative (audit bug, Dec 20 2026)
  } else if (level === 4) {
    if (kind === 0) { const a = rnd(13, 49), b = rnd(3, 9); text = `${a} × ${b}`; answer = a * b; }
    else if (kind === 1) { const a = rnd(240, 890), b = rnd(150, 780); text = `${a} + ${b}`; answer = a + b; }
    else { const b = rnd(4, 12), q = rnd(6, 19); text = `${b * q} ÷ ${b}`; answer = q; }
  } else {
    if (kind === 0) { const a = rnd(14, 39), b = rnd(12, 29); text = `${a} × ${b}`; answer = a * b; }
    else if (kind === 1) { const a = rnd(15, 60); text = `${a}²`; answer = a * a; }
    else { const p = pick([10, 20, 25, 50, 75]), base = rnd(4, 40) * 20; text = `${p}% of ${base}`; answer = (base * p) / 100; }
  }
  const choices = new Set<number>([answer]);
  const spread = Math.max(3, Math.round(Math.abs(answer) * 0.15));
  while (choices.size < 4) {
    const delta = rnd(1, spread) * (Math.random() < 0.5 ? -1 : 1);
    const c = answer + delta;
    if (c !== answer && c >= 0) choices.add(c);
  }
  return { id, text, answer, choices: [...choices].sort(() => Math.random() - 0.5) };
}

/** One online question for a player's OWN grade + chosen subject.
 * Math uses the same grade generator as single player; Flags uses
 * the grade flag pool. Exported for tests. */
export function makeOnlineQuestion(subject: OnlineSubject, grade: Grade, id: number): Question {
  if (subject === "flags") {
    const f = generateFlagQuestion(grade);
    return { id, text: f.prompt, answer: f.correctText, choices: f.optionsText, flagIso: f.flagIso };
  }
  const q = generateGradeQuestion(grade);
  const text = q.prompt ?? `${q.a} ${q.operator} ${q.b}`;
  const answer = q.correctAnswer;
  const choices = new Set<number>([answer]);
  const spread = Math.max(3, Math.round(Math.abs(answer) * 0.15));
  let guard = 0;
  while (choices.size < 4 && guard++ < 200) {
    const delta = rnd(1, spread) * (Math.random() < 0.5 ? -1 : 1);
    const c = Math.round((answer + delta) * 100) / 100;
    if (c !== answer && (c >= 0 || answer < 0)) choices.add(c);
  }
  let d = 1;
  while (choices.size < 4) choices.add(answer + d++);
  return { id, text, answer, choices: [...choices].sort(() => Math.random() - 0.5) };
}

interface HostGame {
  phase: Phase;
  round: number;
  players: [PlayerSnap, PlayerSnap];
  actor: number | null;
  heavy: boolean;
  message: string;
  roundEndsAt: number;
  lockUntil: [number, number];
  levels: [Grade, Grade];
  subject: OnlineSubject;
  hostDelayMs: number;
  damage: [number, number];
  wins: [number, number];
  guestReady: boolean;
  count: number | null;
}

export function OnlineBattle() {
  const [role, setRole] = useState<Role>("none");
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [code, setCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [status, setStatus] = useState("");
  const [myName, setMyName] = useState("");
  const [myChar, setMyChar] = useState<CharacterId>("rex");
  // Subject + own grade come from the home screen (URL params, then
  // localStorage). Each player answers at their OWN grade — no
  // role-based Dad/Alan handicap (Dec 24 2026 catch).
  const [subject, setSubject] = useState<OnlineSubject>("math"); // set from URL/localStorage on mount
  const [myGrade, setMyGrade] = useState<Grade>(2); // set from URL/localStorage on mount
  const [hostDelay, setHostDelay] = useState(0); // seconds, explicit host handicap only
  const [now, setNow] = useState(Date.now());
  const [localLockUntil, setLocalLockUntil] = useState(0);
  const [wrongPick, setWrongPick] = useState<number | string | null>(null);
  const [guestJoined, setGuestJoined] = useState(false);

  const peerRef = useRef<unknown>(null);
  const mqttRef = useRef<{ publish: (topic: string, msg: string, opts?: object) => void; end: () => void } | null>(null);
  const codeRef = useRef("");
  const connRef = useRef<{ send: (d: unknown) => void; open?: boolean } | null>(null);
  const gameRef = useRef<HostGame | null>(null);
  const timersRef = useRef<number[]>([]);
  const roleRef = useRef<Role>("none");
  roleRef.current = role;
  const snapRef = useRef<Snapshot | null>(null);
  snapRef.current = snap;

  const me = role === "guest" ? 1 : 0;

  useEffect(() => { setWrongPick(null); }, [snap?.round]);
  // SSR renders defaults; re-read subject/grade after mount so the
  // lobby toggle matches the actual state (hydration mismatch guard).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const subj = q.get("subject");
    if (subj === "flags" || subj === "math") setSubject(subj);
    else if (window.localStorage.getItem("mfd-subject") === "flags") setSubject("flags");
    const g = Number(q.get("grade")) || Number(window.localStorage.getItem("mfd-grade"));
    if (g >= 1 && g <= 8) setMyGrade(clampGrade(g));
  }, []);

  // ticking clock for timers/locks
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(t);
  }, []);

  // prefill join code from ?room=1234 share links
  useEffect(() => {
    const room = new URLSearchParams(window.location.search).get("room");
    if (room && /^\d{4}$/.test(room)) {
      setJoinCode(room);
      setMyName("Alan");
      setMyChar("alan");
    }
  }, []);

  const later = useCallback((ms: number, fn: () => void) => {
    const t = window.setTimeout(fn, ms);
    timersRef.current.push(t);
  }, []);

  /** Host: build snapshot, render locally, push to guest. */
  const broadcast = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const t = Date.now();
    const s: Snapshot = {
      phase: g.phase,
      round: g.round,
      players: g.players.map((p, i) => ({ ...p, lockMs: Math.max(0, g.lockUntil[i] - t) })) as [PlayerSnap, PlayerSnap],
      actor: g.actor,
      heavy: g.heavy,
      message: g.message,
      roundMs: Math.max(0, g.roundEndsAt - t),
      hostDelayMs: g.hostDelayMs,
      sentAt: t,
      wins: g.wins,
      guestReady: g.guestReady,
      count: g.count,
      subject: g.subject,
      grades: g.levels,
    };
    setSnap(s);
    try { connRef.current?.send({ t: "state", snap: s }); } catch { /* guest gone */ }
    try { mqttRef.current?.publish(`mfd-dojo/${codeRef.current}/to-guest`, JSON.stringify({ t: "state", snap: s }), { retain: true }); } catch { /* no mqtt */ }
  }, []);

  const startRound = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    g.round += 1;
    g.phase = "question";
    g.actor = null;
    g.heavy = false;
    g.message = "";
    g.lockUntil = [0, 0];
    g.roundEndsAt = Date.now() + ROUND_MS;
    g.players[0].question = makeOnlineQuestion(g.subject, g.levels[0], g.round * 2);
    g.players[1].question = makeOnlineQuestion(g.subject, g.levels[1], g.round * 2 + 1);
    broadcast();
    const roundAtStart = g.round;
    later(ROUND_MS, () => {
      const gg = gameRef.current;
      if (!gg || gg.phase !== "question" || gg.round !== roundAtStart) return;
      gg.message = "Time! New question ⏰";
      gg.phase = "strike";
      gg.actor = null;
      broadcast();
      later(1200, startRound);
    });
    // bot opponent answers after a human-ish delay
    if (roleRef.current === "bot") {
      const q = g.players[1].question;
      later(rnd(3500, 9000), () => {
        const gg = gameRef.current;
        if (!gg || gg.phase !== "question" || gg.round !== roundAtStart || !q) return;
        const correct = Math.random() < 0.75;
        handleAnswerRef.current(1, q.id, correct ? q.answer : pick(q.choices.filter((c) => c !== q.answer)));
      });
    }
  }, [broadcast, later]);

  const handleAnswer = useCallback((player: number, qid: number, value: number | string) => {
    const g = gameRef.current;
    if (!g || g.phase !== "question") return;
    const p = g.players[player];
    if (!p.question || p.question.id !== qid) return;
    if (Date.now() < g.lockUntil[player]) return;
    if (value !== p.question.answer) {
      p.streak = 0;
      g.lockUntil[player] = Date.now() + LOCK_MS;
      g.message = `${p.name} missed! Locked 2s 🧊`;
      broadcast();
      later(LOCK_MS + 50, broadcast);
      return;
    }
    // correct — strike!
    p.streak += 1;
    const heavy = p.streak >= 3;
    if (heavy) p.streak = 0;
    const dmg = Math.round(g.damage[player] * (heavy ? 1.6 : 1));
    const foe = g.players[1 - player];
    foe.hp = Math.max(0, foe.hp - dmg);
    g.phase = "strike";
    g.actor = player;
    g.heavy = heavy;
    g.message = heavy ? `${p.name} SUPER STRIKE! −${dmg} 💥` : `${p.name} hits! −${dmg}`;
    broadcast();
    later(STRIKE_MS, () => {
      const gg = gameRef.current;
      if (!gg) return;
      if (foe.hp <= 0) {
        gg.wins[player] += 1;
        gg.phase = "ko";
        gg.actor = player;
        gg.message = `${p.name} WINS! 🏆`;
        broadcast();
      } else {
        startRound();
      }
    });
  }, [broadcast, later, startRound]);
  const handleAnswerRef = useRef(handleAnswer);
  handleAnswerRef.current = handleAnswer;

  const newGame = useCallback((guestName: string, guestChar: CharacterId): HostGame => ({
    phase: "waiting",
    round: 0,
    players: [
      { name: myName.trim() || "Dad", character: myChar, hp: MAX_HP, streak: 0, lockMs: 0, question: null },
      { name: guestName || "Alan", character: guestChar, hp: MAX_HP, streak: 0, lockMs: 0, question: null },
    ],
    actor: null,
    heavy: false,
    message: "",
    roundEndsAt: 0,
    lockUntil: [0, 0],
    levels: [myGrade, myGrade], // guest grade arrives in hello
    subject,
    hostDelayMs: hostDelay * 1000,
    damage: [15, 15], // equal — difficulty lives in each player's grade
    wins: [0, 0],
    guestReady: false,
    count: null,
  }), [myName, myChar, myGrade, subject, hostDelay]);

  const beginMatch = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    g.phase = "countdown";
    let n = 3;
    g.count = n;
    g.message = "Ready…";
    broadcast();
    const tick = () => {
      const gg = gameRef.current;
      if (!gg || gg.phase !== "countdown") return;
      n -= 1;
      if (n > 0) { gg.count = n; broadcast(); later(750, tick); }
      else {
        gg.count = null;
        gg.message = "FIGHT! 🥊";
        broadcast();
        later(700, startRound);
      }
    };
    later(750, tick);
  }, [broadcast, later, startRound]);

  const rematch = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    g.players.forEach((p) => { p.hp = MAX_HP; p.streak = 0; p.question = null; });
    g.round = 0;
    beginMatch();
  }, [beginMatch]);

  /** Host: one entry point for guest messages from either transport. */
  const onGuestMessage = useCallback((d: { t: string; name?: string; character?: CharacterId; qid?: number; value?: number | string; grade?: number }) => {
    const g = gameRef.current;
    if (!g) return;
    if (d.t === "hello") {
      const reconnected = g.phase !== "waiting";
      setGuestJoined(true);
      if (reconnected) setStatus("");
      g.players[1].name = d.name || "Alan";
      if (d.character) g.players[1].character = d.character;
      if (d.grade != null && d.grade >= 1 && d.grade <= 8) g.levels[1] = clampGrade(d.grade);
      broadcast();
    } else if (d.t === "ready") {
      g.guestReady = !g.guestReady;
      broadcast();
    } else if (d.t === "answer" && d.qid != null && d.value != null) {
      handleAnswerRef.current(1, d.qid, d.value);
    } else if (d.t === "rematch") {
      rematchRef.current();
    }
  }, [broadcast]);

  /** MQTT-over-websocket fallback transport (Dec 15 2026): hotel Wi-Fi
   * often blocks WebRTC/UDP; wss:443 almost always passes. Public EMQX
   * broker, topics keyed by the 4-digit code — fine for a family game.
   * Host listens on both transports; guest tries WebRTC first. */
  const startMqttHost = useCallback(async (battleCode: string) => {
    try {
      const mqtt = (await import("mqtt")).default;
      const client = mqtt.connect(mqttUrl(), { connectTimeout: 8000, reconnectPeriod: 3000 });
      mqttRef.current = client as never;
      client.on("connect", () => {
        client.subscribe(`mfd-dojo/${battleCode}/to-host`);
        broadcast();
      });
      client.on("message", (_topic: string, payload: { toString: () => string }) => {
        try { onGuestMessage(JSON.parse(payload.toString())); } catch { /* ignore */ }
      });
    } catch { /* WebRTC may still work */ }
  }, [broadcast, onGuestMessage]);

  /** Host on this phone: claim a 4-digit room code on the PeerJS broker. */
  /** Host without WebRTC: room lives only on the MQTT relay. */
  const startMqttOnlyHost = (battleCode: string) => {
    if (roleRef.current === "host") return;
    setCode(battleCode);
    codeRef.current = battleCode;
    setRole("host");
    gameRef.current = newGame("Alan", "alan");
    setStatus("Relay mode (direct connection blocked) — code still works 📡");
    broadcast();
    void startMqttHost(battleCode);
  };

  const createBattle = async () => {
    setStatus("Creating battle…");
    try {
      const { default: Peer } = await import("peerjs");
      const tryCode = (attempt: number) => {
        const c = String(rnd(1000, 9999));
        const peer = new Peer(`mfd-dojo-${c}`, peerOptions());
        peer.on("open", () => {
          peerRef.current = peer;
          setCode(c);
          codeRef.current = c;
          setRole("host");
          gameRef.current = newGame("Alan", "alan");
          setStatus("");
          broadcast();
          void startMqttHost(c);
        });
        window.setTimeout(() => { if (roleRef.current !== "host") startMqttOnlyHost(c); }, 8000);
        peer.on("error", (err: { type?: string }) => {
          if (err.type === "unavailable-id" && attempt < 5) { peer.destroy(); tryCode(attempt + 1); }
          else startMqttOnlyHost(c);
        });
        peer.on("connection", (conn) => {
          setGuestJoined(true);
          connRef.current = conn as never;
          conn.on("data", (data: unknown) => onGuestMessage(data as never));
          conn.on("close", () => { setGuestJoined(false); const g = gameRef.current; if (g && g.phase === "waiting") g.guestReady = false; setStatus("Opponent disconnected 😢 — they can rejoin with the same code."); broadcast(); });
        });
      };
      tryCode(0);
    } catch {
      setStatus("Could not load the connection library. Check internet.");
    }
  };
  const rematchRef = useRef(rematch);
  rematchRef.current = rematch;

  const joinBattle = async () => {
    if (!/^\d{4}$/.test(joinCode)) { setStatus("Enter the 4-digit code"); return; }
    setStatus("Connecting…");
    try {
      const { default: Peer } = await import("peerjs");
      const options = peerOptions();
      const peer = options ? new Peer(options) : new Peer();
      peerRef.current = peer;
      peer.on("open", () => {
        const conn = peer.connect(`mfd-dojo-${joinCode}`, { reliable: true });
        connRef.current = conn as never;
        conn.on("open", () => {
          codeRef.current = joinCode;
          setRole("guest");
          setStatus("");
          conn.send({ t: "hello", name: myName.trim() || "Alan", character: myChar, grade: myGrade });
        });
        conn.on("data", (data: unknown) => {
          const d = data as { t: string; snap?: Snapshot };
          if (d.t === "state" && d.snap) {
            setSnap(d.snap);
            const myLock = d.snap.players[1].lockMs;
            if (myLock > 0) setLocalLockUntil(Date.now() + myLock);
          }
        });
        conn.on("close", () => { setStatus("Connection lost 😢 Reconnecting…"); void joinViaMqtt(joinCode); });
        window.setTimeout(() => {
          if (roleRef.current !== "guest") void joinViaMqtt(joinCode);
        }, 6000);
      });
      peer.on("error", () => { if (roleRef.current !== "guest") void joinViaMqtt(joinCode); });
      window.setTimeout(() => {
        if (roleRef.current !== "guest") void joinViaMqtt(joinCode);
      }, 7000);
    } catch {
      setStatus("Could not load the connection library. Check internet.");
    }
  };

  const sendToHost = (msg: object) => {
    try { connRef.current?.send(msg); } catch { /* noop */ }
    try { mqttRef.current?.publish(`mfd-dojo/${codeRef.current}/to-host`, JSON.stringify(msg)); } catch { /* noop */ }
  };

  /** Guest fallback when WebRTC cannot punch through (hotel Wi-Fi). */
  const mqttJoinStartedRef = useRef(false);
  const joinViaMqtt = async (battleCode: string) => {
    if (mqttJoinStartedRef.current) return;
    mqttJoinStartedRef.current = true;
    setStatus("Direct connection blocked — trying relay…");
    try {
      const mqtt = (await import("mqtt")).default;
      const client = mqtt.connect(mqttUrl(), { connectTimeout: 8000, reconnectPeriod: 3000 });
      mqttRef.current = client as never;
      codeRef.current = battleCode;
      client.on("connect", () => {
        client.subscribe(`mfd-dojo/${battleCode}/to-guest`);
        client.publish(`mfd-dojo/${battleCode}/to-host`, JSON.stringify({ t: "hello", name: myName.trim() || "Alan", character: myChar, grade: myGrade }));
      });
      client.on("message", (_topic: string, payload: { toString: () => string }) => {
        try {
          const d = JSON.parse(payload.toString()) as { t: string; snap?: Snapshot };
          if (d.t === "state" && d.snap) {
            setRole("guest");
            setStatus("");
            setSnap(d.snap);
            const myLock = d.snap.players[1].lockMs;
            if (myLock > 0) setLocalLockUntil(Date.now() + myLock);
          }
        } catch { /* ignore */ }
      });
      window.setTimeout(() => {
        if (roleRef.current !== "guest") setStatus("No battle with that code. Ask Dad to check the code.");
      }, 9000);
    } catch {
      setStatus("Connection failed. Check internet and the code.");
    }
  };

  const startBot = () => {
    setRole("bot");
    gameRef.current = newGame("Bot 🤖", "kai");
    gameRef.current.guestReady = true;
    broadcast();
    later(300, beginMatch);
  };

  const answer = (value: number | string) => {
    const s = snapRef.current;
    if (!s || s.phase !== "question") return;
    const q = s.players[me].question;
    if (!q) return;
    if (value !== q.answer) setWrongPick(value);
    if (role === "guest") {
      sendToHost({ t: "answer", qid: q.id, value });
      if (value !== q.answer) setLocalLockUntil(Date.now() + LOCK_MS);
    } else {
      handleAnswer(me, q.id, value);
    }
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/online?room=${code}&subject=${subject}`;
    try { await navigator.clipboard.writeText(url); setStatus("Invite link copied 📋"); }
    catch { setStatus(url); }
  };

  const shareLink = async () => {
    const url = `${window.location.origin}/online?room=${code}&subject=${subject}`;
    const text = `Brain Brawl Kids — join my battle! Code ${code}: ${url}`;
    try {
      if (navigator.share) await navigator.share({ title: "Brain Brawl Kids", text, url });
      else { await navigator.clipboard.writeText(text); setStatus("Link copied — paste it to Inzhu 📋"); }
    } catch { /* user cancelled share */ }
  };

  useEffect(() => () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    (peerRef.current as { destroy?: () => void } | null)?.destroy?.();
    mqttRef.current?.end();
  }, []);

  // ---------- render helpers ----------
  const fighterState = (i: number): FighterState => {
    if (!snap) return "idle";
    if (snap.phase === "ko") return snap.actor === i ? "victory" : "ko";
    if (snap.phase === "strike" && snap.actor != null) {
      if (snap.actor === i) return snap.heavy ? "booger" : (snap.round % 2 === 0 ? "jab" : "kick");
      return "hit";
    }
    return "idle";
  };

  const myQ = snap?.players[me].question ?? null;
  const roundLeft = snap && snap.phase === "question"
    ? Math.max(0, Math.ceil((snap.roundMs - (now - snap.sentAt)) / 1000)) : null;
  const hostLocked = role !== "guest" && snap?.phase === "question" && snap.hostDelayMs > 0
    && now - snap.sentAt < snap.hostDelayMs && snap.roundMs > ROUND_MS - snap.hostDelayMs - 1000;
  const iAmLocked = now < localLockUntil
    || (role !== "guest" && snap != null && snap.players[me].lockMs > 0 && now - snap.sentAt < snap.players[me].lockMs);

  const btn = "rounded-2xl font-black shadow active:scale-95 transition-transform";
  const charPicker = (
    <div className="flex flex-wrap justify-center gap-2">
      {CHARACTERS.map((c) => (
        <button key={c.id} onClick={() => { setMyChar(c.id);
          if (roleRef.current === "guest") sendToHost({ t: "hello", name: myName.trim() || "Alan", character: c.id, grade: myGrade });
          if (roleRef.current === "host" && gameRef.current) { gameRef.current.players[0].character = c.id; broadcast(); }
        }}
          className={`${btn} min-h-[44px] px-3 py-2 text-sm ${myChar === c.id ? "bg-amber-400 text-stone-900" : "bg-white/15 text-white"}`}>
          {c.label}
        </button>
      ))}
    </div>
  );

  if (role === "none") {
    return (
      <main className="min-h-dvh bg-gradient-to-b from-indigo-950 via-purple-950 to-stone-950 px-4 py-6 text-white">
        <div className="mx-auto flex max-w-md flex-col items-center gap-5">
          <h1 className="font-display title-pop text-center text-4xl">🥊 Brain Brawl Kids<br /><span className="text-amber-400">Online Battle</span></h1>
          <a href="/" className="flex min-h-[44px] items-center px-4 text-sm font-bold text-white/70 underline">← Back to home</a>
          <p className="text-center text-sm text-white/70">Question race — first correct answer strikes! Each player gets questions at their own grade. 😎</p>
          <div className="grid w-full grid-cols-2 gap-2" role="tablist" aria-label="Subject">
            {([["math", "🔢 Math"], ["flags", "🌍 Flags"]] as [OnlineSubject, string][]).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={subject === id} onClick={() => setSubject(id)}
                className={`${btn} px-3 py-3 text-lg ${subject === id ? "bg-amber-400 text-stone-900" : "bg-white/15 text-white"}`}>{label}</button>
            ))}
          </div>
          <label className="w-full text-sm font-bold">Your grade (your questions)
            <select value={myGrade} onChange={(e) => setMyGrade(clampGrade(Number(e.target.value)))}
              className="mt-1 w-full rounded-2xl bg-stone-900 px-4 py-3 text-lg font-bold">
              {GRADES.map((g) => <option key={g} value={g}>Grade {g}</option>)}
            </select>
          </label>

          <label className="w-full text-sm font-bold">Your name
            <input value={myName} onChange={(e) => setMyName(e.target.value)} placeholder="Dad / Alan"
              className="mt-1 w-full rounded-2xl bg-white/10 px-4 py-3 text-lg font-bold outline-none placeholder:text-white/40" />
          </label>
          <div className="w-full">
            <p className="mb-2 text-sm font-bold">Your fighter</p>
            {charPicker}
          </div>

          <section className="w-full rounded-3xl bg-white/10 p-4">
            <h2 className="mb-3 text-lg font-black">📱 Create battle (Dad)</h2>
            <div className="mb-3 grid grid-cols-1 gap-2 text-center text-xs font-bold">
              <label>Host answer delay (handicap, optional)
                <select value={hostDelay} onChange={(e) => setHostDelay(Number(e.target.value))} className="mt-1 w-full rounded-xl bg-stone-900 px-2 py-2 text-base">
                  {[0, 1, 2, 3].map((l) => <option key={l} value={l}>{l}s</option>)}
                </select></label>
            </div>
            <button onClick={createBattle} className={`${btn} w-full bg-amber-400 px-4 py-4 text-xl text-stone-900`}>Create battle</button>
          </section>

          <section className="w-full rounded-3xl bg-white/10 p-4">
            <h2 className="mb-3 text-lg font-black">🎮 Join battle (Alan)</h2>
            <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric" placeholder="4-digit code"
              className="mb-3 w-full rounded-2xl bg-white/10 px-4 py-3 text-center text-3xl font-black tracking-[0.4em] outline-none placeholder:text-base placeholder:tracking-normal placeholder:text-white/40" />
            <button onClick={joinBattle} className={`${btn} w-full bg-emerald-400 px-4 py-4 text-xl text-stone-900`}>Join!</button>
          </section>

          <button onClick={startBot} className={`${btn} bg-white/15 px-5 py-3 text-base`}>🤖 Practice vs Bot (one phone)</button>
          {status && <p className="text-center font-bold text-amber-300">{status}</p>}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-gradient-to-b from-indigo-950 via-purple-950 to-stone-950 px-3 py-4 text-white">
      <div className="mx-auto flex max-w-2xl flex-col gap-3">
        {role === "host" && snap?.phase === "waiting" && (
          <section className="rounded-3xl bg-white/10 p-4 text-center">
            <p className="text-sm font-bold text-white/70">Battle code — Alan enters this:</p>
            <p className="my-1 text-6xl font-black tracking-[0.2em] text-amber-400">{code}</p>
            <div className="mb-3 flex flex-wrap justify-center gap-2">
              <button onClick={shareLink} className={`${btn} bg-emerald-400 px-5 py-3 text-lg text-stone-900`}>📲 Send link</button>
              <button onClick={copyLink} className={`${btn} bg-white/15 px-5 py-3 text-lg`}>📋 Copy invite link</button>
            </div>
            <p className="text-lg font-black">{snap.players[0].name} ⚔️ {guestJoined ? snap.players[1].name : "…"}</p>
            <p className="text-sm font-bold text-amber-300">{snap.subject === "flags" ? "🌍 Flags" : "🔢 Math"} • Grade {snap.grades[0]} vs Grade {snap.grades[1]}</p>
            <p className="text-sm text-white/70">
              {!guestJoined ? "Waiting for Alan to join…"
                : snap.guestReady ? `${snap.players[1].name} is READY! Press start 👇`
                : `${snap.players[1].name} is in — waiting for READY…`}
            </p>
            <div className="my-3">{charPicker}</div>
            <p className="mt-2 text-xs text-white/50">Share the code only with family — anyone with the code can join.</p>
            <button onClick={beginMatch} disabled={!guestJoined || !snap.guestReady}
              className={`${btn} mt-3 w-full bg-amber-400 px-4 py-4 text-2xl text-stone-900 disabled:opacity-40`}>▶ Start fight</button>
          </section>
        )}
        {role === "guest" && (!snap || snap.phase === "waiting") && (
          <section className="rounded-3xl bg-white/10 p-6 text-center">
            <p className="text-xl font-black">Connected! 🎉</p>
            {snap && <p className="mt-2 text-lg font-black">{snap.players[0].name} ⚔️ {snap.players[1].name}</p>}
            {snap && <p className="text-sm font-bold text-amber-300">{snap.subject === "flags" ? "🌍 Flags" : "🔢 Math"} • Grade {snap.grades[0]} vs Grade {snap.grades[1]} — your questions: Grade {snap.grades[1]}</p>}
            <p className="mt-1 text-sm text-white/70">Pick your fighter, then press READY. Dad starts the fight.</p>
            <div className="my-4">{charPicker}</div>
            <button onClick={() => { sendToHost({ t: "hello", name: myName.trim() || "Alan", character: myChar, grade: myGrade }); sendToHost({ t: "ready" }); }}
              className={`${btn} w-full px-4 py-4 text-2xl text-stone-900 ${snap?.guestReady ? "bg-emerald-400" : "bg-amber-400"}`}>
              {snap?.guestReady ? "✅ READY! (tap to undo)" : "✋ I'm READY!"}
            </button>
          </section>
        )}

        {snap && snap.phase !== "waiting" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              {snap.players.map((p, i) => (
                <div key={i} className={`rounded-2xl p-2 ${i === me ? "bg-amber-400/20 ring-2 ring-amber-400" : "bg-white/10"}`}>
                  <div className="flex items-center justify-between text-sm font-black">
                    <span>{p.name}{i === me ? " (you)" : ""} {"⭐".repeat(snap.wins[i])}</span><span>{p.hp} HP</span>
                  </div>
                  <div className="mt-1 h-3 overflow-hidden rounded-full bg-stone-800">
                    <div className={`h-full transition-all duration-500 ${p.hp > 35 ? "bg-emerald-400" : "bg-red-500"}`} style={{ width: `${p.hp}%` }} />
                  </div>
                  {p.streak > 0 && <p className="mt-1 text-xs font-bold text-amber-300">🔥 streak {p.streak}/3</p>}
                </div>
              ))}
            </div>

            <div className="relative flex h-56 items-end justify-between overflow-hidden rounded-3xl bg-gradient-to-b from-sky-300/30 to-amber-200/20 px-2 sm:h-72">
              <div className="relative z-10 h-48 w-32 sm:h-64 sm:w-48">
                <GroundShadow airborne={["kick", "booger", "super"].includes(fighterState(0))} />
                <Fighter state={fighterState(0)} facing="right" character={snap.players[0].character} dashScale={0.88} />
              </div>
              <div className="relative z-10 h-48 w-32 sm:h-64 sm:w-48">
                <GroundShadow airborne={["kick", "booger", "super"].includes(fighterState(1))} />
                <Fighter state={fighterState(1)} facing="left" character={snap.players[1].character} dashScale={0.88} />
              </div>
              {snap.phase === "countdown" && snap.count != null && (
                <p className="absolute inset-0 z-30 flex items-center justify-center text-8xl font-black text-amber-300 drop-shadow-[0_4px_4px_rgba(0,0,0,0.9)]">{snap.count}</p>
              )}
              {snap.message && (
                <p className="absolute inset-x-2 top-2 z-20 text-center text-xl font-black text-amber-300 drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">{snap.message}</p>
              )}
            </div>

            {snap.phase === "question" && myQ && (
              <section className="rounded-3xl bg-white/10 p-4">
                {myQ.flagIso && (
                  <img src={flagSrc(myQ.flagIso)} alt="Flag to guess"
                    className="mx-auto mb-3 h-28 w-40 rounded-xl border-4 border-black/25 object-cover shadow" />
                )}
                <div className="mb-3 flex items-center justify-between">
                  <p className={`font-display ${myQ.flagIso ? "text-3xl" : "text-5xl"}`}>{myQ.flagIso || myQ.text.includes("=") ? myQ.text : `${myQ.text} = ?`}</p>
                  <p className={`text-2xl font-black ${roundLeft != null && roundLeft <= 5 ? "text-red-400" : "text-white/70"}`}>⏱ {roundLeft}</p>
                </div>
                {hostLocked && <p className="mb-2 font-bold text-amber-300">Dad handicap: buttons unlock in a moment… 🐢</p>}
                {iAmLocked && <p className="mb-2 font-bold text-sky-300">Locked! Wait… 🧊</p>}
                <div className="grid grid-cols-2 gap-3">
                  {myQ.choices.map((c) => (
                    <button key={c} disabled={hostLocked || iAmLocked} onClick={() => answer(c)}
                      className={`${btn} px-4 py-5 ${typeof c === "string" ? "text-xl" : "text-3xl"} ${wrongPick === c ? "bg-red-500 text-white" : "bg-white text-stone-900"} disabled:opacity-40`}>
                      {c}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {snap.phase === "ko" && (
              <p className="text-center text-lg font-black">Score: {snap.players[0].name} {snap.wins[0]} — {snap.wins[1]} {snap.players[1].name}</p>
            )}
            {snap.phase === "ko" && (
              <button onClick={() => role === "guest"
                ? sendToHost({ t: "rematch" })
                : rematch()}
                className={`${btn} bg-amber-400 px-4 py-4 text-2xl text-stone-900`}>🔁 Rematch!</button>
            )}
          </>
        )}
        {status && <p className="text-center font-bold text-amber-300">{status}</p>}
        <a href="/" className="flex min-h-[44px] items-center justify-center px-4 text-sm font-bold text-white/70 underline">← Back to home</a>
      </div>
    </main>
  );
}
