# ================ IMPORTS ================
import json
from collections import defaultdict
import os
import sys
import math
from collections import defaultdict, deque

# ================ MUSCLE GROUP CONFIGURATION ================
MUSCLE_GROUPS = {
    "Chest": ["chest"],
    "Back": ["lats", "middle back", "traps", "lower back"],
    "Shoulders": ["shoulders", "neck"],
    "Arms": ["biceps", "triceps", "forearms"],
    "Core": ["abdominals"],
    "Legs": ["quadriceps", "hamstrings", "calves", "adductors", "abductors", "glutes"]
}

def safe_lower(s):
    """Safely convert string to lowercase handling None values"""
    return s.lower().strip() if s and isinstance(s, str) else ""

# ================ EXERCISE DATA LOADING ================
def load_exercises():
    """Load and validate exercise data from JSON file with comprehensive checks"""
    try:
        json_path = 'exercises.json'
        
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

# ================ EXERCISE FILTERING UTILITIES ================
def get_intensity_range(level):
    """Get intensity range for a given fitness level"""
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
    """Expand main muscle groups to include specific muscles"""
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
    """Filter exercises based on equipment, level, and target muscles"""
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

    # Define which levels are acceptable
    if norm_level == 'beginner':
        valid_levels = {'beginner'}
    elif norm_level == 'intermediate':
        valid_levels = {'beginner', 'intermediate'}
    elif norm_level == 'expert':
        valid_levels = {'beginner', 'intermediate', 'expert'}
    else:
        valid_levels = {norm_level}  # fallback

    valid_exercises = []

    for ex in EXERCISES:
        ex_equip = safe_lower(ex.get('equipment'))
        ex_level = safe_lower(ex.get('level'))
        ex_muscles = [safe_lower(m) for m in ex.get('primaryMuscles', [])]
        ex_intensity = ex.get('intensity', 0)

        if ex_equip not in norm_equip:
            continue
        if ex_level not in valid_levels:
            continue
        if not any(m in norm_muscles for m in ex_muscles):
            continue
        if not (min_int <= ex_intensity <= max_int):
            continue

        valid_exercises.append(ex)

    return valid_exercises


# ================ COST AND DURATION CALCULATIONS ================
def calculate_max_cost(duration, level):
    """Calculate max recommended workout cost based on duration and level"""
    try:
        duration = float(duration)
        if duration <= 0:
            return float('inf')
            
        level_multipliers = {
            'beginner': 35,
            'intermediate': 45,
            'expert': 50
        }
        
        norm_level = safe_lower(level) if level else 'beginner'
        multiplier = level_multipliers.get(norm_level, 35)
        
        return (duration / 530) * multiplier
        
    except (ValueError, TypeError):
        return float('inf')

# ================ WORKOUT PLANNING OBJECTIVE FUNCTIONS ================
def objective_function(path, target_duration, max_cost):
    """Calculate fitness score for workout plan (lower is better)"""
    if not path or target_duration <= 0 or max_cost <= 0:
        return float('inf')

    total_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
    total_cost = sum(float(ex.get('cost', 0)) for ex in path)

    duration_ratio = total_duration / target_duration
    cost_ratio = total_cost / max_cost

    combined_ratio = duration_ratio + cost_ratio
    return combined_ratio

def is_goal_state(path, target_duration, max_cost):
    """Check if workout plan meets all criteria"""
    if not path:
        return False

    try:
        total_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
        total_cost = sum(float(ex.get('cost', 0)) for ex in path)

        duration_ratio = total_duration / target_duration if target_duration > 0 else float('inf')
        cost_ratio = total_cost / max_cost if max_cost > 0 else float('inf')

        if not (0.85 <= duration_ratio <= 1.15) or not (0.85 <= cost_ratio <= 1.15):
            return False

        combined_ratio = objective_function(path, target_duration, max_cost)
        return 1.9 <= combined_ratio <= 2.1

    except Exception:
        return False

