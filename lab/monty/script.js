// Common Elements
const numDoorsInput = document.getElementById('numDoors');
const numCarsInput = document.getElementById('numCars');
const numGoatsInput = document.getElementById('numGoats');

// Mode Selection Elements
const modeInteractive = document.getElementById('modeInteractive');
const modeSimulation = document.getElementById('modeSimulation');
const interactiveModeSection = document.getElementById('interactiveMode');
const simulationModeSection = document.getElementById('simulationMode');

// Interactive Mode Elements
const doorsContainer = document.getElementById('doorsContainer');
const messageInteractive = document.getElementById('messageInteractive');
const resetButton = document.getElementById('resetButton');
const totalGamesDisplay = document.getElementById('totalGames');
const winsDisplay = document.getElementById('wins');
const lossesDisplay = document.getElementById('losses');
const switchedWinsDisplay = document.getElementById('switchedWins');
const stayedWinsDisplay = document.getElementById('stayedWins');
const switchedWinRateDisplay = document.getElementById('switchedWinRate');
const stayedWinRateDisplay = document.getElementById('stayedWinRate');
const hostKnowsYesInteractive = document.getElementById('hostKnowsYesInteractive');
const hostKnowsNoInteractive = document.getElementById('hostKnowsNoInteractive');

// Simulation Mode Elements
const runSimulationButton = document.getElementById('runSimulationButton');
const messageSimulation = document.getElementById('messageSimulation');
const carCountDisplay = document.getElementById('carCount');
const goatCountDisplay = document.getElementById('goatCount');
const carProbabilityDisplay = document.getElementById('carProbability');
const hostKnowsYesSimulation = document.getElementById('hostKnowsYesSimulation');
const hostKnowsNoSimulation = document.getElementById('hostKnowsNoSimulation');
const simCount10 = document.getElementById('simCount10');
const simCount100 = document.getElementById('simCount100');
const simCount1000 = document.getElementById('simCount1000');
const playerStrategySwitch = document.getElementById('playerStrategySwitch');
const playerStrategyStay = document.getElementById('playerStrategyStay');

// Common Variables
let doors = []; // This will now be dynamically populated for interactive mode
let carDoors = []; // For interactive mode

// Interactive Mode Variables
let selectedDoorIndex = null;
let openedGoatDoorIndex = null;
let interactiveGameState = 'settings'; // initial, first_choice_made, second_choice_made, settings
let gameCount = 0;
let winCount = 0;
let lossCount = 0;
let switchedWinCount = 0;
let stayedWinCount = 0;
let totalSwitchedAttempts = 0;
let totalStayedAttempts = 0;

// Utility Functions
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function validateGameSettings(numDoors, numCars, numGoats, isSimulationMode) {
    if (isNaN(numDoors) || isNaN(numCars) || isNaN(numGoats) || numDoors < 3 || numCars < 1 || numGoats < 1) {
        return "오류: 문은 최소 3개, 자동차와 염소는 각각 최소 1개 이상이어야 합니다. 숫자를 정확히 입력해주세요.";
    }
    if (numCars + numGoats !== numDoors) {
        return "오류: 자동차 수와 염소 수의 합은 총 문 개수와 같아야 합니다.";
    }
    if (numGoats < 1) {
        return "오류: 사회자가 염소 문을 열려면 염소가 최소 1마리 있어야 합니다.";
    }
    // For interactive mode, if host knows, there must be at least one goat door to open besides the selected one
    if (!isSimulationMode && hostKnowsYesInteractive.checked) {
        if (numDoors - numCars < 1) { // This means all non-car doors are goats, and there's at least one goat
            // If selected door is car, there are numGoats goat doors to open.
            // If selected door is goat, there are numGoats - 1 goat doors to open.
            // We need at least one goat door to open.
            if (numGoats === 0) return "오류: 사회자가 염소 문을 열려면 염소가 최소 1마리 있어야 합니다.";
        }
    }
    return null; // No error
}

// --- Interactive Mode Functions ---
function generateDoorsInteractive() {
    const numDoors = parseInt(numDoorsInput.value);
    const numCars = parseInt(numCarsInput.value);
    const numGoats = parseInt(numGoatsInput.value);

    const validationError = validateGameSettings(numDoors, numCars, numGoats, false);
    if (validationError) {
        messageInteractive.textContent = validationError;
        console.error(validationError);
        return false;
    }

    doorsContainer.innerHTML = ''; // Clear existing doors
    doors = []; // Clear existing door references

    for (let i = 0; i < numDoors; i++) {
        const doorDiv = document.createElement('div');
        doorDiv.classList.add('door');
        doorDiv.id = `door${i + 1}`;
        doorDiv.innerHTML = '<div class="door-front"></div><div class="door-back"></div>';
        doorDiv.addEventListener('click', handleDoorClickInteractive);
        doorsContainer.appendChild(doorDiv);
        doors.push(doorDiv);
    }
    return true;
}

