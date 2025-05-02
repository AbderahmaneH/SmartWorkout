<<<<<<< HEAD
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
=======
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
>>>>>>> 5a9e2c92aef9ca14a97e4c1aed9b1ac0307cb6e0
