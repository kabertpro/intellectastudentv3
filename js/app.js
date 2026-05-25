import { auth, db } from "./firebase-config.js";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { doc, setDoc, getDoc, collection, onSnapshot, updateDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// DOM Elements
const views = document.querySelectorAll('.view');
const authForm = document.getElementById('auth-form');
const toggleAuthMode = document.getElementById('toggle-auth-mode');
const registerFields = document.getElementById('register-fields');
const btnAdminAccess = document.getElementById('btn-admin-access');

// Estado Global
let isLoginMode = true;
let currentUserProfile = null;
let currentExamData = null;
let currentQuestionIndex = 0;
let studentAnswers = [];

// --- NAVEGACIÓN Y VISTAS ---
function showView(viewId) {
    views.forEach(v => v.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
}

// --- AUTENTICACIÓN ---
toggleAuthMode.addEventListener('click', () => {
    isLoginMode = !isLoginMode;
    registerFields.style.display = isLoginMode ? 'none' : 'block';
    document.getElementById('btn-auth-submit').innerText = isLoginMode ? 'Ingresar' : 'Registrarse';
    toggleAuthMode.innerText = isLoginMode ? '¿No tienes cuenta? Regístrate aquí' : '¿Ya tienes cuenta? Ingresa aquí';
});

authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    try {
        if (isLoginMode) {
            await signInWithEmailAndPassword(auth, email, password);
        } else {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            // Guardar perfil en Firestore
            await setDoc(doc(db, "users", userCredential.user.uid), {
                name: document.getElementById('fullname').value,
                course: document.getElementById('course').value,
                level: document.getElementById('level').value,
                role: 'student'
            });
        }
    } catch (error) {
        alert("Error de autenticación: " + error.message);
    }
});

btnAdminAccess.addEventListener('click', async () => {
    const email = prompt("Email Administrador:");
    const pass = prompt("Contraseña Administrador:");
    if(email && pass) {
        try { await signInWithEmailAndPassword(auth, email, pass); } 
        catch (e) { alert("Acceso denegado."); }
    }
});

document.getElementById('btn-logout').addEventListener('click', () => signOut(auth));
document.getElementById('btn-admin-logout').addEventListener('click', () => signOut(auth));

// --- OBSERVADOR DE ESTADO (Realtime Firebase) ---
onAuthStateChanged(auth, async (user) => {
    if (user) {
        const userDoc = await getDoc(doc(db, "users", user.uid));
        if (userDoc.exists()) {
            currentUserProfile = userDoc.data();
            if (currentUserProfile.role === 'admin') {
                showView('view-admin');
                listenToActiveStudents();
            } else {
                showView('view-student');
                document.getElementById('student-name').innerText = currentUserProfile.name;
                listenToExams(currentUserProfile.level); // Escuchar exámenes de su nivel
            }
        } else {
            // Si no existe el doc, lo forzamos a admin temporal (Para tu primera prueba)
            await setDoc(doc(db, "users", user.uid), { role: 'admin' });
            showView('view-admin');
        }
    } else {
        showView('view-auth');
        currentUserProfile = null;
    }
});

// --- LÓGICA ADMINISTRADOR (Parser TXT) ---
document.getElementById('btn-start-exam').addEventListener('click', async () => {
    const txt = document.getElementById('txt-importer').value;
    const level = document.getElementById('select-level-admin').value;
    
    if(!txt) return alert("Pega el texto de la evaluación.");
    
    const parsedQuestions = parseTxtQuestions(txt);
    if(parsedQuestions.length === 0) return alert("Error en formato TXT.");

    await setDoc(doc(db, "active_exams", level), {
        status: "active",
        questions: parsedQuestions,
        timestamp: new Date()
    });

    document.getElementById('btn-start-exam').classList.add('hidden');
    document.getElementById('btn-stop-exam').classList.remove('hidden');
    alert("Evaluación iniciada para nivel: " + level);
});

