/**
 * @fileoverview Frontend automated tests covering the Narrative & Dialogue system,
 * DialogueBox Web Speech API behavior (auto-read, cancel-on-next/back/skip/unmount,
 * speaker toggle), asset verification, and Title / LevelIntro / Finale screen flows.
 *
 * @vitest-environment jsdom
 */
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogueBox, type DialogueLine } from '../frontend/src/components/DialogueBox';
import dialogueData from '../frontend/src/data/dialogue.json';
import { FinalePage } from '../frontend/src/pages/FinalePage';
import { LevelIntroPage } from '../frontend/src/pages/LevelIntroPage';
import { TitlePage } from '../frontend/src/pages/TitlePage';
import type { LevelConfig, ProgressSnapshot } from '../frontend/src/types/game';

const SAMPLE_LEVELS: LevelConfig[] = [
  {
    level: 1,
    title: 'Surface Lagoon',
    region: 'Coastal Shallows',
    depthLabel: '10m · Sunlit Surface',
    description: 'Count the reef fish before the memory fades.',
    gemName: 'Dawn Gem',
    gemShortName: 'Dawn',
    rounds: 1,
    observeMs: 10000,
    answerLimitMs: null,
    bonusWindowMs: 15000,
    asksForChests: false,
    maxScore: 250,
  },
];

function installSpeechMock() {
  const spoken: string[] = [];
  let speaking = false;
  let cancelCount = 0;

  class MockUtterance {
    text: string;
    voice: any = null;
    pitch = 1;
    rate = 1;
    volume = 1;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ((e?: any) => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }

  const synthMock = {
    get speaking() {
      return speaking;
    },
    pending: false,
    paused: false,
    getVoices: vi.fn(() => [{ lang: 'en-US', localService: true, name: 'Test English' }]),
    resume: vi.fn(),
    cancel: vi.fn(() => {
      cancelCount += 1;
      speaking = false;
    }),
    speak: vi.fn((utt: MockUtterance) => {
      speaking = true;
      spoken.push(utt.text);
      utt.onstart?.();
    }),
  };

  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    writable: true,
    value: MockUtterance,
  });
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    writable: true,
    value: synthMock,
  });

  return {
    spoken,
    synthMock,
    getCancelCount: () => cancelCount,
  };
}

