import math
from utility_functions import (
    EXERCISES, filter_exercises, calculate_max_cost, 
    is_goal_state, objective_function ,display_exercise_plan
)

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
       # Sort by lowest cost first, then higher intensity
        exercises.sort(
            key=lambda x: (
                x.get('cost', float('inf')),  # Lowest cost first
                -x.get('intensity', 0)       # Then higher intensity
            )
        )
        
        # Calculate depth limit based on duration
        depth_limit = math.ceil((target_duration / 600))
        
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

# Example usage
if __name__ == "__main__":
    example_config = {
        'equipments': ["dumbbell", "body only", "barbell"],
        'level': "beginner",
        'target_muscles': ["Shoulders"],
        'target_duration': 3600  # 55 minutes
    }
    
    print("Running DLS exercise planner example...")
    plan = dls_exercise_planner(**example_config)
    
    print(plan)