
const DATA_URL = "./data/topics.json";
const STORAGE_KEY = "yurine_learning_progress_v1";

let topics = [];
let contexts = [];
let currentContext = null;
let currentTopic = null;

let progress = loadProgress();
let studyQueue = [];
let currentQuestion = null;
let currentQuestionIndex = 0;
let studyActive = false;
let answerChecked = false;
let lastAnswerCorrect = false;

const app = document.getElementById("app");
const homeView = document.getElementById("homeView");
const contextList = document.getElementById("contextList");
const topicView = document.getElementById("topicView");
const toast = document.getElementById("toast");

let studyCompletedCount = 0;
let totalStudyTasks = 0;
let currentTask = null;
let recognition = null;
let isListening = false;
let retryQueue = [];

// ===============================
// STORAGE
// ===============================

function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

function getTopicProgress(topic) {
  const saved = progress[topic.id] || {};
  return saved.passed_sentences || [];
}

function getSentenceTasks(topic) {
  return topic.questions.flatMap(question => [
    {
      id: `${question.id}_question`,
      question,
      type: "question"
    },
    {
      id: `${question.id}_answer`,
      question,
      type: "answer"
    }
  ]);
}

function isSentencePassed(topic, task) {
  return getTopicProgress(topic).includes(String(task.id));
}

function getPassedCount(topic) {
  return getTopicProgress(topic).length;
}

function markSentencePassed(topic, task) {
  if (!progress[topic.id]) {
    progress[topic.id] = {
      passed_sentences: []
    };
  }

  if (!progress[topic.id].passed_sentences) {
    progress[topic.id].passed_sentences = [];
  }

  const passed = progress[topic.id].passed_sentences;

  if (!passed.includes(String(task.id))) {
    passed.push(String(task.id));
  }

  saveProgress();
}

function isPassed(topic, question) {
  return getTopicProgress(topic).includes(String(question.id));
}

function getPassedCount(topic) {
  return getTopicProgress(topic).length;
}

function getTopicTotal(topic) {
  return topic.questions.length*2;
}

function isTopicCompleted(topic) {
  return getPassedCount(topic) >= getTopicTotal(topic);
}

function markPassed(topic, question) {
  if (!progress[topic.id]) {
    progress[topic.id] = { passed: [] };
  }

  const passed = progress[topic.id].passed;

  if (!passed.includes(String(question.id))) {
    passed.push(String(question.id));
  }

  saveProgress();
}

// ===============================
// DATA
// ===============================


function normalizeData(data) {
  // Cấu trúc JSON có contexts + topics + topic_ids
  if (Array.isArray(data.contexts) && Array.isArray(data.topics)) {
    const topicMap = new Map(
      data.topics.map(topic => [String(topic.id), topic])
    );

    return data.contexts.flatMap(context =>
      (context.topic_ids || [])
        .map(id => topicMap.get(String(id)))
        .filter(Boolean)
        .map(topic => ({
          ...topic,
          context: context.name || context.title || context.id
        }))
    );
  }

  // Cấu trúc contexts chứa topics trực tiếp
  if (Array.isArray(data.contexts)) {
    return data.contexts.flatMap(context =>
      (context.topics || []).map(topic => ({
        ...topic,
        context: context.name || context.title || context.id
      }))
    );
  }

  if (Array.isArray(data.categories)) {
    return data.categories.flatMap(context =>
      (context.topics || []).map(topic => ({
        ...topic,
        context: context.name || context.title || context.id
      }))
    );
  }

  if (Array.isArray(data.topics)) {
    return data.topics;
  }

  if (Array.isArray(data)) {
    return data;
  }

  throw new Error("Cấu trúc topics.json không hợp lệ.");
}


function buildContexts() {
  const groups = new Map();

  topics.forEach(topic => {
    const name = topic.context || "General";

    if (!groups.has(name)) {
      groups.set(name, []);
    }

    groups.get(name).push(topic);
  });

  contexts = [...groups.entries()].map(([name, items]) => ({
    name,
    topics: items
  }));
}

