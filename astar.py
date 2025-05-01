import heapq
import time
from collections import defaultdict
from utility_functions import (
    EXERCISES,
    filter_exercises,
    calculate_max_cost,
    is_goal_state,
    objective_function
)

def heuristic(current_path, target_duration, max_cost, possible_exercises):
    """
    Optimized heuristic estimating remaining exercises needed.
    Considers both duration coverage and cost efficiency.
    """
    if not current_path:
        return float('inf')
    
    current_duration = sum(float(ex.get('duration_seconds', 0)) for ex in current_path)
    current_cost = sum(float(ex.get('cost', 0)) for ex in current_path)
    
    remaining_duration = max(0, target_duration - current_duration)
    remaining_cost = max(0, max_cost - current_cost)
    
    if not possible_exercises:
        return float('inf')

    # Find most efficient remaining exercise
    max_efficiency = 0
    for ex in possible_exercises:
        if ex.get('cost', 0) > remaining_cost:
            continue
        efficiency = ex.get('duration_seconds', 0) / (ex.get('cost', 0) + 0.1)  # Avoid division by zero
        if efficiency > max_efficiency:
            max_efficiency = efficiency
    
    if max_efficiency <= 0:
        return float('inf')
    
    return (remaining_duration / target_duration) * (1 / max_efficiency)

def get_neighbors(current_path, all_exercises):
    """Generate valid neighboring exercises not in current path"""
    current_names = {ex['name'] for ex in current_path}
    return [ex for ex in all_exercises if ex['name'] not in current_names]

def reconstruct_path(came_from, current_key, all_exercises):
    """Rebuild the path from came_from dictionary"""
    path = []
    while current_key in came_from:
        path.append(next(ex for ex in all_exercises if ex['name'] == current_key[-1]))
        current_key = came_from[current_key]
    return path[::-1]

def a_star_exercise_planner(equipments, level, target_muscles, target_duration, time_limit=5):
    """
    Complete A* search implementation for exercise planning with:
    - Timeout handling
    - Path reconstruction
    - Neighbor generation
    - Optimized heuristic
    """
    start_time = time.time()
    timeout = start_time + time_limit
    
    target_duration = float(target_duration)
    max_cost = calculate_max_cost(target_duration, level)
    
    # Get and filter exercises
    exercises = filter_exercises(equipments, level, target_muscles)
    if not exercises:
        return None
    
    # Sort by intensity then duration proximity to target/3
    exercises.sort(
        key=lambda x: (
            -x.get('intensity', 0),
            abs(x.get('duration_seconds', 0) - target_duration/3)
        )
    )
    exercises = exercises[:50]  # Limit search space
    
    # A* search initialization
    open_set = []
    came_from = {}
    g_score = defaultdict(lambda: float('inf'))
    best_path = None
    best_ratio_diff = float('inf')
    
    # Initialize with each exercise as a starting point
    for ex in exercises:
        if time.time() > timeout:
            return best_path
            
        path_key = (ex['name'],)
        g_score[path_key] = 1  # g(n) = path length
        f_score = 1 + heuristic([ex], target_duration, max_cost, exercises)
        heapq.heappush(open_set, (f_score, path_key))
        came_from[path_key] = None
    
    # Main search loop
    while open_set:
        if time.time() > timeout:
            return best_path
            
        _, current_key = heapq.heappop(open_set)
        current_path = reconstruct_path(came_from, current_key, exercises)
        
        # Goal check
        if is_goal_state(current_path, target_duration, max_cost):
            return [ex['name'] for ex in current_path]
        
        # Track best solution found
        current_ratio = objective_function(current_path, target_duration, max_cost)
        ratio_diff = abs(current_ratio - 2.0)
        if ratio_diff < best_ratio_diff:
            best_path = [ex['name'] for ex in current_path]
            best_ratio_diff = ratio_diff
        
        # Generate and process neighbors
        for ex in get_neighbors(current_path, exercises):
            if time.time() > timeout:
                return best_path
                
            # Calculate new path properties
            new_duration = sum(float(e.get('duration_seconds', 0)) for e in current_path) + float(ex.get('duration_seconds', 0))
            new_cost = sum(float(e.get('cost', 0)) for e in current_path) + float(ex.get('cost', 0))
            
            # Prune invalid paths
            if new_duration > target_duration * 1.2 or new_cost > max_cost * 1.2:
                continue
                
            # Create new path key
            new_key = current_key + (ex['name'],)
            tentative_g = len(current_key)
            
            if tentative_g < g_score[new_key]:
                came_from[new_key] = current_key
                g_score[new_key] = tentative_g
                f_score = tentative_g + heuristic(
                    current_path + [ex], target_duration, max_cost, exercises
                )
                heapq.heappush(open_set, (f_score, new_key))
    
    return best_path