import json
from collections import deque, defaultdict
import os
import sys
import math
import heapq
import time

# Muscle group mapping
MUSCLE_GROUPS = {
    "Chest": ["chest"],
    "Back": ["lats", "middle back", "traps", "lower back"],
    "Shoulders": ["shoulders", "neck"],
    "Arms": ["biceps", "triceps", "forearms"],
    "Core": ["abdominals"],
    "Legs": ["quadriceps", "hamstrings", "calves", "adductors", "abductors", "glutes"]
}

def safe_lower(s):
    """Safely convert string to lowercase handling None"""
    return s.lower().strip() if s and isinstance(s, str) else ""

def load_exercises():
    """Safely load and validate exercise data with null checks"""
    try:
        base_dir = os.path.dirname(os.path.abspath(__file__))
        json_path = os.path.join(base_dir, 'Dataset/exercises.json')

        if not os.path.exists(json_path):
            raise FileNotFoundError(f"exercises.json not found at {json_path}")

        with open(json_path, 'r') as f:
            data = json.load(f)

        if not isinstance(data, list):
            raise ValueError("Expected list of exercises in JSON")

        required_fields = {
            'name', 'level', 'equipment', 'primaryMuscles',
            'duration_seconds', 'intensity', 'cost'
        }

        validated_data = []
        for ex in data:
            # Skip if missing required fields
            if not all(field in ex for field in required_fields):
                continue

            # Skip if any required field is None
            if any(ex[field] is None for field in required_fields):
                continue

            try:
                # Convert and validate numeric fields
                ex['duration_seconds'] = float(ex['duration_seconds'])
                ex['intensity'] = float(ex['intensity'])
                ex['cost'] = float(ex['cost'])

                # Ensure primaryMuscles is a non-empty list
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
    """Get intensity range with null-safe level checking"""
    if not level:
        return (0, 5)

    level = safe_lower(level)
    ranges = {
        'beginner': (2, 3),
        'intermediate': (3, 4),
        'expert': (4, 5)
    }
    return ranges.get(level, (0, 5))

def expand_target_muscles(target_muscles):
    """Expand main muscle groups with null safety"""
    if not target_muscles:
        return []

    expanded = set()
    for muscle in target_muscles:
        if not muscle:
            continue
        muscle_lower = safe_lower(muscle)
        if muscle_lower in map(safe_lower, MUSCLE_GROUPS.keys()):
            key = next(k for k in MUSCLE_GROUPS if safe_lower(k) == muscle_lower)
            expanded.update(MUSCLE_GROUPS[key])
        else:
            expanded.add(muscle)
    return list(expanded)

def filter_exercises(equipments, level, target_muscles):
    """Null-safe exercise filtering with special equipment handling"""
    if not level or not target_muscles:
        return []

    # Define all valid equipment types
    ALL_EQUIPMENTS = {
        "bands", "barbell", "body only", "cable", "dumbbell",
        "e-z curl bar", "exercise ball", "foam roll", "kettlebells",
        "machine", "medicine ball", "other"
    }

    min_int, max_int = get_intensity_range(level)
    expanded_muscles = expand_target_muscles(target_muscles)
    norm_level = safe_lower(level)
    norm_muscles = [safe_lower(m) for m in expanded_muscles]

    # Handle equipment selection
    if not equipments:
        norm_equip = list(ALL_EQUIPMENTS)  # If no equipment specified, use all
    else:
        norm_equip = [safe_lower(e) for e in equipments]
        if 'any' in norm_equip:
            norm_equip = list(ALL_EQUIPMENTS)  # 'any' means all equipment
        elif 'body only' not in norm_equip:
            norm_equip.append('body only')  # Always include body only

    valid_exercises = []

    for ex in EXERCISES:
        # Get exercise fields with null checks
        ex_equip = safe_lower(ex.get('equipment'))
        ex_level = safe_lower(ex.get('level'))
        ex_muscles = [safe_lower(m) for m in ex.get('primaryMuscles', [])]
        ex_intensity = ex.get('intensity', 0)

        # Check filters
        if ex_equip not in norm_equip:
            continue
        if ex_level != norm_level:
            continue
        if not any(m in norm_muscles for m in ex_muscles):
            continue
        if not (min_int <= ex_intensity <= max_int):
            continue

        valid_exercises.append(ex)

    return valid_exercises

