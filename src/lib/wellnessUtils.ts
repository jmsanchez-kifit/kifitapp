export interface WellnessScores {
  sleep_score: number;
  energy_score: number;
  soreness_score: number;
  stress_score: number;
  mood_score: number;
}

export function calculateWellnessScore(scores: WellnessScores): number {
  const avg = (scores.sleep_score + scores.energy_score + scores.soreness_score + scores.stress_score + scores.mood_score) / 5;
  return avg * 20;
}

export function calculateAlertStatus(scores: WellnessScores, wellnessScore: number): 'green' | 'yellow' | 'red' {
  const values = [scores.sleep_score, scores.energy_score, scores.soreness_score, scores.stress_score, scores.mood_score];
  const countLowOrEqual2 = values.filter(v => v <= 2).length;
  const countEqual1or2 = values.filter(v => v <= 2).length;

  // RED conditions
  if (wellnessScore < 40) return 'red';
  if (countEqual1or2 >= 3) return 'red';
  if (scores.energy_score === 1) return 'red';
  if (scores.soreness_score === 1) return 'red';
  if (scores.sleep_score === 1) return 'red';
  if (scores.sleep_score <= 2 && scores.energy_score <= 2) return 'red';

  // YELLOW conditions
  if (wellnessScore >= 40 && wellnessScore <= 60) return 'yellow';
  if (countLowOrEqual2 >= 2) return 'yellow';
  if (scores.sleep_score <= 2) return 'yellow';
  if (scores.energy_score <= 2) return 'yellow';
  if (scores.soreness_score <= 2) return 'yellow';

  return 'green';
}
