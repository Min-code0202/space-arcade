import { useEffect, useState } from "react";

type ComboBadgeProps = {
  combo: number;
  comboBreakFlash: number;
};

export function ComboBadge({ combo, comboBreakFlash }: ComboBadgeProps) {
  const [pulseKey, setPulseKey] = useState(0);
  const [breakKey, setBreakKey] = useState(0);

  useEffect(() => {
    if (combo < 3) return;
    setPulseKey((prev) => prev + 1);
  }, [combo]);

  useEffect(() => {
    if (comboBreakFlash === 0) return;
    setBreakKey((prev) => prev + 1);
  }, [comboBreakFlash]);

  const shouldShow = combo >= 3 || breakKey > 0;
  if (!shouldShow) return null;

  if (breakKey > 0 && combo === 0) {
    return (
      <div key={`combo-break-center-${breakKey}`} className="combo-center-break">
        <span className="combo-center-break-text">COMBO BROKEN</span>
      </div>
    );
  }

  if (combo < 3) return null;
  const tier = combo >= 7 ? "max" : combo >= 5 ? "high" : "mid";

  return (
    <div key={`combo-center-${pulseKey}`} className={`combo-center combo-center-${tier}`}>
      <span className="combo-center-count">{combo}</span>
      <span className="combo-center-label">COMBO</span>
    </div>
  );
}