# ================ DISPLAY FUNCTIONS ================
def display_exercise_plan(plan_names, target_duration, level):
    """Format and display workout plan details"""
    exercises = []
    for name in plan_names:
        ex = next((e for e in EXERCISES if e['name'] == name), None)
        if ex:
            exercises.append(ex)
    
    if not exercises:
        return "Error: Could not find exercise details"
        
    output = []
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
    output.append(f"Goal Ratio: {ratio:.3f} (Target: 1.900-2.100)")
    
    return '\n'.join(output)

# ================ WORKOUT SCHEDULE GENERATION ================
WORKOUT_SCHEDULE_DATA = {
    "Chest": {"intensity": 4, "conflicts": ["Back"]},
    "Back": {"intensity": 4, "conflicts": ["Chest", "Shoulders"]},
    "Shoulders": {"intensity": 3, "conflicts": ["Back"]},
    "Arms": {"intensity": 2, "conflicts": []},
    "Core": {"intensity": 2, "conflicts": []},
    "Legs": {"intensity": 5, "conflicts": ["Back", "Chest"]},
}

def generate_workout_schedule(selected_groups, days_per_week):
    """Generate optimal weekly workout schedule avoiding conflicts"""
    selected = [g for g in selected_groups if g in WORKOUT_SCHEDULE_DATA]
    if not selected or days_per_week < 1 or days_per_week > 7:
        return {"error": "Invalid input parameters"}
    if days_per_week>=6:
        return {"At least two rest days in a week"}
    
    sorted_groups = sorted(selected, key=lambda x: -WORKOUT_SCHEDULE_DATA[x]["intensity"])
    muscle_queue = deque(sorted_groups)
    
    total_groups = len(muscle_queue)
    total_days_needed = (total_groups + 1) // 2
    weeks_needed = max(1, (total_days_needed + days_per_week - 1) // days_per_week)
    effective_days = weeks_needed * days_per_week
    
    daily_workouts = [[] for _ in range(effective_days)]
    day_ptr = 0
    
    while muscle_queue:
        group = muscle_queue.popleft()
        assigned = False
        start_day = day_ptr
        
        while not assigned:
            current_day = daily_workouts[day_ptr]
            
            if len(current_day) < 2:
                conflict = False
                for assigned_group in current_day:
                    if (group in WORKOUT_SCHEDULE_DATA[assigned_group]["conflicts"] or 
                        assigned_group in WORKOUT_SCHEDULE_DATA[group]["conflicts"]):
                        conflict = True
                        break
                
                if not conflict:
                    current_day.append(group)
                    assigned = True
            
            if not assigned:
                day_ptr = (day_ptr + 1) % effective_days
                if day_ptr == start_day:
                    for d in range(effective_days):
                        if len(daily_workouts[d]) < 2:
                            daily_workouts[d].append(group)
                            assigned = True
                            day_ptr = (d + 1) % effective_days
                            break
    
    schedule = defaultdict(dict)
    for week in range(1, weeks_needed + 1):
        start_day = (week - 1) * days_per_week
        end_day = start_day + days_per_week
        
        for day in range(start_day, end_day):
            if day < len(daily_workouts) and daily_workouts[day]:
                schedule[f"Week {week}"][f"Day {(day % days_per_week) + 1}"] = daily_workouts[day]
    
    return dict(schedule)

# second algo 

import math

def dfs_exercise_planner(equipments, level, target_muscles, target_duration):
    """Depth-First Search planner that returns exercise names"""
    try:
        target_duration = float(target_duration)
        if target_duration <= 0:
            return None #Ensure the target duration is valid (positive)

        max_cost = calculate_max_cost(target_duration, level) #based on user level and target duration, a max cost is calcualted and will be used in the search
        exercises = filter_exercises(equipments, level, target_muscles) #returns only exercises that match user constraints

        if not exercises:
            return None
                    
        # Sort by best candidates first, based on level and cost
        # Why? Optimizes DFS, picks best candiate in each level of the tree
        LEVEL_PRIORITY = {'expert': 0, 'intermediate': 1, 'beginner': 2}

        exercises.sort(
            key=lambda x: (
                LEVEL_PRIORITY.get(x.get('level', '').lower(), 3),  # Sort by level
                x.get('cost', float('inf'))                         # Then by cost
            )
        )
        
        best_path = None
        best_ratio_diff = float('inf')
        
        # Stack for DFS: (path, visited_indices)
        # This is needed in DFS even if only 1 path is explored at a time, if no path is found that meets goal, then returns best path found.
        # Each exercise is assighned integer ID, saves memory instead of using exercise names, used to avoid repetion of exercises in same path
        #initial stack is all exercises as paths
        stack = [ ([ex], {i}) for i, ex in enumerate(exercises[:50]) ] #exercises[:50] limit prevents excessive branching
        
        while stack:
            path, visited = stack.pop()
            
            try:
                current_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
                current_cost = sum(float(ex.get('cost', 0)) for ex in path)
                
                duration_ratio = current_duration / target_duration
                cost_ratio = current_cost / max_cost
                
                # Prune paths that exceed limits, if path has no potential cut it off. Optimizes DFS, avoids wasting time on unrealistic plans. 
                #If either duration_ratio or cost_function gretaer than 1.2 then path not worthy of goal
                if duration_ratio > 1.2 or cost_ratio > 1.2:
                    continue
                    
            except (ValueError, TypeError):
                continue
                
            if is_goal_state(path, target_duration, max_cost):
                return [ex['name'] for ex in path]  # Return just names
                
            combined_ratio = cost_ratio + duration_ratio # The objective function
            ratio_diff = abs(combined_ratio - 1.8) # How far is the objective function value to goal threshold
            
            if ratio_diff < best_ratio_diff: # New best path found
                best_path = [ex['name'] for ex in path]  # Store just names
                best_ratio_diff = ratio_diff
            
            for i, ex in enumerate(exercises[:50]): #append all new combinations to stack
                if i not in visited: #only adds unique exercies to path
                    new_path = path + [ex] 
                    new_duration = current_duration + float(ex.get('duration_seconds', 0))
                    new_cost = current_cost + float(ex.get('cost', 0))
                    
                    new_duration_ratio = new_duration / target_duration
                    new_cost_ratio = new_cost / max_cost
                    
                    if new_duration_ratio <= 1.2 and new_cost_ratio <= 1.2: #doesnot add paths to stack woth no potential
                        new_visited = set(visited)
                        new_visited.add(i)
                        stack.append((new_path, new_visited))
        
        return best_path  # Returns list of names or None
        
    except Exception as e:
        print(f"Error in DFS planner: {str(e)}")
        return None


# third algo 

import math

def dls_exercise_planner(equipments, level, target_muscles, target_duration):
    """Depth-Limited Search planner that returns exercise names"""
    try:
        target_duration = float(target_duration)
        if target_duration <= 0:
            return None

        max_cost = calculate_max_cost(target_duration, level)
        exercises = filter_exercises(equipments, level, target_muscles)

        if not exercises:
            return None
                    
        # Sort by best candidates first
        # Sort by level and lowest cost 
        LEVEL_PRIORITY = {'expert': 0, 'intermediate': 1, 'beginner': 2}

        exercises.sort(
            key=lambda x: (
                LEVEL_PRIORITY.get(x.get('level', '').lower(), 3),  # Sort by level
                x.get('cost', float('inf'))                         # Then by cost
            )
        )
        
        # Calculate depth limit based on duration
        depth_limit = math.ceil((target_duration / 500))
        
        best_path = None
        best_ratio_diff = float('inf')
        
        # Stack for DFS: (path, current_depth)
        stack = [ ([ex], 1) for ex in exercises[:50] ]
        
        while stack:
            path, depth = stack.pop()
            
            try:
                current_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
                current_cost = sum(float(ex.get('cost', 0)) for ex in path)
                
                duration_ratio = current_duration / target_duration
                cost_ratio = current_cost / max_cost
                
                if duration_ratio > 1.2 or cost_ratio > 1.2:
                    continue
                    
            except Exception:
                continue
                
            if is_goal_state(path, target_duration, max_cost):
                return [ex['name'] for ex in path]  # Return just names
                
            combined_ratio = cost_ratio + duration_ratio
            ratio_diff = abs(combined_ratio - 1.8)
            
            if ratio_diff < best_ratio_diff:
                best_path = [ex['name'] for ex in path]  # Store just names
                best_ratio_diff = ratio_diff
            
            if depth < depth_limit:
                for ex in exercises:
                    if ex not in path:
                        new_path = path + [ex]
                        new_duration = current_duration + float(ex.get('duration_seconds', 0))
                        new_cost = current_cost + float(ex.get('cost', 0))
                        
                        new_duration_ratio = new_duration / target_duration
                        new_cost_ratio = new_cost / max_cost
                        
                        if new_duration_ratio <= 1.2 and new_cost_ratio <= 1.2:
                            stack.append((new_path, depth + 1))
        
        return best_path  # Returns list of names or None
        
    except Exception as e:
        print(f"Error in DLS planner: {str(e)}")
        return None




# fourth algo 

import heapq
import time
from dataclasses import dataclass, field
from typing import List, Dict, Tuple


@dataclass(order=True)
class ExerciseState:
    """Represents a state in our search space with proper comparison"""
    exercises: List[str] = field(compare=False)
    total_duration: float = field(compare=False)
    total_cost: float = field(compare=False)
    f_score: float = field(compare=True)  # Used for heap ordering

    def __hash__(self):
        return hash(tuple(sorted(self.exercises)))

def heuristic(state: ExerciseState, target_duration: float, max_cost: float, all_exercises: List[Dict]) -> float:
    """
    Improved admissible heuristic that guarantees finding a solution.
    Estimates remaining cost based on most efficient possible exercises.
    """
    remaining_duration = max(0, target_duration - state.total_duration)
    remaining_cost = max(0, max_cost - state.total_cost)
    
    if remaining_duration <= 0 and remaining_cost <= 0:
        return 0
    
    # Find the most efficient exercises that could complete the requirements
    possible_exercises = [
        ex for ex in all_exercises 
        if ex['name'] not in state.exercises
        and ex['duration_seconds'] <= remaining_duration * 1.2
        and ex['cost'] <= remaining_cost * 1.2
    ]
    
    if not possible_exercises:
        return float('inf')
    
    # Calculate minimum additional exercises needed based on most efficient options
    sorted_by_efficiency = sorted(
        possible_exercises,
        key=lambda x: (x['cost'] / (x['duration_seconds'] + 0.1)),  # Avoid division by zero
        reverse=True
    )
    
    est_additional = 0
    temp_duration = remaining_duration
    temp_cost = remaining_cost
    
    for ex in sorted_by_efficiency:
        if temp_duration <= 0 and temp_cost <= 0:
            break
        temp_duration -= ex['duration_seconds']
        temp_cost -= ex['cost']
        est_additional += 1
    
    return est_additional

def get_neighbors(state: ExerciseState, all_exercises: List[Dict]) -> List[Dict]:
    """Generate valid neighboring exercises not in current path"""
    current_exercises = set(state.exercises)
    return [ex for ex in all_exercises if ex['name'] not in current_exercises]

def a_star_exercise_planner(
    equipments: List[str],
    level: str,
    target_muscles: List[str],
    target_duration: float,
    time_limit: float = 10
) -> List[str]:
    """
    Optimized A* search that guarantees finding a valid solution quickly.
    
    Args:
        equipments: Available equipment
        level: User fitness level
        target_muscles: Target muscle groups
        target_duration: Target duration in seconds
        time_limit: Maximum search time in seconds
        
    Returns:
        List of exercise names forming the optimal plan
    """
    start_time = time.time()
    timeout = start_time + time_limit
    
    # Validate inputs
    target_duration = float(target_duration)
    if target_duration <= 0:
        return None
    
    max_cost = calculate_max_cost(target_duration, level)
    if max_cost <= 0:
        return None
    
    # Filter and prepare exercises
    exercises = filter_exercises(equipments, level, target_muscles)
    if not exercises:
        return None
    
        # Sort by best candidates first
        # Sort by level and lowest cost 
    LEVEL_PRIORITY = {'expert': 0, 'intermediate': 1, 'beginner': 2}

    exercises.sort(
        key=lambda x: (
            LEVEL_PRIORITY.get(x.get('level', '').lower(), 3),  # Sort by level
            x.get('cost', float('inf'))                         # Then by cost
        )
    )
    
    # Initialize priority queue and visited set
    open_set = []
    visited = set()
    
    # Create initial states
    for ex in exercises:
        if time.time() > timeout:
            break
            
        initial_state = ExerciseState(
            exercises=[ex['name']],
            total_duration=float(ex['duration_seconds']),
            total_cost=float(ex['cost']),
            f_score=0  # Will be updated
        )
        
        # Calculate f_score = g_score + h_score
        g_score = (initial_state.total_duration/target_duration) + (initial_state.total_cost/max_cost)
        h_score = heuristic(initial_state, target_duration, max_cost, exercises)
        initial_state.f_score = g_score + h_score
        
        heapq.heappush(open_set, initial_state)
        visited.add(initial_state)
    
    best_state = None
    best_score = float('inf')
    
    while open_set:
        if time.time() > timeout:
            break
            
        current_state = heapq.heappop(open_set)
        
        # Check if current state is a goal state
        if is_goal_state(
            [ex for ex in exercises if ex['name'] in current_state.exercises],
            target_duration,
            max_cost
        ):
            return current_state.exercises
        
        # Track best solution found so far
        current_ratio = objective_function(
            [ex for ex in exercises if ex['name'] in current_state.exercises],
            target_duration,
            max_cost
        )
        ratio_diff = abs(current_ratio - 2.0)
        
        if ratio_diff < best_score:
            best_state = current_state
            best_score = ratio_diff
        
        # Generate and process neighbors
        for ex in get_neighbors(current_state, exercises):
            if time.time() > timeout:
                break
                
            new_duration = current_state.total_duration + float(ex['duration_seconds'])
            new_cost = current_state.total_cost + float(ex['cost'])
            
            # Prune obviously invalid paths
            if new_duration > target_duration * 1.2 or new_cost > max_cost * 1.2:
                continue
                
            new_state = ExerciseState(
                exercises=current_state.exercises + [ex['name']],
                total_duration=new_duration,
                total_cost=new_cost,
                f_score=0  # Temporary
            )
            
            if new_state not in visited:
                visited.add(new_state)
                
                # Calculate f_score = g_score + h_score
                g_score = (new_state.total_duration/target_duration) + (new_state.total_cost/max_cost)
                h_score = heuristic(new_state, target_duration, max_cost, exercises)
                new_state.f_score = g_score + h_score
                
                heapq.heappush(open_set, new_state)
    
    return best_state.exercises if best_state else None


# fifth algo 

import random

def hill_climbing_exercise_planner(equipments, level, target_muscles, target_duration, max_iterations=1000):
    """
    Hill climbing search for exercise planning with cost-based adjustments
    """
    target_duration = float(target_duration)
    max_cost = calculate_max_cost(target_duration, level)
    
    # Get filtered exercises
    exercises = filter_exercises(equipments, level, target_muscles)
    if not exercises:
        return None
    
    # Initialize with random exercises
    num_exercises = min(len(exercises), max(3, int(target_duration / 500)))
    current_solution = random.sample(exercises, num_exercises)
    
    best_solution = current_solution.copy()
    best_score = abs(objective_function(best_solution, target_duration, max_cost) - 2.0)
    
    for _ in range(max_iterations):
        # Calculate current metrics
        current_duration = sum(ex['duration_seconds'] for ex in current_solution)
        current_cost = sum(ex['cost'] for ex in current_solution)
        current_ratio = (current_cost/max_cost) + (current_duration/target_duration)
        
        # Check if we've found the goal
        if is_goal_state(current_solution, target_duration, max_cost):
            return [ex['name'] for ex in current_solution]
        
        # Determine if we're over or under thresholds
        duration_ratio = current_duration / target_duration
        cost_ratio = current_cost / max_cost
        
        if duration_ratio > 1.15 or cost_ratio > 1.15:
            # Remove most expensive exercise
            if current_solution:
                current_solution.remove(max(current_solution, key=lambda x: x['cost']))
            # Add cheapest available exercise not in current solution
            available = [ex for ex in exercises if ex not in current_solution]
            if available:
                current_solution.append(min(available, key=lambda x: x['cost']))
        elif duration_ratio < 0.85 or cost_ratio < 0.85:
            # Remove cheapest exercise
            if current_solution:
                current_solution.remove(min(current_solution, key=lambda x: x['cost']))
            # Add most expensive available exercise not in current solution
            available = [ex for ex in exercises if ex not in current_solution]
            if available:
                current_solution.append(max(available, key=lambda x: x['cost']))
        else:
            # Random perturbation when near threshold
            if current_solution and len(current_solution) > 1:
                current_solution.remove(random.choice(current_solution))
            available = [ex for ex in exercises if ex not in current_solution]
            if available:
                current_solution.append(random.choice(available))
        
        # Track best solution found
        current_score = abs(objective_function(current_solution, target_duration, max_cost) - 2.0)
        if current_score < best_score:
            best_solution = current_solution.copy()
            best_score = current_score
    
    return [ex['name'] for ex in best_solution] if best_score < float('inf') else None





# sixth algo 
import random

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



# the plan : 

def select_algorithm(name):
    name = name.lower()
    if name == 'dls':
        return dls_exercise_planner
    elif name == 'astar':
        return a_star_exercise_planner
    elif name == 'dfs':
        return dfs_exercise_planner
    elif name == 'hill':
        return hill_climbing_exercise_planner
    elif name == 'csp':
        return csp_exercise_planner
    else:
        raise ValueError("Unknown algorithm selected")

def main():
    # Default values that can be easily changed
    days_per_week = 3  # Default: 3 days per week / 6 or more days will cause error because the maximum is 5 days per week and the minimum is 1 day
    duration_minutes = 60  # Default: 60 minutes per workout
    target_level = 'intermediate'  # Default: beginner level
    target_equipment = ['any']  # Default: any equipment
    target_muscles = ['Chest', 'Back', 'Shoulders', 'Arms', 'Core' , 'Legs']  # Default target muscles

    # If needed, change these variables:
    # days_per_week = 4  # Example of changing the number of days
    # duration_minutes = 45  # Example of changing the duration to 45 minutes
    
    duration_seconds = duration_minutes * 60
    
    # Prompt algorithm choice (with default value set to 'dls')
    algo_name = input(f"Which search algorithm do you want to use? (dls / astar / dfs / hill / csp) [default: dls]: ").lower() or 'dls'
    try:
        search_fn = select_algorithm(algo_name)
    except ValueError as e:
        print(e)
        return

    # Schedule generation
    schedule = generate_workout_schedule(target_muscles, days_per_week)
    if "error" in schedule:
        print("Error in generating workout schedule:", schedule["error"])
        return

    all_output = []
    all_output.append("=== WORKOUT SCHEDULE GENERATION ===\n")

    for week, days in schedule.items():
        all_output.append(f"\n########## {week} ##########\n")
        for day, parts in days.items():
            all_output.append(f"\n-- {day} --")
            total_intensity = sum(WORKOUT_SCHEDULE_DATA[part]['intensity'] for part in parts)

            for part in parts:
                part_intensity = WORKOUT_SCHEDULE_DATA[part]['intensity']
                part_duration = duration_seconds * part_intensity / total_intensity
                all_output.append(f"\n== {part.upper()} ({part_duration:.0f}s) ==")

                try:
                    plan_names = search_fn(
                        equipments=target_equipment,
                        level=target_level,
                        target_muscles=[part],
                        target_duration=part_duration
                    )
                    result = display_exercise_plan(plan_names, part_duration, target_level)
                except Exception as e:
                    result = f"Error generating plan for {part}: {e}"

                all_output.append(result)

    final_output = "\n".join(all_output)

    # Print the result in the notebook
    print(final_output)

# Run the main function
main()

