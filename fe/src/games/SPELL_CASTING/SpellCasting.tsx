import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { useVisibilitySync } from '../../hooks/useVisibilitySync';
import { type SpriteAnimSpec, WIZARD_ANIM } from './assetRegistry';
import { AudioManager } from './audio/AudioManager';
import { CountdownOverlay } from './components/CountdownOverlay';
import { HUD } from './components/HUD';
import { RankingBoard } from './components/RankingBoard';
import { RoundResultView } from './components/RoundResultView';
import { SequenceTrack } from './components/SequenceTrack';
import { TutorialOverlay } from './components/TutorialOverlay';
import { SpellCastingGame } from './core/SpellCastingGame';
import type { GameEvent, GamePhase, GameResult, GameSnapshot } from './core/types';
import { CasterFigure } from './scene/CasterFigure';
import { EnemyFigure } from './scene/EnemyFigure';
import { ProjectileLayer, type Projectile } from './scene/ProjectileLayer';
import type { SpellCastingLeaderboardPayload } from './socket/types';
import { useGameLoop } from './useGameLoop';

/** rune-correct 시 캐스터 cast 모션 지속 시간. */
const SHORT_CAST_MS = 220;
/** sequence-completed 시 캐스터 cast-final 모션 지속 시간. */
const FINAL_CAST_MS = 500;

export interface SpellCastingProps {
  /** 결정론 시드. 미지정 시 dev 모드(매 마운트마다 다른 시퀀스). */
  seed?: number;
  /** 라운드 종료 시 1회 호출. */
  onResult?: (result: GameResult) => void;
  /** 정답/오답/시퀀스완성/종료 이벤트. SFX·이펙트 트리거에 사용. */
  onEvent?: (event: GameEvent) => void;
  /** 점수가 갱신될 때마다 호출. STOMP PROGRESS 송신 트리거. */
  onProgress?: (progress: { score: number }) => void;
  /** 라이브 랭킹 — 있으면 우상단에 RankingBoard 표시 (BE LEADERBOARD 수신 데이터). */
  leaderboard?: SpellCastingLeaderboardPayload | null;
  /** false로 두면 마운트 후 시작하지 않고 대기. 기본 true. */
  autoStart?: boolean;
  /**
   * 카운트다운 시작 절대 epoch ms (BE의 scheduledStartAt).
   * 늦게 mount된 클라이언트는 이 값 기준으로 phase 진행도를 catch-up하여
   * 모든 클라이언트가 동일 wall-clock에 라운드 종료.
   */
  scheduledStartAtMs?: number;
  /** BE serverNow 기반 wall-clock 보정 함수. 미지정 시 Date.now() 사용. */
  getServerTime?: () => number;
}

/**
 * SPELL_CASTING (마법 영창) React 컴포넌트.
 *
 * [Phase A 단계 — placeholder UI]
 *   캔버스/스프라이트 없이 React DOM 컴포넌트로 시퀀스/HUD/카운트다운/결과를 렌더한다.
 *   Phase C 폴리싱 단계에서 Canvas + 마법사 스프라이트 + 마법 이펙트로 교체 예정.
 */
