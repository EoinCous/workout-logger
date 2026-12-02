import { memo } from "react";
import { Link } from "react-router-dom";

const WorkoutExerciseCard = memo(({ exercise, onInputChange, onAddSet, onCopyLastSet, onRemoveSet }) => {
  const { id, name, sets, newReps, newMinutes, newSeconds, newWeight, trackingType } = exercise;
  const isTimedExercise = trackingType === "time";

  return (
    <div className="exercise-log-card">
      <div className="card-header">
        <div className="exercise-heading">
          <h3>
            <Link
              to={`/exercise/${id}`}
              state={{ from: '/workout' }}
              className="exercise-link"
              aria-label={`Open ${name} exercise details`}
              title={`Open ${name} exercise details`}
            >
              <span>{name}</span>
            </Link>
          </h3>
        </div>
        {sets.length > 0 && (
          <button
            type="button"
            className="copy-set-btn"
            onClick={() => onCopyLastSet(id)}
            title="Instant copy last set"
          >
            <span aria-hidden="true">↻</span> Copy Last Set
          </button>
        )}
      </div>

      {sets.length > 0 && (
        <div className="sets-container">
          <div className="set-row-header">
            <span>Set</span>
            <span>Weight</span>
            <span>{isTimedExercise ? "Duration" : "Reps"}</span>
            <span>Action</span>
          </div>
          {sets.map((set, index) => (
            <div key={index} className="set-row-item">
              <span className="set-index-label">{index + 1}</span>
              <span>{set.weight} kg</span>
              <span>
                {isTimedExercise
                  ? `${Math.floor(set.seconds / 60)}:${String(set.seconds % 60).padStart(2, "0")}`
                  : `${set.reps} reps`}
              </span>
              <button
                type="button"
                className="remove-set-btn"
                onClick={() => onRemoveSet(id, index)}
                aria-label="Remove set"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      <form
        className="add-set-form"
        onSubmit={(event) => {
          event.preventDefault();
          onAddSet(id);
        }}
      >
        <div className="input-group">
          <label className="set-field">
            <input
              type="number"
              step="any"
              inputMode="decimal"
              placeholder="Weight (kg)"
              aria-label="Weight (kg)"
              value={newWeight}
              onChange={(event) => onInputChange(id, "newWeight", event.target.value)}
            />
          </label>
          {isTimedExercise ? (
            <>
              <label className="set-field">
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  placeholder="Minutes"
                  aria-label="Minutes"
                  value={newMinutes ?? ""}
                  onChange={(event) => onInputChange(id, "newMinutes", event.target.value)}
                />
              </label>
              <label className="set-field">
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  placeholder="Seconds"
                  aria-label="Seconds"
                  value={newSeconds ?? ""}
                  onChange={(event) => onInputChange(id, "newSeconds", event.target.value)}
                />
              </label>
            </>
          ) : (
            <label className="set-field">
              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                placeholder="Reps"
                aria-label="Reps"
                value={newReps}
                required={newWeight !== ""}
                onChange={(event) => onInputChange(id, "newReps", event.target.value)}
              />
            </label>
          )}
        </div>
        <button
          type="submit"
          className="submit-set-btn"
          disabled={isTimedExercise ? !newMinutes && !newSeconds : !newReps}
        >
          + Add Set
        </button>
      </form>
    </div>
  );
});

export default WorkoutExerciseCard;
