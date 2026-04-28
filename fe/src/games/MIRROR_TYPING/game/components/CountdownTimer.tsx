type CountdownTimerProps = {
  seconds: number;
};

export function CountdownTimer({ seconds }: CountdownTimerProps) {
  return <span className="intro-countdown-badge">{seconds}</span>;
}
