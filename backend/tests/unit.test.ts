
import { describe, expect, it } from 'vitest';
import { getLevelConfig, LEVELS, SCORING_CONFIG } from '../config.js';
import {
  normalizePuzzleImageBase64,
  validateFishApiPayload,
} from '../FishPuzzleProvider.js';
import { calculateRoundScore } from '../GameService.js';

describe('Level Configuration & Scoring Maximums (FR-SCORE-05)', () => {
  it('defines five levels matching SRS rules', () => {
    expect(LEVELS).toHaveLength(5);
    expect(LEVELS.map((l) => l.maxScore)).toEqual([250, 850, 850, 1350, 1350]);
  });

  it('produces exact maximum scores 250, 850, 850, 1350, 1350 for instant perfect answers', () => {
    const expectedMax = [250, 850, 850, 1350, 1350];

    LEVELS.forEach((levelCfg, idx) => {
      const observeEndsAt = 1_000_000;
      let total = 0;

      for (let r = 0; r < levelCfg.rounds; r += 1) {
        const res = calculateRoundScore({
          levelConfig: levelCfg,
          expectedFish: 5,
          expectedChests: levelCfg.asksForChests ? 2 : null,
          givenFish: 5,
          givenChests: levelCfg.asksForChests ? 2 : null,
          observeEndsAt,
          answeredAt: observeEndsAt,
          deadlineToleranceMs: 500,
        });
        expect(res.allCorrect).toBe(true);
        total += res.roundPoints;
      }

      total += SCORING_CONFIG.completionBonus;
      expect(total).toBe(expectedMax[idx]);
      expect(total).toBe(levelCfg.maxScore);
    });
  });

  it('awards zero speed bonus when wrong and enforces deadline in Levels 3-5', () => {
    const level3 = getLevelConfig(3)!;
    const observeEndsAt = 10_000;

    const justInTime = calculateRoundScore({
      levelConfig: level3,
      expectedFish: 4,
      expectedChests: 1,
      givenFish: 4,
      givenChests: 1,
      observeEndsAt,
      answeredAt: observeEndsAt + 15_400,
      deadlineToleranceMs: 500,
    });
    expect(justInTime.timedOut).toBe(false);
    expect(justInTime.allCorrect).toBe(true);
    expect(justInTime.speedPoints).toBe(0);
    expect(justInTime.pointsCorrect).toBe(200);

    const late = calculateRoundScore({
      levelConfig: level3,
      expectedFish: 4,
      expectedChests: 1,
      givenFish: 4,
      givenChests: 1,
      observeEndsAt,
      answeredAt: observeEndsAt + 15_600,
      deadlineToleranceMs: 500,
    });
    expect(late.timedOut).toBe(true);
    expect(late.allCorrect).toBe(false);
    expect(late.roundPoints).toBe(0);
  });

  it('never times out Levels 1 and 2 even after 60 seconds', () => {
    const level1 = getLevelConfig(1)!;
    const observeEndsAt = 10_000;

    const slow = calculateRoundScore({
      levelConfig: level1,
      expectedFish: 3,
      expectedChests: null,
      givenFish: 3,
      givenChests: null,
      observeEndsAt,
      answeredAt: observeEndsAt + 60_000,
      deadlineToleranceMs: 500,
    });

    expect(slow.timedOut).toBe(false);
    expect(slow.allCorrect).toBe(true);
    expect(slow.pointsCorrect).toBe(100);
    expect(slow.speedPoints).toBe(0);
  });
});

describe('FishPuzzleProvider Normalization & Validation', () => {
  it('prepends data:image/png;base64, prefix when raw Base64 is returned', () => {
    const raw = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwC';
    expect(normalizePuzzleImageBase64(raw)).toBe(`data:image/png;base64,${raw}`);
  });

  it('rejects HTTP URL payloads to prevent filename answer leaks', () => {
    expect(() =>
      validateFishApiPayload({
        question: 'https://www.sanfoh.com/uob/fish/data/ch_61d87a_001x009.png',
        fish: 9,
        chest: 1,
      })
    ).toThrow();
  });

  it('validates non-negative integers for fish and chest', () => {
    const valid = validateFishApiPayload({
      question: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwC',
      fish: 6,
      chest: 2,
    });
    expect(valid.fish).toBe(6);
    expect(valid.chest).toBe(2);
    expect(valid.imageBase64.startsWith('data:image/png;base64,')).toBe(true);
  });
});
