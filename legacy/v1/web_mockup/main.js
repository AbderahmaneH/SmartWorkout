document.addEventListener('DOMContentLoaded', function() {
    // Theme Toggle
    const themeToggle = document.querySelector('.theme-toggle');
    themeToggle.addEventListener('click', function() {
      document.body.classList.toggle('dark-mode');
      const icon = themeToggle.querySelector('i');
      if (document.body.classList.contains('dark-mode')) {
        icon.classList.remove('fa-moon');
        icon.classList.add('fa-sun');
      } else {
        icon.classList.remove('fa-sun');
        icon.classList.add('fa-moon');
      }
    });
  
    // Mobile Menu Toggle
    const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
    const navbarLinks = document.querySelector('.navbar-links');
    mobileMenuBtn.addEventListener('click', function() {
      navbarLinks.classList.toggle('open');
      const icon = mobileMenuBtn.querySelector('i');
      if (navbarLinks.classList.contains('open')) {
        icon.classList.remove('fa-bars');
        icon.classList.add('fa-times');
      } else {
        icon.classList.remove('fa-times');
        icon.classList.add('fa-bars');
      }
    });
  
    // Page Navigation
    const pageButtons = document.querySelectorAll('button[data-page]');
    pageButtons.forEach(button => {
      button.addEventListener('click', function() {
        const targetPage = this.getAttribute('data-page');
        navigateToPage(targetPage);
      });
    });
  
    // Duration Slider
    const durationSlider = document.getElementById('duration-slider');
    const durationValue = document.getElementById('duration-value');
    if (durationSlider && durationValue) {
      durationSlider.addEventListener('input', function() {
        durationValue.textContent = this.value;
      });
    }
  
    // Radio & Checkbox Selection
    const radioOptions = document.querySelectorAll('.radio-option');
    radioOptions.forEach(option => {
      option.addEventListener('click', function() {
        const name = this.querySelector('input').getAttribute('name');
        document.querySelectorAll(`.radio-option input[name="${name}"]`).forEach(input => {
          input.parentElement.classList.remove('selected');
        });
        this.classList.add('selected');
        this.querySelector('input').checked = true;
      });
    });
  
    const checkboxOptions = document.querySelectorAll('.checkbox-option');
    checkboxOptions.forEach(option => {
      option.addEventListener('click', function() {
        this.classList.toggle('selected');
        const checkbox = this.querySelector('input');
        checkbox.checked = !checkbox.checked;
      });
    });
  
    // Generate Plan Button
    const generatePlanBtn = document.getElementById('generate-plan-btn');
    if (generatePlanBtn) {
      generatePlanBtn.addEventListener('click', function() {
        showLoading('Generating your personalized workout plan...');
        
        // Get form data
        const formData = getFormData();
        
        // Mock API call - In a real app, you'd send data to a server
        setTimeout(() => {
          hideLoading();
          generateWorkoutPlan(formData);
          navigateToPage('calendar');
        }, 2000);
      });
    }
  
    // Download Plan Button
    const downloadPlanBtn = document.getElementById('download-plan-btn');
    if (downloadPlanBtn) {
      downloadPlanBtn.addEventListener('click', function() {
        alert('Download functionality would be implemented here.');
        // In a real app, this would generate and download a PDF
      });
    }
  
    // Exercise Search Functionality
    const exerciseSearch = document.getElementById('exercise-search');
    const muscleFilter = document.getElementById('muscle-filter');
    const equipmentFilter = document.getElementById('equipment-filter');
    
    if (exerciseSearch && muscleFilter && equipmentFilter) {
      [exerciseSearch, muscleFilter, equipmentFilter].forEach(el => {
        el.addEventListener('input', filterExercises);
      });
      
      // Load exercise library on search page load
      loadExerciseLibrary();
    }
  });
  
  // Navigation Function
  function navigateToPage(pageId) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(page => {
      page.classList.remove('active');
    });
    
    // Show target page
    const targetPage = document.getElementById(pageId);
    if (targetPage) {
      targetPage.classList.add('active');
    }
    
    // Update nav link active state
    document.querySelectorAll('.navbar-links li').forEach(li => {
      li.classList.remove('active');
    });
    
    const activeNavLink = document.querySelector(`.navbar-links li button[data-page="${pageId}"]`);
    if (activeNavLink) {
      activeNavLink.parentElement.classList.add('active');
    }
    
    // Close mobile menu if open
    document.querySelector('.navbar-links').classList.remove('open');
    const mobileIcon = document.querySelector('.mobile-menu-btn i');
    if (mobileIcon) {
      mobileIcon.classList.remove('fa-times');
      mobileIcon.classList.add('fa-bars');
    }
    
    // Scroll to top
    window.scrollTo(0, 0);
  }
  
  // Form Data Collection
  function getFormData() {
    const fitnessLevel = document.querySelector('input[name="fitnessLevel"]:checked').value;
    
    const equipment = [];
    document.querySelectorAll('input[name="equipment"]:checked').forEach(input => {
      equipment.push(input.value);
    });
    
    const targetMuscles = [];
    document.querySelectorAll('select[name="targetMuscles"] option:checked').forEach(option => {
      targetMuscles.push(option.value);
    });
    
    const workoutDuration = document.querySelector('input[name="workoutDuration"]').value;
    const trainingDays = document.querySelector('select[name="trainingDays"]').value;
    
    return {
      fitnessLevel,
      equipment,
      targetMuscles,
      workoutDuration,
      trainingDays
    };
  }
  
  // Loading Overlay
  function showLoading(message) {
    // Remove existing overlay if any
    hideLoading();
    
    // Create loading overlay
    const loadingOverlay = document.createElement('div');
    loadingOverlay.className = 'loading-overlay';
    loadingOverlay.innerHTML = `
      <div class="dumbbell-animation-container">
        <svg width="150" height="100" viewBox="0 0 150 100">
          <g class="dumbbell">
            <rect x="20" y="45" width="110" height="10" rx="5" fill="#333" />
            <circle cx="20" cy="50" r="18" fill="#333" />
            <circle cx="130" cy="50" r="18" fill="#333" />
            
            <!-- Water fill animation -->
            <rect class="water-fill animated" x="20" y="45" width="110" height="10" rx="5" fill="#43b0f1" />
            <circle class="water-fill left-circle animated" cx="20" cy="50" r="18" fill="#43b0f1" />
            <circle class="water-fill right-circle animated" cx="130" cy="50" r="18" fill="#43b0f1" />
          </g>
        </svg>
      </div>
      <p class="loading-text">${message || 'Loading...'}</p>
    `;
    
    document.body.appendChild(loadingOverlay);
  }
  
  function hideLoading() {
    const existingOverlay = document.querySelector('.loading-overlay');
    if (existingOverlay) {
      existingOverlay.remove();
    }
  }
  
  // Generate Workout Plan
  function generateWorkoutPlan(formData) {
    // Sample workout data
    const workoutPlan = generateSampleWorkoutPlan(formData);
    
    // Populate the week grid
    const weekGrid = document.getElementById('week-grid');
    if (weekGrid) {
      weekGrid.innerHTML = '';
      
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      days.forEach((day, index) => {
        const workout = workoutPlan[day.toLowerCase()];
        const dayCard = document.createElement('div');
        dayCard.className = 'day-card';
        dayCard.setAttribute('data-day', day.toLowerCase());
        
        let workoutType = 'Rest Day';
        if (workout) {
          workoutType = workout.type;
        }
        
        dayCard.innerHTML = `
          <h3>${day}</h3>
          <p>${workoutType}</p>
        `;
        
        dayCard.addEventListener('click', function() {
          document.querySelectorAll('.day-card').forEach(card => {
            card.classList.remove('active');
          });
          this.classList.add('active');
          
          const selectedDay = this.getAttribute('data-day');
          displayDayExercises(workoutPlan[selectedDay]);
        });
        
        weekGrid.appendChild(dayCard);
      });
      
      // Select first day by default
      const firstDay = weekGrid.querySelector('.day-card');
      if (firstDay) {
        firstDay.click();
      }
    }
  }
  
  // Display Day Exercises

  // Display Day Exercises with exercise-specific images
