export function getNextCombo(currentCombo: number): number {
  return currentCombo + 1;
}

export function resetCombo(): number {
  return 0;
}

export function getComboBonus(combo: number): number {
  if (combo >= 7) {
    return 6;
  }

  if (combo >= 5) {
    return 4;
  }

  if (combo >= 3) {
    return 2;
  }

  return 0;
}
