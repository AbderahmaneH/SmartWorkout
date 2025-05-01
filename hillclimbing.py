import random
from utility_functions import (
    filter_exercises,
    calculate_max_cost,
    is_goal_state,
    objective_function
)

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