function displayDayExercises(workout) {
  const dayExercises = document.getElementById('day-exercises');
  if (!dayExercises) return;
  
  dayExercises.style.display = 'grid';
  dayExercises.innerHTML = '';
  
  if (!workout || workout.exercises.length === 0) {
    dayExercises.innerHTML = `
      <div class="error-message">
        <h3>Rest Day</h3>
        <p>No exercises scheduled for today. Take a break and recover!</p>
      </div>
    `;
    return;
  }
  
  workout.exercises.forEach(exercise => {
    const exerciseCard = document.createElement('div');
    exerciseCard.className = 'exercise-card';
    
    // Get the exercise-specific image path
    const formattedName = exercise.name.toLowerCase().replace(/\s+/g, '_');
    const imagePath = `Dataset/images/${formattedName}/0.jpg`;
    
    exerciseCard.innerHTML = `
      <div class="exercise-image-container">
        <img src="${imagePath}" alt="${exercise.name}" class="exercise-image visible" onerror="this.src='/api/placeholder/300/200'">
      </div>
      <div class="exercise-details">
        <h3 class="exercise-name">${exercise.name}</h3>
        <div class="exercise-info">
          <span class="exercise-tag">${exercise.muscle}</span>
          <span class="exercise-tag">${exercise.equipment}</span>
        </div>
        <p>${exercise.sets} sets × ${exercise.reps} reps</p>
        <div class="exercise-actions">
          <button class="action-btn view-btn">View Details</button>
        </div>
      </div>
    `;
    
    exerciseCard.querySelector('.view-btn').addEventListener('click', function() {
      alert(`Exercise details for ${exercise.name} would be shown here.`);
    });
    
    dayExercises.appendChild(exerciseCard);
  });
}
  /*function displayDayExercises(workout) {
    const dayExercises = document.getElementById('day-exercises');
    if (!dayExercises) return;
    
    dayExercises.style.display = 'grid';
    dayExercises.innerHTML = '';
    
    if (!workout || workout.exercises.length === 0) {
      dayExercises.innerHTML = `
        <div class="error-message">
          <h3>Rest Day</h3>
          <p>No exercises scheduled for today. Take a break and recover!</p>
        </div>
      `;
      return;
    }
    
    workout.exercises.forEach(exercise => {
      const exerciseCard = document.createElement('div');
      exerciseCard.className = 'exercise-card';
      
      exerciseCard.innerHTML = `
        <div class="exercise-image-container">
          <img src="/api/placeholder/300/200" alt="${exercise.name}" class="exercise-image visible">
        </div>
        <div class="exercise-details">
          <h3 class="exercise-name">${exercise.name}</h3>
          <div class="exercise-info">
            <span class="exercise-tag">${exercise.muscle}</span>
            <span class="exercise-tag">${exercise.equipment}</span>
          </div>
          <p>${exercise.sets} sets × ${exercise.reps} reps</p>
          <div class="exercise-actions">
            <button class="action-btn view-btn">View Details</button>
          </div>
        </div>
      `;
      
      exerciseCard.querySelector('.view-btn').addEventListener('click', function() {
        alert(`Exercise details for ${exercise.name} would be shown here.`);
      });
      
      dayExercises.appendChild(exerciseCard);
    });
  }
  */
  // Exercise Library
  function loadExerciseLibrary() {
    const exerciseList = document.createElement('div');
    exerciseList.className = 'exercise-cards';
    exerciseList.id = 'exercise-library';
    
    document.getElementById('search').appendChild(exerciseList);
    
    // Load sample exercises
    const exercises = getSampleExercises();
    renderExercises(exercises);
  }
  
  function filterExercises() {
    const searchTerm = document.getElementById('exercise-search').value.toLowerCase();
    const muscleFilter = document.getElementById('muscle-filter').value;
    const equipmentFilter = document.getElementById('equipment-filter').value;
    
    const allExercises = getSampleExercises();
    
    const filteredExercises = allExercises.filter(exercise => {
      const matchSearch = exercise.name.toLowerCase().includes(searchTerm);
      const matchMuscle = !muscleFilter || exercise.muscle === muscleFilter;
      const matchEquipment = !equipmentFilter || exercise.equipment === equipmentFilter;
      
      return matchSearch && matchMuscle && matchEquipment;
    });
    
    renderExercises(filteredExercises);
  }

