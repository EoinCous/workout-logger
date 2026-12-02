import { useLocation } from 'react-router-dom';
import '../css/WorkoutSummary.css';
import BackButton from '../components/BackButton';
import { hydrateExercises } from '../utils/exerciseUtils';
import { useMemo, useState } from 'react';
import { useAuthentication } from '../context/AuthenticationContext';
import { fetchTemplates, insertTemplate } from '../supabase/supabaseWorkoutService';
import { useWorkout } from '../context/WorkoutContext';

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
  const workout = location.state?.workout;
  
  const { user } = useAuthentication(); 
  const { personalBests, setTemplates } = useWorkout();

  const [showTemplateInput, setShowTemplateInput] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateFeedback, setTemplateFeedback] = useState({ type: '', message: '' });
  const [isCopyingWorkout, setIsCopyingWorkout] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState({ type: '', message: '' });
  const hydratedExercises = useMemo(() => {
    return workout ? hydrateExercises(workout.exercises) : [];
  }, [workout]);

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

      setTemplateFeedback({ type: 'success', message: 'Template saved successfully!' });
      setShowTemplateInput(false);
    } catch (error) {
      console.error(error);
      setTemplateFeedback({ 
        type: 'error', 
        message: 'Failed to save. You may have reached the 5 template limit.' 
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
      <BackButton previousPage={'/history'} />
      <div className="summary-page fade-in">
        <div className="summary-container">
        <header className="summary-header">
          <div className="header-top">
            <span className="workout-date">{formattedDate}</span>
          </div>
          <h2 className="workout-title">{workout.type.charAt(0).toUpperCase() + workout.type.slice(1)} Workout</h2>
        </header>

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
          <div className="copy-workout-section">
            <button
              className="copy-workout-btn"
              onClick={handleCopyWorkout}
              disabled={isCopyingWorkout}
            >
              {isCopyingWorkout ? 'Copying...' : 'Copy Workout Results'}
            </button>
            {copyFeedback.message && (
              <p className={`template-feedback-msg ${copyFeedback.type}`} role="status">
                {copyFeedback.message}
              </p>
            )}
          </div>
          {!showTemplateInput && templateFeedback.type !== 'success' && (
            <button 
              className="save-template-trigger-btn"
              onClick={() => setShowTemplateInput(true)}
            >
              Save Workout as Template
            </button>
          )}

          {showTemplateInput && (
            <div className="template-input-container">
              <input
                type="text"
                placeholder="Name this template (e.g., Heavy Legs)"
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

        </div>
      </div>
    </>
  );
};

export default WorkoutSummary;