async function init() {
  try {
    const response = await fetch(DATA_URL);

    if (!response.ok) {
      throw new Error("Không tải được topics.json");
    }

    const data = await response.json();

    topics = normalizeData(data).map((topic, index) => ({
      ...topic,
      id: String(topic.id ?? `topic-${index + 1}`),
      title: topic.title || topic.name || `Topic ${index + 1}`,
      questions: (topic.questions || []).map((question, qIndex) => ({
        ...question,
        id: String(question.id ?? qIndex + 1),
        question_en: question.question_en || "",
        question_vi: question.question_vi || "",
        answer_en: question.answer_en || "",
        answer_vi: question.answer_vi || "",
        accepted_answers: question.accepted_answers || [],
        required_keywords: question.required_keywords || []
      }))
    }));

    buildContexts();
    renderHome();

  } catch (error) {
    console.error(error);

    contextList.innerHTML = `
      <div class="card" style="padding:20px">
        <strong>Không tải được dữ liệu.</strong>
        <p class="muted">
          Kiểm tra đường dẫn ${DATA_URL} và cấu trúc JSON.
        </p>
      </div>
    `;
  }
}

// ===============================
// UTILITIES
// ===============================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function showToast(message) {
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(showToast.timer);

  showToast.timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2200);
}

function shuffleArray(array) {
  const result = [...array];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

function normalizeAnswer(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.,!?;:'"()[\]{}\-_/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ===============================
// HOME - CONTEXT
// ===============================

function renderHome() {
  homeView.classList.remove("hidden");
  topicView.classList.add("hidden");

  currentContext = null;
  currentTopic = null;

  contextList.innerHTML = contexts.map((context, index) => {
    const total = context.topics.length;

    const passed = context.topics.filter(
      topic => isTopicCompleted(topic)
    ).length;

    const percent = total ? Math.round(passed / total * 100) : 0;

    return `
      <button class="lesson-row" data-context="${index}">
        <div class="lesson-row-header">
          <div class="lesson-names">
            <span class="lesson-name-en">
              ${escapeHTML(context.name)}
            </span>
          </div>

          <span class="lesson-ratio">
            ${passed}/${total}
          </span>
        </div>

        <div class="progress-track">
          <div class="progress-fill" style="width:${percent}%"></div>
        </div>
      </button>
    `;
  }).join("");

  contextList.querySelectorAll("[data-context]").forEach(button => {
    button.addEventListener("click", () => {
      openContext(Number(button.dataset.context));
    });
  });
}

// ===============================
// CONTEXT - TOPICS
// ===============================

function openContext(index) {
  currentContext = contexts[index];

  homeView.classList.add("hidden");
  topicView.classList.remove("hidden");

  renderTopics();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderTopics() {
  const context = currentContext;

  topicView.innerHTML = `
    <div style="margin-bottom:22px">
      <button class="back-btn" id="backHome">
        ← Back
      </button>

      <div class="section-heading" style="margin-top:20px">
        <h2>${escapeHTML(context.name)}</h2>
      </div>
    </div>

    <div class="topics-page-list">
      ${context.topics.map(topic => {
        const total = getTopicTotal(topic);
        const passed = getPassedCount(topic);

        const percent = total
          ? Math.round(passed / total * 100)
          : 0;

        const completed = isTopicCompleted(topic);

        return `
          <button
            class="topic-item-btn ${completed ? "passed" : ""}"
            data-topic="${escapeHTML(topic.id)}"
          >
            <div style="flex:1;min-width:0">

              <div class="lesson-names">
                <span class="lesson-name-en">
                  ${escapeHTML(topic.title)}
                </span>
              </div>

              <div class="muted" style="margin-top:5px">
                ${passed}/${total} sentences
                ${completed ? " · Completed" : ""}
              </div>

              <div class="progress-track">
                <div
                  class="progress-fill"
                  style="width:${percent}%"
                ></div>
              </div>

            </div>

            ${completed
              ? `<span class="pass-tag">PASS</span>`
              : ""
            }

          </button>
        `;
      }).join("")}
    </div>
  `;

  document.getElementById("backHome").onclick = renderHome;

  topicView.querySelectorAll("[data-topic]").forEach(button => {
    button.addEventListener("click", () => {
      const topic = context.topics.find(
        item => item.id === button.dataset.topic
      );

      openTopic(topic);
    });
  });
}

// ===============================
// TOPIC - QUESTION TABLE
// ===============================

function openTopic(topic) {
  currentTopic = topic;
  studyActive = false;
  studyQueue = [];

  renderTopicDetail();

  window.scrollTo({ top: 0, behavior: "smooth" });
}


function renderTopicDetail() {
  const topic = currentTopic;
  const total = getTopicTotal(topic);
  const passed = getPassedCount(topic);

  topicView.innerHTML = `
    <div style="margin-bottom:20px">
      <button class="back-btn" id="backTopics">
        ← Back
      </button>

      <div class="section-heading" style="margin-top:20px">
        <h2>${escapeHTML(topic.title)}</h2>
        <p class="muted" id="topicProgressLabel">
          ${passed}/${total} sentences
        </p>
      </div>
    </div>

    <div id="studyArea"></div>

    <div id="topicContent">
      <div class="card" style="padding:16px;overflow-x:auto">
        <table style="
          width:100%;
          border-collapse:separate;
          border-spacing:0 8px;
          min-width:520px;
          font-size:13px;
        ">
          <thead>
            <tr>
              <th style="padding:12px;text-align:left">Question</th>
              <th style="padding:12px;text-align:left">Answer</th>
            </tr>
          </thead>

          <tbody>
            ${topic.questions.map((question, index) => {
              const questionPassed = isSentencePassed(topic, {
                id: `${question.id}_question`
              });

              const answerPassed = isSentencePassed(topic, {
                id: `${question.id}_answer`
              });

              return `
                <tr>
                  <td
                    class="question-cell ${questionPassed ? "passed-cell" : ""}"
                    data-question-index="${index}"
                    style="padding:12px;vertical-align:top;border-top:1px solid var(--line)"
                  >
                    <strong>
                      ${index + 1}. ${escapeHTML(question.question_en)}
                    </strong>

                    <div class="muted" style="margin-top:5px">
                      ${escapeHTML(question.question_vi)}
                    </div>
                  </td>

                  <td
                    class="answer-cell ${answerPassed ? "passed-cell" : ""}"
                    data-answer-index="${index}"
                    style="padding:12px;vertical-align:top;border-top:1px solid var(--line)"
                  >
                    ${escapeHTML(question.answer_en)}

                    <div class="muted" style="margin-top:5px">
                      ${escapeHTML(question.answer_vi)}
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>

      <div style="
        display:flex;
        justify-content:center;
        margin:24px 0 10px;
      ">
        <button class="btn study-btn" id="studyButton">
          ${isTopicCompleted(topic) ? "Study Again" : "Study"}
        </button>
      </div>
    </div>
  `;

  document.getElementById("backTopics").onclick = () => {
    studyActive = false;
    renderTopics();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  document.getElementById("studyButton").onclick = startStudy;
}


// ===============================
// STUDY MODE
// ===============================



function startStudy() {
  const allTasks = getSentenceTasks(currentTopic);

  // Chỉ lấy những sentence chưa PASS
  studyQueue = shuffleArray(
    allTasks.filter(task =>
      !isSentencePassed(currentTopic, task)
    )
  );

  retryQueue = [];

  if (studyQueue.length === 0) {
    showToast("Topic đã hoàn thành!");
    return;
  }

  totalStudyTasks = allTasks.length;
  studyCompletedCount = getPassedCount(currentTopic);

  currentQuestionIndex = 0;
  studyActive = true;
  answerChecked = false;

  document.getElementById("topicContent").classList.add("hidden");

  renderStudyQuestion();

  document.getElementById("studyArea").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}



function renderStudyQuestion() {
  if (studyQueue.length === 0) {
    // Hết lượt đầu tiên: quay lại những câu sai
    if (retryQueue.length > 0) {
      studyQueue = shuffleArray(retryQueue);
      retryQueue = [];
    } else {
      finishStudy();
      return;
    }
  }

  currentTask = studyQueue[0];
  currentQuestion = currentTask.question;
  answerChecked = false;

  const question = currentQuestion;

  const prompt = currentTask.type === "question"
    ? question.question_vi
    : question.answer_vi;

  document.getElementById("studyArea").innerHTML = `
    <div class="card" style="padding:22px;margin-bottom:20px">

      <div style="
        display:flex;
        justify-content:flex-end;
        margin-bottom:18px;
      ">
        <span class="lesson-ratio" id="studyProgress">
          ${studyCompletedCount}/${totalStudyTasks}
        </span>
      </div>

      <div class="progress-track" style="margin-bottom:22px">
        <div
          class="progress-fill"
          style="width:${
            totalStudyTasks
              ? studyCompletedCount / totalStudyTasks * 100
              : 0
          }%"
        ></div>
      </div>

      <h3 style="margin:0 0 20px">
        ${escapeHTML(prompt)}
      </h3>

      <textarea
        id="answerInput"
        rows="4"
        placeholder="Type or speak your answer..."
        style="
          display:block;
          width:100%;
          padding:14px;
          border:1px solid var(--line);
          border-radius:12px;
          font:inherit;
          resize:vertical;
        "
      ></textarea>

      <div style="
        display:flex;
        justify-content:space-between;
        align-items:center;
        margin-top:12px;
        gap:10px;
      ">
        <button class="btn" id="voiceButton" type="button">
          🎙 Speak
        </button>

        <span id="voiceStatus" class="muted small"></span>
      </div>

      <div id="answerFeedback" style="margin-top:18px"></div>

      <div style="
        display:flex;
        justify-content:center;
        margin-top:20px;
      ">
        <button class="btn primary" id="checkButton">
          Check Answer
        </button>
      </div>
    </div>
  `;

  const input = document.getElementById("answerInput");

  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();

      if (!answerChecked) {
        checkAnswer();
      }
    }
  });

  document.getElementById("checkButton").onclick = checkAnswer;
  document.getElementById("voiceButton").onclick = startVoiceInput;

  input.focus();
}


function startVoiceInput() {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    showToast("Browser does not support voice recognition.");
    return;
  }

  if (isListening && recognition) {
    recognition.stop();
    return;
  }

  recognition = new SpeechRecognition();

  recognition.lang = "en-US";
  recognition.continuous = false;
  recognition.interimResults = true;

  const button = document.getElementById("voiceButton");
  const status = document.getElementById("voiceStatus");
  const input = document.getElementById("answerInput");

  recognition.onstart = () => {
    isListening = true;
    button.textContent = "⏹ Stop";
    status.textContent = "Listening...";
  };

  recognition.onresult = event => {
    let transcript = "";

    for (let i = 0; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    input.value = transcript;
  };

  recognition.onerror = event => {
    status.textContent = "Voice error: " + event.error;
    isListening = false;
    button.textContent = "🎙 Speak";
  };

  recognition.onend = () => {
    isListening = false;
    button.textContent = "🎙 Speak";

    if (input.value.trim()) {
      status.textContent = "Speech converted to text.";
    } else {
      status.textContent = "No speech detected.";
    }
  };

  recognition.start();
}


// ===============================
// ANSWER VALIDATION
// ===============================



function checkAnswer() {
  if (answerChecked) return;

  const input = document.getElementById("answerInput");
  const userAnswer = input.value.trim();

  if (!userAnswer) {
    showToast("Please enter or speak your answer.");
    input.focus();
    return;
  }

  const task = currentTask;
  const question = task.question;

  const correctAnswer = task.type === "question"
    ? question.question_en
    : question.answer_en;

  const feedback = document.getElementById("answerFeedback");

  const isCorrect = validateAnswer(userAnswer, task);

  answerChecked = true;
  lastAnswerCorrect = isCorrect;

  input.disabled = true;

  if (isListening && recognition) {
    recognition.stop();
  }

  if (isCorrect) {
    markSentencePassed(currentTopic, task);
    studyCompletedCount = getPassedCount(currentTopic);

    feedback.innerHTML = `
      <div style="
        padding:14px;
        border-radius:12px;
        background:var(--green-soft);
        color:var(--green);
      ">
        <strong> PASS</strong>
        <div style="margin-top:8px">
          ${escapeHTML(correctAnswer)}
        </div>
      </div>
    `;

    showToast("Correct! +1 PASS");

  } else {
    // Đưa câu sai vào hàng đợi luyện lại
    retryQueue.push(task);

    feedback.innerHTML = `
      <div style="
        padding:14px;
        border-radius:12px;
        background:rgba(200,55,55,.09);
        color:#b83232;
      ">
        <strong>Failed</strong>
        <div style="margin-top:8px">
          ${escapeHTML(correctAnswer)}
        </div>
      </div>
    `;

    showToast("Incorrect. +0 PASS");
  }

  // Cập nhật muted
  const progressLabel = document.getElementById("studyProgress");

  if (progressLabel) {
    progressLabel.textContent =
      `${studyCompletedCount}/${totalStudyTasks}`;
  }

  // Cập nhật progress bar
  const progressFill = document.querySelector(
    "#studyArea .progress-fill"
  );

  if (progressFill) {
    progressFill.style.width =
      `${studyCompletedCount / totalStudyTasks * 100}%`;
  }

  const button = document.getElementById("checkButton");

  button.textContent = "Next";
  button.onclick = nextQuestion;
}



function validateAnswer(userAnswer, task) {
  const user = normalizeAnswer(userAnswer);

  const question = task.question;

  const correctAnswer = task.type === "question"
    ? question.question_en
    : question.answer_en;

  const correctAnswers = [
    correctAnswer,
    ...(task.type === "answer"
      ? question.accepted_answers
      : [])
  ]
    .filter(Boolean)
    .map(normalizeAnswer);

  if (correctAnswers.includes(user)) {
    return true;
  }

  const keywords = question.required_keywords || [];

  if (keywords.length > 0) {
    return keywords.every(keyword =>
      user.includes(normalizeAnswer(keyword))
    );
  }

  return false;
}


// ===============================
// NEXT QUESTION / RETRY QUEUE
// ===============================



function nextQuestion() {
  if (!answerChecked) return;

  // Bỏ sentence hiện tại khỏi lượt đang học
  studyQueue.shift();

  currentQuestionIndex++;

  // renderStudyQuestion tự chuyển sang retryQueue
  // khi hết lượt đầu tiên
  renderStudyQuestion();
}



// ===============================
// FINISH
// ===============================



function finishStudy() {
  studyActive = false;

  const passed = getPassedCount(currentTopic);
  const total = getTopicTotal(currentTopic);
  const completed = passed === total;

  document.getElementById("topicContent").classList.remove("hidden");

  document.getElementById("studyArea").innerHTML = `
    <div class="card" style="
      padding:26px;
      text-align:center;
      margin-bottom:20px;
    ">
      <h2>${completed ? "🎉 Congratulations!" : "Study Paused"}</h2>

      <h3>
        ${completed ? "Topic Completed!" : "Study Completed"}
      </h3>

      <p>${passed}/${total} Sentences Passed</p>

      ${
        completed
          ? `<strong>100% COMPLETE</strong>`
          : `<p class="muted">Continue practicing the remaining sentences.</p>`
      }

      <button class="btn primary" id="studyAgain">
        ${completed ? "Study Again" : "Continue Study"}
      </button>
    </div>
  `;

  document.getElementById("studyAgain").onclick = startStudy;

  renderTopicProgress();
  updateTopicTable();
}


function renderTopicProgress() {
  // Cập nhật danh sách Topic và màu Pass
  if (currentContext) {
    const topicButtons = topicView.querySelectorAll("[data-topic]");

    topicButtons.forEach(button => {
      const topic = currentContext.topics.find(
        item => item.id === button.dataset.topic
      );

      if (!topic) return;

      const passed = getPassedCount(topic);
      const total = getTopicTotal(topic);
      const completed = isTopicCompleted(topic);

      button.classList.toggle("passed", completed);

      const status = button.querySelector(".pass-tag");

      if (status) {
        status.textContent = completed
          ? "PASS"
          : `${Math.round(passed / total * 100)}%`;
      }
    });
  }
}

function updateTopicTable() {
  if (!currentTopic) return;

  const topic = currentTopic;

  const total = getTopicTotal(topic);
  const passed = getPassedCount(topic);

  // Cập nhật tổng tiến độ
  const progressLabel = document.getElementById("topicProgressLabel");

  if (progressLabel) {
    progressLabel.textContent = `${passed}/${total} sentences`;
  }

  // Cập nhật màu từng ô Question và Answer
  topic.questions.forEach((question, index) => {
    const questionPassed = isSentencePassed(topic, {
      id: `${question.id}_question`
    });

    const answerPassed = isSentencePassed(topic, {
      id: `${question.id}_answer`
    });

    const questionCell = document.querySelector(
      `[data-question-index="${index}"]`
    );

    const answerCell = document.querySelector(
      `[data-answer-index="${index}"]`
    );

    if (questionCell) {
      questionCell.classList.toggle("passed-cell", questionPassed);
    }

    if (answerCell) {
      answerCell.classList.toggle("passed-cell", answerPassed);
    }
  });
}

// ===============================
// START APP
// ===============================

init();