def calculate_max_cost(duration, level):
    """Calculate max cost based on duration and user level"""
    try:
        duration = float(duration)
        if duration <= 0:
            return float('inf')

        level_multipliers = {
            'beginner': 32,
            'intermediate': 40,
            'expert': 50
        }

        norm_level = safe_lower(level) if level else 'beginner'
        multiplier = level_multipliers.get(norm_level, 32)  # Default to beginner

        return (duration / 500) * multiplier

    except (ValueError, TypeError):
        return float('inf')
    """
def objective_function(path, target_duration, max_cost):
    if not path or target_duration <= 0 or max_cost <= 0:
        return float('inf')

    total_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
    total_cost = sum(float(ex.get('cost', 0)) for ex in path)

    duration_ratio = total_duration / target_duration
    cost_ratio = total_cost / max_cost

    combined_ratio = 1.1 * duration_ratio + 0.9 * cost_ratio  # Increased weight for duration
    return combined_ratio
"""
def objective_function(path, target_duration, max_cost):
    if not path or target_duration <= 0 or max_cost <= 0:
        return float('inf')

    total_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
    total_cost = sum(float(ex.get('cost', 0)) for ex in path)

    duration_ratio = total_duration / target_duration
    cost_ratio = total_cost / max_cost

    combined_ratio = duration_ratio + cost_ratio
    return combined_ratio


def is_goal_state(path, target_duration, max_cost):
    if not path:
        return False

    try:
        total_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
        total_cost = sum(float(ex.get('cost', 0)) for ex in path)

        duration_ratio = total_duration / target_duration if target_duration > 0 else float('inf')
        cost_ratio = total_cost / max_cost if max_cost > 0 else float('inf')

        # First check if both are within individual bounds
        if not (0.75 <= duration_ratio <= 1.25) or not (0.85 <= cost_ratio <= 1.15):
            return False

        combined_ratio = objective_function(path, target_duration, max_cost)

        return 1.6 <= combined_ratio <= 2.4

    except Exception:
        return False

def get_neighbors(current_path):
    neighbors = []
    current_exercise_names = {ex['name'] for ex in current_path}
    for exercise in filter_exercises(config['equipments'], config['level'], config['target_muscles']):
        if exercise['name'] not in current_exercise_names:
            neighbors.append(exercise)
    return neighbors


def heuristic(current_path, target_duration, max_cost, possible_exercises):
    """
    Estimates the minimum number of additional exercises needed to potentially reach a goal state.
    """
    current_duration = sum(float(ex.get('duration_seconds', 0)) for ex in current_path)
    current_cost = sum(float(ex.get('cost', 0)) for ex in current_path)

    remaining_duration_needed = max(0, target_duration - current_duration)
    remaining_cost_budget = max(0, max_cost - current_cost)

    if not possible_exercises:
        return float('inf') # Cannot reach goal if no more exercises

    relevant_exercises = [
        ex for ex in possible_exercises
        if ex.get('duration_seconds', 0) > 0 and ex.get('cost', 0) <= remaining_cost_budget
    ]

    if not relevant_exercises:
        avg_duration = sum(ex.get('duration_seconds', 0) for ex in possible_exercises) / len(possible_exercises) if possible_exercises else 0
        if avg_duration > 0:
            return math.ceil(remaining_duration_needed / avg_duration)
        else:
            return float('inf')

    best_exercise = max(relevant_exercises, key=lambda ex: ex.get('duration_seconds', 0), default=None)

    if best_exercise:
        return math.ceil(remaining_duration_needed / best_exercise.get('duration_seconds', 0))
    else:
        return float('inf')

def a_star_search(start_node, get_neighbors_func, heuristic_func, is_goal_func, target_duration, max_cost, timeout_seconds=60):
    exercises = filter_exercises(config['equipments'], config['level'], config['target_muscles'])
    exercises.sort(
        key=lambda x: (
            -x.get('intensity', 0),
            abs(x.get('duration_seconds', 0) - target_duration/3)
        )
    )
    initial_exercises = exercises[:min(50, len(exercises))] # Take the top 50 or fewer

    open_set = []
    came_from = {}
    g_score = defaultdict(lambda: float('inf'))
    start_time = time.time()
    best_solution = None
    best_solution_objective = float('inf')

    initial_best_objective_threshold = 2.5 # Adjust this value
    for ex in initial_exercises:
        initial_path = [ex]
        initial_path_names = (ex['name'],)
        g_score[initial_path_names] = 1
        f_score = 1 + heuristic_func(initial_path, target_duration, max_cost, EXERCISES)
        heapq.heappush(open_set, (f_score, 1, initial_path_names))
        came_from[initial_path_names] = tuple()
        if f_score < best_solution_objective and f_score < initial_best_objective_threshold: # Consider initial single exercises only if their objective is good enough
            best_solution_objective = f_score
            best_solution = initial_path

    while open_set:
        if time.time() - start_time > timeout_seconds:
            print(f"Timeout reached ({timeout_seconds} seconds). Returning best solution found so far.")
            return best_solution

        f_score, current_g_score, current_path_names = heapq.heappop(open_set)

        current_path = [ex for ex in start_node if ex['name'] in current_path_names]

        if is_goal_func(current_path, target_duration, max_cost):
            print("Goal state found within timeout.")
            return reconstruct_path(came_from, current_path_names, start_node)

        current_objective = objective_function(current_path, target_duration, max_cost)

        # Update best solution if the current path is better AND has more than one exercise
        if len(current_path) > 3 and current_objective < best_solution_objective:
            best_solution_objective = current_objective
            best_solution = current_path

        neighbors = get_neighbors(current_path)

        for neighbor_exercise in neighbors:
            neighbor_path_names = current_path_names + (neighbor_exercise['name'],)
            neighbor_path = [ex for ex in start_node + [neighbor_exercise] if ex['name'] in neighbor_path_names]

            tentative_g_score = current_g_score + 1

            if tentative_g_score < g_score[neighbor_path_names]:
                g_score[neighbor_path_names] = tentative_g_score
                f_score = tentative_g_score + heuristic_func(neighbor_path, target_duration, max_cost, EXERCISES)
                heapq.heappush(open_set, (f_score, tentative_g_score, neighbor_path_names))
                came_from[neighbor_path_names] = current_path_names

    print("Open set is empty. No solution found within the search.")
    return best_solution

