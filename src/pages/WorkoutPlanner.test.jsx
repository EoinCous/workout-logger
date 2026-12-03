import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";

vi.mock("../context/WorkoutContext", () => ({
  useWorkout: () => ({
    currentPlan: null,
    setCurrentPlan: vi.fn(),
    setStatus: vi.fn(),
  }),
}));

vi.mock("../context/AuthenticationContext", () => ({
  useAuthentication: () => ({ user: { id: "user-1" }, logout: vi.fn() }),
}));

vi.mock("../supabase/supabaseWorkoutService", () => ({
  clearCurrentPlan: vi.fn(),
  upsertCurrentPlan: vi.fn(),
}));

vi.mock("../data/exercises.json", () => ({
  default: [
    { id: "barbell-press", name: "Barbell Press", muscle: "chest", equipment: "Barbell" },
    { id: "dumbbell-row", name: "Dumbbell Row", muscle: "back", equipment: "Dumbbell" },
    { id: "machine-leg-extension", name: "Machine Leg Extension", muscle: "quads", equipment: "Machine" },
  ],
}));

vi.mock("../components/WorkoutTypeSelector", () => ({ default: () => null }));
vi.mock("../components/GenerateWorkout", () => ({ default: () => null }));
vi.mock("../components/SelectedExerciseList", () => ({ default: () => null }));
vi.mock("../components/PlannerControls", () => ({ default: () => null }));

import WorkoutPlanner from "./WorkoutPlanner";

afterEach(cleanup);

describe("WorkoutPlanner filters", () => {
  it("combines multiple category, muscle, and equipment selections", () => {
    render(
      <MemoryRouter>
        <WorkoutPlanner />
      </MemoryRouter>
    );

    expect(screen.getByText("Barbell Press")).toBeTruthy();
    expect(screen.getByText("Dumbbell Row")).toBeTruthy();
    expect(screen.getByText("Machine Leg Extension")).toBeTruthy();

    fireEvent.click(screen.getByText("Categories", { exact: true }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Push" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Pull" }));

    fireEvent.click(screen.getByText("Muscles", { exact: true }));
    const muscleOptions = screen.getByRole("group", { name: "Muscles options" });
    expect(within(muscleOptions).getByRole("checkbox", { name: "All" }).checked).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Chest" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Back" }));

    fireEvent.click(screen.getByText("Equipment", { exact: true }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Barbell" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Dumbbell" }));

    expect(screen.getByText("Equipment", { exact: true }).parentElement.getAttribute("aria-label"))
      .toBe("Equipment");
    expect(screen.queryByText("2 selected")).toBeNull();
    expect(screen.getByText("Barbell Press")).toBeTruthy();
    expect(screen.getByText("Dumbbell Row")).toBeTruthy();
    expect(screen.queryByText("Machine Leg Extension")).toBeNull();
  });
});
