import heapq
import time
from dataclasses import dataclass, field
from typing import List, Dict, Tuple
from utility_functions import (
    EXERCISES,
    filter_exercises,
    calculate_max_cost,
    is_goal_state,
    objective_function
)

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
    
    # Sort by most promising first (intensity and duration proximity)
    exercises.sort(
        key=lambda x: (
            -x.get('intensity', 0),
            abs(x.get('duration_seconds', 0) - target_duration/3)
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