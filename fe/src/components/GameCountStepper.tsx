import { useEffect, useRef, useState } from "react";

interface GameCountStepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}

export default function GameCountStepper({
  value,
  onChange,
  min = 1,
  max = 10,
}: GameCountStepperProps) {
  const [inputValue, setInputValue] = useState(String(value));
  const [isPulsing, setIsPulsing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const editStartValueRef = useRef<number>(value);
  const skipBlurCommitRef = useRef(false);

  useEffect(() => {
    setInputValue(String(value));
  }, [value]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  const triggerPulse = () => {
    setIsPulsing(true);
    window.setTimeout(() => setIsPulsing(false), 200);
  };

  const commit = () => {
    if (inputValue === "") {
      setInputValue(String(min));
      if (min !== value) onChange(min);
      triggerPulse();
      return;
    }
    const parsed = parseInt(inputValue, 10);
    if (Number.isNaN(parsed)) {
      setInputValue(String(value));
      return;
    }
    const clamped = clamp(parsed);
    setInputValue(String(clamped));
    if (clamped !== parsed || String(parsed) !== inputValue) {
      triggerPulse();
    }
    if (clamped !== value) onChange(clamped);
  };

  const handleDecrement = () => {
    if (value > min) onChange(value - 1);
  };

  const handleIncrement = () => {
    if (value < max) onChange(value + 1);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value.replace(/[^0-9]/g, ""));
  };

  const handleFocus = () => {
    editStartValueRef.current = value;
    inputRef.current?.select();
  };

  const handleBlur = () => {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false;
      return;
    }
    commit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const next = clamp(value + 1);
      if (next !== value) onChange(next);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = clamp(value - 1);
      if (next !== value) onChange(next);
    } else if (e.key === "Enter") {
      e.preventDefault();
      inputRef.current?.blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      const reverted = editStartValueRef.current;
      setInputValue(String(reverted));
      if (reverted !== value) onChange(reverted);
      skipBlurCommitRef.current = true;
      inputRef.current?.blur();
    }
  };

  const buttonClass =
    "w-9 h-9 flex items-center justify-center rounded-[10px] text-white text-xl font-semibold border bg-[#2a1f3d] border-[#3a2858] hover:border-[#a855f7] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[#3a2858] transition-colors";

  return (
    <div className="flex items-center justify-center gap-[14px]">
      <button
        type="button"
        onClick={handleDecrement}
        disabled={value <= min}
        aria-label="감소"
        className={buttonClass}
      >
        −
      </button>

      <div
        style={{
          transform: isPulsing ? "scale(1.1)" : "scale(1)",
          transition: "transform 200ms ease-out",
        }}
      >
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={inputValue}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          aria-label="차원 수"
          className="bg-transparent border-none outline-none text-center font-medium"
          style={{
            fontSize: "32px",
            color: "#c084fc",
            minWidth: "64px",
            width: "64px",
          }}
        />
      </div>

      <button
        type="button"
        onClick={handleIncrement}
        disabled={value >= max}
        aria-label="증가"
        className={buttonClass}
      >
        +
      </button>
    </div>
  );
}