function initializeInteractiveGame() {
    if (!generateDoorsInteractive()) {
        interactiveGameState = 'settings';
        return;
    }

    doors.forEach(door => {
        door.classList.remove('selected', 'open', 'car', 'goat');
        door.querySelector('.door-back').innerHTML = '';
    });

    const numDoors = doors.length;
    const numCars = parseInt(numCarsInput.value);
    const numGoats = parseInt(numGoatsInput.value);

    let contents = Array(numCars).fill('car').concat(Array(numGoats).fill('goat'));
    shuffleArray(contents);

    carDoors = [];
    for (let i = 0; i < numDoors; i++) {
        if (contents[i] === 'car') {
            doors[i].classList.add('car');
            carDoors.push(i);
        } else {
            doors[i].classList.add('goat');
        }
    }

    selectedDoorIndex = null;
    openedGoatDoorIndex = null;
    interactiveGameState = 'initial';
    messageInteractive.textContent = '문을 선택하세요!';
    updateInteractiveStatistics();
}

function handleDoorClickInteractive(event) {
    if (interactiveGameState === 'settings') return; // Prevent clicks before game starts

    const clickedDoor = event.currentTarget;
    const doorIndex = doors.indexOf(clickedDoor);

    if (interactiveGameState === 'initial') {
        selectedDoorIndex = doorIndex;
        doors.forEach(door => door.classList.remove('selected'));
        clickedDoor.classList.add('selected');
        messageInteractive.textContent = '선택을 바꾸시겠습니까? 다른 문을 선택하거나, 현재 문을 다시 클릭하세요.';
        interactiveGameState = 'first_choice_made';
        openDoorByHostInteractive();
    } else if (interactiveGameState === 'first_choice_made') {
        let finalChoiceSwitched = (doorIndex !== selectedDoorIndex);
        selectedDoorIndex = doorIndex;
        doors.forEach(door => door.classList.remove('selected'));
        clickedDoor.classList.add('selected');
        interactiveGameState = 'second_choice_made';
        revealResultInteractive(finalChoiceSwitched);
    }
}

function openDoorByHostInteractive() {
    const hostKnows = hostKnowsYesInteractive.checked;
    let doorsToConsider = [];

    for (let i = 0; i < doors.length; i++) {
        if (i !== selectedDoorIndex) {
            doorsToConsider.push(i);
        }
    }

    if (hostKnows) {
        let availableGoatDoors = doorsToConsider.filter(index => doors[index].classList.contains('goat'));
        if (availableGoatDoors.length > 0) {
            openedGoatDoorIndex = availableGoatDoors[Math.floor(Math.random() * availableGoatDoors.length)];
            doors[openedGoatDoorIndex].classList.add('open');
        } else {
            messageInteractive.textContent = "사회자가 열 문이 없습니다. (오류)";
            interactiveGameState = 'second_choice_made';
        }
    } else {
        openedGoatDoorIndex = doorsToConsider[Math.floor(Math.random() * doorsToConsider.length)];
        doors[openedGoatDoorIndex].classList.add('open');

        if (doors[openedGoatDoorIndex].classList.contains('car')) {
            messageInteractive.textContent = '사회자가 실수로 자동차 문을 열었습니다! 게임 종료.';
            gameCount++;
            lossCount++;
            updateInteractiveStatistics();
            interactiveGameState = 'second_choice_made';
        }
    }
}

function revealResultInteractive(switched) {
    if (interactiveGameState !== 'second_choice_made') return;

    gameCount++;

    if (switched) {
        totalSwitchedAttempts++;
    } else {
        totalStayedAttempts++;
    }

    doors.forEach(door => {
        door.classList.add('open');
    });

    if (carDoors.includes(selectedDoorIndex)) {
        messageInteractive.textContent = '축하합니다! 자동차를 얻었습니다!';
        winCount++;
        if (switched) {
            switchedWinCount++;
        } else {
            stayedWinCount++;
        }
    } else {
        messageInteractive.textContent = '아쉽네요! 염소를 얻었습니다.';
        lossCount++;
    }
    updateInteractiveStatistics();
}

function updateInteractiveStatistics() {
    totalGamesDisplay.textContent = gameCount;
    winsDisplay.textContent = winCount;
    lossesDisplay.textContent = lossCount;
    switchedWinsDisplay.textContent = switchedWinCount;
    stayedWinsDisplay.textContent = stayedWinCount;

    const switchedWinRate = totalSwitchedAttempts > 0 ? (switchedWinCount / totalSwitchedAttempts * 100).toFixed(2) : '0.00';
    const stayedWinRate = totalStayedAttempts > 0 ? (stayedWinCount / totalStayedAttempts * 100).toFixed(2) : '0.00';

    switchedWinRateDisplay.textContent = `${switchedWinRate}%`;
    stayedWinRateDisplay.textContent = `${stayedWinRate}%`;
}