describe('Narrative Data & Asset Integrity', () => {
  it('contains complete dialogue entries for prologue, levels 1-5, and finale with valid local assets', () => {
    expect(dialogueData.prologue.length).toBeGreaterThanOrEqual(3);
    expect(dialogueData.finale.length).toBeGreaterThanOrEqual(3);

    for (const lvl of ['1', '2', '3', '4', '5'] as const) {
      const entry = dialogueData.levels[lvl];
      expect(entry.intro.length).toBeGreaterThan(0);
      expect(entry.passed.length).toBeGreaterThan(0);
      expect(entry.failed.length).toBeGreaterThan(0);
    }

    const allLines: DialogueLine[] = [
      ...dialogueData.prologue,
      ...Object.values(dialogueData.levels).flatMap((l) => [...l.intro, ...l.passed, ...l.failed]),
      ...dialogueData.finale,
    ];

    for (const line of allLines) {
      expect(line.text.trim().length).toBeGreaterThan(0);
      expect(line.avatar.startsWith('/assets/')).toBe(true);
      const diskPath = path.resolve(process.cwd(), 'frontend/public', line.avatar.replace(/^\//, ''));
      expect(fs.existsSync(diskPath)).toBe(true);

      if (line.speaker === 'NARRATOR') {
        expect(line.avatar).toBe('/assets/ocean/Nori_the_Blue_Dolphin-3_3caca501.png');
      }
    }
  });
});

describe('DialogueBox Component & Web Speech API', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('auto-speaks lines, advances via Back/Next/Finish, cancels speech cleanly, and toggles speaker', () => {
    const { spoken, synthMock } = installSpeechMock();
    const onComplete = vi.fn();

    const lines: DialogueLine[] = [
      { speaker: 'NARRATOR', avatar: '/assets/ocean/Nori_the_Blue_Dolphin-3_3caca501.png', text: 'First line.' },
      { speaker: 'ELARA', avatar: '/assets/ocean/Elara_and_the_Turquoise_Staff-2_b54c4d87.png', text: 'Second line.' },
    ];

    const { unmount } = render(
      <DialogueBox
        variant="story"
        title="The Great"
        titleHighlight="Forgetting"
        lines={lines}
        onComplete={onComplete}
      />
    );

    // Line 1 is spoken automatically on mount
    expect(screen.getByText('First line.')).toBeTruthy();
    expect(screen.getByText('Ocean Chronicle')).toBeTruthy();
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(spoken).toEqual(['First line.']);

    // Back is disabled on the first line
    const backBtn = screen.getByRole('button', { name: /back/i }) as HTMLButtonElement;
    expect(backBtn.disabled).toBe(true);

    // Clicking Next cancels speech and speaks line 2 after 50ms defer
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(synthMock.cancel).toHaveBeenCalled();
    vi.advanceTimersByTime(60);

    expect(screen.getByText('Second line.')).toBeTruthy();
    expect(screen.getByText('Ocean Guardian')).toBeTruthy();
    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(spoken).toEqual(['First line.', 'Second line.']);

    // Clicking speaker while speaking cancels speech
    const stopBtn = screen.getByRole('button', { name: /stop voice narration/i });
    fireEvent.click(stopBtn);
    expect(synthMock.cancel).toHaveBeenCalled();

    // Clicking speaker again starts speaking current line synchronously
    const readBtn = screen.getByRole('button', { name: /read line aloud/i });
    fireEvent.click(readBtn);
    expect(spoken).toEqual(['First line.', 'Second line.', 'Second line.']);

    // Clicking Back returns to line 1
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    vi.advanceTimersByTime(60);
    expect(screen.getByText('First line.')).toBeTruthy();

    // Advance to line 2 and Finish
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    vi.advanceTimersByTime(60);
    fireEvent.click(screen.getByRole('button', { name: /finish/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);

    unmount();
    expect(synthMock.cancel).toHaveBeenCalled();
  });

  it('cancels speech and completes immediately when clicking Skip story', () => {
    const { synthMock } = installSpeechMock();
    const onComplete = vi.fn();

    render(<DialogueBox variant="docked" lines={dialogueData.prologue} onComplete={onComplete} />);

    fireEvent.click(screen.getByRole('button', { name: /skip story/i }));
    expect(synthMock.cancel).toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('Screen Dialogue Integrations', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows Prologue on TitlePage Play click and routes to /expedition upon completion', () => {
    installSpeechMock();

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<TitlePage user={{ id: 1, username: 'Kai', role: 'player' }} />} />
          <Route path="/expedition" element={<div>Expedition Map Reached</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /continue expedition/i }));
    expect(screen.getByRole('dialog', { name: /story dialogue/i })).toBeTruthy();
    expect(screen.getByText(dialogueData.prologue[0].text)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /skip story/i }));
    expect(screen.getByText('Expedition Map Reached')).toBeTruthy();
  });

  it('shows Level 1 Intro dialogue on LevelIntroPage Ready to dive click before starting /play/1', () => {
    installSpeechMock();

    const progress: ProgressSnapshot = {
      gems: [],
      unlockedLevels: [1],
      allGemsCollected: false,
      totalBestScore: 0,
      bestScoresByLevel: { 1: null, 2: null, 3: null, 4: null, 5: null },
    };

    render(
      <MemoryRouter initialEntries={['/level/1']}>
        <Routes>
          <Route
            path="/level/:levelId"
            element={<LevelIntroPage levels={SAMPLE_LEVELS} progress={progress} />}
          />
          <Route path="/play/:levelId" element={<div>Challenge Started</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /ready to dive/i }));
    expect(screen.getByText(dialogueData.levels['1'].intro[0].text)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /skip story/i }));
    expect(screen.getByText('Challenge Started')).toBeTruthy();
  });

  it('shows Finale dialogue while keeping Restore the ocean button clickable on FinalePage', async () => {
    installSpeechMock();

    const fullProgress: ProgressSnapshot = {
      gems: [1, 2, 3, 4, 5].map((level) => ({
        level,
        gemName: `Gem ${level}`,
        gemShortName: `G${level}`,
        awardedAt: Date.now(),
        attemptId: level,
      })),
      unlockedLevels: [1, 2, 3, 4, 5],
      allGemsCollected: true,
      totalBestScore: 4650,
      bestScoresByLevel: { 1: 250, 2: 850, 3: 850, 4: 1350, 5: 1350 },
    };

    render(
      <MemoryRouter initialEntries={['/finale']}>
        <Routes>
          <Route
            path="/finale"
            element={
              <FinalePage
                levels={SAMPLE_LEVELS}
                progress={fullProgress}
                onRefreshProgress={async () => {}}
              />
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(dialogueData.finale[0].text)).toBeTruthy();

    // Restore the ocean works directly even while docked finale dialogue is visible
    fireEvent.click(screen.getByRole('button', { name: /restore the ocean/i }));
    await waitFor(() => {
      expect(screen.getByText('The ocean remembers.')).toBeTruthy();
      expect(screen.getByText('Protect Our Living Oceans')).toBeTruthy();
    });
  });
});