// Function to get image path for an exercise
function getExerciseImagePath(exerciseName) {
  // Convert exercise name to lowercase and replace spaces with underscores
  const formattedName = exerciseName.toLowerCase().replace(/\s+/g, '_');
  return `Dataset/images/${formattedName}/0.jpg`;
}

// Update the renderExercises function to use the image path
function renderExercises(exercises) {
  const exerciseLibrary = document.getElementById('exercise-library');
  if (!exerciseLibrary) return;
  
  exerciseLibrary.innerHTML = '';
  
  if (exercises.length === 0) {
    exerciseLibrary.innerHTML = `
      <div class="error-message" style="grid-column: 1 / -1;">
        <h3>No Exercises Found</h3>
        <p>Try adjusting your search criteria.</p>
      </div>
    `;
    return;
  }
  
  exercises.forEach(exercise => {
    const exerciseCard = document.createElement('div');
    exerciseCard.className = 'exercise-card';
    
    // Get the exercise-specific image path
    const imagePath = getExerciseImagePath(exercise.name);
    
    exerciseCard.innerHTML = `
      <div class="exercise-image-container">
        <img src="${imagePath}" alt="${exercise.name}" class="exercise-image visible" onerror="this.src='/api/placeholder/300/200'">
      </div>
      <div class="exercise-details">
        <h3 class="exercise-name">${exercise.name}</h3>
        <div class="exercise-info">
          <span class="exercise-tag">${exercise.muscle}</span>
          <span class="exercise-tag">${exercise.equipment}</span>
        </div>
        <div class="exercise-actions">
          <button class="action-btn view-btn">View Details</button>
          <button class="action-btn add-btn">Add to Plan</button>
        </div>
      </div>
    `;
    
    exerciseCard.querySelector('.view-btn').addEventListener('click', function() {
      alert(`Exercise details for ${exercise.name} would be shown here.`);
    });
    
    exerciseCard.querySelector('.add-btn').addEventListener('click', function() {
      alert(`${exercise.name} would be added to your plan.`);
    });
    
    exerciseLibrary.appendChild(exerciseCard);
  });
}

  /*
  function renderExercises(exercises) {
    const exerciseLibrary = document.getElementById('exercise-library');
    if (!exerciseLibrary) return;
    
    exerciseLibrary.innerHTML = '';
    
    if (exercises.length === 0) {
      exerciseLibrary.innerHTML = `
        <div class="error-message" style="grid-column: 1 / -1;">
          <h3>No Exercises Found</h3>
          <p>Try adjusting your search criteria.</p>
        </div>
      `;
      return;
    }
    
    exercises.forEach(exercise => {
      const exerciseCard = document.createElement('div');
      exerciseCard.className = 'exercise-card';
      
      exerciseCard.innerHTML = `
        <div class="exercise-image-container">
          <img src="/api/placeholder/300/200" alt="${exercise.name}" class="exercise-image visible">
        </div>
        <div class="exercise-details">
          <h3 class="exercise-name">${exercise.name}</h3>
          <div class="exercise-info">
            <span class="exercise-tag">${exercise.muscle}</span>
            <span class="exercise-tag">${exercise.equipment}</span>
          </div>
          <div class="exercise-actions">
            <button class="action-btn view-btn">View Details</button>
            <button class="action-btn add-btn">Add to Plan</button>
          </div>
        </div>
      `;
      
      exerciseCard.querySelector('.view-btn').addEventListener('click', function() {
        alert(`Exercise details for ${exercise.name} would be shown here.`);
      });
      
      exerciseCard.querySelector('.add-btn').addEventListener('click', function() {
        alert(`${exercise.name} would be added to your plan.`);
      });
      
      exerciseLibrary.appendChild(exerciseCard);
    });
  }
  */
  // Sample Data Generators
  function generateSampleWorkoutPlan(formData) {
    // In a real app, this would be generated based on user input
    // For this demo, we'll create a sample plan
    
    const plan = {
      monday: {
        type: 'Upper Body',
        exercises: [
          {
            name: 'Bench Press',
            muscle: 'chest',
            equipment: 'barbell',
            sets: 4,
            reps: 10
          },
          {
            name: 'Bent Over Rows',
            muscle: 'back',
            equipment: 'barbell',
            sets: 4,
            reps: 10
          },
          {
            name: 'Overhead Press',
            muscle: 'shoulders',
            equipment: 'dumbbell',
            sets: 3,
            reps: 12
          },
          {
            name: 'Bicep Curls',
            muscle: 'biceps',
            equipment: 'dumbbell',
            sets: 3,
            reps: 12
          }
        ]
      },
      tuesday: {
        type: 'Lower Body',
        exercises: [
          {
            name: 'Squats',
            muscle: 'quads',
            equipment: 'barbell',
            sets: 4,
            reps: 10
          },
          {
            name: 'Romanian Deadlifts',
            muscle: 'hamstrings',
            equipment: 'barbell',
            sets: 4,
            reps: 10
          },
          {
            name: 'Lunges',
            muscle: 'quads',
            equipment: 'bodyweight',
            sets: 3,
            reps: 12
          },
          {
            name: 'Calf Raises',
            muscle: 'calves',
            equipment: 'machine',
            sets: 3,
            reps: 15
          }
        ]
      },
      wednesday: {
        type: 'Rest Day',
        exercises: []
      },
      thursday: {
        type: 'Upper Body',
        exercises: [
          {
            name: 'Pull-ups',
            muscle: 'back',
            equipment: 'bodyweight',
            sets: 4,
            reps: 8
          },
          {
            name: 'Incline Bench Press',
            muscle: 'chest',
            equipment: 'dumbbell',
            sets: 4,
            reps: 10
          },
          {
            name: 'Lateral Raises',
            muscle: 'shoulders',
            equipment: 'dumbbell',
            sets: 3,
            reps: 15
          },
          {
            name: 'Tricep Dips',
            muscle: 'triceps',
            equipment: 'bodyweight',
            sets: 3,
            reps: 12
          }
        ]
      },
      friday: {
        type: 'Lower Body',
        exercises: [
          {
            name: 'Deadlifts',
            muscle: 'back',
            equipment: 'barbell',
            sets: 4,
            reps: 8
          },
          {
            name: 'Leg Press',
            muscle: 'quads',
            equipment: 'machine',
            sets: 4,
            reps: 10
          },
          {
            name: 'Leg Curls',
            muscle: 'hamstrings',
            equipment: 'machine',
            sets: 3,
            reps: 12
          },
          {
            name: 'Standing Calf Raises',
            muscle: 'calves',
            equipment: 'machine',
            sets: 3,
            reps: 15
          }
        ]
      },
      saturday: {
        type: 'Core & Cardio',
        exercises: [
          {
            name: 'Plank',
            muscle: 'core',
            equipment: 'bodyweight',
            sets: 3,
            reps: '60 seconds'
          },
          {
            name: 'Russian Twists',
            muscle: 'core',
            equipment: 'bodyweight',
            sets: 3,
            reps: 20
          },
          {
            name: 'Mountain Climbers',
            muscle: 'core',
            equipment: 'bodyweight',
            sets: 3,
            reps: '30 seconds'
          },
          {
            name: 'Bicycle Crunches',
            muscle: 'core',
            equipment: 'bodyweight',
            sets: 3,
            reps: 20
          }
        ]
      },
      sunday: {
        type: 'Rest Day',
        exercises: []
      }
    };
  
    // Adjust plan based on fitness level
    if (formData.fitnessLevel === 'beginner') {
      Object.keys(plan).forEach(day => {
        if (plan[day].exercises.length > 0) {
          plan[day].exercises.forEach(exercise => {
            exercise.sets = Math.max(2, exercise.sets - 1);
            if (typeof exercise.reps === 'number') {
              exercise.reps = Math.max(8, exercise.reps - 2);
            }
          });
        }
      });
    } else if (formData.fitnessLevel === 'expert') {
      Object.keys(plan).forEach(day => {
        if (plan[day].exercises.length > 0) {
          plan[day].exercises.forEach(exercise => {
            exercise.sets = exercise.sets + 1;
            if (typeof exercise.reps === 'number') {
              exercise.reps = exercise.reps + 2;
            }
          });
        }
      });
    }
    
    // Filter exercises based on available equipment
    if (formData.equipment.length > 0) {
      Object.keys(plan).forEach(day => {
        if (plan[day].exercises.length > 0) {
          plan[day].exercises = plan[day].exercises.filter(exercise => {
            return formData.equipment.includes(exercise.equipment) || exercise.equipment === 'bodyweight';
          });
        }
      });
    }
    
    return plan;
  }
