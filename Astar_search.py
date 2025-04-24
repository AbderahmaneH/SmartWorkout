import json
from collections import defaultdict
import os
import sys
import math
import heapq

MUSCLE_GROUPS = {
    "Chest": ["chest"],
    "Back": ["lats", "middle back", "traps", "lower back"],
    "Shoulders": ["shoulders", "neck"],
    "Arms": ["biceps", "triceps", "forearms"],
    "Core": ["abdominals"],
    "Legs": ["quadriceps", "hamstrings", "calves", "adductors", "abductors", "glutes"]
}

def safe_lower(s):
    return s.lower().strip() if s and isinstance(s, str) else ""

def load_exercises():
    try:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        json_path = os.path.join(base_dir, 'Dataset', 'exercises.json')

        if not os.path.exists(json_path):
            raise FileNotFoundError(f"exercises.json not found at {json_path}")

        with open(json_path, 'r') as f:
            data = json.load(f)

        required_fields = {'name', 'level', 'equipment', 'primaryMuscles', 'duration_seconds', 'intensity', 'cost'}
        validated_data = []

        for ex in data:
            if not all(field in ex and ex[field] is not None for field in required_fields):
                continue
            try:
                ex['duration_seconds'] = float(ex['duration_seconds'])
                ex['intensity'] = float(ex['intensity'])
                ex['cost'] = float(ex['cost'])
                if not isinstance(ex['primaryMuscles'], list) or not ex['primaryMuscles']:
                    continue
                validated_data.append(ex)
            except (ValueError, TypeError):
                continue
        return validated_data

    except Exception as e:
        print(f"Error loading exercises: {str(e)}")
        sys.exit(1)

EXERCISES = load_exercises()

def get_intensity_range(level):
    level = safe_lower(level)
    return {
        'beginner': (2, 3),
        'intermediate': (3, 4),
        'expert': (4, 5)
    }.get(level, (0, 5))

def expand_target_muscles(target_muscles):
    expanded = set()
    for muscle in target_muscles or []:
        muscle_lower = safe_lower(muscle)
        if muscle_lower in map(safe_lower, MUSCLE_GROUPS.keys()):
            key = next(k for k in MUSCLE_GROUPS if safe_lower(k) == muscle_lower)
            expanded.update(MUSCLE_GROUPS[key])
        else:
            expanded.add(muscle)
    return list(expanded)

def filter_exercises(equipments, level, target_muscles):
    ALL_EQUIPMENTS = {"bands", "barbell", "body only", "cable", "dumbbell", "e-z curl bar", "exercise ball", "foam roll", "kettlebells", "machine", "medicine ball", "other"}

    min_int, max_int = get_intensity_range(level)
    norm_level = safe_lower(level)
    norm_muscles = [safe_lower(m) for m in expand_target_muscles(target_muscles)]
    norm_equip = [safe_lower(e) for e in (equipments or [])] or list(ALL_EQUIPMENTS)
    if 'any' in norm_equip:
        norm_equip = list(ALL_EQUIPMENTS)
    elif 'body only' not in norm_equip:
        norm_equip.append('body only')

    return [
        ex for ex in EXERCISES
        if safe_lower(ex['equipment']) in norm_equip
        and safe_lower(ex['level']) == norm_level
        and any(safe_lower(m) in norm_muscles for m in ex.get('primaryMuscles', []))
        and min_int <= ex.get('intensity', 0) <= max_int
    ]

def calculate_max_cost(duration, level):
    level_multipliers = {'beginner': 32, 'intermediate': 40, 'expert': 50}
    norm_level = safe_lower(level) if level else 'beginner'
    return (float(duration) / 500) * level_multipliers.get(norm_level, 32)

def is_goal_state(path, target_duration, max_cost):
    if not path:
        return False
    try:
        total_duration = sum(float(ex['duration_seconds']) for ex in path)
        total_cost = sum(float(ex['cost']) for ex in path)
        duration_ratio = total_duration / target_duration
        cost_ratio = total_cost / max_cost
        return 0.9 <= duration_ratio <= 1.1 and 0.95 <= cost_ratio <= 1.05 and 1.8 <= duration_ratio + cost_ratio <= 2.2
    except Exception:
        return False