// --- Simulation Mode Functions ---
function getSimulationCount() {
    if (simCount10.checked) return 10;
    if (simCount100.checked) return 100;
    if (simCount1000.checked) return 1000;
    return 100; // Default
}

function runSimulation() {
    console.log("runSimulation function called.");

    const numDoors = parseInt(numDoorsInput.value);
    const numCars = parseInt(numCarsInput.value);
    const numGoats = parseInt(numGoatsInput.value);
    const simulationCount = getSimulationCount();
    const hostKnows = hostKnowsYesSimulation.checked;
    const playerSwitches = playerStrategySwitch.checked; // 참가자 전략

    const validationError = validateGameSettings(numDoors, numCars, numGoats, true);
    if (validationError) {
        messageSimulation.textContent = validationError;
        console.error(validationError);
        return;
    }

    let totalCarOutcomes = 0;
    let totalGoatOutcomes = 0;

    messageSimulation.textContent = "시뮬레이션 중...";
    runSimulationButton.disabled = true;

    setTimeout(() => {
        for (let i = 0; i < simulationCount; i++) {
            let contents = Array(numCars).fill('car').concat(Array(numGoats).fill('goat'));
            shuffleArray(contents);

            const initialChoice = Math.floor(Math.random() * numDoors);

            let openedDoorByHost = -1;
            let doorsToConsiderForHost = [];

            for (let j = 0; j < numDoors; j++) {
                if (j !== initialChoice) {
                    doorsToConsiderForHost.push(j);
                }
            }

            if (hostKnows) {
                let availableGoatDoors = doorsToConsiderForHost.filter(index => contents[index] === 'goat');
                if (availableGoatDoors.length > 0) {
                    openedDoorByHost = availableGoatDoors[Math.floor(Math.random() * availableGoatDoors.length)];
                } else {
                    continue; 
                }
            } else {
                openedDoorByHost = doorsToConsiderForHost[Math.floor(Math.random() * doorsToConsiderForHost.length)];

                if (contents[openedDoorByHost] === 'car') {
                    totalGoatOutcomes++;
                    continue;
                }
            }

            let finalChoice = -1;
            if (playerSwitches) {
                // 참가자가 선택을 바꿈
                let remainingDoorsForSwitch = [];
                for (let j = 0; j < numDoors; j++) {
                    if (j !== initialChoice && j !== openedDoorByHost) {
                        remainingDoorsForSwitch.push(j);
                    }
                }

                if (remainingDoorsForSwitch.length > 0) {
                    finalChoice = remainingDoorsForSwitch[Math.floor(Math.random() * remainingDoorsForSwitch.length)];
                } else {
                    // 선택을 바꿀 문이 없으면 (예: 문이 3개이고 사회자가 1개 열었을 때) 처음 선택 유지
                    finalChoice = initialChoice;
                }
            } else {
                // 참가자가 선택을 유지
                finalChoice = initialChoice;
            }

            if (contents[finalChoice] === 'car') {
                totalCarOutcomes++;
            } else {
                totalGoatOutcomes++;
            }
        }

        const totalOutcomes = totalCarOutcomes + totalGoatOutcomes;
        const carProbability = totalOutcomes > 0 ? (totalCarOutcomes / totalOutcomes * 100).toFixed(2) : '0.00';

        carCountDisplay.textContent = totalCarOutcomes;
        goatCountDisplay.textContent = totalGoatOutcomes;
        carProbabilityDisplay.textContent = `${carProbability}%`;
        messageSimulation.textContent = "시뮬레이션 완료!";
        runSimulationButton.disabled = false;
    }, 10);
}

// --- Mode Switching Logic ---
function switchMode() {
    if (modeInteractive.checked) {
        interactiveModeSection.classList.remove('hidden');
        simulationModeSection.classList.add('hidden');
        initializeInteractiveGame(); // Initialize interactive game when switching to it
    } else if (modeSimulation.checked) {
        interactiveModeSection.classList.add('hidden');
        simulationModeSection.classList.remove('hidden');
        messageSimulation.textContent = '시뮬레이션 설정을 입력하고 "시뮬레이션 실행" 버튼을 누르세요.';
    }
}

// Event Listeners
modeInteractive.addEventListener('change', switchMode);
modeSimulation.addEventListener('change', switchMode);

// Interactive Mode Event Listeners
resetButton.addEventListener('click', initializeInteractiveGame);
hostKnowsYesInteractive.addEventListener('change', initializeInteractiveGame);
hostKnowsNoInteractive.addEventListener('change', initializeInteractiveGame);

// Simulation Mode Event Listener
runSimulationButton.addEventListener('click', runSimulation);

// Initial setup: Set default mode and initialize
switchMode();