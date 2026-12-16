
const authForms = document.getElementById("authForms");
const userPanel = document.getElementById("userPanel");
const userEmail = document.getElementById("userEmail");
const authMessage = document.getElementById("authMessage");

document.getElementById("loginBtn").addEventListener("click", loginUser);
document.getElementById("registerBtn").addEventListener("click", registerUser);
document.getElementById("resetBtn").addEventListener("click", resetPassword);
document.getElementById("logoutBtn").addEventListener("click", logoutUser);

auth.onAuthStateChanged((user) => {
  if (user) {
    authForms.hidden = true;
    userPanel.hidden = false;
    userEmail.textContent = "Logged in as: " + user.email;
  } else {
    authForms.hidden = false;
    userPanel.hidden = true;
    userEmail.textContent = "";
  }
});

// Game launch system
const games = {
  color: {
    title: "Color Challenge",
    description: "Choose the correct color!",
    render: () => `
      <div class="game-buttons">
        <button class="play-btn" data-color="red">RED</button>
        <button class="play-btn" data-color="blue">BLUE</button>
        <button class="play-btn" data-color="green">GREEN</button>
      </div>
      <p id="colorResult">Choose a color to play.</p>
    `
  },

  spin: {
    title: "Lucky Spin",
    description: "Spin the wheel for fun!",
    render: () => `
      <div id="spinResult">🎡</div>
      <button class="primary-btn" id="spinButton">SPIN</button>
      <p id="spinMessage"></p>
    `
  },

  rocket: {
    title: "Rocket Arcade",
    description: "Test your timing skills!",
    render: () => `
      <div id="rocketResult" style="font-size:60px">🚀</div>
      <button class="primary-btn" id="rocketButton">LAUNCH</button>
      <p id="rocketMessage"></p>
    `
  },

  number: {
    title: "Number Master",
    description: "Guess the secret number from 1 to 10.",
    render: () => `
      <input id="numberGuess" type="number" min="1" max="10" placeholder="Enter 1 to 10">
      <button class="primary-btn" id="guessButton">CHECK</button>
      <p id="numberMessage"></p>
    `
  }
};

const gameArea = document.getElementById("gameArea");
const gameTitle = document.getElementById("gameTitle");
const gameDescription = document.getElementById("gameDescription");
const gameContent = document.getElementById("gameContent");

document.querySelectorAll("[data-game]").forEach((button) => {
  button.addEventListener("click", () => {
    openGame(button.dataset.game);
  });
});

function openGame(gameId) {
  const game = games[gameId];
  if (!game) return;

  gameTitle.textContent = game.title;
  gameDescription.textContent = game.description;
  gameContent.innerHTML = game.render();

  gameArea.hidden = false;
  gameArea.scrollIntoView({ behavior: "smooth" });

  if (gameId === "color") setupColorGame();
  if (gameId === "spin") setupSpinGame();
  if (gameId === "rocket") setupRocketGame();
  if (gameId === "number") setupNumberGame();
}

document.getElementById("closeGame").addEventListener("click", () => {
  gameArea.hidden = true;
});

function setupColorGame() {
  const colors = ["red", "blue", "green"];
  const correct = colors[Math.floor(Math.random() * colors.length)];

  document.querySelectorAll("[data-color]").forEach((button) => {
    button.addEventListener("click", () => {
      document.getElementById("colorResult").textContent =
        button.dataset.color === correct
          ? "🎉 Correct! Great job!"
          : "Try again! The correct color was " + correct + ".";
    });
  });
}

function setupSpinGame() {
  document.getElementById("spinButton").addEventListener("click", () => {
    const results = ["⭐ Star", "🎁 Gift", "💎 Diamond", "🎉 Surprise"];
    const result = results[Math.floor(Math.random() * results.length)];
    document.getElementById("spinMessage").textContent =
      "Your result: " + result;
  });
}

function setupRocketGame() {
  document.getElementById("rocketButton").addEventListener("click", () => {
    const result = document.getElementById("rocketResult");
    const message = document.getElementById("rocketMessage");

    result.textContent = "🚀✨";
    message.textContent = "Launch successful! Well played!";
  });
}

function setupNumberGame() {
  const secret = Math.floor(Math.random() * 10) + 1;

  document.getElementById("guessButton").addEventListener("click", () => {
    const guess = Number(document.getElementById("numberGuess").value);
    const message = document.getElementById("numberMessage");

    if (!Number.isInteger(guess) || guess < 1 || guess > 10) {
      message.textContent = "Enter a number from 1 to 10.";
    } else if (guess === secret) {
      message.textContent = "🎉 Correct! You won this round.";
    } else {
      message.textContent = "Not correct. The secret number was " + secret + ".";
    }
  });
}
