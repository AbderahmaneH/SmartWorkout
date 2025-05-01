import random
from utility_functions import EXERCISES, safe_lower, get_intensity_range, expand_target_muscles

def get_exercises_for_constraints(muscles, equipment, level, max_duration):
    """
    CSP: Smart constraint softening + muscle aliasing via expand_target_muscles().
    Always returns a rich, valid list of exercises.
    """
    # Expand muscle group aliases (e.g. 'Legs' → 'quads', 'glutes', etc.)
    target_muscles = set(safe_lower(m) for m in expand_target_muscles(muscles))
    norm_level = safe_lower(level)
    norm_equip = set(safe_lower(e) for e in equipment)

    if 'any' in norm_equip:
        norm_equip = {
            "bands", "barbell", "body only", "cable", "dumbbell",
            "e-z curl bar", "exercise ball", "foam roll", "kettlebells",
            "machine", "medicine ball", "other"
        }

    min_int, max_int = get_intensity_range(level)

    def filter_exercises(strict_level=True, primary_only=True, strict_intensity=True):
        pool = []
        for ex in EXERCISES:
            try:
                if safe_lower(ex.get('equipment')) not in norm_equip:
                    continue

                if strict_level and safe_lower(ex.get('level')) != norm_level:
                    continue

                # Check muscles
                muscles_to_check = ex.get('primaryMuscles', [])
                if not primary_only:
                    muscles_to_check += ex.get('secondaryMuscles', [])
                muscle_matches = set(safe_lower(m) for m in muscles_to_check)
                if not target_muscles.intersection(muscle_matches):
                    continue

                if strict_intensity:
                    intensity = ex.get('intensity', 0)
                    if not (min_int <= intensity <= max_int):
                        continue

                pool.append(ex)
            except:
                continue
        return pool

    # Try multiple levels of constraints
    attempts = [
        (True, True, True),    # strict all
        (True, False, True),   # relax muscle: include secondary
        (False, False, True),  # relax level
        (False, False, False), # relax intensity too
    ]

    valid_exercises = []
    for strict_level, primary_only, strict_intensity in attempts:
        valid_exercises = filter_exercises(strict_level, primary_only, strict_intensity)
        if valid_exercises:
            break

    # Final fallback: return anything loosely related to target muscles
    if not valid_exercises:
        valid_exercises = [
            ex for ex in EXERCISES
            if target_muscles.intersection(
                set(safe_lower(m) for m in ex.get('primaryMuscles', []) + ex.get('secondaryMuscles', []))
            )
        ]

    if not valid_exercises:
        return []

    # Shuffle and sort by efficiency
    random.shuffle(valid_exercises)
    valid_exercises.sort(key=lambda ex: (ex['cost'], ex['duration_seconds']))

    # Select 4–8 exercises to fill ~90–115% of the time
    selected = []
    total_time = 0

    for ex in valid_exercises:
        name = ex['name']
        dur = ex.get('duration_seconds', 0)
        if name in [e['name'] for e in selected]:
            continue
        if total_time + dur > max_duration * 1.15:
            continue
        selected.append(ex)
        total_time += dur
        if len(selected) >= 8 or total_time >= max_duration * 0.9:
            break

    # Ensure minimum of 4
    if len(selected) < 4:
        for ex in valid_exercises:
            if ex['name'] in [e['name'] for e in selected]:
                continue
            selected.append(ex)
            total_time += ex.get('duration_seconds', 0)
            if len(selected) >= 4:
                break

    return selected

def csp_exercise_planner(equipments, level, target_muscles, target_duration):
    result = get_exercises_for_constraints(
        muscles=target_muscles,
        equipment=equipments,
        level=level,
        max_duration=target_duration
    )
    return [ex['name'] for ex in result] if result else []
