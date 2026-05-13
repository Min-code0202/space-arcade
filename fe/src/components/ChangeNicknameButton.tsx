import { useUserStore } from "../store/userStore";
import { useWipeNavigate } from "./PageTransition";

/**
 * 닉네임 변경 — RoomListPage 헤더의 NicknameBadge 우측에 작은 연필 아이콘으로 표시.
 * 클릭: userStore.clear() → wipeNavigate('/') → LoginPage 닉네임 입력 화면.
 */
export default function ChangeNicknameButton() {
  const clear = useUserStore((s) => s.clear);
  const wipeNavigate = useWipeNavigate();

  const handleClick = () => {
    // clear()를 즉시 호출하면 wipe close가 시작되기 전 React가 token 변경을 반영,
    // RoomListPage가 자동 redirect 발화 → LoginPage가 잠깐 보였다가 wipe close가 그 위에서 진행 →
    // 사용자에겐 "창 → 흰색 → 창" 깜빡임. wipe close 완료 후 navigate 전에 clear 호출하면
    // 가려진 상태에서 안전하게 store 비울 수 있음.
    wipeNavigate("/", undefined, clear);
  };

  return (
    <button
      onClick={handleClick}
      title="닉네임 변경"
      aria-label="닉네임 변경"
      className="ml-1 w-7 h-7 flex items-center justify-center rounded-full border border-purple-400/30 bg-purple-500/10 hover:bg-purple-500/25 text-purple-200/70 hover:text-purple-100 transition"
    >
      {/* 연필 아이콘 (Heroicons pencil-square 단순화) */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-3.5 h-3.5"
      >
        <path d="M16.862 3.487a2.06 2.06 0 0 1 2.916 2.915L7.5 18.681 3 20l1.319-4.5L16.862 3.487Z" />
      </svg>
    </button>
  );
}