def reconstruct_path(came_from, current_path_names, all_exercises):
    path = []
    while current_path_names in came_from:
        previous_names = came_from[current_path_names]
        added_exercise_name = next(name for name in current_path_names if name not in previous_names)
        added_exercise = next(ex for ex in all_exercises if ex['name'] == added_exercise_name)
        path.append(added_exercise)
        current_path_names = previous_names
    return path[::-1]

def display_exercise_plan(plan_names, target_duration, level):
    """Display formatted exercise plan from names"""
    if not plan_names:
        return "No valid exercise plan found matching all criteria within the time limit."

    # Find the full exercise data for each name
    exercises = []
    for name in plan_names:
        ex = next((e for e in EXERCISES if e['name'] == name), None)
        if ex:
            exercises.append(ex)

    if not exercises:
        return "Error: Could not find exercise details"

    output = ["\n=== BEST EXERCISE PLAN FOUND (WITHIN TIME LIMIT) ==="]
    total_duration = 0
    total_cost = 0

    for i, ex in enumerate(exercises, 1):
        # Find main muscle group
        main_group = "Various"
        ex_muscles = [safe_lower(m) for m in ex.get('primaryMuscles', [])]
        for group, muscles in MUSCLE_GROUPS.items():
            if any(safe_lower(m) in ex_muscles for m in muscles):
                main_group = group
                break

        output.append(f"\nExercise {i}: {ex.get('name', 'Unknown')}")
        output.append(f"  • Main Muscle Group: {main_group}")
        output.append(f"  • Specific Muscles: {', '.join(ex.get('primaryMuscles', ['Various']))}")
        output.append(f"  • Equipment: {ex.get('equipment', 'Any')}")
        output.append(f"  • Level: {ex.get('level', 'Any')}")
        output.append(f"  • Duration: {ex.get('duration_seconds', 0):.0f}s")
        output.append(f"  • Intensity: {ex.get('intensity', '?')}")
        output.append(f"  • Cost: {ex.get('cost', 0):.2f}")

        total_duration += float(ex.get('duration_seconds', 0))
        total_cost += float(ex.get('cost', 0))

    max_cost = calculate_max_cost(target_duration, level)
    ratio = (total_cost/max_cost) + (total_duration/target_duration) if max_cost > 0 and target_duration > 0 else 0

    output.append("\n=== SUMMARY ===")
    output.append(f"Total Duration: {total_duration:.0f}s ({total_duration/60:.1f} minutes)")
    output.append(f"Target Duration: {target_duration:.0f}s")
    output.append(f"Total Cost: {total_cost:.2f}")
    output.append(f"Max Recommended Cost ({level}): {max_cost:.2f}")
    output.append(f"Goal Ratio: {ratio:.3f} (Target: 1.600-2.400)") # Updated target

    return '\n'.join(output)

if __name__ == "__main__":
    try:
        # Example configuration
        config = {
            'equipments': ["dumbbell", "body only", "barbell"],
            'level': "beginner",
            'target_muscles': ["Back"],
            'target_duration': 3300  # 45 minutes
        }

        initial_exercises = filter_exercises(config['equipments'], config['level'], config['target_muscles'])

        print("Initial Exercises:")
        for ex in initial_exercises:
            print(f"- {ex['name']} ({ex['equipment']}, {ex['level']}, {ex['primaryMuscles']})")
        if not initial_exercises:
            print("No initial exercises found.")

        # Run A* search
        search_start_time = time.time()
        optimal_plan = a_star_search(
            start_node=initial_exercises,
            get_neighbors_func=get_neighbors,
            heuristic_func=heuristic,
            is_goal_func=is_goal_state,
            target_duration=config['target_duration'],
            max_cost=calculate_max_cost(config['target_duration'], config['level']),
            timeout_seconds=60 
        )
        search_end_time = time.time()
        search_time = search_end_time - search_start_time

        if optimal_plan:
            plan_names = [ex['name'] for ex in optimal_plan]
            print(display_exercise_plan(plan_names, config['target_duration'], config['level']))
        else:
            print("No suitable workout plan found within the search constraints and time limit.")

        print("Search Time = ", search_time)

    except Exception as e:
        print(f"Error in main execution: {str(e)}")
        sys.exit(1)
