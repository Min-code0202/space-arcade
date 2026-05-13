import { useUserStore } from "../store/userStore";
import { useWipeNavigate } from "./PageTransition";

/**
 * 닉네임 변경 버튼 — 메인(RoomListPage)/대기방(WaitingRoomPage) 헤더에 NicknameBadge 옆에 배치.
 * 동작:
 *   1. userStore.clear() — localStorage('user')의 nickname/token 휘발
 *   2. wipeNavigate('/') — 메인(LoginPage) 닉네임 입력 화면으로 리다이렉트
 *
 * 대기방에서 호출 시 컴포넌트 unmount cleanup이 ROOM_LEAVE 이벤트 자동 publish
 * (WaitingRoomPage useEffect cleanup) → BE 세션 정리 안전.
 *
 * confirm 없음 — 사용자 의도 명확하면 즉시 변경 (UX 단순화).
 */
export default function ChangeNicknameButton() {
  const clear = useUserStore((s) => s.clear);
  const wipeNavigate = useWipeNavigate();

  const handleClick = () => {
    clear();
    // state(from) 비우기 — 닉네임 변경은 새 로그인 의도라 이전 URL 복귀 X.
    wipeNavigate("/");
  };

  return (
    <button
      onClick={handleClick}
      title="닉네임 변경 — 메인으로 이동해 새 닉네임으로 다시 입력"
      className="px-3 py-1.5 rounded-full border border-purple-400/30 bg-purple-500/10 hover:bg-purple-500/25 text-purple-200/80 hover:text-purple-100 text-xs font-medium tracking-wide transition"
    >
      닉네임 변경
    </button>
  );
}
