
document.addEventListener('DOMContentLoaded', () => {
    // --- DOM 요소 가져오기 ---
    const steps = [document.getElementById('step-1'), document.getElementById('step-2'), document.getElementById('step-3')];
    const svgContainers = [document.getElementById('svg-container-1'), document.getElementById('svg-container-2'), document.getElementById('svg-container-3')];
    const toggleBtns = [document.getElementById('toggle-step-1'), document.getElementById('toggle-step-2'), document.getElementById('toggle-step-3')];

    // Step 1
    const choiceBtns = document.querySelectorAll('#choices-1 .choice-btn');
    const feedback1 = document.getElementById('feedback-1');
    const retryBtn1 = document.getElementById('retry-btn-1');

    // Step 2
    const angleDisplay2 = document.getElementById('angle-display-2');
    const answer2Input = document.getElementById('answer-2');
    const checkBtn2 = document.getElementById('check-btn-2');
    const feedback2 = document.getElementById('feedback-2');
    const retryBtn2 = document.getElementById('retry-btn-2');

    // Step 3
    const radiusDisplay3 = document.getElementById('radius-display-3');
    const angleDisplay3 = document.getElementById('angle-display-3');
    const areaAnswerInput = document.getElementById('area-answer-3');
    const arcLengthAnswerInput = document.getElementById('arc-length-answer-3');
    const checkBtn3 = document.getElementById('check-btn-3');
    const feedback3 = document.getElementById('feedback-3');
    const formulaDisplay3 = document.getElementById('formula-display-3');
    const summaryBtn = document.getElementById('summary-btn');
    const retryBtn3 = document.getElementById('retry-btn-3');

    // Summary
    const summaryCard = document.getElementById('summary-card');
    const restartBtn = document.getElementById('restart-btn');

    // --- 상태 변수 ---
    let state = {
        radius: 100,
        currentAngle: 90,
        correctAnswer: 4,
        currentStep: 1,
        step1Correct: 0,
        step1Incorrect: 0,
        step1Attempts: 0,
        // 3단계 문제: [각도, 반지름] 쌍. 호의길이 계수, 넓이 계수가 모두 정수가 됨.
        step3Problems: [
            { angle: 30, r: 6 }, { angle: 45, r: 4 }, { angle: 60, r: 6 }, 
            { angle: 90, r: 4 }, { angle: 120, r: 3 }, { angle: 180, r: 2 },
            { angle: 90, r: 2 }, { angle: 120, r: 6 }
        ]
    };

    // --- SVG 그리기 함수 ---
    function createSvgElement(tag, attributes) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const key in attributes) {
            el.setAttribute(key, attributes[key]);
        }
        return el;
    }

    function polarToCartesian(centerX, centerY, radius, angleInDegrees) {
        const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
        return {
            x: centerX + (radius * Math.cos(angleInRadians)),
            y: centerY + (radius * Math.sin(angleInRadians))
        };
    }

    function describeArc(x, y, radius, startAngle, endAngle) {
        const start = polarToCartesian(x, y, radius, endAngle);
        const end = polarToCartesian(x, y, radius, startAngle);
        const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
        return `M ${x} ${y} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
    }

    function drawSector(container, radius, angle, rotation = 0, color = 'var(--primary-color)') {
        // Remove existing SVG if any
        const existingSvg = container.querySelector('svg');
        if (existingSvg) {
            existingSvg.remove();
        }

        const svg = createSvgElement('svg', { viewBox: '0 0 200 200' });
        
        const circle = createSvgElement('circle', { cx: 100, cy: 100, r: radius, fill: 'none', stroke: '#eee', 'stroke-width': 2 });
        svg.appendChild(circle);

        const sectorPath = createSvgElement('path', {
            d: describeArc(100, 100, radius, 0, angle),
            fill: color,
            transform: `rotate(${rotation}, 100, 100)`
        });
        svg.appendChild(sectorPath);
        container.appendChild(svg);
    }

    // --- 단계별 로직 ---

    // Step 1: 초기화
    function initStep1() {
        // 1. 문제 생성 (개수 기준) - 중심각이 정수가 아닐 수 있음
        const numSectors = Math.floor(Math.random() * 10) + 3; // 3에서 12 사이의 정수
        state.correctAnswer = numSectors;
        state.currentAngle = 360 / numSectors;
        
        // 2. 시각 자료 그리기
        drawSector(svgContainers[0], 80, state.currentAngle);

        // 3. 선택지 설정
        let choices = new Set([state.correctAnswer]);
        while(choices.size < 4) {
            let randomOffset = Math.floor(Math.random() * 5) - 2; // -2 to +2
            let randomChoice = state.correctAnswer + randomOffset;
            if (randomChoice > 1 && randomChoice !== state.correctAnswer) {
                choices.add(randomChoice);
            }
        }
        const sortedChoices = Array.from(choices).sort((a, b) => a - b);

        choiceBtns.forEach((btn, index) => {
            if (sortedChoices[index]) {
                btn.textContent = `${sortedChoices[index]}개`;
                btn.dataset.value = sortedChoices[index];
                btn.style.display = 'inline-block';
            } else {
                btn.style.display = 'none'; // 남는 버튼 숨기기
            }
        });

        // 4. UI 상태 초기화
        updateScoreDisplay(); // Display the potentially reset score
        feedback1.textContent = '이 부채꼴로 원을 완전히 채우려면 몇 개가 필요할까요?';
        feedback1.style.color = 'var(--text-color)';
        choiceBtns.forEach(b => b.disabled = false);
        retryBtn1.style.display = 'none';
    }

    function visualizeSectors(container, numSectors, angle) {
        // Remove existing SVG if any
        const existingSvg = container.querySelector('svg');
        if (existingSvg) {
            existingSvg.remove();
        }
        
        const svg = createSvgElement('svg', { viewBox: '0 0 200 200' }); // Create a new SVG element

        for (let i = 0; i < numSectors; i++) {
            const sector = createSvgElement('path', {
                d: describeArc(100, 100, 80, i * angle, (i + 1) * angle),
                fill: i % 2 === 0 ? 'var(--primary-color)' : 'var(--secondary-color)',
                stroke: '#fff',
                'stroke-width': 0.5
            });
            svg.appendChild(sector);
        }
        container.appendChild(svg); // Append the new SVG to the container
    }

    function updateScoreDisplay() {
        const scoreDisplay1 = document.getElementById('score-display-1');
        if(scoreDisplay1) {
            scoreDisplay1.textContent = `정답: ${state.step1Correct} | 오답: ${state.step1Incorrect}`;
        }
    }

    // Step 1: 정답 확인
    choiceBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            // Disable choices immediately to prevent multiple clicks
            choiceBtns.forEach(b => b.disabled = true);

            const userAnswer = parseInt(btn.dataset.value);

            if (userAnswer === state.correctAnswer) {
                state.step1Correct++;
                feedback1.textContent = '정답입니다!';
                feedback1.style.color = 'green';
            } else {
                state.step1Incorrect++;
                feedback1.textContent = `아쉬워요. 정답은 ${state.correctAnswer}개 입니다.`;
                feedback1.style.color = 'red';
            }
            
            state.step1Attempts++;
            updateScoreDisplay();
            visualizeSectors(svgContainers[0], state.correctAnswer, state.currentAngle);

            if (state.step1Attempts < 10) {
                retryBtn1.style.display = 'inline-block';
            } else {
                // After 10 attempts, show a final message and don't show the retry button.
                // Use a timeout to let the user see the result of their last attempt.
                setTimeout(() => {
                    feedback1.innerHTML = `10번의 학습이 끝났습니다! <br> 정답: ${state.step1Correct}, 오답: ${state.step1Incorrect}`;
                }, 1500);
            }
        });
    });

    // Step 2: 초기화
    function initStep2() {
        const possibleAngles = [30, 45, 60, 90, 120, 180];
        const randomAngle = possibleAngles[Math.floor(Math.random() * possibleAngles.length)];
        state.currentAngle = randomAngle;
        state.correctAnswer = 360 / randomAngle;
        
        angleDisplay2.textContent = `${randomAngle}°`;
        drawSector(svgContainers[1], 80, state.currentAngle);
        feedback2.textContent = '';
        answer2Input.value = '';
        checkBtn2.disabled = false;
        retryBtn2.style.display = 'none';
    }

    // Step 2: 정답 확인
    checkBtn2.addEventListener('click', () => {
        if (parseInt(answer2Input.value) === state.correctAnswer) {
            feedback2.innerHTML = `정답! <br> 360° ÷ ${state.currentAngle}° = ${state.correctAnswer}개`;
            feedback2.style.color = 'green';
            checkBtn2.disabled = true;

            const svg = svgContainers[1].querySelector('svg');
            svg.innerHTML = ''; // Clear previous drawings
            for (let i = 0; i < state.correctAnswer; i++) {
                const sector = createSvgElement('path', {
                    d: describeArc(100, 100, 80, i * state.currentAngle, (i + 1) * state.currentAngle),
                    fill: i % 2 === 0 ? 'var(--primary-color)' : 'var(--secondary-color)',
                    stroke: '#fff'
                });
                svg.appendChild(sector);
            }
        } else {
            feedback2.textContent = '틀렸어요. 360도를 중심각으로 나눠보세요!';
            feedback2.style.color = 'red';
        }
        retryBtn2.style.display = 'inline-block';
    });

    // Step 3: 초기화
    function initStep3() {
        const problem = state.step3Problems[Math.floor(Math.random() * state.step3Problems.length)];
        state.radius = problem.r;
        state.currentAngle = problem.angle;

        radiusDisplay3.textContent = state.radius;
        angleDisplay3.textContent = `${state.currentAngle}°`;
        drawSector(svgContainers[2], 80, state.currentAngle, 0, 'var(--correct-color)');
        
        areaAnswerInput.value = '';
        arcLengthAnswerInput.value = '';
        feedback3.textContent = '';
        formulaDisplay3.innerHTML = '';
        summaryBtn.style.display = 'none';
        checkBtn3.disabled = false;
        retryBtn3.style.display = 'none';
    }

    // Step 3: 정답 확인
    checkBtn3.addEventListener('click', () => {
        const correctAreaCoeff = (state.radius * state.radius * state.currentAngle) / 360;
        const correctArcLengthCoeff = (state.radius * state.currentAngle) / 180; // Simplified

        const userArea = parseInt(areaAnswerInput.value);
        const userArcLength = parseInt(arcLengthAnswerInput.value);

        if (userArea === correctAreaCoeff && userArcLength === correctArcLengthCoeff) {
            feedback3.textContent = '완벽해요! 공식을 이해했군요!';
            feedback3.style.color = 'green';
            summaryBtn.style.display = 'block';
            checkBtn3.disabled = true;

            formulaDisplay3.innerHTML = `
                <p><b>넓이 공식:</b> (π × r²) × (중심각/360°)</p>
                <p>= (π × ${state.radius}²) × (${state.currentAngle}°/360°)</p>
                <p>= ${correctAreaCoeff}π</p>
                <hr>
                <p><b>호의 길이 공식:</b> (2 × π × r) × (중심각/360°)</p>
                <p>= (2 × π × ${state.radius}) × (${state.currentAngle}°/360°)</p>
                <p>= ${correctArcLengthCoeff}π</p>
            `;
        } else {
            feedback3.textContent = '계산이 조금 다른 것 같아요. 다시 확인해보세요!';
            feedback3.style.color = 'red';
        }
        retryBtn3.style.display = 'inline-block';
    });

    // --- 네비게이션 ---
    function goToStep(stepNumber) {
        // If we are navigating away from Step 1, reset its state.
        if (state.currentStep === 1 && stepNumber !== 1) {
            state.step1Attempts = 0;
            state.step1Correct = 0;
            state.step1Incorrect = 0;
        }

        state.currentStep = stepNumber;
        steps.forEach((step, index) => {
            step.style.display = (index + 1 === stepNumber) ? 'block' : 'none';
        });
        toggleBtns.forEach((btn, index) => {
            btn.classList.toggle('active', index + 1 === stepNumber);
        });
        summaryCard.style.display = 'none';

        if (stepNumber === 1) initStep1();
        if (stepNumber === 2) initStep2();
        if (stepNumber === 3) initStep3();
    }

    toggleBtns.forEach((btn, index) => {
        btn.addEventListener('click', () => goToStep(index + 1));
    });

    retryBtn1.addEventListener('click', initStep1);
    retryBtn2.addEventListener('click', initStep2);
    retryBtn3.addEventListener('click', initStep3);

    summaryBtn.addEventListener('click', () => {
        steps.forEach(step => step.style.display = 'none');
        summaryCard.style.display = 'block';
    });
    restartBtn.addEventListener('click', () => goToStep(1));

    // --- 앱 시작 ---
    goToStep(1);
    updateScoreDisplay();
});