d
  function getSampleExercises() {
    // In a real app, this would come from a database
    return [
      {
        name: 'Bench Press',
        muscle: 'chest',
        equipment: 'barbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Push-ups',
        muscle: 'chest',
        equipment: 'bodyweight',
        difficulty: 'beginner'
      },
      {
        name: 'Incline Dumbbell Press',
        muscle: 'chest',
        equipment: 'dumbbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Cable Fly',
        muscle: 'chest',
        equipment: 'machine',
        difficulty: 'beginner'
      },
      {
        name: 'Pull-ups',
        muscle: 'back',
        equipment: 'bodyweight',
        difficulty: 'intermediate'
      },
      {
        name: 'Bent Over Rows',
        muscle: 'back',
        equipment: 'barbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Lat Pulldown',
        muscle: 'back',
        equipment: 'machine',
        difficulty: 'beginner'
      },
      {
        name: 'Deadlift',
        muscle: 'back',
        equipment: 'barbell',
        difficulty: 'advanced'
      },
      {
        name: 'Overhead Press',
        muscle: 'shoulders',
        equipment: 'barbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Lateral Raises',
        muscle: 'shoulders',
        equipment: 'dumbbell',
        difficulty: 'beginner'
      },
      {
        name: 'Face Pulls',
        muscle: 'shoulders',
        equipment: 'machine',
        difficulty: 'intermediate'
      },
      {
        name: 'Barbell Curl',
        muscle: 'biceps',
        equipment: 'barbell',
        difficulty: 'beginner'
      },
      {
        name: 'Hammer Curl',
        muscle: 'biceps',
        equipment: 'dumbbell',
        difficulty: 'beginner'
      },
      {
        name: 'Concentration Curl',
        muscle: 'biceps',
        equipment: 'dumbbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Tricep Pushdown',
        muscle: 'triceps',
        equipment: 'machine',
        difficulty: 'beginner'
      },
      {
        name: 'Skull Crushers',
        muscle: 'triceps',
        equipment: 'barbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Diamond Push-ups',
        muscle: 'triceps',
        equipment: 'bodyweight',
        difficulty: 'intermediate'
      },
      {
        name: 'Plank',
        muscle: 'core',
        equipment: 'bodyweight',
        difficulty: 'beginner'
      },
      {
        name: 'Russian Twists',
        muscle: 'core',
        equipment: 'bodyweight',
        difficulty: 'intermediate'
      },
      {
        name: 'Hanging Leg Raise',
        muscle: 'core',
        equipment: 'bodyweight',
        difficulty: 'advanced'
      },
      {
        name: 'Cable Crunch',
        muscle: 'core',
        equipment: 'machine',
        difficulty: 'intermediate'
      },
      {
        name: 'Squats',
        muscle: 'quads',
        equipment: 'barbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Leg Press',
        muscle: 'quads',
        equipment: 'machine',
        difficulty: 'beginner'
      },
      {
        name: 'Lunges',
        muscle: 'quads',
        equipment: 'bodyweight',
        difficulty: 'beginner'
      },
      {
        name: 'Romanian Deadlift',
        muscle: 'hamstrings',
        equipment: 'barbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Leg Curls',
        muscle: 'hamstrings',
        equipment: 'machine',
        difficulty: 'beginner'
      },
      {
        name: 'Glute Bridge',
        muscle: 'glutes',
        equipment: 'bodyweight',
        difficulty: 'beginner'
      },
      {
        name: 'Hip Thrust',
        muscle: 'glutes',
        equipment: 'barbell',
        difficulty: 'intermediate'
      },
      {
        name: 'Standing Calf Raise',
        muscle: 'calves',
        equipment: 'machine',
        difficulty: 'beginner'
      },
      {
        name: 'Seated Calf Raise',
        muscle: 'calves',
        equipment: 'machine',
        difficulty: 'beginner'
      },
      {
        name: 'Kettlebell Swing',
        muscle: 'glutes',
        equipment: 'kettlebell',
        difficulty: 'intermediate'
      }
    ];
  }
    