def a_star_search(initial_state, target_duration, max_cost, valid_exercises, allow_repeats=False):
    frontier = [(0, 0, initial_state)]
    explored = set()

    while frontier:
        f_score, g_score, current_path = heapq.heappop(frontier)
        path_tuple = tuple(ex['name'] for ex in current_path)
        if path_tuple in explored:
            continue
        explored.add(path_tuple)

        if is_goal_state(current_path, target_duration, max_cost):
            return current_path

        total_dur = sum(ex['duration_seconds'] for ex in current_path)
        total_cost = sum(ex['cost'] for ex in current_path)

        for exercise in valid_exercises:
            if not allow_repeats and exercise['name'] in path_tuple:
                continue

            new_path = current_path + [exercise]
            new_duration = total_dur + exercise['duration_seconds']
            new_cost = total_cost + exercise['cost']

            if new_duration > target_duration * 1.1 or new_cost > max_cost * 1.05:
                continue

            remaining_duration = target_duration - new_duration

            feasible = [ex for ex in valid_exercises if ex['duration_seconds'] <= remaining_duration]
            avg_cost_per_sec = sum((ex['cost']/ex['duration_seconds']) for ex in feasible) / len(feasible) if feasible else 0
            h_score = remaining_duration * avg_cost_per_sec * 0.5

            heapq.heappush(frontier, (new_cost + h_score, new_cost, new_path))

    return None

def display_exercise_plan(plan_names, target_duration, level):
    exercises = [ex for ex in EXERCISES if ex['name'] in plan_names]
    if not exercises:
        return "No valid exercise plan found matching all criteria"

    output = ["\n=== OPTIMAL EXERCISE PLAN ==="]
    total_duration = 0
    total_cost = 0

    for i, ex in enumerate(exercises, 1):
        main_group = next((g for g, ms in MUSCLE_GROUPS.items() if any(safe_lower(m) in map(safe_lower, ms) for m in ex['primaryMuscles'])), "Various")
        output += [
            f"\nExercise {i}: {ex['name']}",
            f"  • Main Muscle Group: {main_group}",
            f"  • Specific Muscles: {', '.join(ex['primaryMuscles'])}",
            f"  • Equipment: {ex['equipment']}",
            f"  • Level: {ex['level']}",
            f"  • Duration: {ex['duration_seconds']:.0f}s",
            f"  • Intensity: {ex['intensity']}",
            f"  • Cost: {ex['cost']:.2f}"
        ]
        total_duration += ex['duration_seconds']
        total_cost += ex['cost']

    max_cost = calculate_max_cost(target_duration, level)
    ratio = (total_cost/max_cost) + (total_duration/target_duration) if max_cost > 0 else 0

    output += [
        "\n=== SUMMARY ===",
        f"Total Duration: {total_duration:.0f}s ({total_duration/60:.1f} minutes)",
        f"Target Duration: {target_duration:.0f}s",
        f"Total Cost: {total_cost:.2f}",
        f"Max Recommended Cost ({level}): {max_cost:.2f}",
        f"Goal Ratio: {ratio:.3f} (Target: 1.900-2.000)"
    ]

    return '\n'.join(output)

if __name__ == "__main__":
    config = {
        'equipments': ["dumbbell", "body only", "barbell"],
        'level': "beginner",
        'target_muscles': ["Back"],
        'target_duration': 3300
    }

    valid_exercises = filter_exercises(config['equipments'], config['level'], config['target_muscles'])
    initial_plan = []
    max_cost = calculate_max_cost(config['target_duration'], config['level'])

    optimal_plan = a_star_search(initial_plan, config['target_duration'], max_cost, valid_exercises, allow_repeats=False)

    if optimal_plan:
        plan_names = [ex['name'] for ex in optimal_plan]
        print(display_exercise_plan(plan_names, config['target_duration'], config['level']))
    else:
        print("No optimal workout plan found matching the criteria.")
