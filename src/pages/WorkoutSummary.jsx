import { useLocation } from 'react-router-dom';
import '../css/WorkoutSummary.css';
import BackButton from '../components/BackButton';
import { hydrateExercises } from '../utils/exerciseUtils';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuthentication } from '../context/AuthenticationContext';
import { fetchTemplates, insertTemplate, updateWorkout } from '../supabase/supabaseWorkoutService';
import { useWorkout } from '../context/WorkoutContext';
import exercisesData from '../data/exercises.json';

const formatDuration = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const formatWorkoutForClipboard = (workout, exercises) => {
  const workoutType = workout.type.charAt(0).toUpperCase() + workout.type.slice(1);
  const exerciseDetails = exercises.map((exercise) => [
    exercise.name,
    ...exercise.sets.map((set, index) => {
      const weight = set.weight ? `${set.weight} kg` : 'Weight not recorded';
      const measure = exercise.trackingType === 'time'
        ? formatDuration(set.seconds)
        : `${set.reps} reps`;
      return `  Set ${index + 1}: ${weight} | ${measure}`;
    }),
  ].join('\n'));

  return [`${workoutType} Workout`, ...exerciseDetails].join('\n\n');
};

const WorkoutSummary = () => {
  const location = useLocation();
  const [workout, setWorkout] = useState(location.state?.workout);
  
  const { user } = useAuthentication(); 
  const { personalBests, setPersonalBests, setTemplates, setWorkouts } = useWorkout();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editFeedback, setEditFeedback] = useState({ type: '', message: '' });
  const [exerciseToAdd, setExerciseToAdd] = useState('');

  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateFeedback, setTemplateFeedback] = useState({ type: '', message: '' });
  const [isCopyingWorkout, setIsCopyingWorkout] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState({ type: '', message: '' });
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const actionMenuRef = useRef(null);
  const hydratedExercises = useMemo(() => {
    return workout ? hydrateExercises(workout.exercises) : [];
  }, [workout]);

  useEffect(() => {
    if (!isActionMenuOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!actionMenuRef.current?.contains(event.target)) {
        setIsActionMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsActionMenuOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isActionMenuOpen]);

  const startEditing = () => {
    setDraft({
      notes: workout.notes || '',
      exercises: workout.exercises.map((exercise) => {
        const definition = exercisesData.find((item) => item.id === exercise.id);
        return {
          ...definition,
          id: exercise.id,
          sets: (exercise.sets || []).map((set) => ({
            weight: set.weight ?? '',
            reps: set.reps ?? '',
            seconds: set.seconds ?? 0,
          })),
        };
      }),
    });
    setEditFeedback({ type: '', message: '' });
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setDraft(null);
    setExerciseToAdd('');
    setEditFeedback({ type: '', message: '' });
  };

  const updateDraftSet = (exerciseIndex, setIndex, field, value) => {
    setDraft((current) => ({
      ...current,
      exercises: current.exercises.map((exercise, index) =>
        index === exerciseIndex
          ? {
              ...exercise,
              sets: exercise.sets.map((set, currentSetIndex) =>
                currentSetIndex === setIndex ? { ...set, [field]: value } : set
              ),
            }
          : exercise
      ),
    }));
  };

  const removeDraftSet = (exerciseIndex, setIndex) => {
    setDraft((current) => ({
      ...current,
      exercises: current.exercises.map((exercise, index) =>
        index === exerciseIndex
          ? { ...exercise, sets: exercise.sets.filter((_, currentSetIndex) => currentSetIndex !== setIndex) }
          : exercise
      ),
    }));
  };

  const addDraftSet = (exerciseIndex) => {
    setDraft((current) => ({
      ...current,
      exercises: current.exercises.map((exercise, index) =>
        index === exerciseIndex
          ? {
              ...exercise,
              sets: [
                ...exercise.sets,
                exercise.trackingType === 'time'
                  ? { weight: '', seconds: 0 }
                  : { weight: '', reps: '' },
              ],
            }
          : exercise
      ),
    }));
  };

  const removeDraftExercise = (exerciseIndex) => {
    setDraft((current) => ({
      ...current,
      exercises: current.exercises.filter((_, index) => index !== exerciseIndex),
    }));
  };

  const addDraftExercise = () => {
    if (!exerciseToAdd) return;
    const definition = exercisesData.find((exercise) => exercise.id === exerciseToAdd);
    if (!definition || draft.exercises.some((exercise) => exercise.id === exerciseToAdd)) return;

    setDraft((current) => ({
      ...current,
      exercises: [
        ...current.exercises,
        {
          ...definition,
          sets: definition.trackingType === 'time'
            ? [{ weight: '', seconds: 0 }]
            : [{ weight: '', reps: '' }],
        },
      ],
    }));
    setExerciseToAdd('');
  };

  const saveWorkoutEdit = async () => {
    if (!draft || !workout?.id) {
      setEditFeedback({ type: 'error', message: 'This workout cannot be edited.' });
      return;
    }

    setIsSavingEdit(true);
    setEditFeedback({ type: '', message: '' });

    try {
      const updatedWorkout = {
        id: workout.id,
        completedAt: workout.completedAt,
        notes: draft.notes,
        exercises: draft.exercises
          .map((exercise) => ({
            id: exercise.id,
            sets: exercise.sets
              .filter((set) => {
                if (exercise.trackingType === 'time') return Number(set.seconds) > 0;
                return set.reps !== '' && Number(set.reps) >= 0;
              })
              .map((set) => exercise.trackingType === 'time'
                ? {
                    weight: set.weight === '' ? 0 : Number(set.weight),
                    seconds: Number(set.seconds),
                  }
                : {
                    weight: set.weight === '' ? 0 : Number(set.weight),
                    reps: Number(set.reps),
                  }),
          }))
          .filter((exercise) => exercise.sets.length > 0),
      };

      const result = await updateWorkout(user.id, updatedWorkout);
      setWorkout(result.workout);
      setWorkouts((current) =>
        current.map((item) => item.id === result.workout.id ? result.workout : item)
      );
      setPersonalBests(result.personalBests);
      setIsEditing(false);
      setDraft(null);
      setExerciseToAdd('');
      setEditFeedback({ type: 'success', message: 'Workout updated.' });
    } catch (error) {
      console.error('Failed to update workout:', error);
      setEditFeedback({
        type: 'error',
        message: error?.code === 'WORKOUT_NOT_UPDATED'
          ? error.message
          : 'Unable to update workout. Please try again.',
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCopyWorkout = async () => {
    setIsCopyingWorkout(true);
    setCopyFeedback({ type: '', message: '' });

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable.');
      }

      await navigator.clipboard.writeText(
        formatWorkoutForClipboard(workout, hydratedExercises),
      );
      setCopyFeedback({ type: 'success', message: 'Workout copied to clipboard.' });
    } catch (error) {
      console.error(error);
      setCopyFeedback({
        type: 'error',
        message: 'Unable to copy workout. Check clipboard permissions and try again.',
      });
    } finally {
      setIsCopyingWorkout(false);
    }
  };

  const stats = useMemo(() => {
    if (!workout) return { volume: 0, sets: 0, duration: 0 };

    const durationMs = new Date(workout.completedAt) - new Date(workout.date);
    const durationMins = Math.round(durationMs / 1000 / 60);

    let totalVolume = 0;
    let totalSets = 0;

    hydratedExercises.forEach(exercise => {
      exercise.sets.forEach(set => {
        totalSets++;
        if (set.weight && set.reps) {
          totalVolume += parseFloat(set.weight) * parseFloat(set.reps);
        }
      });
    });

    return { volume: totalVolume, sets: totalSets, duration: durationMins };
  }, [workout, hydratedExercises]);
  const workoutPersonalBests = useMemo(
    () => personalBests.filter(
      (personalBest) => personalBest.achievedInWorkoutId === workout?.id,
    ),
    [personalBests, workout?.id],
  );
  const handleSaveTemplate = async () => {
    if (!templateName.trim()) return;
    
    setIsSavingTemplate(true);
    setTemplateFeedback({ type: '', message: '' });

    try {
      const templateExercises = workout.exercises.map(ex => ({
        id: ex.id,
      }));
      const templateType = workout.type;

      const newTemplate = {
        name: templateName.trim(),
        exercises: templateExercises,
        type: templateType
      };

      await insertTemplate(user?.id, newTemplate);

      const fetchedTemplates = await fetchTemplates(user?.id);
      setTemplates(fetchedTemplates);

      setTemplateFeedback({ type: 'success', message: 'Routine saved successfully!' });
      setShowTemplateInput(false);
    } catch (error) {
      console.error(error);
      setTemplateFeedback({ 
        type: 'error', 
        message: 'Failed to save. You may have reached the 7 routine limit.'
      });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  if (!workout) {
    return (
      <>
        <BackButton previousPage={'/history'} />
        <div className="summary-page">
          <p className="not-found">Workout not found.</p>
        </div>
      </>
    );
  }

  const formattedDate = new Date(workout.date).toLocaleDateString(undefined, {
    weekday: 'long', year: 'numeric', month: 'short', day: 'numeric'
  });

  return (
    <>
      <div className="summary-page fade-in">
        <div className="summary-container">
          <div className="summary-sticky-header">
            <BackButton previousPage={'/history'} />
            <header className="summary-header">
              <div className="header-top">
                <span className="workout-date">{formattedDate}</span>
                {!isEditing && (
                  <div className="workout-actions-menu" ref={actionMenuRef}>
                    <button
                      type="button"
                      className="workout-actions-trigger"
                      aria-label="Workout actions"
                      aria-haspopup="menu"
                      aria-expanded={isActionMenuOpen}
                      onClick={() => setIsActionMenuOpen((isOpen) => !isOpen)}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="5" cy="12" r="1.8" />
                        <circle cx="12" cy="12" r="1.8" />
                        <circle cx="19" cy="12" r="1.8" />
                      </svg>
                    </button>
                    {isActionMenuOpen && (
                      <div className="workout-actions-dropdown" role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsActionMenuOpen(false);
                            handleCopyWorkout();
                          }}
                          disabled={isCopyingWorkout}
                        >
                          Copy Workout Results
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsActionMenuOpen(false);
                            setTemplateFeedback({ type: '', message: '' });
                            setShowTemplateInput(true);
                          }}
                          disabled={templateFeedback.type === 'success'}
                        >
                          Save as Routine
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsActionMenuOpen(false);
                            startEditing();
                          }}
                        >
                          Edit Workout
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <h2 className="workout-title">{workout.type.charAt(0).toUpperCase() + workout.type.slice(1)} Workout</h2>
            </header>
          </div>

        {isEditing && draft ? (
          <section className="workout-edit-panel">
            <div className="edit-exercise-list">
              {draft.exercises.map((exercise, exerciseIndex) => (
                <article className="edit-exercise-card" key={exercise.id}>
                  <div className="edit-exercise-header">
                    <h3>{exercise.name || exercise.id}</h3>
                    <button
                      type="button"
                      className="remove-exercise-btn"
                      onClick={() => removeDraftExercise(exerciseIndex)}
                    >
                      Remove
                    </button>
                  </div>

                  {exercise.sets.map((set, setIndex) => (
                    <div className="edit-set-row" key={`${exercise.id}-${setIndex}`}>
                      <span className="edit-set-number">Set {setIndex + 1}</span>
                      <label>
                        kg
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={set.weight}
                          onChange={(event) =>
                            updateDraftSet(exerciseIndex, setIndex, 'weight', event.target.value)
                          }
                        />
                      </label>
                      {exercise.trackingType === 'time' ? (
                        <label>
                          Seconds
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={set.seconds}
                            onChange={(event) =>
                              updateDraftSet(exerciseIndex, setIndex, 'seconds', event.target.value)
                            }
                          />
                        </label>
                      ) : (
                        <label>
                          Reps
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={set.reps}
                            onChange={(event) =>
                              updateDraftSet(exerciseIndex, setIndex, 'reps', event.target.value)
                            }
                          />
                        </label>
                      )}
                      <button
                        type="button"
                        className="remove-set-btn"
                        onClick={() => removeDraftSet(exerciseIndex, setIndex)}
                        aria-label={`Remove set ${setIndex + 1} from ${exercise.name || exercise.id}`}
                      >
                        Delete
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    className="add-set-btn"
                    onClick={() => addDraftSet(exerciseIndex)}
                  >
                    + Add Set
                  </button>
                </article>
              ))}
            </div>

            <div className="edit-add-exercise">
              <label>
                Add exercise
                <select
                  value={exerciseToAdd}
                  onChange={(event) => setExerciseToAdd(event.target.value)}
                >
                  <option value="">Select exercise...</option>
                  {[...exercisesData]
                    .sort((first, second) => first.name.localeCompare(second.name))
                    .map((exercise) => (
                      <option key={exercise.id} value={exercise.id}>{exercise.name}</option>
                    ))}
                </select>
              </label>
              <button type="button" onClick={addDraftExercise} disabled={!exerciseToAdd}>
                Add
              </button>
            </div>

            <label className="edit-notes">
              Notes
              <textarea
                value={draft.notes}
                maxLength={500}
                onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
              />
            </label>

            {editFeedback.message && (
              <p className={`template-feedback-msg ${editFeedback.type}`} role="status">
                {editFeedback.message}
              </p>
            )}
            <div className="edit-workout-actions">
              <button type="button" onClick={cancelEditing} disabled={isSavingEdit}>
                Cancel
              </button>
              <button
                type="button"
                className="save-edit-btn"
                onClick={saveWorkoutEdit}
                disabled={isSavingEdit}
              >
                {isSavingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </section>
        ) : (
        <>
        {/* Stats Grid */}
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Duration</span>
            <span className="stat-value">{stats.duration}<span className="stat-unit">m</span></span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Volume</span>
            <span className="stat-value">{stats.volume}<span className="stat-unit">kg</span></span>
          </div>
          <div className="stat-card">
            <span className="stat-label">Sets</span>
            <span className="stat-value">{stats.sets}</span>
          </div>
        </div>

        {/* Personal Bests Section */}
        {workoutPersonalBests.length > 0 && (
          <div className="new-pbs">
            <h3>🏆 Personal Best</h3>
            <div className="pb-grid">
              {workoutPersonalBests.map(pb => (
                <div key={`${pb.exerciseId}-${pb.date}`} className="pb-card">
                  <span className="pb-exercise">{pb.name}</span>
                  <span className="pb-value">
                    {pb.trackingType === 'time'
                      ? `${formatDuration(pb.seconds)} best time${pb.weight > 0 ? ` · ${pb.weight} kg` : ''}`
                      : `${pb.weight}kg × ${pb.reps}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Exercise List */}
        <div className="summary-exercise-list">
          {hydratedExercises.map((exercise, i) => (
            <div key={exercise.id || i} className="exercise-summary-card">
              <div className="ex-header">
                <span className="ex-number">{i + 1}</span>
                <h3 className='exercise-name'>{exercise.name}</h3>
              </div>

              <div className="sets-table">
                <div className="sets-header">
                  <span>Set</span>
                  <span>kg</span>
                  <span>{exercise.trackingType === 'time' ? 'Duration' : 'Reps'}</span>
                </div>
                {exercise.sets.map((set, setIndex) => (
                  <div key={setIndex} className="set-row">
                    <span className="set-num">{setIndex + 1}</span>
                    <span className="set-weight">{set.weight || '-'}</span>
                    <span className="set-reps">
                      {exercise.trackingType === 'time'
                        ? `${Math.floor(set.seconds / 60)}:${String(set.seconds % 60).padStart(2, '0')}`
                        : set.reps}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Notes Section */}
        {workout.notes && (
          <div className="workout-notes-summary">
            <h3>📝 Notes</h3>
            <p>{workout.notes}</p>
          </div>
        )}

        <div className="summary-actions">
          {copyFeedback.message && (
            <p className={`template-feedback-msg ${copyFeedback.type}`} role="status">
              {copyFeedback.message}
            </p>
          )}

          {showTemplateInput && (
            <div className="template-input-container">
              <input
                type="text"
                placeholder="Name this routine (e.g. Heavy Legs, Upperbody, ...)"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                maxLength={30}
                autoFocus
              />
              <div className="template-actions">
                <button 
                  className="confirm-template-btn"
                  onClick={handleSaveTemplate}
                  disabled={isSavingTemplate || !templateName.trim()}
                >
                  {isSavingTemplate ? "Saving..." : "Save"}
                </button>
                <button 
                  className="cancel-template-btn"
                  onClick={() => setShowTemplateInput(false)}
                  disabled={isSavingTemplate}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {templateFeedback.message && (
            <p className={`template-feedback-msg ${templateFeedback.type}`}>
              {templateFeedback.message}
            </p>
          )}
        </div>
        </>
        )}

        </div>
      </div>
    </>
  );
};

export default WorkoutSummary;