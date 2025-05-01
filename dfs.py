import math
from utility_functions import (
    EXERCISES, filter_exercises, calculate_max_cost, 
    is_goal_state, objective_function
)

def dfs_exercise_planner(equipments, level, target_muscles, target_duration):
    """Depth-First Search planner that returns exercise names"""
    try:
        target_duration = float(target_duration)
        if target_duration <= 0:
            return None

        max_cost = calculate_max_cost(target_duration, level)
        exercises = filter_exercises(equipments, level, target_muscles)

        if not exercises:
            return None
                    
        # Sort by best candidates first (higher intensity first, then closest to target duration/3)
        # Sort by lowest cost first, then higher intensity
        exercises.sort(
            key=lambda x: (
                x.get('cost', float('inf')),  # Lowest cost first
                -x.get('intensity', 0)       # Then higher intensity
            )
        )
        
        best_path = None
        best_ratio_diff = float('inf')
        
        # Stack for DFS: (path, visited_indices)
        stack = [ ([ex], {i}) for i, ex in enumerate(exercises[:50]) ]
        
        while stack:
            path, visited = stack.pop()
            
            try:
                current_duration = sum(float(ex.get('duration_seconds', 0)) for ex in path)
                current_cost = sum(float(ex.get('cost', 0)) for ex in path)
                
                duration_ratio = current_duration / target_duration
                cost_ratio = current_cost / max_cost
                
                # Prune paths that exceed limits
                if duration_ratio > 1.2 or cost_ratio > 1.2:
                    continue
                    
            except (ValueError, TypeError):
                continue
                
            if is_goal_state(path, target_duration, max_cost):
                return [ex['name'] for ex in path]  # Return just names
                
            combined_ratio = cost_ratio + duration_ratio
            ratio_diff = abs(combined_ratio - 1.8)
            
            if ratio_diff < best_ratio_diff:
                best_path = [ex['name'] for ex in path]  # Store just names
                best_ratio_diff = ratio_diff
            
            # Explore next exercises (limited to top 50 to prevent explosion)
            for i, ex in enumerate(exercises[:50]):
                if i not in visited:
                    new_path = path + [ex]
                    new_duration = current_duration + float(ex.get('duration_seconds', 0))
                    new_cost = current_cost + float(ex.get('cost', 0))
                    
                    new_duration_ratio = new_duration / target_duration
                    new_cost_ratio = new_cost / max_cost
                    
                    if new_duration_ratio <= 1.2 and new_cost_ratio <= 1.2:
                        new_visited = set(visited)
                        new_visited.add(i)
                        stack.append((new_path, new_visited))
        
        return best_path  # Returns list of names or None
        
    except Exception as e:
        print(f"Error in DFS planner: {str(e)}")
        return None

# Example usage
if __name__ == "__main__":
    example_config = {
        'equipments': ["dumbbell", "body only", "barbell"],
        'level': "beginner",
        'target_muscles': ["Shoulders"],
        'target_duration': 7200  # 55 minutes
    }
    
    print("Running DFS exercise planner example...")
    plan = dfs_exercise_planner(**example_config)
    
    print(plan)