document.getElementById('btn-stop-exam').addEventListener('click', async () => {
    const level = document.getElementById('select-level-admin').value;
    await updateDoc(doc(db, "active_exams", level), { status: "finished" });
    
    document.getElementById('btn-start-exam').classList.remove('hidden');
    document.getElementById('btn-stop-exam').classList.add('hidden');
    alert("Evaluación finalizada. Resultados desbloqueados.");
});

function parseTxtQuestions(text) {
    const questions = [];
    const blocks = text.split(/\n\s*\n/);
    
    blocks.forEach(block => {
        const lines = block.split('\n').map(l => l.trim()).filter(l => l);
        if (lines.length < 5) return;
        
        let questionText = lines[0].replace(/^\d+\.\s*/, '');
        let options = [];
        let correctIdx = -1;

        for (let i = 1; i <= 4; i++) {
            let opt = lines[i];
            if (opt.endsWith(' R')) { correctIdx = i - 1; opt = opt.slice(0, -2); }
            options.push(opt.replace(/^[A-D]\.\s*/, ''));
        }

        if (correctIdx !== -1) questions.push({ q: questionText, opts: options, correct: correctIdx });
    });
    return questions;
}

function listenToActiveStudents() {
    // Simulación de monitor en vivo
    const list = document.getElementById('active-students-list');
    list.innerHTML = "<li>Monitoreo activo... Esperando respuestas.</li>";
}

// --- LÓGICA ESTUDIANTE (Modo Bloqueado) ---
function listenToExams(level) {
    onSnapshot(doc(db, "active_exams", level), (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.status === "active") {
                currentExamData = data.questions;
                startExamMode();
            } else if (data.status === "finished" && currentExamData) {
                finishExamAndShowResults();
            }
        }
    });
}

function startExamMode() {
    showView('view-exam-locked');
    currentQuestionIndex = 0;
    studentAnswers = [];
    renderQuestion();
}

function renderQuestion() {
    if (currentQuestionIndex >= currentExamData.length) {
        document.getElementById('current-question').innerText = "Esperando que el docente finalice la prueba...";
        document.getElementById('options-grid').innerHTML = "";
        return;
    }

    const q = currentExamData[currentQuestionIndex];
    document.getElementById('exam-progress').innerText = `Pregunta ${currentQuestionIndex + 1} de ${currentExamData.length}`;
    document.getElementById('current-question').innerText = q.q;
    
    const grid = document.getElementById('options-grid');
    grid.innerHTML = "";
    
    q.opts.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.className = "option-btn";
        btn.innerText = opt;
        btn.onclick = () => saveAnswerAndNext(idx);
        grid.appendChild(btn);
    });
}

function saveAnswerAndNext(selectedIdx) {
    studentAnswers.push(selectedIdx);
    currentQuestionIndex++;
    renderQuestion();
}

function finishExamAndShowResults() {
    showView('view-student');
    
    let score = 0;
    currentExamData.forEach((q, idx) => {
        if(studentAnswers[idx] === q.correct) score++;
    });

    document.getElementById('results-area').classList.remove('hidden');
    document.getElementById('pdf-name').innerText = currentUserProfile.name;
    document.getElementById('pdf-course').innerText = `${currentUserProfile.course} - ${currentUserProfile.level}`;
    document.getElementById('pdf-score').innerText = `${score} / ${currentExamData.length}`;
    
    document.getElementById('student-avg').innerText = Math.round((score / currentExamData.length) * 100) + "%";
    document.getElementById('student-count').innerText = "1";
    
    currentExamData = null; // Reset
}

// --- EXPORTACIÓN PDF ---
document.getElementById('btn-download-pdf').addEventListener('click', () => {
    const element = document.getElementById('pdf-content');
    const opt = {
        margin:       1,
        filename:     `${currentUserProfile.name}_Resultado.pdf`,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2 },
        jsPDF:        { unit: 'in', format: 'letter', orientation: 'portrait' }
    };
    html2pdf().set(opt).from(element).save();
});