export function SpellCasting({
  seed,
  onResult,
  onEvent,
  onProgress,
  leaderboard,
  autoStart = true,
  scheduledStartAtMs,
  getServerTime,
}: SpellCastingProps): ReactElement {
  const nowFnRef = useRef<() => number>(getServerTime ?? Date.now);
  nowFnRef.current = getServerTime ?? Date.now;
  const gameRef = useRef<SpellCastingGame | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);

  // 콜백을 ref에 저장 — 게임 인스턴스 재생성 방지
  const onResultRef = useRef(onResult);
  const onEventRef = useRef(onEvent);
  const onProgressRef = useRef(onProgress);
  onResultRef.current = onResult;
  onEventRef.current = onEvent;
  onProgressRef.current = onProgress;
  // catch-up용 절대시각도 ref로 (deps 안 늘리려고)
  const scheduledStartAtMsRef = useRef(scheduledStartAtMs);
  scheduledStartAtMsRef.current = scheduledStartAtMs;
  // 직전에 보고한 점수 — 변화 시에만 onProgress 호출 (불필요 호출 방지)
  const lastReportedScoreRef = useRef<number>(0);
  // 캐스터 spec — 룬마다 다른 cast row, 시퀀스 완성 시 castFinal.
  // retriggerKey는 같은 spec을 연속 발화시키기 위한 카운터.
  const [wizardSpec, setWizardSpec] = useState<SpriteAnimSpec>(WIZARD_ANIM.idle);
  const [wizardRetrigger, setWizardRetrigger] = useState(0);
  const [castIntensity, setCastIntensity] = useState<'normal' | 'strong'>('normal');
  const casterTimeoutRef = useRef<number | null>(null);
  // 적 hit 모션 — 시퀀스 완성 시 hitSignal++ 로 framer-motion 재발화.
  const [hitSignal, setHitSignal] = useState(0);
  // 동시 투사체 목록. 매 발사마다 신규 id 부여 → AnimatePresence로 자연스레 제거.
  const [projectiles, setProjectiles] = useState<Projectile[]>([]);
  const nextProjectileIdRef = useRef(1);

  // 오디오 매니저 — 컴포넌트 lifetime 동안 1개. seed 바뀌어 game이 재생성돼도 유지.
  const audioRef = useRef<AudioManager | null>(null);
  useEffect(() => {
    audioRef.current = new AudioManager();
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  // phase 전환 감지 → BGM start/stop. PLAYING 진입 시 BGM, ENDED 진입 시 페이드아웃.
  // (TUTORIAL/COUNTDOWN 동안에는 BGM 없음 — 안내 보면서 음악 깔리면 산만)
  const prevPhaseRef = useRef<GamePhase | null>(null);
  useEffect(() => {
    if (!snapshot) return;
    const prev = prevPhaseRef.current;
    const cur = snapshot.phase;
    if (prev !== cur) {
      if (cur === 'PLAYING') audioRef.current?.playBgm();
      else if (cur === 'ENDED') audioRef.current?.stopBgm();
      prevPhaseRef.current = cur;
    }
  }, [snapshot?.phase]);

  // 새로고침 재합류 시 점수 복원 키 — 같은 매치(scheduledStartAtMs 동일) 동안 유지.
  // seed도 매치별로 고정이지만 scheduledStartAtMs가 더 명확한 매치 식별자.
  const persistKey =
    scheduledStartAtMs !== undefined
      ? `spell:score:${scheduledStartAtMs}`
      : seed !== undefined
        ? `spell:score:${seed}`
        : null;

  // 게임 인스턴스 생성/파괴 (seed가 바뀌면 재생성)
  useEffect(() => {
    const game = new SpellCastingGame({
      ...(seed !== undefined && { seed }),
      onResult: (r) => {
        setResult(r);
        onResultRef.current?.(r);
      },
      onEvent: (e) => {
        // 정답 룬 입력 → 짧은 cast (룬별 다른 row) + 룬별 음정 벨
        // 단, 시퀀스를 완성시키는 마지막 룬이면 곧 sequence-completed의 옥타브 위 벨이
        // 따라 들어오므로 이중 발화 회피 — 시각 모션은 그대로 (final cast가 덮어씀).
        if (e.type === 'rune-correct') {
          if (!e.isFinal) {
            audioRef.current?.playRuneCorrect(e.rune);
          }
          setWizardSpec(WIZARD_ANIM.castByRune[e.rune]);
          setCastIntensity('normal');
          setWizardRetrigger((k) => k + 1);
          if (casterTimeoutRef.current !== null) {
            window.clearTimeout(casterTimeoutRef.current);
          }
          casterTimeoutRef.current = window.setTimeout(() => {
            setWizardSpec(WIZARD_ANIM.idle);
            casterTimeoutRef.current = null;
          }, SHORT_CAST_MS);
        }
        // 오답 → wrong 사운드
        if (e.type === 'rune-wrong') {
          audioRef.current?.playWrong();
        }
        // 시퀀스 완성 → 강한 cast + 적 피격 + 마법 투사체 + 옥타브 위 벨
        if (e.type === 'sequence-completed') {
          audioRef.current?.playSequenceCompleted();
          setWizardSpec(WIZARD_ANIM.castFinal);
          setCastIntensity('strong');
          setWizardRetrigger((k) => k + 1);
          setHitSignal((s) => s + 1);
          // 시퀀스의 마지막 룬을 발사 — 시각적으로 직전 입력의 잔상이 보임
          const lastRune = e.spec.runes[e.spec.runes.length - 1];
          const id = nextProjectileIdRef.current++;
          setProjectiles((prev) => [...prev, { id, rune: lastRune }]);
          if (casterTimeoutRef.current !== null) {
            window.clearTimeout(casterTimeoutRef.current);
          }
          casterTimeoutRef.current = window.setTimeout(() => {
            setWizardSpec(WIZARD_ANIM.idle);
            setCastIntensity('normal');
            casterTimeoutRef.current = null;
          }, FINAL_CAST_MS);
        }
        onEventRef.current?.(e);
      },
    });
    gameRef.current = game;

    // 새로고침 재합류 — localStorage에 보존된 점수가 있으면 복원해서 BE 점수 0 덮어쓰기 방지.
    // (BE의 onProgress가 누적이 아니라 덮어쓰기라 FE 0 → BE 0으로 깎이는 문제)
    let restoredScore = 0;
    if (persistKey) {
      try {
        const saved = localStorage.getItem(persistKey);
        if (saved) {
          const parsed = JSON.parse(saved) as unknown;
          if (
            parsed &&
            typeof parsed === 'object' &&
            'score' in parsed &&
            'completed' in parsed &&
            typeof (parsed as { score: unknown }).score === 'number' &&
            typeof (parsed as { completed: unknown }).completed === 'number'
          ) {
            const s = (parsed as { score: number }).score;
            const c = (parsed as { completed: number }).completed;
            const maxComboValue = (parsed as Record<string, unknown>).maxCombo;
            const comboValue = (parsed as Record<string, unknown>).combo;
            const m = typeof maxComboValue === 'number' ? maxComboValue : 0;
            const cb = typeof comboValue === 'number' ? comboValue : 0;
            if (s > 0) {
              game.hydrateScore(s, c, cb, m);
              restoredScore = s;
            }
          }
        }
      } catch {
        // silent
      }
    }

    setSnapshot(game.getSnapshot());
    setResult(null);
    // 복원된 점수가 있으면 lastReported도 그 값으로 — 마운트 직후 굳이 onProgress 재발화 안 하게.
    // (mount-only 1회 동기화는 아래 별도 useEffect에서 처리)
    lastReportedScoreRef.current = restoredScore;
    setProjectiles([]);
    nextProjectileIdRef.current = 1;

    if (autoStart) {
      // 생성 직후 phase=TUTORIAL이라 별도 start 호출 불필요.
      // 늦게 mount된 경우 wall-clock 기준으로 phase 진행도 catch-up.
      const scheduledMs = scheduledStartAtMsRef.current;
      if (scheduledMs) {
        game.catchUpToScheduledStart(scheduledMs, nowFnRef.current);
      }
    }

    // 복원된 점수 BE 동기화 — mount 직후 1회. BE의 onProgress 덮어쓰기 구조 대응.
    if (restoredScore > 0) {
      onProgressRef.current?.({ score: restoredScore });
    }

    return () => {
      game.dispose();
      gameRef.current = null;
      if (casterTimeoutRef.current !== null) {
        window.clearTimeout(casterTimeoutRef.current);
        casterTimeoutRef.current = null;
      }
    };
  }, [seed, autoStart]);

  // 매 프레임 tick + snapshot 갱신
  const tick = useCallback((dtSec: number) => {
    const game = gameRef.current;
    if (!game) return;
    game.tick(dtSec);
    const snap = game.getSnapshot();
    setSnapshot(snap);
    // 점수가 변했을 때만 STOMP PROGRESS 트리거
    if (snap.score !== lastReportedScoreRef.current) {
      lastReportedScoreRef.current = snap.score;
      onProgressRef.current?.({ score: snap.score });
    }
  }, []);

  useGameLoop(tick, gameRef.current !== null);

  // 점수가 변할 때마다 localStorage에 보존 — 새로고침 재합류 시 복원용.
  // ENDED 진입 시 cleanup.
  useEffect(() => {
    if (!persistKey || !snapshot) return;
    if (snapshot.phase === 'ENDED') {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        // silent
      }
      return;
    }
    if (snapshot.score > 0) {
      try {
        localStorage.setItem(
          persistKey,
          JSON.stringify({
            score: snapshot.score,
            completed: snapshot.totalCompletedSequences,
            combo: snapshot.combo,
            maxCombo: snapshot.maxCombo,
          }),
        );
      } catch {
        // silent
      }
    }
  }, [
    persistKey,
    snapshot?.score,
    snapshot?.totalCompletedSequences,
    snapshot?.combo,
    snapshot?.maxCombo,
    snapshot?.phase,
  ]);

  // 백그라운드 탭 → 복귀 시 wall-clock 기준으로 phase 진행도 catch-up.
  // (rAF가 백그라운드에서 정지되어 phase 전환 시점이 어긋나는 것을 보정)
  const handleVisibilityResume = useCallback(() => {
    const game = gameRef.current;
    const scheduledMs = scheduledStartAtMsRef.current;
    if (!game || !scheduledMs) return;
    game.catchUpToScheduledStart(scheduledMs, nowFnRef.current);
  }, []);
  useVisibilitySync(handleVisibilityResume);

  // ─── 박스 크기 적응 ────────────────────────────────────────────────
  // 미니게임 모듈 작성 규칙: 셸이 16:9 박스를 100%/100%로 넘겨준다.
  // 자식들은 1280×720 픽셀 좌표를 기준으로 작성하고, 여기서 ResizeObserver로
  // 박스 크기를 측정해 transform: scale로 전체 다운/업스케일.
  const boxRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState(1);
  useEffect(() => {
    if (!boxRef.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width === 0 || height === 0) return;
      setStageScale(Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT));
    });
    observer.observe(boxRef.current);
    return () => observer.disconnect();
  }, []);

  if (!snapshot) {
    return <div ref={boxRef} style={styles.root}>로딩 중…</div>;
  }

  const showTutorial = snapshot.phase === 'TUTORIAL';
  const showCountdown = snapshot.phase === 'COUNTDOWN';
  const showResult = snapshot.phase === 'ENDED' && result !== null;
  const isLocked = snapshot.missLockoutSec > 0;

  return (
    <div ref={boxRef} style={styles.root}>
      <div style={styles.backdrop} />

      <div
        style={{
          ...styles.stageScaler,
          transform: `translate(-50%, -50%) scale(${stageScale})`,
        }}
      >
        <HUD
          remainingSec={snapshot.remainingSec}
          score={snapshot.score}
          combo={snapshot.combo}
          multiplier={snapshot.multiplier}
          maxCombo={snapshot.maxCombo}
          totalCompletedSequences={snapshot.totalCompletedSequences}
        />

        <div style={styles.stage}>
          <div style={styles.sequenceWrap}>
            <SequenceTrack
              current={snapshot.currentSequence}
              upcoming={snapshot.upcomingSequences}
              isLocked={isLocked}
            />
          </div>
          <div style={styles.figuresRow}>
            <CasterFigure
              spec={wizardSpec}
              retriggerKey={wizardRetrigger}
              intensity={castIntensity}
              isLocked={isLocked}
            />
            <EnemyFigure hitSignal={hitSignal} />
          </div>
        </div>

        <ProjectileLayer
          projectiles={projectiles}
          onProjectileEnd={(id) =>
            setProjectiles((prev) => prev.filter((p) => p.id !== id))
          }
        />

        {/* 미스 lockout 시각화: 화면 가장자리 빨간 inset glow */}
        {isLocked && <div style={styles.lockoutOverlay} />}

        {leaderboard && <RankingBoard data={leaderboard} />}

        {showTutorial && (
          <TutorialOverlay remainingSec={snapshot.tutorialRemainingSec} />
        )}
        {showCountdown && <CountdownOverlay number={snapshot.countdownNumber} />}
        {showResult && <RoundResultView result={result!} />}
      </div>
    </div>
  );
}

