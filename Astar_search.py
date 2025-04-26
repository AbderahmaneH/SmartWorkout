import json
from collections import deque, defaultdict
import os
import sys
import math
import heapq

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
        json_path = os.path.join(base_dir, 'Dataset\\exercises.json')
        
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
            if not all(field in ex for field in required_fields):
                continue
            if any(ex[field] is None for field in required_fields):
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
    
    ALL_EQUIPMENTS = {
        "bands", "barbell", "body only", "cable", "dumbbell", 
        "e-z curl bar", "exercise ball", "foam roll", "kettlebells", 
        "machine", "medicine ball", "other"
    }
    
    min_int, max_int = get_intensity_range(level)
    expanded_muscles = expand_target_muscles(target_muscles)
    norm_level = safe_lower(level)
    norm_muscles = [safe_lower(m) for m in expanded_muscles]
    
    if not equipments:
        norm_equip = list(ALL_EQUIPMENTS)
    else:
        norm_equip = [safe_lower(e) for e in equipments]
        if 'any' in norm_equip:
            norm_equip = list(ALL_EQUIPMENTS)
        elif 'body only' not in norm_equip:
            norm_equip.append('body only')
    
    valid_exercises = []
    
    for ex in EXERCISES:
        ex_equip = safe_lower(ex.get('equipment'))
        ex_level = safe_lower(ex.get('level'))
        ex_muscles = [safe_lower(m) for m in ex.get('primaryMuscles', [])]
        ex_intensity = ex.get('intensity', 0)
        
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
        multiplier = level_multipliers.get(norm_level, 32)
        
        return (duration / 500) * multiplier
        
    except (ValueError, TypeError):
        return float('inf')

def is_goal_state(path, target_duration, max_cost):
    """Strict goal test with independent thresholds for duration and cost"""
    if not path or max_cost <= 0 or target_duration <= 0:
        return False
        
    try:
        total_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
        total_cost = sum(float(ex.get('cost', 0)) for ex in path)
        
        duration_ratio = total_duration / target_duration
        cost_ratio = total_cost / max_cost
        
        if not (0.9 <= duration_ratio <= 1.1) or not (0.95 <= cost_ratio <= 1.05):
            return False
            
        combined_ratio = cost_ratio + duration_ratio
        return 1.8 <= combined_ratio <= 2.2
        
    except Exception:
        return False

#ADD YOUR SEARCH ALGORITHM HERE 

def heuristic(path, target_duration, max_cost):
    """Estimate remaining effort based on duration and cost"""
    total_duration = sum(ex.get('duration_seconds', 0) for ex in path)
    total_cost = sum(ex.get('cost', 0) for ex in path)

    remaining_duration = max(0, target_duration - total_duration)
    remaining_cost = max(0, max_cost - total_cost)

    return remaining_duration + remaining_cost * 10

def astar_search(exercises, target_duration, level, max_cost):
    """A* Search to build an optimal workout plan"""
    start = []
    frontier = []
    heapq.heappush(frontier, (heuristic(start, target_duration, max_cost), start))

    while frontier:
        _, path = heapq.heappop(frontier)

        if is_goal_state(path, target_duration, max_cost):
            return [ex['name'] for ex in path]

        for ex in exercises:
            if ex in path:
                continue

            new_path = path + [ex]
            cost_so_far = sum(e['cost'] for e in new_path)
            duration_so_far = sum(e['duration_seconds'] for e in new_path)

            if cost_so_far <= max_cost * 1.05 and duration_so_far <= target_duration * 1.1:
                priority = (cost_so_far + duration_so_far) + heuristic(new_path, target_duration, max_cost)
                heapq.heappush(frontier, (priority, new_path))

    return []

# END YOUR SEARCH ALGORITHM HERE

def display_exercise_plan(plan_names, target_duration, level):
    """Display formatted exercise plan from names"""
    if not plan_names:
        return "No valid exercise plan found matching all criteria"
    
    exercises = []
    for name in plan_names:
        ex = next((e for e in EXERCISES if e['name'] == name), None)
        if ex:
            exercises.append(ex)
    
    if not exercises:
        return "Error: Could not find exercise details"
        
    output = ["\n=== OPTIMAL EXERCISE PLAN ==="]
    total_duration = 0
    total_cost = 0
    
    for i, ex in enumerate(exercises, 1):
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
    output.append(f"Goal Ratio: {ratio:.3f} (Target: 1.900-2.000)")
    
    return '\n'.join(output)

if __name__ == "__main__":
    try:
        # Example configuration
        config = {
            'equipments': ["dumbbell", "body only", "barbell"],
            'level': "beginner",
            'target_muscles': ["Back"],
            'target_duration': 3300  # 55 minutes
        }
        
        filtered_exercises = filter_exercises(
            config['equipments'], 
            config['level'], 
            config['target_muscles']
        )

        max_cost = calculate_max_cost(config['target_duration'], config['level'])

        plan = astar_search(
            filtered_exercises,
            config['target_duration'],
            config['level'],
            max_cost
        )

        result = display_exercise_plan(plan, config['target_duration'], config['level'])
        print(result)

    except Exception as e:
        print(f"Error: {str(e)}")
        sys.exit(1)
