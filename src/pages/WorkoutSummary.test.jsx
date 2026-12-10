import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../context/AuthenticationContext', () => ({
  useAuthentication: () => ({ user: { id: 'user-1' } }),
}));

vi.mock('../context/WorkoutContext', () => ({
  useWorkout: () => ({
    setTemplates: vi.fn(),
    setPersonalBests: vi.fn(),
    setWorkouts: vi.fn(),
    personalBests: [
      {
        exerciseId: 'farmer-carries',
        name: 'Farmer Carries',
        trackingType: 'time',
        seconds: 90,
        weight: 20,
        date: '2026-10-31T10:00:00.000Z',
        achievedInWorkoutId: 'workout-1',
      },
      {
        exerciseId: 'farmer-carries',
        name: 'Farmer Carries',
        trackingType: 'time',
        seconds: 120,
        weight: 20,
        date: '2026-11-01T10:00:00.000Z',
        achievedInWorkoutId: 'workout-2',
      },
    ],
  }),
}));

vi.mock('../supabase/supabaseWorkoutService', () => ({
  fetchTemplates: vi.fn(),
  insertTemplate: vi.fn(),
  updateWorkout: vi.fn(),
}));

import WorkoutSummary from './WorkoutSummary';
import { updateWorkout } from '../supabase/supabaseWorkoutService';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  } else {
    delete navigator.clipboard;
  }
});

const renderSummary = (workout) => render(
  <MemoryRouter initialEntries={[{ pathname: '/workout-summary', state: { workout } }]}>
    <Routes>
      <Route path="/workout-summary" element={<WorkoutSummary />} />
    </Routes>
  </MemoryRouter>
);

describe('WorkoutSummary', () => {
  it('copies exercises and their set details to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    renderSummary({
      date: '2026-10-31T10:00:00.000Z',
      completedAt: '2026-10-31T11:00:00.000Z',
      type: 'full',
      exercises: [
        { id: 'farmer-carry', sets: [{ weight: '20', seconds: 90 }] },
        { id: 'bench-press-barbell', sets: [{ weight: '80', reps: '8' }] },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Workout actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy Workout Results' }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        'Full Workout\n\nFarmer Carry\n  Set 1: 20 kg | 1:30\n\nBench Press - Barbell\n  Set 1: 80 kg | 8 reps',
      );
      expect(screen.getByRole('status').textContent).toBe('Workout copied to clipboard.');
    });
  });

  it('shows an error when the workout cannot be copied', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    renderSummary({
      date: '2026-10-31T10:00:00.000Z',
      completedAt: '2026-10-31T11:00:00.000Z',
      type: 'full',
      exercises: [],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Workout actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy Workout Results' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('Unable to copy workout.');
    });
  });

  it('opens the routine form from the workout actions menu', () => {
    renderSummary({
      date: '2026-10-31T10:00:00.000Z',
      completedAt: '2026-10-31T11:00:00.000Z',
      type: 'full',
      exercises: [],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Workout actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Save as Routine' }));

    expect(screen.getByPlaceholderText('Name this routine (e.g. Heavy Legs, Upperbody, ...)')).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('edits workout details and saves the completed workout', async () => {
    updateWorkout.mockResolvedValue({
      workout: {
        id: 'workout-1',
        date: '2026-10-31T10:00:00.000Z',
        completedAt: '2026-10-31T11:00:00.000Z',
        type: 'full',
        notes: 'Updated notes',
        exercises: [
          { id: 'bench-press-barbell', sets: [{ weight: 90, reps: 6 }] },
        ],
      },
      personalBests: [],
    });

    renderSummary({
      id: 'workout-1',
      date: '2026-10-31T10:00:00.000Z',
      completedAt: '2026-10-31T11:00:00.000Z',
      type: 'full',
      notes: '',
      exercises: [
        { id: 'bench-press-barbell', sets: [{ weight: '80', reps: '8' }] },
      ],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Workout actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit Workout' }));
    expect(screen.queryByText('Workout type')).toBeNull();
    expect(screen.queryByText('Date')).toBeNull();
    fireEvent.change(screen.getByLabelText('Reps'), {
      target: { value: '6' },
    });
    fireEvent.change(screen.getByLabelText('kg'), {
      target: { value: '90' },
    });
    fireEvent.change(screen.getByLabelText('Notes'), {
      target: { value: 'Updated notes' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(updateWorkout).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          id: 'workout-1',
          notes: 'Updated notes',
          exercises: [
            { id: 'bench-press-barbell', sets: [{ weight: 90, reps: 6 }] },
          ],
        }),
      );
    });
  });

  it('shows only personal bests achieved in the summarized workout', () => {
    renderSummary({
      date: '2026-10-31T10:00:00.000Z',
      completedAt: '2026-10-31T11:00:00.000Z',
      type: 'full',
      id: 'workout-1',
      exercises: [
        { id: 'farmer-carry', sets: [{ weight: '20', seconds: 90 }] },
        { id: 'bench-press-barbell', sets: [{ weight: '80', reps: '8' }] },
      ],
    });

    expect(screen.getAllByText('Duration')).toHaveLength(2);
    expect(screen.getByText('1:30')).toBeTruthy();
    expect(screen.getAllByText('Reps')).toHaveLength(1);
    expect(screen.getByText('8')).toBeTruthy();
    expect(screen.getByText('1:30 best time · 20 kg')).toBeTruthy();
    expect(screen.queryByText('2:00 best time · 20 kg')).toBeNull();
    expect(screen.queryByText('Overhead Press')).toBeNull();
  });
});