/** 디자인 기준 해상도 — 모든 자식 px 좌표는 이 캔버스 기준. */
const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 720;

const styles = {
  root: {
    position: 'relative' as const,
    width: '100%',
    height: '100%',
    overflow: 'hidden' as const,
    color: '#ffffff',
    fontFamily: 'Pretendard, sans-serif',
    background: '#0a0820',
  },
  /**
   * 1280×720 가상 캔버스. 박스 가운데 정렬 + 비율 보존 scale.
   * transform-origin은 left/top: 50%와 함께 사용 — translate(-50%,-50%) scale(...)
   */
  stageScaler: {
    position: 'absolute' as const,
    left: '50%',
    top: '50%',
    width: 1280,
    height: 720,
    transformOrigin: 'center center' as const,
  },
  backdrop: {
    position: 'absolute' as const,
    inset: 0,
    background:
      'radial-gradient(ellipse at 50% 30%, rgba(70, 50, 130, 0.6), rgba(8, 6, 20, 1) 70%)',
    pointerEvents: 'none' as const,
  },
  stage: {
    position: 'absolute' as const,
    inset: 0,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    padding: '80px 24px 40px',
  },
  sequenceWrap: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
  },
  figuresRow: {
    display: 'flex',
    width: '100%',
    maxWidth: 600,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingInline: 24,
  },
  lockoutOverlay: {
    position: 'absolute' as const,
    inset: 0,
    boxShadow: 'inset 0 0 80px rgba(255, 60, 60, 0.55)',
    pointerEvents: 'none' as const,
    zIndex: 15,
  },
} as const;
