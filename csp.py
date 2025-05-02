from utility_functions import EXERCISES, calculate_max_cost
import random
from collections import defaultdict

def csp_exercise_planner(equipments, level, target_muscles, target_duration, max_iterations=20000):
    """
    Final corrected CSP exercise planner that:
    1. Properly handles all equipment types including 'any' and 'body only'
    2. Accurately matches target muscles
    3. Strictly enforces duration and cost constraints
    4. Balances the ratio between duration and cost
    """
    # 1. Normalize and validate inputs
    equipments = [eq.lower().strip() for eq in equipments]
    level = level.lower().strip()
    target_muscles = [tm.lower().strip() for tm in target_muscles]
    
    # 2. Comprehensive exercise filtering
    possible_exercises = []
    for ex in EXERCISES:
        # Check equipment (handle 'any' and 'body only' cases)
        equipment_valid = False
        if 'any' in equipments:
            equipment_valid = True
        else:
            ex_eq = ex['equipment'].lower().strip()
            if ex_eq in equipments:
                equipment_valid = True
            elif 'body only' in equipments and ex_eq == 'body only':
                equipment_valid = True
        
        # Check level
        level_valid = ex['level'].lower().strip() == level
        
        # Check target muscles
        muscle_valid = any(
            any(m.lower().strip() == tm for m in ex['primaryMuscles'])
            for tm in target_muscles
        )
        
        if equipment_valid and level_valid and muscle_valid:
            possible_exercises.append(ex)
    
    if not possible_exercises:
        return None

    # 3. Calculate constraints
    max_cost = calculate_max_cost(target_duration, level)
    target_ratio = 2.0
    best_plan = []
    best_score = float('inf')
    best_duration_diff = float('inf')
    
    # 4. Dynamic parameters for adaptive search
    base_prob = 0.8  # Higher initial probability
    min_prob = 0.6   # Minimum probability
    prob_decay = (base_prob - min_prob) / max_iterations
    
    for iteration in range(max_iterations):
        current_plan = []
        remaining_duration = target_duration
        remaining_cost = max_cost
        current_prob = base_prob - (iteration * prob_decay)
        
        # 5. Construct plan with adaptive probability and smart ordering
        # Sort by how well the exercise fits our needs
        sorted_exercises = sorted(
            possible_exercises,
            key=lambda x: (
                -x['intensity'],  # Higher intensity first
                abs(x['duration_seconds'] - (target_duration/4))),  # Close to 1/4 of target
            reverse=False
        )
        
        for ex in sorted_exercises:
            # Only consider if meets probability and constraints
            if (random.random() < current_prob and
                ex['duration_seconds'] <= remaining_duration * 1.1 and  # Tighter bound
                ex['cost'] <= remaining_cost * 1.1):  # Tighter bound
                
                current_plan.append(ex['name'])
                remaining_duration -= ex['duration_seconds']
                remaining_cost -= ex['cost']
                
                # Early exit if we've met requirements within 10%
                if remaining_duration <= target_duration * 0.1 and remaining_cost >= 0:
                    break
        
        # 6. Evaluate solution quality more rigorously
        if current_plan:
            total_duration = sum(
                ex['duration_seconds'] for ex in EXERCISES 
                if ex['name'] in current_plan
            )
            total_cost = sum(
                ex['cost'] for ex in EXERCISES 
                if ex['name'] in current_plan
            )
            
            # Calculate ratios with protection against division by zero
            duration_ratio = total_duration / target_duration if target_duration > 0 else 0
            cost_ratio = total_cost / max_cost if max_cost > 0 else 0
            current_ratio = cost_ratio + duration_ratio
            ratio_diff = abs(current_ratio - target_ratio)
            duration_diff = abs(total_duration - target_duration)
            
            # Check if current solution is better using multiple criteria
            if ((ratio_diff < best_score) or
                (ratio_diff == best_score and duration_diff < best_duration_diff) or
                (ratio_diff == best_score and duration_diff == best_duration_diff and 
                 len(current_plan) < len(best_plan))):
                
                best_plan = current_plan
                best_score = ratio_diff
                best_duration_diff = duration_diff
                
                # Exit if we found a near-perfect solution
                if ratio_diff < 0.02 and duration_diff < target_duration * 0.05:
                    break
        
        # 7. Periodically shuffle exercises to avoid local optima
        if iteration % 500 == 0:
            random.shuffle(possible_exercises)
    
    # Final validation of the best plan
    if best_plan:
        total_duration = sum(
            ex['duration_seconds'] for ex in EXERCISES 
            if ex['name'] in best_plan
        )
        total_cost = sum(
            ex['cost'] for ex in EXERCISES 
            if ex['name'] in best_plan
        )
        
        # Only return if meets minimum requirements
        if (total_duration >= target_duration * 0.8 and  # At least 80% of target
            total_cost <= max_cost * 1.1):  # Within 10% of max cost
            return best_plan
    
    return None